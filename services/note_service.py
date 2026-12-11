"""
手写笔记服务 — 触控手写笔迹 → 结构化 → 关联讲解内容 → 入知识库

- 笔迹以 SVG 归一化坐标 JSON 存储（可回放/再编辑）
- 可同时上传渲染出的 PNG，走 OCR 得到文本（手写识别复用现有链路）
- 可关联一条学习资源（讲解内容），笔记列表里直接回链
"""

from __future__ import annotations

import json
from datetime import datetime
from pathlib import Path

from core.logger import error, info
from data import dbapi as dbapi
from data.config import get_rag_db_path

NOTE_DIR = Path(__file__).resolve().parent.parent / "uploads" / "notes"


# ==================== 建表 ====================

def ensure_tables() -> None:
    conn = dbapi.connect(get_rag_db_path(), timeout=10)
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS handwriting_notes (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT NOT NULL,
                title VARCHAR(512),
                note_text LONGTEXT,
                strokes LONGTEXT,
                image_path VARCHAR(512),
                linked_resource_id BIGINT,
                linked_resource_title VARCHAR(512),
                knowledge_points TEXT,
                rag_doc_id BIGINT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                KEY idx_notes_user (user_id)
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
        except Exception as e:
            error(f"handwriting_notes 建表失败: {e}")
        _ensured = True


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


def save_note_image(image_bytes: bytes, user_id: int, filename: str = "") -> str:
    NOTE_DIR.mkdir(parents=True, exist_ok=True)
    ext = Path(filename).suffix.lower()
    if ext not in {".jpg", ".jpeg", ".png", ".bmp", ".webp"}:
        ext = ".png"
    name = f"note_{user_id}_{datetime.now().strftime('%Y%m%d%H%M%S%f')}{ext}"
    path = NOTE_DIR / name
    path.write_bytes(image_bytes)
    return str(path)


def _ingest_to_rag(user_id: int, title: str, text: str, kps: list, image_path: str):
    if not (text or "").strip():
        return None
    try:
        from data.embedding_service import embedding_service
        from data.rag_knowledge_base import rag_kb

        embedding = None
        try:
            embedding = embedding_service.get_embedding(text[:4000])
        except Exception as e:
            error(f"笔记向量化失败（跳过向量）: {e}")
        return rag_kb.add_document(
            title=title or "手写笔记",
            subject="手写笔记",
            file_path=image_path or "",
            file_type="note",
            content_text=text,
            knowledge_points=kps or [],
            ai_summary=text[:120],
            uploaded_by=user_id,
            file_size=len(text or ""),
            embedding=embedding,
        )
    except Exception as e:
        error(f"笔记入知识库失败: {e}")
        return None


def create_note(user_id: int, title: str = "", note_text: str = "",
                strokes=None, image_bytes: bytes | None = None, filename: str = "",
                linked_resource_id: int | None = None, linked_resource_title: str = "",
                knowledge_points=None, subject: str = "手写笔记") -> dict:
    """新建手写笔记。strokes 为归一化坐标点阵列表的 JSON 可序列化对象。"""
    kps = [str(k).strip()[:40] for k in (knowledge_points or []) if str(k).strip()][:12]
    image_path = ""
    if image_bytes:
        image_path = save_note_image(image_bytes, user_id, filename)

    text = (note_text or "").strip()
    engine = ""
    confidence = 0.0
    # 没有文本但有图 → 走手写识别
    if not text and image_bytes:
        try:
            from services.handwriting_ocr_service import handwriting_ocr

            ocr = handwriting_ocr.recognize(image_bytes, use_vision_fallback=True)
            if ocr.get("success"):
                text = (ocr.get("text") or "").strip()
                confidence = float(ocr.get("confidence") or 0.0)
                engine = str(ocr.get("engine") or "")
        except Exception as e:
            error(f"笔记 OCR 失败: {e}")

    if not title:
        head = text.splitlines()[0].strip()[:20] if text else ""
        title = f"手写笔记·{head}" if head else f"手写笔记·{datetime.now().strftime('%m-%d %H:%M')}"

    rag_doc_id = _ingest_to_rag(user_id, title, text, kps, image_path)

    strokes_json = json.dumps(strokes if strokes is not None else [], ensure_ascii=False)
    conn = _conn()
    try:
        cur = conn.execute(
            """
            INSERT INTO handwriting_notes
                (user_id, title, note_text, strokes, image_path,
                 linked_resource_id, linked_resource_title, knowledge_points, rag_doc_id)
            VALUES (?,?,?,?,?,?,?,?,?)
            """,
            (
                user_id,
                title[:200],
                text,
                strokes_json,
                image_path,
                linked_resource_id,
                (linked_resource_title or "")[:200],
                json.dumps(kps, ensure_ascii=False),
                rag_doc_id,
            ),
        )
        conn.commit()
        note_id = cur.lastrowid
    finally:
        conn.close()

    info(f"用户 {user_id} 手写笔记 #{note_id}: {title}")
    return {
        "success": True,
        "message": "笔记已保存",
        "data": {
            "id": note_id,
            "title": title,
            "note_text": text,
            "strokes": strokes if strokes is not None else [],
            "image_path": image_path,
            "linked_resource_id": linked_resource_id,
            "linked_resource_title": linked_resource_title or "",
            "knowledge_points": kps,
            "rag_doc_id": rag_doc_id,
            "in_knowledge_base": rag_doc_id is not None,
            "ocr_confidence": confidence,
            "ocr_engine": engine,
            "created_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        },
    }


def list_notes(user_id: int, limit: int = 20, offset: int = 0) -> dict:
    conn = _conn()
    try:
        items = _rows(conn.execute(
            "SELECT * FROM handwriting_notes WHERE user_id=? ORDER BY id DESC LIMIT ? OFFSET ?",
            (user_id, limit, offset),
        ))
        total = conn.execute(
            "SELECT COUNT(*) AS c FROM handwriting_notes WHERE user_id=?", (user_id,)
        ).fetchone()["c"]
    finally:
        conn.close()
    for it in items:
        it["knowledge_points"] = _json_loads(it.get("knowledge_points"), [])
        it["strokes"] = _json_loads(it.get("strokes"), [])
    return {"success": True, "data": {"items": items, "total": total}}


def get_note(note_id: int, user_id: int) -> dict | None:
    conn = _conn()
    try:
        row = _row(conn.execute(
            "SELECT * FROM handwriting_notes WHERE id=? AND user_id=?", (note_id, user_id)
        ))
    finally:
        conn.close()
    if row:
        row["knowledge_points"] = _json_loads(row.get("knowledge_points"), [])
        row["strokes"] = _json_loads(row.get("strokes"), [])
    return row


def update_note(note_id: int, user_id: int, **fields) -> dict:
    row = get_note(note_id, user_id)
    if not row:
        return {"success": False, "message": "笔记不存在或无权限", "error": "not_found"}

    allowed = {}
    if "title" in fields and fields["title"] is not None:
        allowed["title"] = str(fields["title"])[:200]
    if "note_text" in fields and fields["note_text"] is not None:
        allowed["note_text"] = str(fields["note_text"])
    if "strokes" in fields and fields["strokes"] is not None:
        allowed["strokes"] = json.dumps(fields["strokes"], ensure_ascii=False)
    if "linked_resource_id" in fields:
        allowed["linked_resource_id"] = fields["linked_resource_id"]
    if "linked_resource_title" in fields and fields["linked_resource_title"] is not None:
        allowed["linked_resource_title"] = str(fields["linked_resource_title"])[:200]
    if "knowledge_points" in fields and fields["knowledge_points"] is not None:
        allowed["knowledge_points"] = json.dumps(
            [str(k).strip()[:40] for k in fields["knowledge_points"]][:12], ensure_ascii=False
        )
    if not allowed:
        return {"success": False, "message": "没有可更新的字段", "error": "empty_update"}

    sets = ", ".join(f"{k}=?" for k in allowed)
    conn = _conn()
    try:
        conn.execute(
            f"UPDATE handwriting_notes SET {sets} WHERE id=? AND user_id=?",
            (*allowed.values(), note_id, user_id),
        )
        conn.commit()
    finally:
        conn.close()
    return {"success": True, "message": "笔记已更新"}


def delete_note(note_id: int, user_id: int) -> dict:
    row = get_note(note_id, user_id)
    if not row:
        return {"success": False, "message": "笔记不存在或无权限", "error": "not_found"}

    if row.get("rag_doc_id"):
        try:
            from data.rag_knowledge_base import rag_kb

            rag_kb.delete_document(row["rag_doc_id"])
        except Exception as e:
            error(f"删除笔记关联知识库文档失败: {e}")

    if row.get("image_path"):
        try:
            Path(row["image_path"]).unlink(missing_ok=True)
        except Exception:
            pass

    conn = _conn()
    try:
        conn.execute("DELETE FROM handwriting_notes WHERE id=? AND user_id=?", (note_id, user_id))
        conn.commit()
    finally:
        conn.close()
    return {"success": True, "message": "笔记已删除"}
