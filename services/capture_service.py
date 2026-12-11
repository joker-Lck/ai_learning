"""
随身采集服务 — 手机拍板书/讲义/错题/笔记 → OCR/视觉识别 → 结构化 → 入 RAG 知识库

链路：图片校验 → handwriting_ocr.recognize（RapidOCR 主力 + 视觉兜底）
      → spark_client.chat_with_image 结构化（标题/摘要/知识点）
      → 落盘 uploads/captures/ → 写 capture_items → rag_kb.add_document 入知识库
"""

from __future__ import annotations

import base64
import json
import re
from datetime import datetime
from pathlib import Path

from core.logger import error, info
from data import dbapi as dbapi
from data.config import get_rag_db_path

CAPTURE_DIR = Path(__file__).resolve().parent.parent / "uploads" / "captures"

ALLOWED_KINDS = {"board", "handout", "notes", "wrong_question"}
KIND_LABELS = {
    "board": "板书",
    "handout": "讲义",
    "notes": "笔记",
    "wrong_question": "错题",
}

_STRUCTURE_PROMPT = (
    "这是一张学生用手机拍摄的学习资料照片（板书/讲义/笔记/错题之一）。"
    "请提取其中的文字内容并整理成结构化信息，只输出一个 JSON 对象，"
    "字段如下：\n"
    '{"title": "简短标题（不超过20字）",\n'
    ' "summary": "两三句话的内容摘要",\n'
    ' "knowledge_points": ["知识点1", "知识点2"],\n'
    ' "kind": "board|handout|notes|wrong_question",\n'
    ' "content_text": "按阅读顺序整理好的正文文本"}\n'
    "要求：无法辨认的字用〔?〕代替；不要输出 JSON 以外的任何内容。"
)


# ==================== 建表 ====================

def ensure_tables() -> None:
    """幂等建表（与 scripts/migrate_to_mysql.py 的 SCHEMA 保持一致）"""
    conn = dbapi.connect(get_rag_db_path(), timeout=10)
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS capture_items (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT NOT NULL,
                kind VARCHAR(32) DEFAULT 'board',
                title VARCHAR(512),
                subject VARCHAR(128),
                content_text LONGTEXT,
                ai_summary TEXT,
                knowledge_points TEXT,
                image_path VARCHAR(512),
                rag_doc_id BIGINT,
                confidence DOUBLE,
                engine VARCHAR(64),
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_capture_user (user_id),
                KEY idx_capture_kind (kind)
            )
            """
        )
        conn.commit()
    finally:
        conn.close()


_ensured = False


def _ensure() -> None:
    global _ensured
    if not _ensured:
        try:
            ensure_tables()
        except Exception as e:  # 建表失败不阻断，交给后续 SQL 报错
            error(f"capture_items 建表失败: {e}")
        _ensured = True


# ==================== 工具 ====================

def _conn():
    _ensure()
    c = dbapi.connect(get_rag_db_path(), timeout=10)
    c.row_factory = dbapi.Row
    return c


def _row(cur):
    r = cur.fetchone()
    return dict(r) if r else None


def _rows(cur):
    return [dict(r) for r in cur.fetchall()]


def _json_loads(text, default):
    if not text:
        return default
    try:
        return json.loads(text)
    except Exception:
        return default


def save_capture_image(image_bytes: bytes, user_id: int, filename: str = "") -> str:
    """落盘采集图片，返回相对项目根的路径字符串"""
    CAPTURE_DIR.mkdir(parents=True, exist_ok=True)
    ext = Path(filename).suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
        ext = ".jpg"
    name = f"cap_{user_id}_{datetime.now().strftime('%Y%m%d%H%M%S%f')}{ext}"
    path = CAPTURE_DIR / name
    path.write_bytes(image_bytes)
    return str(path)


def _extract_json(text: str) -> dict | None:
    """从模型输出里提取 JSON 对象（容错 ```json 包裹 / 前后杂文）"""
    if not text:
        return None
    s = text.strip()
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", s, re.S)
    if m:
        s = m.group(1)
    else:
        i, j = s.find("{"), s.rfind("}")
        if i < 0 or j <= i:
            return None
        s = s[i : j + 1]
    try:
        obj = json.loads(s)
        return obj if isinstance(obj, dict) else None
    except Exception:
        return None


def _heuristic_title(content_text: str, kind: str) -> str:
    label = KIND_LABELS.get(kind, "采集")
    first = (content_text or "").strip().splitlines()
    head = (first[0].strip() if first else "")[:20]
    return f"{label}·{head}" if head else f"{label}·{datetime.now().strftime('%m-%d %H:%M')}"


# ==================== 识别 + 结构化 ====================

def recognize_and_structure(image_bytes: bytes, kind: str = "board") -> dict:
    """OCR + 视觉结构化。返回 {text, confidence, engine, title, summary, knowledge_points, kind}"""
    from services.handwriting_ocr_service import handwriting_ocr

    text, confidence, engine = "", 0.0, "none"
    try:
        ocr = handwriting_ocr.recognize(image_bytes, use_vision_fallback=True)
        if ocr.get("success"):
            text = (ocr.get("text") or "").strip()
            confidence = float(ocr.get("confidence") or 0.0)
            engine = str(ocr.get("engine") or "rapidocr")
    except Exception as e:
        error(f"采集 OCR 失败: {e}")

    structured = {"title": "", "summary": "", "knowledge_points": [], "kind": kind, "content_text": text}

    # 视觉模型结构化（失败不阻断，回退到 OCR 文本）
    try:
        from services.spark_client import spark_client

        b64 = base64.b64encode(image_bytes).decode("ascii")
        raw = spark_client.chat_with_image(
            _STRUCTURE_PROMPT, b64, max_tokens=3000, temperature=0.2
        )
        obj = _extract_json(raw or "")
        if obj:
            structured["title"] = str(obj.get("title") or "").strip()[:100]
            structured["summary"] = str(obj.get("summary") or "").strip()[:500]
            kps = obj.get("knowledge_points") or []
            if isinstance(kps, list):
                structured["knowledge_points"] = [str(k).strip()[:40] for k in kps if str(k).strip()][:12]
            k = str(obj.get("kind") or "").strip()
            if k in ALLOWED_KINDS:
                structured["kind"] = k
            ct = str(obj.get("content_text") or "").strip()
            if ct:
                structured["content_text"] = ct
    except Exception as e:
        error(f"采集结构化失败（回退 OCR 文本）: {e}")

    if not structured["content_text"]:
        structured["content_text"] = text
    if not structured["title"]:
        structured["title"] = _heuristic_title(structured["content_text"], structured["kind"])
    if not structured["summary"]:
        structured["summary"] = structured["content_text"][:120]

    structured["confidence"] = confidence
    structured["engine"] = engine
    return structured


def _ingest_to_rag(user_id: int, title: str, subject: str, content_text: str,
                   knowledge_points: list, summary: str, image_path: str, image_bytes: bytes):
    """写入 RAG 知识库，返回 doc_id（失败返回 None，不影响主流程）"""
    try:
        from data.embedding_service import embedding_service
        from data.rag_knowledge_base import rag_kb

        embedding = None
        try:
            embedding = embedding_service.get_embedding((content_text or title)[:4000])
        except Exception as e:
            error(f"采集向量化失败（跳过向量）: {e}")

        return rag_kb.add_document(
            title=title,
            subject=subject or "随身采集",
            file_path=image_path,
            file_type="image",
            content_text=content_text or "",
            knowledge_points=knowledge_points or [],
            ai_summary=summary or "",
            uploaded_by=user_id,
            file_size=len(image_bytes or b""),
            embedding=embedding,
        )
    except Exception as e:
        error(f"采集入知识库失败: {e}")
        return None


# ==================== 业务入口 ====================

def ingest(user_id: int, image_bytes: bytes, filename: str = "",
           kind: str = "board", title: str = "", subject: str = "",
           pin_review: bool = False) -> dict:
    """完整采集入库链路。返回 {success, message, data}"""
    if kind not in ALLOWED_KINDS:
        kind = "board"
    if not image_bytes:
        return {"success": False, "message": "图片内容为空", "error": "图片内容为空"}

    image_path = save_capture_image(image_bytes, user_id, filename)
    info(f"用户 {user_id} 随身采集 {KIND_LABELS.get(kind, kind)}: {image_path}")

    result = recognize_and_structure(image_bytes, kind)
    content_text = result.get("content_text") or ""
    final_title = (title or "").strip() or result.get("title") or _heuristic_title(content_text, kind)
    kps = result.get("knowledge_points") or []
    summary = result.get("summary") or ""

    rag_doc_id = _ingest_to_rag(user_id, final_title, subject, content_text, kps, summary, image_path, image_bytes)

    conn = _conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO capture_items
                (user_id, kind, title, subject, content_text, ai_summary,
                 knowledge_points, image_path, rag_doc_id, confidence, engine)
            VALUES (?,?,?,?,?,?,?,?,?,?,?)
            """,
            (
                user_id,
                result.get("kind") or kind,
                final_title,
                subject or "",
                content_text,
                summary,
                json.dumps(kps, ensure_ascii=False),
                image_path,
                rag_doc_id,
                result.get("confidence") or 0.0,
                result.get("engine") or "none",
            ),
        )
        conn.commit()
        capture_id = cur.lastrowid
    finally:
        conn.close()

    review_added = False
    if pin_review:
        try:
            from services.sync_service import sync_service

            sync_service.add_review_item(
                user_id,
                {
                    "source": "capture",
                    "ref_id": capture_id,
                    "title": final_title,
                    "kind": result.get("kind") or kind,
                },
            )
            review_added = True
        except Exception as e:
            error(f"采集加入待复习失败: {e}")

    return {
        "success": True,
        "message": "已识别并存入知识库",
        "data": {
            "id": capture_id,
            "kind": result.get("kind") or kind,
            "kind_label": KIND_LABELS.get(result.get("kind") or kind, "采集"),
            "title": final_title,
            "subject": subject or "",
            "content_text": content_text,
            "ai_summary": summary,
            "knowledge_points": kps,
            "confidence": result.get("confidence") or 0.0,
            "engine": result.get("engine") or "none",
            "image_path": image_path,
            "rag_doc_id": rag_doc_id,
            "in_knowledge_base": rag_doc_id is not None,
            "review_added": review_added,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        },
    }


def list_captures(user_id: int, limit: int = 20, offset: int = 0, kind: str = "") -> dict:
    conn = _conn()
    try:
        if kind in ALLOWED_KINDS:
            cur = conn.execute(
                "SELECT * FROM capture_items WHERE user_id=? AND kind=? ORDER BY id DESC LIMIT ? OFFSET ?",
                (user_id, kind, limit, offset),
            )
        else:
            cur = conn.execute(
                "SELECT * FROM capture_items WHERE user_id=? ORDER BY id DESC LIMIT ? OFFSET ?",
                (user_id, limit, offset),
            )
        items = _rows(cur)
        total = conn.execute(
            "SELECT COUNT(*) AS c FROM capture_items WHERE user_id=?", (user_id,)
        ).fetchone()["c"]
    finally:
        conn.close()

    for it in items:
        it["knowledge_points"] = _json_loads(it.get("knowledge_points"), [])
        it["kind_label"] = KIND_LABELS.get(it.get("kind"), "采集")
        it.pop("content_text", None)  # 列表不带正文，详情接口再取
    return {"success": True, "data": {"items": items, "total": total}}


def get_capture(capture_id: int, user_id: int) -> dict | None:
    conn = _conn()
    try:
        row = _row(conn.execute(
            "SELECT * FROM capture_items WHERE id=? AND user_id=?", (capture_id, user_id)
        ))
    finally:
        conn.close()
    if row:
        row["knowledge_points"] = _json_loads(row.get("knowledge_points"), [])
        row["kind_label"] = KIND_LABELS.get(row.get("kind"), "采集")
    return row


def delete_capture(capture_id: int, user_id: int) -> dict:
    row = get_capture(capture_id, user_id)
    if not row:
        return {"success": False, "message": "采集不存在或无权限", "error": "not_found"}

    if row.get("rag_doc_id"):
        try:
            from data.rag_knowledge_base import rag_kb

            rag_kb.delete_document(row["rag_doc_id"])
        except Exception as e:
            error(f"删除采集关联知识库文档失败: {e}")

    img = row.get("image_path")
    if img:
        try:
            Path(img).unlink(missing_ok=True)
        except Exception:
            pass

    conn = _conn()
    try:
        conn.execute("DELETE FROM capture_items WHERE id=? AND user_id=?", (capture_id, user_id))
        conn.commit()
    finally:
        conn.close()
    return {"success": True, "message": "已删除"}
