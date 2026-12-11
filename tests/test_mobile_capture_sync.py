"""
随身采集 / 手写笔记 / 多设备接续 — 单元测试
覆盖：新表建表、采集结构化与入库、笔记 CRUD、学习状态同步、待复习清单增删
"""

import json

import pytest


# ==================== 建表 ====================

class TestNewTables:

    def test_capture_and_notes_tables_exist(self):
        from data import dbapi as dbapi
        from data.config import get_rag_db_path
        from services import capture_service, note_service

        capture_service.ensure_tables()
        note_service.ensure_tables()
        conn = dbapi.connect(get_rag_db_path())
        db_name = get_rag_db_path()
        expected = ["capture_items", "handwriting_notes"]
        rows = conn.execute(
            "SELECT TABLE_NAME FROM information_schema.TABLES "
            "WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?)",
            [db_name] + expected,
        ).fetchall()
        conn.close()
        found = {r[0] for r in rows}
        assert set(expected) <= found, f"缺少表: {set(expected) - found}"

    def test_learning_state_table_exists(self):
        from data import dbapi as dbapi
        from data.config import get_profile_db_path
        from services.sync_service import ensure_tables

        ensure_tables()
        conn = dbapi.connect(get_profile_db_path())
        rows = conn.execute(
            "SELECT TABLE_NAME FROM information_schema.TABLES "
            "WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?",
            [get_profile_db_path(), "learning_state"],
        ).fetchall()
        conn.close()
        assert rows, "learning_state 表不存在"


# ==================== 采集服务 ====================

class TestCaptureHelpers:

    def test_extract_json_plain(self):
        from services.capture_service import _extract_json
        obj = _extract_json('{"title": "板书", "kind": "board"}')
        assert obj == {"title": "板书", "kind": "board"}

    def test_extract_json_fenced(self):
        from services.capture_service import _extract_json
        obj = _extract_json('好的，结果如下：\n```json\n{"title": "t1"}\n```\n以上')
        assert obj == {"title": "t1"}

    def test_extract_json_invalid(self):
        from services.capture_service import _extract_json
        assert _extract_json("完全不是 JSON") is None
        assert _extract_json("") is None

    def test_heuristic_title(self):
        from services.capture_service import _heuristic_title
        t = _heuristic_title("极限的定义\n……", "board")
        assert t.startswith("板书") and "极限" in t

    def test_ingest_kind_fallback(self, monkeypatch):
        """识别失败也应落库（回退 OCR 文本），kind 越界应回退 board"""
        from services import capture_service

        monkeypatch.setattr(
            capture_service, "recognize_and_structure",
            lambda image_bytes, kind="board": {
                "title": "测试板书", "summary": "摘要", "knowledge_points": ["导数"],
                "kind": "board", "content_text": "dy/dx", "confidence": 0.9, "engine": "test",
            },
        )
        monkeypatch.setattr(capture_service, "_ingest_to_rag", lambda *a, **k: None)

        user_id = 990001
        res = capture_service.ingest(
            user_id, image_bytes=b"\x89PNG\r\nfake", filename="t.png",
            kind="不存在的类型", title="", subject="数学",
        )
        assert res["success"] is True
        assert res["data"]["kind"] == "board"
        assert res["data"]["title"] == "测试板书"
        assert res["data"]["in_knowledge_base"] is False

        # 清理
        capture_service.delete_capture(res["data"]["id"], user_id)

    def test_list_and_delete(self, monkeypatch):
        from services import capture_service

        monkeypatch.setattr(
            capture_service, "recognize_and_structure",
            lambda image_bytes, kind="board": {
                "title": "待删", "summary": "", "knowledge_points": [],
                "kind": "board", "content_text": "x", "confidence": 0.5, "engine": "test",
            },
        )
        monkeypatch.setattr(capture_service, "_ingest_to_rag", lambda *a, **k: None)
        user_id = 990002
        res = capture_service.ingest(user_id, b"fakeimg", "a.jpg", kind="notes")
        cid = res["data"]["id"]

        lst = capture_service.list_captures(user_id)
        assert any(it["id"] == cid for it in lst["data"]["items"])

        d = capture_service.delete_capture(cid, user_id)
        assert d["success"] is True
        assert capture_service.get_capture(cid, user_id) is None


# ==================== 手写笔记 ====================

class TestNoteService:

    def test_create_list_delete_note(self):
        from services import note_service

        user_id = 990003
        strokes = [{"points": [[10, 10], [20, 20], [30, 15]], "color": "#ffb020", "size": 0.8}]
        res = note_service.create_note(
            user_id,
            title="手写笔记·测试",
            note_text="牛顿-莱布尼茨公式",
            strokes=strokes,
            knowledge_points=["微积分"],
            linked_resource_id=42,
            linked_resource_title="讲解：微积分基本定理",
        )
        assert res["success"] is True
        nid = res["data"]["id"]
        assert res["data"]["strokes"] == strokes
        assert res["data"]["linked_resource_id"] == 42

        got = note_service.get_note(nid, user_id)
        assert got["note_text"] == "牛顿-莱布尼茨公式"
        assert got["knowledge_points"] == ["微积分"]
        assert len(got["strokes"]) == 1

        upd = note_service.update_note(nid, user_id, title="改标题", strokes=strokes[:0])
        assert upd["success"] is True
        got2 = note_service.get_note(nid, user_id)
        assert got2["title"] == "改标题"

        lst = note_service.list_notes(user_id)
        assert any(it["id"] == nid for it in lst["data"]["items"])

        d = note_service.delete_note(nid, user_id)
        assert d["success"] is True
        assert note_service.get_note(nid, user_id) is None

    def test_note_owner_isolation(self):
        from services import note_service

        user_id = 990004
        res = note_service.create_note(user_id, title="别人的笔记", note_text="t", strokes=[])
        nid = res["data"]["id"]
        # 另一个用户拿不到
        assert note_service.get_note(nid, 999999) is None
        assert note_service.delete_note(nid, 999999)["success"] is False
        note_service.delete_note(nid, user_id)


# ==================== 多设备接续 ====================

class TestSyncService:

    def test_position_roundtrip(self):
        from services.sync_service import sync_service

        user_id = 990005
        r = sync_service.update_position(
            user_id, route="/capture", title="随身采集",
            position={"step": 2}, device_id="phone-1",
        )
        assert r["success"] is True

        s = sync_service.get_state(user_id)["data"]
        assert s["last_route"] == "/capture"
        assert s["last_title"] == "随身采集"
        assert s["last_position"] == {"step": 2}
        assert s["device_id"] == "phone-1"

        # 覆盖更新（换设备）
        sync_service.update_position(user_id, route="/notes", title="手写笔记", device_id="web-2")
        s2 = sync_service.get_state(user_id)["data"]
        assert s2["last_route"] == "/notes"
        assert s2["device_id"] == "web-2"

    def test_review_list_add_remove(self):
        from services.sync_service import sync_service

        user_id = 990006
        r = sync_service.add_review_item(
            user_id, {"source": "capture", "ref_id": 7, "title": "板书·极限", "kind": "board"}
        )
        assert r["success"] is True

        s = sync_service.get_state(user_id)["data"]
        assert any(i.get("ref_id") == 7 for i in s["review_list"])

        # 同一条再加 → 去重
        sync_service.add_review_item(
            user_id, {"source": "capture", "ref_id": 7, "title": "板书·极限"}
        )
        s2 = sync_service.get_state(user_id)["data"]
        dup = [i for i in s2["review_list"] if i.get("ref_id") == 7]
        assert len(dup) == 1

        rm = sync_service.remove_review_item(user_id, "capture:7")
        assert rm["success"] is True
        s3 = sync_service.get_state(user_id)["data"]
        assert not any(i.get("ref_id") == 7 for i in s3["review_list"])

    def test_review_item_validation(self):
        from services.sync_service import sync_service
        r = sync_service.add_review_item(990007, {"title": ""})
        assert r["success"] is False


# ==================== API 路由（不带鉴权直调服务层的补充） ====================

class TestApiRouteRegistration:

    def test_routers_registered(self):
        from backend.main import app

        paths = {getattr(r, "path", "") for r in app.routes}
        assert "/api/capture/ingest" in paths
        assert "/api/capture/list" in paths
        assert "/api/notes" in paths
        assert "/api/notes/list" in paths
        assert "/api/sync/state" in paths
        assert "/api/sync/review" in paths
