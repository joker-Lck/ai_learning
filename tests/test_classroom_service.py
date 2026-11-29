# -*- coding: utf-8 -*-
"""沉浸式互动课堂服务层测试

覆盖：
1. 场景 JSON 解析兜底（LLM 坏输出 → 合法脚本，生成接口永不失败）
2. 白板动作序列化（diagram → actions 协议）
3. 会话持久化（mock dbapi，roundtrip 验证）
"""

import json
import sys
import types

import pytest

sys.path.insert(0, r"F:\项目\ai教学辅助系统")

from services.classroom_service import (  # noqa: E402
    ClassroomService,
    classroom_service,
    diagram_to_actions,
    normalize_script,
    sanitize_srcdoc,
    _extract_json_object,
)


# ═══════════════════════════════════════════
# Fake DB（内存表，模拟 dbapi 行为）
# ═══════════════════════════════════════════

class FakeRow(dict):
    """支持 row["col"] 的行对象（与 dbapi.Row 用法一致）"""

    def __getitem__(self, key):
        if isinstance(key, int):
            return list(self.values())[key]
        return dict.__getitem__(self, key)


class FakeCursor:
    def __init__(self, db: "FakeDB"):
        self.db = db
        self._results: list[FakeRow] = []
        self.lastrowid = 0

    def execute(self, sql: str, params=None):
        s = " ".join(sql.split()).lower()
        params = tuple(params or ())
        self._results = []
        if s.startswith("insert into classroom_sessions"):
            sid = len(self.db.sessions) + 1
            self.db.sessions.append(FakeRow(
                id=sid, user_id=params[0], title=params[1], subject=params[2],
                topic=params[3], mode=params[4], scenes=params[5], status=params[6],
                created_at="2026-01-01 00:00:00", updated_at="2026-01-01 00:00:00",
            ))
            self.lastrowid = sid
        elif s.startswith("insert into classroom_interactions"):
            iid = len(self.db.interactions) + 1
            self.db.interactions.append(FakeRow(
                id=iid, session_id=params[0], user_id=params[1], scene_idx=params[2],
                question=params[3], answer=params[4],
                created_at="2026-01-01 00:00:00",
            ))
            self.lastrowid = iid
        elif "from classroom_sessions" in s and "where id" in s:
            self._results = [r for r in self.db.sessions if r["id"] == params[0]]
        elif "from classroom_sessions" in s and "where user_id" in s:
            rows = [r for r in self.db.sessions if r["user_id"] == params[0]]
            rows.sort(key=lambda r: r["id"], reverse=True)
            self._results = rows[: int(params[1]) if len(params) > 1 else 50]
        elif "from classroom_interactions" in s:
            self._results = [r for r in self.db.interactions if r["session_id"] == params[0]]
        elif s.startswith("create table"):
            pass

    def fetchone(self):
        return self._results[0] if self._results else None

    def fetchall(self):
        return list(self._results)

    def close(self):
        pass


class FakeDB:
    def __init__(self):
        self.sessions: list[FakeRow] = []
        self.interactions: list[FakeRow] = []


class FakeConn:
    def __init__(self, db: FakeDB):
        self.db = db
        self.row_factory = None

    def cursor(self):
        return FakeCursor(self.db)

    def commit(self):
        pass

    def close(self):
        pass


@pytest.fixture
def fake_db(monkeypatch):
    """把 ClassroomService._conn 换成内存假库"""
    db = FakeDB()
    monkeypatch.setattr(ClassroomService, "_conn", lambda self: FakeConn(db))
    return db


@pytest.fixture
def fake_llm(monkeypatch):
    """注入假的 spark_client 模块（避免真实 LLM / 依赖加载）"""
    holder = {"responses": []}

    class FakeSpark:
        def standard(self, prompt, max_tokens=1500, system_prompt=None):
            if holder["responses"]:
                r = holder["responses"].pop(0)
                if isinstance(r, Exception):
                    raise r
                return r
            return "这是一段不含 JSON 的普通文本"

        def text_to_speech(self, text, voice="alloy"):
            return b"MP3DATA" * 100

    mod = types.ModuleType("services.spark_client")
    mod.spark_client = FakeSpark()
    monkeypatch.setitem(sys.modules, "services.spark_client", mod)
    return holder


# ═══════════════════════════════════════════
# 1. 场景 JSON 解析兜底
# ═══════════════════════════════════════════

class TestJsonFallback:
    def test_extract_plain_json(self):
        raw = '{"title": "测试", "scenes": []}'
        assert _extract_json_object(raw) == {"title": "测试", "scenes": []}

    def test_extract_markdown_fenced(self):
        raw = '这里是前言\n```json\n{"title": "牛顿定律", "scenes": [{"type": "slide"}]}\n```\n谢谢'
        parsed = _extract_json_object(raw)
        assert parsed is not None
        assert parsed["title"] == "牛顿定律"

    def test_extract_json_with_trailing_noise(self):
        raw = '好的，脚本如下：{"title": "X", "scenes": [{"type": "quiz"}]} 希望喜欢！'
        parsed = _extract_json_object(raw)
        assert parsed is not None
        assert parsed["title"] == "X"

    def test_extract_garbage_returns_none(self):
        assert _extract_json_object("完全没有任何结构") is None
        assert _extract_json_object("") is None
        assert _extract_json_object(None) is None

    def test_normalize_script_fallback_when_raw_empty(self):
        script = normalize_script(None, "光合作用", "生物", "高一", 45, "standard")
        assert script["title"]
        assert len(script["scenes"]) >= 8
        for sc in script["scenes"]:
            assert sc["narration"]
            assert sc["duration_sec"] > 0
            assert sc["type"] in ("slide", "discussion", "quiz", "whiteboard", "interactive", "roundtable")

    def test_normalize_script_fills_short_scene_list(self):
        raw = {"title": "只有两个", "scenes": [{"type": "slide", "title": "a", "bullets": ["x"]}]}
        script = normalize_script(raw, "主题", "数学", "高一", 45, "standard")
        assert 8 <= len(script["scenes"]) <= 14

    def test_normalize_script_caps_at_14(self):
        raw = {"scenes": [{"type": "slide", "title": f"s{i}"} for i in range(20)]}
        script = normalize_script(raw, "主题", "数学", "", 45, "standard")
        assert len(script["scenes"]) <= 14

    def test_normalize_scene_fields(self):
        raw = {
            "scenes": [
                {"type": "quiz", "question": "Q?", "options": ["A. 对", "B. 错"],
                 "answer": "A", "explanation": "E"},
                {"type": "discussion", "teacher_line": "来讨论",
                 "lines": [{"speaker": "小雅", "text": "观点"}]},
            ]
        }
        script = normalize_script(raw, "主题", "物理", "初三", 45, "standard")
        quiz = next(s for s in script["scenes"] if s["type"] == "quiz")
        assert quiz["answer"] == "A"
        assert quiz["options"][0] == {"key": "A", "text": "对"}
        disc = next(s for s in script["scenes"] if s["type"] == "discussion")
        assert disc["lines"][0]["speaker"] == "学霸小雅"
        assert disc["lines"][0]["persona"]

    def test_generate_with_bad_llm_output_returns_valid_session(self, fake_db, fake_llm):
        fake_llm["responses"].append("抱歉我写不出 JSON，只有散文……")
        result = classroom_service.generate({
            "topic": "勾股定理", "subject": "数学", "grade": "初二",
            "duration_minutes": 45, "mode": "standard", "user_id": 7,
        })
        assert result["success"] is True
        data = result["data"]
        assert data["fallback_used"] is True
        assert data["id"] == 1
        assert len(data["scenes"]) >= 8
        assert fake_db.sessions and fake_db.sessions[0]["user_id"] == 7

    def test_generate_with_llm_exception_uses_fallback(self, fake_db, fake_llm):
        fake_llm["responses"].append(RuntimeError("LLM 挂了"))
        result = classroom_service.generate({"topic": "浮力", "user_id": 1})
        assert result["success"] is True
        assert result["data"]["fallback_used"] is True

    def test_generate_parses_valid_llm_json(self, fake_db, fake_llm):
        good = json.dumps({
            "title": "自定义课堂",
            "scenes": [
                {"type": "slide", "title": "导入", "bullets": ["a", "b"],
                 "narration": "开场", "duration_sec": 40},
                {"type": "whiteboard", "caption": "结构图",
                 "diagram": {"kind": "formula", "formulas": ["E = mc^2"]},
                 "narration": "看白板", "duration_sec": 50},
                {"type": "quiz", "question": "q", "options": [{"key": "A", "text": "1"}],
                 "answer": "A", "explanation": "e", "narration": "测", "duration_sec": 30},
                {"type": "discussion", "teacher_line": "d",
                 "lines": [{"speaker": "好奇阿明", "text": "为什么"}],
                 "narration": "n", "duration_sec": 60},
                {"type": "interactive",
                 "widget": {"kind": "pendulum", "params": {"length": 1}, "caption": "调"},
                 "narration": "i", "duration_sec": 70},
                {"type": "roundtable", "topic": "t",
                 "turns": [{"speaker": "老师", "text": "1"}, {"speaker": "学霸小雅", "text": "2"}],
                 "narration": "r", "duration_sec": 80},
                {"type": "slide", "title": "小结", "bullets": ["c"],
                 "narration": "s", "duration_sec": 40},
                {"type": "slide", "title": "作业", "bullets": ["h"],
                 "narration": "h", "duration_sec": 30},
            ],
        }, ensure_ascii=False)
        fake_llm["responses"].append(good)
        result = classroom_service.generate({"topic": "相对论", "user_id": 3})
        assert result["success"] is True
        data = result["data"]
        assert data["fallback_used"] is False
        titles = [s.get("title") for s in data["scenes"] if s["type"] == "slide"]
        assert "自定义课堂" == result["data"]["script"]["title"]
        assert "导入" in titles
        # whiteboard 场景必须带上 actions
        wb = next(s for s in data["scenes"] if s["type"] == "whiteboard")
        assert wb["actions"] and wb["actions"][0]["op"] == "clear"

    def test_generate_rejects_empty_topic(self):
        result = classroom_service.generate({"topic": "  ", "user_id": 1})
        assert result["success"] is False


# ═══════════════════════════════════════════
# 2. 白板动作序列化
# ═══════════════════════════════════════════

class TestDiagramToActions:
    def test_flowchart_actions(self):
        diagram = {
            "kind": "flowchart",
            "nodes": [
                {"id": "a", "label": "前提", "x": 25, "y": 30},
                {"id": "b", "label": "结论", "x": 70, "y": 30},
            ],
            "edges": [{"from": "a", "to": "b", "label": "推出"}],
            "formulas": [],
        }
        actions = diagram_to_actions(diagram)
        assert actions[0]["op"] == "clear"
        ops = [a["op"] for a in actions]
        assert ops.count("rect") == 2
        assert ops.count("text") >= 2
        assert ops.count("arrow") == 1
        # 每笔都有 delay_ms，坐标在 0~100
        for a in actions:
            assert isinstance(a["delay_ms"], int)
            assert 0 <= a["x"] <= 100 and 0 <= a["y"] <= 100

    def test_formula_actions(self):
        diagram = {"kind": "formula", "formulas": ["a^2 + b^2 = c^2", "E = mc^2"]}
        actions = diagram_to_actions(diagram)
        formulas = [a for a in actions if a["op"] == "formula"]
        assert len(formulas) == 2
        assert formulas[0]["text"] == "a^2 + b^2 = c^2"

    def test_sketch_actions(self):
        diagram = {"kind": "sketch",
                   "nodes": [{"id": "p1", "label": "起点", "x": 10, "y": 50},
                             {"id": "p2", "label": "峰", "x": 50, "y": 15},
                             {"id": "p3", "label": "终点", "x": 90, "y": 50}]}
        actions = diagram_to_actions(diagram)
        paths = [a for a in actions if a["op"] == "path"]
        assert len(paths) == 1
        assert paths[0]["points"] == [[10.0, 50.0], [50.0, 15.0], [90.0, 50.0]]

    def test_empty_diagram_returns_clear(self):
        actions = diagram_to_actions(None)
        assert actions[0]["op"] == "clear"
        actions2 = diagram_to_actions({})
        assert actions2[0]["op"] == "clear"

    def test_coords_clamped(self):
        diagram = {"kind": "flowchart",
                   "nodes": [{"id": "a", "label": "x", "x": -50, "y": 500}],
                   "edges": [], "formulas": []}
        actions = diagram_to_actions(diagram)
        for a in actions:
            if a["op"] != "clear":
                assert 0 <= a["x"] <= 100
                assert 0 <= a["y"] <= 100

    def test_arrow_between_unknown_nodes_skipped(self):
        diagram = {"kind": "flowchart",
                   "nodes": [{"id": "a", "label": "A", "x": 20, "y": 20}],
                   "edges": [{"from": "a", "to": "missing", "label": "?"}],
                   "formulas": []}
        actions = diagram_to_actions(diagram)
        assert all(a["op"] != "arrow" for a in actions)


# ═══════════════════════════════════════════
# 3. 会话持久化
# ═══════════════════════════════════════════

class TestSessionPersistence:
    def test_save_and_get_roundtrip(self, fake_db):
        scenes = [
            {"type": "slide", "title": "t", "bullets": ["b"], "narration": "n", "duration_sec": 30},
            {"type": "whiteboard", "caption": "c", "narration": "n2", "duration_sec": 40,
             "diagram": {"kind": "formula", "formulas": ["x^2"]},
             "actions": [{"op": "clear", "x": 0, "y": 0, "delay_ms": 0}]},
        ]
        result = classroom_service.save_session({
            "user_id": 42, "title": "持久化测试", "subject": "数学", "topic": "函数",
            "mode": "standard", "scenes": scenes, "status": "ready",
        })
        assert result["success"] is True
        assert result["data"]["id"] == 1

        got = classroom_service.get_session(1)
        assert got is not None
        assert got["title"] == "持久化测试"
        assert got["user_id"] == 42
        assert len(got["scenes"]) == 2
        assert got["scenes"][1]["actions"][0]["op"] == "clear"
        # LONGTEXT 中为 JSON 字符串
        assert isinstance(fake_db.sessions[0]["scenes"], str)
        assert json.loads(fake_db.sessions[0]["scenes"])[0]["title"] == "t"

    def test_list_sessions_sorted_desc(self, fake_db):
        for i in range(3):
            classroom_service.save_session({
                "user_id": 9, "title": f"课{i}", "subject": "s", "topic": "t",
                "mode": "standard", "scenes": [], "status": "ready",
            })
        classroom_service.save_session({
            "user_id": 8, "title": "别人的课", "subject": "s", "topic": "t",
            "mode": "standard", "scenes": [], "status": "ready",
        })
        result = classroom_service.list_sessions(9)
        assert result["success"] is True
        titles = [s["title"] for s in result["data"]["sessions"]]
        assert titles == ["课2", "课1", "课0"]

    def test_get_session_missing_returns_none(self, fake_db):
        assert classroom_service.get_session(999) is None

    def test_ask_persists_interaction(self, fake_db, fake_llm):
        classroom_service.save_session({
            "user_id": 1, "title": "课", "subject": "数学", "topic": "向量",
            "mode": "standard",
            "scenes": [{"type": "slide", "title": "s", "bullets": [], "narration": "n", "duration_sec": 30}],
            "status": "ready",
        })
        fake_llm["responses"].append("向量既有大小又有方向，运算要注意基底。")
        result = classroom_service.ask(1, 1, "向量是什么？", 0)
        assert result["success"] is True
        assert "向量" in result["data"]["answer"]
        assert fake_db.interactions
        row = fake_db.interactions[0]
        assert row["question"] == "向量是什么？"
        assert row["scene_idx"] == 0

        listed = classroom_service.list_interactions(1)
        assert len(listed) == 1

    def test_ask_llm_failure_uses_template_answer(self, fake_db, fake_llm):
        classroom_service.save_session({
            "user_id": 1, "title": "课", "subject": "数学", "topic": "极限",
            "mode": "standard", "scenes": [], "status": "ready",
        })
        fake_llm["responses"].append(RuntimeError("down"))
        result = classroom_service.ask(1, 1, "极限怎么理解？", None)
        assert result["success"] is True
        assert result["data"]["answer"]
        assert result["data"]["scene_idx"] == -1


# ═══════════════════════════════════════════
# 附加：播放事件序列 & html 消毒
# ═══════════════════════════════════════════

class TestPlayEvents:
    def test_event_sequence(self):
        session = {
            "id": 5, "title": "事件流",
            "scenes": [
                {"type": "slide", "title": "s", "bullets": ["b"], "narration": "讲", "duration_sec": 30},
                {"type": "quiz", "question": "q", "options": [{"key": "A", "text": "1"}],
                 "answer": "A", "explanation": "e", "narration": "测", "duration_sec": 30},
            ],
        }
        events = list(classroom_service.iter_play_events(session, from_idx=0))
        names = [e for e, _ in events]
        assert names[0] == "scene_start"
        assert names[-1] == "session_end"
        assert "quiz" in names and "narration" in names and "scene_end" in names
        # from_idx 跳过
        events2 = list(classroom_service.iter_play_events(session, from_idx=1))
        assert events2[0][1]["scene_idx"] == 1


class TestSanitize:
    def test_strips_external_and_handlers(self):
        src = '<img src="https://evil.com/a.png" onerror="alert(1)"><a href="//evil.com">x</a>'
        out = sanitize_srcdoc(src)
        assert "https://evil.com" not in out
        assert "onerror" not in out
        assert "evil.com" not in out

    def test_keeps_inline_script(self):
        src = "<script>document.getElementById('a').addEventListener('click',function(){})</script>"
        out = sanitize_srcdoc(src)
        assert "addEventListener" in out
