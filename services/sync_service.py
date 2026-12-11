"""
多设备学习状态同步服务 — 「换台设备接着学」

- 最后学习位置（路由 + 标题 + 任意位置 JSON）
- 待复习清单（随身采集 / 手写笔记 / 手动添加均可挂入）
- 设备标识，便于排查多端写入
"""

from __future__ import annotations

import json
from datetime import datetime

from core.logger import error, info
from data import dbapi as dbapi
from data.config import get_profile_db_path

MAX_REVIEW_ITEMS = 50


def ensure_tables() -> None:
    conn = dbapi.connect(get_profile_db_path(), timeout=10)
    try:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS learning_state (
                user_id BIGINT PRIMARY KEY,
                last_route VARCHAR(512),
                last_title VARCHAR(512),
                last_position TEXT,
                review_list TEXT,
                device_id VARCHAR(128),
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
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
            error(f"learning_state 建表失败: {e}")
        _ensured = True


def _conn():
    _ensure()
    c = dbapi.connect(get_profile_db_path(), timeout=10)
    c.row_factory = dbapi.Row
    return c


def _row(cur):
    r = cur.fetchone()
    return dict(r) if r else None


def _json_loads(text, default):
    if not text:
        return default
    try:
        return json.loads(text)
    except Exception:
        return default


def _review_id(item: dict) -> str:
    src = str(item.get("source") or "manual")
    ref = item.get("ref_id")
    return f"{src}:{ref}" if ref is not None else f"{src}:{item.get('title','')}"


class SyncService:
    """学习状态读写（跨设备接续）"""

    def get_state(self, user_id: int) -> dict:
        conn = _conn()
        try:
            row = _row(conn.execute(
                "SELECT * FROM learning_state WHERE user_id=?", (user_id,)
            ))
        finally:
            conn.close()

        review = _json_loads((row or {}).get("review_list"), [])
        state = {
            "last_route": (row or {}).get("last_route") or "",
            "last_title": (row or {}).get("last_title") or "",
            "last_position": _json_loads((row or {}).get("last_position"), {}),
            "review_list": review if isinstance(review, list) else [],
            "device_id": (row or {}).get("device_id") or "",
            "updated_at": (row or {}).get("updated_at") or "",
            "has_state": row is not None,
        }
        # 附加到期错题复习提醒（复用 SM-2 error_notes，不复制数据）
        try:
            from services.student_data_service import student_data_service

            res = student_data_service.get_due_notes(user_id) or {}
            due = res.get("data") or []
            state["due_error_notes"] = [
                {"id": n.get("id"), "title": n.get("title") or n.get("content", "")[:30],
                 "next_review": n.get("next_review")}
                for n in due[:10]
            ]
        except Exception:
            state["due_error_notes"] = []
        return {"success": True, "data": state}

    def update_position(self, user_id: int, route: str, title: str = "",
                        position: dict | None = None, device_id: str = "") -> dict:
        position = position or {}
        conn = _conn()
        try:
            existing = _row(conn.execute(
                "SELECT user_id FROM learning_state WHERE user_id=?", (user_id,)
            ))
            if existing:
                conn.execute(
                    """
                    UPDATE learning_state
                       SET last_route=?, last_title=?, last_position=?, device_id=?
                     WHERE user_id=?
                    """,
                    (route[:500], title[:200], json.dumps(position, ensure_ascii=False),
                     device_id[:120], user_id),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO learning_state
                        (user_id, last_route, last_title, last_position, review_list, device_id)
                    VALUES (?,?,?,?,?,?)
                    """,
                    (user_id, route[:500], title[:200],
                     json.dumps(position, ensure_ascii=False),
                     json.dumps([], ensure_ascii=False), device_id[:120]),
                )
            conn.commit()
        finally:
            conn.close()
        return {"success": True, "message": "位置已同步", "data": {"route": route, "title": title}}

    def add_review_item(self, user_id: int, item: dict) -> dict:
        if not isinstance(item, dict) or not (item.get("title") or item.get("ref_id") is not None):
            return {"success": False, "message": "待复习条目缺少标题", "error": "invalid_item"}
        conn = _conn()
        try:
            row = _row(conn.execute(
                "SELECT review_list FROM learning_state WHERE user_id=?", (user_id,)
            ))
            review = _json_loads((row or {}).get("review_list"), [])
            if not isinstance(review, list):
                review = []
            new_item = {
                "source": str(item.get("source") or "manual")[:20],
                "ref_id": item.get("ref_id"),
                "title": str(item.get("title") or "")[:120],
                "kind": str(item.get("kind") or "")[:32],
                "added_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            }
            rid = _review_id(new_item)
            review = [r for r in review if _review_id(r) != rid]
            review.insert(0, new_item)
            review = review[:MAX_REVIEW_ITEMS]

            if row:
                conn.execute(
                    "UPDATE learning_state SET review_list=? WHERE user_id=?",
                    (json.dumps(review, ensure_ascii=False), user_id),
                )
            else:
                conn.execute(
                    """
                    INSERT INTO learning_state (user_id, review_list) VALUES (?,?)
                    """,
                    (user_id, json.dumps(review, ensure_ascii=False)),
                )
            conn.commit()
        finally:
            conn.close()
        info(f"用户 {user_id} 待复习 +1: {new_item.get('title')}")
        return {"success": True, "message": "已加入待复习", "data": {"item": new_item, "count": len(review)}}

    def remove_review_item(self, user_id: int, review_id: str) -> dict:
        conn = _conn()
        try:
            row = _row(conn.execute(
                "SELECT review_list FROM learning_state WHERE user_id=?", (user_id,)
            ))
            review = _json_loads((row or {}).get("review_list"), [])
            if not isinstance(review, list):
                review = []
            before = len(review)
            review = [r for r in review if _review_id(r) != review_id]
            conn.execute(
                "UPDATE learning_state SET review_list=? WHERE user_id=?",
                (json.dumps(review, ensure_ascii=False), user_id),
            )
            conn.commit()
        finally:
            conn.close()
        return {"success": True, "message": "已移出待复习",
                "data": {"count": len(review), "removed": before - len(review)}}


sync_service = SyncService()
