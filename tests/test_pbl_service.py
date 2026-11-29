"""
PBL 项目式学习服务 — 单元测试
覆盖：里程碑结构校验、进度计算、结项报告生成兜底（mock LLM / dbapi）
"""

import pytest

from services import pbl_service as pbl_mod
from services.pbl_service import (
    PBLService,
    _compute_progress,
    _default_review,
    _derive_status,
    _extract_json,
    _normalize_plan,
    _normalize_review,
)


# ==================== 测试替身 ====================


class FakeCursor:
    def __init__(self, rows=None, lastrowid=1):
        self._rows = list(rows or [])
        self.lastrowid = lastrowid

    def fetchone(self):
        return self._rows[0] if self._rows else None

    def fetchall(self):
        return list(self._rows)


class FakeConn:
    """dbapi 连接替身：记录 SQL，返回预置行。"""

    def __init__(self, rows=None):
        self.rows = list(rows or [])
        self.executed = []
        self.committed = False
        self.closed = False

    def execute(self, sql, params=()):
        self.executed.append((sql, params))
        return FakeCursor(self.rows, lastrowid=1)

    def commit(self):
        self.committed = True

    def rollback(self):
        pass

    def close(self):
        self.closed = True


class FakeLLM:
    """spark_client 替身。"""

    def __init__(self, text="这不是 JSON"):
        self.text = text
        self.calls = []

    def advanced(self, prompt, max_tokens=2000, system_prompt=None):
        self.calls.append(("advanced", prompt))
        return self.text

    def standard(self, prompt, max_tokens=2000, system_prompt=None):
        self.calls.append(("standard", prompt))
        return self.text

    def chat_stream(self, prompt, max_tokens=2000, system_prompt=None):
        self.calls.append(("chat_stream", prompt))
        for ch in ["你好", "，我们", "一步步来。"]:
            yield ch


def make_service(rows=None) -> PBLService:
    svc = PBLService()
    svc._tables_ready = True
    fake = FakeConn(rows)
    svc._conn = lambda: fake  # type: ignore[method-assign]
    svc._fake_conn = fake  # type: ignore[attr-defined]
    return svc


# ==================== JSON 提取 ====================


class TestExtractJson:

    def test_parse_direct(self):
        assert _extract_json('{"a": 1}') == {"a": 1}

    def test_parse_fenced(self):
        assert _extract_json('```json\n{"a": 1}\n```') == {"a": 1}

    def test_regex_cut_fallback(self):
        raw = '前面有说明文字 {"title": "项目", "x": 2} 后面还有尾巴'
        data = _extract_json(raw)
        assert data == {"title": "项目", "x": 2}

    def test_garbage_returns_none(self):
        assert _extract_json("完全不是 JSON 的内容") is None
        assert _extract_json("") is None
        assert _extract_json(None) is None


# ==================== 里程碑结构校验 ====================


class TestNormalizePlan:

    def test_valid_llm_plan_is_normalized(self):
        raw = {
            "title": "校园节水方案",
            "summary": "调研并设计节水宣传方案",
            "goal": "掌握调研与设计方法",
            "skills_target": ["调研", "设计"],
            "milestones": [
                {
                    "idx": 9,  # 应被重编号为 1
                    "title": "启动调研",
                    "objective": "了解现状",
                    "tasks": ["任务A", "任务B", "任务C"],
                    "deliverable": "调研报告",
                    "check_criteria": ["标准1", "标准2"],
                    "estimated_days": 3,
                }
            ] * 4,
            "resources_hint": ["教材", "官网"],
        }
        plan = _normalize_plan(
            raw, topic="节水", subject="科学", goal="总目标",
            weeks=3, difficulty="intermediate",
        )
        assert plan["title"] == "校园节水方案"
        assert plan["summary"] == "调研并设计节水宣传方案"
        assert len(plan["milestones"]) >= 4
        assert len(plan["milestones"]) <= 6
        for i, m in enumerate(plan["milestones"], start=1):
            assert m["idx"] == i
            assert m["title"]
            assert m["objective"]
            assert 3 <= len(m["tasks"]) <= 5
            assert m["deliverable"]
            assert len(m["check_criteria"]) >= 2
            assert isinstance(m["estimated_days"], int) and m["estimated_days"] >= 1
            assert m["status"] == "pending"
            assert m["notes"] == ""
            assert m["deliverable_text"] == ""

    def test_milestones_capped_at_6(self):
        raw = {
            "title": "T",
            "milestones": [
                {"title": f"M{i}", "objective": f"O{i}", "tasks": ["a", "b", "c"],
                 "deliverable": "D", "check_criteria": ["c1", "c2"], "estimated_days": 2}
                for i in range(10)
            ],
        }
        plan = _normalize_plan(raw, topic="t", subject="s", goal="g", weeks=2, difficulty="beginner")
        assert len(plan["milestones"]) <= 6

    def test_garbage_plan_falls_back_to_default_template(self):
        """LLM 坏 JSON → 内置默认里程碑模板，结构永远合法。"""
        plan = _normalize_plan(
            None, topic="机器人小车", subject="信息技术", goal="学会搭建",
            weeks=2, difficulty="beginner",
        )
        assert 4 <= len(plan["milestones"]) <= 6
        assert plan["title"]
        assert plan["summary"]
        assert plan["goal"]
        assert len(plan["skills_target"]) >= 1
        assert len(plan["resources_hint"]) >= 1
        for m in plan["milestones"]:
            assert m["idx"] >= 1
            assert m["title"]
            assert m["objective"]
            assert len(m["tasks"]) >= 3
            assert m["deliverable"]
            assert len(m["check_criteria"]) >= 2
            assert m["estimated_days"] >= 1

    def test_milestone_tasks_padded_and_trimmed(self):
        raw = {
            "title": "T",
            "milestones": [
                {
                    "title": "M1", "objective": "O1",
                    "tasks": ["只有一条"],  # 少于 3 条 → 补齐
                    "deliverable": "D", "check_criteria": ["c1"],
                    "estimated_days": 2,
                }
            ] * 4,
        }
        plan = _normalize_plan(raw, topic="t", subject="s", goal="g", weeks=2, difficulty="beginner")
        first = plan["milestones"][0]
        assert len(first["tasks"]) >= 3
        assert len(first["check_criteria"]) >= 2

    def test_weeks_scale_default_milestone_count(self):
        p_short = _normalize_plan(None, topic="t", subject="s", goal="g", weeks=1, difficulty="beginner")
        p_long = _normalize_plan(None, topic="t", subject="s", goal="g", weeks=6, difficulty="advanced")
        assert len(p_short["milestones"]) == 4
        assert len(p_long["milestones"]) == 6


# ==================== 进度计算 ====================


class TestProgress:

    def test_empty_milestones_zero(self):
        assert _compute_progress([]) == 0

    def test_none_done_zero(self):
        ms = [{"idx": i, "status": "pending"} for i in range(4)]
        assert _compute_progress(ms) == 0

    def test_half_done(self):
        ms = [{"idx": 1, "status": "done"}, {"idx": 2, "status": "done"},
              {"idx": 3, "status": "pending"}, {"idx": 4, "status": "in_progress"}]
        assert _compute_progress(ms) == 50

    def test_all_done_hundred(self):
        ms = [{"idx": i, "status": "done"} for i in range(5)]
        assert _compute_progress(ms) == 100

    def test_rounding(self):
        ms = [{"idx": 1, "status": "done"}] + [{"idx": i, "status": "pending"} for i in range(2, 4)]
        # 1/3 ≈ 33.33 → 33
        assert _compute_progress(ms) == 33

    def test_derive_status(self):
        assert _derive_status([]) == "planning"
        assert _derive_status([{"status": "pending"}, {"status": "pending"}]) == "planning"
        assert _derive_status([{"status": "done"}, {"status": "pending"}]) == "active"
        assert _derive_status([{"status": "in_progress"}, {"status": "pending"}]) == "active"
        assert _derive_status([{"status": "done"}, {"status": "done"}]) == "done"


# ==================== 里程碑更新（进度联动） ====================


class TestUpdateMilestone:

    def _row(self):
        plan = _normalize_plan(None, topic="节水", subject="科学", goal="g", weeks=2, difficulty="beginner")
        return {
            "id": 1,
            "user_id": 7,
            "title": plan["title"],
            "subject": "科学",
            "goal": plan["goal"],
            "summary": plan["summary"],
            "plan": plan,  # dict 直接可读
            "status": "planning",
            "progress": 0,
            "review": None,
            "created_at": "2026-01-01 00:00:00",
            "updated_at": "2026-01-01 00:00:00",
        }

    def test_update_recalculates_progress_and_status(self):
        svc = make_service()
        row = self._row()
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]

        res = svc.update_milestone(1, 7, 1, {"status": "done", "notes": "已完成调研"})
        assert res["success"] is True
        assert res["data"]["progress"] == 25  # 1/4 个默认里程碑
        assert res["data"]["status"] == "active"
        assert res["data"]["milestone"]["status"] == "done"
        assert res["data"]["milestone"]["notes"] == "已完成调研"

    def test_all_done_marks_project_done(self):
        svc = make_service()
        row = self._row()
        for m in row["plan"]["milestones"]:
            m["status"] = "done"
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]

        res = svc.update_milestone(1, 7, 2, {"status": "done"})
        assert res["success"] is True
        assert res["data"]["progress"] == 100
        assert res["data"]["status"] == "done"

    def test_invalid_status_rejected(self):
        svc = make_service()
        row = self._row()
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]
        res = svc.update_milestone(1, 7, 1, {"status": "finished_x"})
        assert res["success"] is False


# ==================== 结项报告生成兜底 ====================


class TestReviewFallback:

    def _plan(self):
        plan = _normalize_plan(
            None, topic="节水", subject="科学", goal="掌握调研",
            weeks=2, difficulty="intermediate",
        )
        plan["milestones"][0]["status"] = "done"
        plan["milestones"][1]["status"] = "in_progress"
        return plan

    def test_default_review_structure(self):
        plan = self._plan()
        review = _default_review(plan)
        assert 0 <= review["overall_score"] <= 100
        assert len(review["per_milestone"]) == len(plan["milestones"])
        for pm in review["per_milestone"]:
            assert 0 <= pm["score"] <= 100
            assert isinstance(pm["strengths"], list)
            assert isinstance(pm["gaps"], list)
        assert isinstance(review["skills_gained"], list)
        assert isinstance(review["suggestions"], list) and review["suggestions"]
        assert isinstance(review["next_steps"], list) and review["next_steps"]

    def test_normalize_review_rejects_missing_score(self):
        plan = self._plan()
        assert _normalize_review({"per_milestone": [{"idx": 1, "score": 50}]}, plan) is None
        assert _normalize_review(None, plan) is None

    def test_normalize_review_clamps_scores(self):
        plan = self._plan()
        review = _normalize_review({
            "overall_score": 150,
            "per_milestone": [{"idx": 1, "score": -20, "strengths": ["好"], "gaps": []}],
            "skills_gained": ["技能A"],
            "suggestions": ["建议A"],
            "next_steps": ["下一步A"],
        }, plan)
        assert review is not None
        assert review["overall_score"] == 100
        assert review["per_milestone"][0]["score"] == 0

    def test_generate_review_falls_back_on_bad_llm_json(self, monkeypatch):
        """LLM 返回坏 JSON → 内置兜底报告，接口仍返回合法结构。"""
        plan = self._plan()
        row = {
            "id": 1, "user_id": 7, "title": plan["title"], "subject": "科学",
            "goal": plan["goal"], "summary": plan["summary"],
            "plan": plan, "status": "active", "progress": 25, "review": None,
            "created_at": "2026-01-01", "updated_at": "2026-01-01",
        }
        svc = make_service()
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]
        svc.get_messages = lambda pid, uid=None, ms=None: {"success": True, "data": []}  # type: ignore[method-assign]
        monkeypatch.setattr(pbl_mod, "_get_llm", lambda: FakeLLM("坏掉的输出，不含 JSON"))

        res = svc.generate_review(1, 7)
        assert res["success"] is True
        assert "兜底" in res["message"] or "默认" in res["message"]
        review = res["data"]
        assert 0 <= review["overall_score"] <= 100
        assert len(review["per_milestone"]) == len(plan["milestones"])
        assert review["suggestions"]
        assert review["next_steps"]

    def test_generate_review_uses_llm_json_when_valid(self, monkeypatch):
        plan = self._plan()
        row = {
            "id": 1, "user_id": 7, "title": plan["title"], "subject": "科学",
            "goal": plan["goal"], "summary": plan["summary"],
            "plan": plan, "status": "active", "progress": 25, "review": None,
            "created_at": "2026-01-01", "updated_at": "2026-01-01",
        }
        svc = make_service()
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]
        svc.get_messages = lambda pid, uid=None, ms=None: {"success": True, "data": []}  # type: ignore[method-assign]
        good = (
            '{"overall_score": 88, "per_milestone": [{"idx": 1, "score": 90, '
            '"strengths": ["扎实"], "gaps": ["再快一点"]}], '
            '"skills_gained": ["调研"], "suggestions": ["多练"], "next_steps": ["继续"]}'
        )
        monkeypatch.setattr(pbl_mod, "_get_llm", lambda: FakeLLM(good))

        res = svc.generate_review(1, 7)
        assert res["success"] is True
        assert res["data"]["overall_score"] == 88
        assert res["data"]["per_milestone"][0]["idx"] == 1


# ==================== 创建项目兜底 ====================


class TestCreateProject:

    def test_create_with_bad_llm_json_still_yields_valid_plan(self, monkeypatch):
        svc = make_service()
        monkeypatch.setattr(pbl_mod, "_get_llm", lambda: FakeLLM("垃圾输出"))
        res = svc.create_project(7, {"topic": "校园节水", "subject": "科学", "weeks": 2})
        assert res["success"] is True
        plan = res["data"]["plan"]
        assert 4 <= len(plan["milestones"]) <= 6
        assert res["data"]["progress"] == 0
        assert res["data"]["status"] == "planning"
        # 入库 SQL 已执行
        assert svc._fake_conn.committed  # type: ignore[attr-defined]

    def test_create_rejects_empty_topic(self):
        svc = make_service()
        res = svc.create_project(7, {"topic": "   "})
        assert res["success"] is False

    def test_create_parses_llm_plan(self, monkeypatch):
        svc = make_service()
        good = (
            '{"title": "节水方案", "summary": "s", "goal": "g", '
            '"skills_target": ["调研"], "milestones": ['
            '{"idx": 1, "title": "M1", "objective": "O1", "tasks": ["a","b","c"], '
            '"deliverable": "D", "check_criteria": ["c1","c2"], "estimated_days": 2},'
            '{"idx": 2, "title": "M2", "objective": "O2", "tasks": ["a","b","c"], '
            '"deliverable": "D", "check_criteria": ["c1","c2"], "estimated_days": 2},'
            '{"idx": 3, "title": "M3", "objective": "O3", "tasks": ["a","b","c"], '
            '"deliverable": "D", "check_criteria": ["c1","c2"], "estimated_days": 2},'
            '{"idx": 4, "title": "M4", "objective": "O4", "tasks": ["a","b","c"], '
            '"deliverable": "D", "check_criteria": ["c1","c2"], "estimated_days": 2}],'
            '"resources_hint": ["r1", "r2"]}'
        )
        monkeypatch.setattr(pbl_mod, "_get_llm", lambda: FakeLLM(good))
        res = svc.create_project(7, {"topic": "节水", "weeks": 2})
        assert res["success"] is True
        assert res["data"]["plan"]["title"] == "节水方案"
        assert len(res["data"]["plan"]["milestones"]) == 4


# ==================== 导师对话（流式 + 落库） ====================


class TestMentorChat:

    def test_stream_yields_chunks_and_persists(self, monkeypatch):
        plan = _normalize_plan(None, topic="t", subject="s", goal="g", weeks=2, difficulty="beginner")
        row = {
            "id": 1, "user_id": 7, "title": plan["title"], "subject": "s",
            "goal": plan["goal"], "summary": plan["summary"],
            "plan": plan, "status": "active", "progress": 0, "review": None,
            "created_at": "2026-01-01", "updated_at": "2026-01-01",
        }
        svc = make_service()
        svc._get_project_row = lambda pid, uid: dict(row)  # type: ignore[method-assign]
        saved = []
        svc.add_message = lambda pid, ms_idx, role, content: saved.append((role, content)) or {}  # type: ignore[method-assign]
        svc.get_messages = lambda pid, uid=None, ms=None: {"success": True, "data": []}  # type: ignore[method-assign]
        monkeypatch.setattr(pbl_mod, "_get_llm", lambda: FakeLLM())

        text = "".join(svc.mentor_chat_stream(1, 7, 1, "我该先做什么？"))
        assert text == "你好，我们一步步来。"
        assert ("user", "我该先做什么？") in saved
        assert ("assistant", "你好，我们一步步来。") in saved

    def test_empty_message_guard(self):
        svc = make_service()
        out = "".join(svc.mentor_chat_stream(1, 7, 1, "   "))
        assert "请先输入" in out
