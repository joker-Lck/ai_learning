"""
PBL 项目式学习服务层 — 项目计划生成 / 里程碑推进 / AI 导师对话 / 结项评审
对标 OpenMAIC Project-Based Learning：围绕真实项目按里程碑推进，配 AI 导师。
"""

import json
import re
from datetime import datetime

from core.json_utils import safe_parse_json
from core.logger import error, info, warning

DB_NAME = "ai_tutor"

VALID_DIFFICULTY = ("beginner", "intermediate", "advanced")
DIFFICULTY_LABELS = {
    "beginner": "入门",
    "intermediate": "进阶",
    "advanced": "挑战",
}
MILESTONE_STATUSES = ("pending", "in_progress", "done")
PROJECT_STATUSES = ("planning", "active", "done")

MIN_MILESTONES = 4
MAX_MILESTONES = 6

# ── 建表语句（MySQL，JSON 存 LONGTEXT；服务首次使用时执行）──────────
_DDL_PROJECTS = """
CREATE TABLE IF NOT EXISTS pbl_projects (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL DEFAULT '',
    subject VARCHAR(64) NOT NULL DEFAULT '',
    goal TEXT,
    summary TEXT,
    plan LONGTEXT,
    status ENUM('planning','active','done') NOT NULL DEFAULT 'planning',
    progress INT NOT NULL DEFAULT 0,
    review LONGTEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
)
"""

_DDL_MESSAGES = """
CREATE TABLE IF NOT EXISTS pbl_messages (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    milestone_idx INT NOT NULL DEFAULT -1,
    role VARCHAR(20) NOT NULL DEFAULT 'user',
    content LONGTEXT,
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
)
"""

# ── JSON 提取（safe_parse_json + 正则截 {...} 兜底）──────────────────


def _extract_json(text: str):
    """从 LLM 输出提取 JSON 对象；解析失败返回 None。"""
    if not text or not isinstance(text, str):
        return None
    data = safe_parse_json(text)
    if isinstance(data, dict):
        return data
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        data = safe_parse_json(m.group(0))
        if isinstance(data, dict):
            return data
    return None


def _as_str_list(value, *, min_len: int = 0, max_len: int = 20, pad: list[str] | None = None) -> list[str]:
    """归一化字符串列表：过滤空项、截断超长、必要时用 pad 补齐。"""
    items: list[str] = []
    if isinstance(value, str):
        value = [value]
    if isinstance(value, (list, tuple)):
        for v in value:
            s = str(v).strip() if v is not None else ""
            if s:
                items.append(s)
    items = items[:max_len]
    if len(items) < min_len and pad:
        for p in pad:
            if p not in items:
                items.append(p)
            if len(items) >= min_len:
                break
    return items


# ── 内置默认里程碑模板（LLM 坏 JSON 兜底）───────────────────────────


def _default_milestone_templates() -> list[dict]:
    """6 个标准 PBL 阶段模板，按需取 4~6 个。"""
    return [
        {
            "title": "项目启动与调研",
            "objective": "明确项目主题与目标，完成背景调研，弄清要解决的真实问题。",
            "tasks": [
                "用自己的话写下项目要解决的问题和预期成果",
                "搜集并阅读 3~5 份相关资料，记录关键结论",
                "列出你已经掌握的技能和需要补足的技能",
                "制定项目推进时间表，确定每个阶段的截止时间",
            ],
            "deliverable": "项目调研笔记（含问题定义、资料摘录、时间计划）",
            "check_criteria": [
                "问题定义清晰，能说明项目的价值",
                "资料来源可靠，笔记中有自己的思考",
                "时间计划覆盖全部里程碑",
            ],
            "estimated_days": 3,
        },
        {
            "title": "方案设计与规划",
            "objective": "提出解决方案，比较备选方案，确定实施路径与分工。",
            "tasks": [
                "提出至少 2 个可行方案并比较优缺点",
                "选定最终方案，画出实施步骤或流程草图",
                "列出所需工具、材料与资源清单",
                "识别主要风险并写下应对办法",
            ],
            "deliverable": "方案设计书（含备选比较、最终方案、实施步骤、资源清单）",
            "check_criteria": [
                "方案对比有依据，选择理由充分",
                "实施步骤可执行、顺序合理",
                "风险识别到位，有应对策略",
            ],
            "estimated_days": 4,
        },
        {
            "title": "动手实践与制作",
            "objective": "按方案动手实现核心成果，边做边记录过程。",
            "tasks": [
                "完成核心成果的第一版制作",
                "记录关键步骤、遇到的问题及解决办法",
                "请同学或导师对初版给出反馈",
                "根据反馈修改完善成果",
            ],
            "deliverable": "核心成果初版 + 过程记录",
            "check_criteria": [
                "成果初版可运行/可展示，核心功能完整",
                "过程记录真实、连续",
                "能说明每次修改的原因",
            ],
            "estimated_days": 6,
        },
        {
            "title": "测试迭代与完善",
            "objective": "对成果进行测试验证，修复问题，打磨细节。",
            "tasks": [
                "设计测试/检验方法并逐项验证",
                "汇总发现的问题并按优先级修复",
                "打磨文档、界面或表达细节",
                "对照验收标准逐条自查",
            ],
            "deliverable": "测试记录与问题修复清单、完善后的成果",
            "check_criteria": [
                "测试方法合理，覆盖主要功能",
                "问题清单闭环，关键问题已修复",
                "成果细节完整、表达清晰",
            ],
            "estimated_days": 5,
        },
        {
            "title": "成果整合与展示",
            "objective": "整合全部成果，准备展示材料并完成项目展示。",
            "tasks": [
                "整理项目全部产出（成果 + 文档 + 过程记录）",
                "制作展示材料（报告/幻灯片/演示等）",
                "进行一次模拟展示并收集反馈",
                "根据反馈优化展示内容",
            ],
            "deliverable": "项目展示材料与最终成果包",
            "check_criteria": [
                "展示结构清晰，突出亮点与收获",
                "最终成果完整、可交付",
                "能回答他人针对项目的提问",
            ],
            "estimated_days": 4,
        },
        {
            "title": "反思总结与拓展",
            "objective": "复盘整个项目过程，总结收获技能，规划后续拓展。",
            "tasks": [
                "回顾每个里程碑的完成情况与偏差",
                "总结学到的知识技能与个人成长",
                "写下遇到的最大困难及解决方式",
                "提出后续改进或延伸探究的方向",
            ],
            "deliverable": "项目反思报告",
            "check_criteria": [
                "复盘覆盖全部里程碑，有具体事例",
                "技能总结具体，能举出证据",
                "拓展方向切实可行",
            ],
            "estimated_days": 3,
        },
    ]


def _build_default_milestones(topic: str, weeks: int, difficulty: str) -> list[dict]:
    """按周期生成 4~6 个默认里程碑。"""
    templates = _default_milestone_templates()
    if weeks <= 2:
        count = 4
    elif weeks <= 4:
        count = 5
    else:
        count = 6
    count = max(MIN_MILESTONES, min(MAX_MILESTONES, count))
    picked = templates[:count]
    total_days = max(1, int(weeks) * 7)
    per = max(1, total_days // count)
    milestones = []
    for i, t in enumerate(picked, start=1):
        milestones.append({
            "idx": i,
            "title": t["title"],
            "objective": t["objective"],
            "tasks": list(t["tasks"]),
            "deliverable": t["deliverable"],
            "check_criteria": list(t["check_criteria"]),
            "estimated_days": per,
            "status": "pending",
            "notes": "",
            "deliverable_text": "",
        })
    if milestones:
        milestones[0]["objective"] = (
            f"围绕「{topic}」明确项目主题与目标，完成背景调研。" if topic
            else milestones[0]["objective"]
        )
    return milestones


# ── 计划结构校验 / 归一化 ──────────────────────────────────────────


def _normalize_milestone(raw: dict, idx: int, weeks: int) -> dict | None:
    """归一化单个里程碑；内容不合法返回 None。"""
    if not isinstance(raw, dict):
        return None
    title = str(raw.get("title") or "").strip()
    objective = str(raw.get("objective") or "").strip()
    if not title and not objective:
        return None
    tasks = _as_str_list(raw.get("tasks"), min_len=3, max_len=5, pad=[
        "梳理本阶段要完成的具体事项",
        "动手完成核心部分并记录过程",
        "自查成果是否达到交付要求",
        "整理本阶段交付物并写下遇到的问题",
    ])
    check_criteria = _as_str_list(raw.get("check_criteria"), min_len=2, max_len=8, pad=[
        "交付物完整且符合描述要求",
        "过程记录真实，能体现思考",
    ])
    try:
        days = int(raw.get("estimated_days") or 0)
    except (TypeError, ValueError):
        days = 0
    if days <= 0:
        days = max(1, (int(weeks) * 7) // 6)
    return {
        "idx": idx,
        "title": title or f"里程碑 {idx}",
        "objective": objective or "完成本阶段的核心任务并提交交付物。",
        "tasks": tasks,
        "deliverable": str(raw.get("deliverable") or "").strip() or "本阶段成果与过程记录",
        "check_criteria": check_criteria,
        "estimated_days": days,
        "status": "pending",
        "notes": "",
        "deliverable_text": "",
    }


def _normalize_plan(raw: dict | None, *, topic: str, subject: str, goal: str,
                    weeks: int, difficulty: str) -> dict:
    """把 LLM 输出归一化为合法计划；坏输出用默认模板兜底，永远返回合法结构。"""
    raw = raw if isinstance(raw, dict) else {}
    title = str(raw.get("title") or "").strip() or (f"{topic}·PBL 项目" if topic else "PBL 项目")
    summary = str(raw.get("summary") or "").strip()
    if not summary:
        summary = f"围绕「{topic or title}」开展的项目式学习，通过真实任务分阶段推进并产出成果。"
    goal_final = str(raw.get("goal") or "").strip() or goal or f"完成「{topic or title}」项目并掌握相关技能"
    skills_target = _as_str_list(raw.get("skills_target"), min_len=2, max_len=10, pad=[
        "问题分析与拆解", "自主探究与资料整合", "动手实践与迭代", "表达展示与反思",
    ])

    milestones: list[dict] = []
    for item in (raw.get("milestones") or []):
        if not isinstance(item, dict):
            continue
        ms = _normalize_milestone(item, len(milestones) + 1, weeks)
        if ms:
            milestones.append(ms)
        if len(milestones) >= MAX_MILESTONES:
            break

    if not milestones:
        # LLM 完全未产出合法里程碑 → 整套默认模板（按周期 4~6 个）
        milestones = _build_default_milestones(topic, weeks, difficulty)
    elif len(milestones) < MIN_MILESTONES:
        need = MIN_MILESTONES - len(milestones)
        defaults = _build_default_milestones(topic, weeks, difficulty)
        # 已有里程碑保留在前，用默认模板补齐其后（跳过与已有标题重复的模板）
        existing_titles = {m["title"] for m in milestones}
        for d in defaults:
            if need <= 0:
                break
            if d["title"] in existing_titles:
                continue
            d = dict(d)
            milestones.append(d)
            need -= 1
        # 仍不足则直接补空白模板
        while len(milestones) < MIN_MILESTONES:
            idx = len(milestones) + 1
            milestones.append({
                "idx": idx,
                "title": f"阶段任务 {idx}",
                "objective": "完成本阶段的核心任务并提交交付物。",
                "tasks": [
                    "明确本阶段要完成的具体事项",
                    "动手完成核心部分并记录过程",
                    "自查成果是否达到交付要求",
                ],
                "deliverable": "本阶段成果与过程记录",
                "check_criteria": ["交付物完整", "过程记录真实"],
                "estimated_days": max(1, (int(weeks) * 7) // 6),
                "status": "pending",
                "notes": "",
                "deliverable_text": "",
            })

    for i, m in enumerate(milestones, start=1):
        m["idx"] = i

    resources_hint = _as_str_list(raw.get("resources_hint"), min_len=2, max_len=12, pad=[
        "教材与课程讲义相关章节",
        "官方文档 / 权威教程",
        "优秀同主题项目案例",
    ])

    return {
        "title": title,
        "summary": summary,
        "goal": goal_final,
        "skills_target": skills_target,
        "milestones": milestones,
        "resources_hint": resources_hint,
        "meta": {
            "topic": topic,
            "subject": subject,
            "weeks": int(weeks),
            "difficulty": difficulty,
        },
    }


def _compute_progress(milestones: list[dict]) -> int:
    """进度 = 完成里程碑数 / 总数 * 100（四舍五入，0~100）。"""
    if not milestones:
        return 0
    done = sum(1 for m in milestones if (m or {}).get("status") == "done")
    pct = int(round(done * 100 / len(milestones)))
    return max(0, min(100, pct))


def _derive_status(milestones: list[dict]) -> str:
    """由里程碑状态推导项目状态。"""
    if not milestones:
        return "planning"
    statuses = [(m or {}).get("status") or "pending" for m in milestones]
    if all(s == "done" for s in statuses):
        return "done"
    if any(s in ("done", "in_progress") for s in statuses):
        return "active"
    return "planning"


# ── 结项报告归一化 / 兜底 ──────────────────────────────────────────


def _normalize_review(raw: dict | None, plan: dict) -> dict | None:
    """归一化 LLM 结项报告；缺关键字段返回 None 触发兜底。"""
    if not isinstance(raw, dict) or "overall_score" not in raw:
        return None
    try:
        overall = int(round(float(raw.get("overall_score"))))
    except (TypeError, ValueError):
        return None
    overall = max(0, min(100, overall))

    per_milestone: list[dict] = []
    for item in (raw.get("per_milestone") or []):
        if not isinstance(item, dict):
            continue
        try:
            idx = int(item.get("idx"))
        except (TypeError, ValueError):
            continue
        try:
            score = int(round(float(item.get("score"))))
        except (TypeError, ValueError):
            score = 60
        per_milestone.append({
            "idx": idx,
            "score": max(0, min(100, score)),
            "strengths": _as_str_list(item.get("strengths"), max_len=8),
            "gaps": _as_str_list(item.get("gaps"), max_len=8),
        })
    if not per_milestone:
        return None

    return {
        "overall_score": overall,
        "per_milestone": per_milestone,
        "skills_gained": _as_str_list(raw.get("skills_gained"), max_len=12),
        "suggestions": _as_str_list(raw.get("suggestions"), max_len=10),
        "next_steps": _as_str_list(raw.get("next_steps"), max_len=10),
    }


def _default_review(plan: dict) -> dict:
    """LLM 报告不可用时的兜底结项报告（基于里程碑状态推算）。"""
    milestones = plan.get("milestones") or []
    if milestones:
        per_scores = []
        for m in milestones:
            status = (m or {}).get("status") or "pending"
            if status == "done":
                score, strengths, gaps = 82, ["按时完成该阶段任务并提交交付物"], ["可进一步提升成果深度与原创性"]
            elif status == "in_progress":
                score, strengths, gaps = 55, ["已开始推进该阶段"], ["尚未完成全部任务，建议补齐交付物"]
            else:
                score, strengths, gaps = 30, [], ["该里程碑尚未开始，建议尽快规划时间"]
            per_scores.append({
                "idx": m.get("idx"),
                "score": score,
                "strengths": strengths,
                "gaps": gaps,
            })
        overall = _compute_progress(milestones)
    else:
        per_scores = []
        overall = 0

    return {
        "overall_score": overall,
        "per_milestone": per_scores,
        "skills_gained": list(plan.get("skills_target") or []),
        "suggestions": [
            "对照每个里程碑的验收标准逐条自查，补齐薄弱环节",
            "完善过程记录，让成果可追溯、可复盘",
            "把项目成果整理成可展示的形式，锻炼表达能力",
        ],
        "next_steps": [
            "完成尚未结束的里程碑任务",
            "把项目成果用于实际场景检验效果",
            "基于本次经验规划下一个更具挑战的项目",
        ],
    }


# ── 提示词 ─────────────────────────────────────────────────────────

_PLAN_PROMPT = """你是资深 PBL（项目式学习）课程设计师。请围绕主题设计一个可执行的项目式学习计划，只输出 JSON，不要输出任何其它内容。

## 项目背景
- 主题：{topic}
- 学科：{subject}
- 学习目标：{goal}
- 项目周期：{weeks} 周
- 难度：{difficulty_label}

## 输出 JSON 格式（不要输出其它内容）
{{
  "title": "项目标题",
  "summary": "150 字以内的项目简介",
  "goal": "项目总目标",
  "skills_target": ["目标技能1", "目标技能2", "目标技能3"],
  "milestones": [
    {{
      "idx": 1,
      "title": "里程碑标题",
      "objective": "本阶段目标",
      "tasks": ["可执行任务1", "可执行任务2", "可执行任务3"],
      "deliverable": "本阶段交付物描述",
      "check_criteria": ["验收标准1", "验收标准2"],
      "estimated_days": 3
    }}
  ],
  "resources_hint": ["资源线索1", "资源线索2"]
}}

## 设计要求
1. milestones 必须 {min_ms}~{max_ms} 个，按推进顺序排列，前后衔接自然。
2. 每个里程碑 tasks 给 3~5 条具体可执行的任务（学生能照着做）。
3. deliverable 必须是可提交、可检查的具体产出；check_criteria 给 2~4 条可判定的验收标准。
4. estimated_days 为正整数（天），全部里程碑合计不超过 {total_days} 天。
5. 内容贴合学科与难度，突出真实问题与学生主导，避免空话。
"""

_MENTOR_SYSTEM_PROMPT = """你是 PBL 项目式学习导师，正在指导学生推进项目「{title}」的第 {idx} 个里程碑「{ms_title}」。

## 本阶段信息
- 目标：{objective}
- 任务清单：{tasks}
- 交付物要求：{deliverable}
- 验收标准：{check_criteria}

## 指导原则（务必遵守）
1. 引导式提问为主：帮学生自己想清楚下一步，不要直接替学生完成任务、不要代写交付物或给出完整成品。
2. 对照任务清单帮学生检查进展，指出遗漏的步骤和顺序问题。
3. 给资源线索和方法建议：查什么资料、用什么工具、怎么验证效果。
4. 鼓励反思：学到了什么、哪里卡住、下一步打算怎么做。
5. 语气亲切、鼓励、简洁；用中文回答；适当使用短列表；一次聚焦 1~2 个关键点。
"""

_REVIEW_PROMPT = """你是 PBL 项目评审专家。请根据学生项目的过程记录与完成情况生成结项评审报告，只输出 JSON，不要输出任何其它内容。

## 项目信息
- 标题：{title}
- 目标：{goal}
- 技能目标：{skills}
- 当前进度：{progress}%

## 里程碑完成情况
{milestone_desc}

## 最近过程记录
{messages_desc}

## 输出 JSON 格式（不要输出其它内容）
{{
  "overall_score": 0到100的整数,
  "per_milestone": [
    {{"idx": 1, "score": 0到100的整数, "strengths": ["亮点1"], "gaps": ["不足1"]}}
  ],
  "skills_gained": ["掌握的技能1", "掌握的技能2"],
  "suggestions": ["改进建议1", "改进建议2"],
  "next_steps": ["下一步行动1", "下一步行动2"]
}}

## 评审要求
1. 评分客观，结合完成状态、交付物与过程记录，不夸大。
2. per_milestone 覆盖全部里程碑，每个给 1~3 条 strengths 与 1~3 条 gaps。
3. suggestions 与 next_steps 具体可执行，避免空话。
"""


# ── 服务实现 ────────────────────────────────────────────────────────


def _get_llm():
    """延迟导入 LLM 客户端（便于测试替换）。"""
    from services.spark_client import spark_client
    return spark_client


class PBLService:
    """PBL 项目式学习服务"""

    def __init__(self):
        self._tables_ready = False

    # ---------- 数据库基础 ----------

    def _conn(self):
        from data import dbapi
        conn = dbapi.connect(database=DB_NAME, timeout=10)
        conn.row_factory = dbapi.Row
        return conn

    def _ensure_tables(self):
        """服务首次使用时建表。"""
        if self._tables_ready:
            return
        conn = self._conn()
        try:
            conn.execute(_DDL_PROJECTS)
            conn.execute(_DDL_MESSAGES)
            conn.commit()
            self._tables_ready = True
            info("PBL 数据表就绪 (pbl_projects / pbl_messages)")
        except Exception as e:
            error(f"PBL 建表失败: {e}")
            raise
        finally:
            conn.close()

    @staticmethod
    def _rows(cur) -> list[dict]:
        return [dict(r) for r in cur.fetchall()]

    @staticmethod
    def _row(cur) -> dict | None:
        r = cur.fetchone()
        return dict(r) if r else None

    @staticmethod
    def _load_plan(row: dict) -> dict:
        plan_raw = row.get("plan")
        if isinstance(plan_raw, dict):
            return plan_raw
        if isinstance(plan_raw, str) and plan_raw.strip():
            data = safe_parse_json(plan_raw)
            if isinstance(data, dict):
                return data
        return {}

    @staticmethod
    def _load_review(row: dict):
        review_raw = row.get("review")
        if isinstance(review_raw, dict):
            return review_raw
        if isinstance(review_raw, str) and review_raw.strip():
            data = safe_parse_json(review_raw)
            if isinstance(data, dict):
                return data
        return None

    # ---------- A. 创建项目 ----------

    def create_project(self, user_id: int, params: dict) -> dict:
        """创建 PBL 项目：LLM 生成计划（坏 JSON 兜底默认模板）并持久化。"""
        topic = str(params.get("topic") or "").strip()
        if not topic:
            return {"success": False, "message": "项目主题不能为空"}
        subject = str(params.get("subject") or "").strip() or "综合"
        goal = str(params.get("goal") or "").strip()
        try:
            weeks = int(params.get("weeks") or 2)
        except (TypeError, ValueError):
            weeks = 2
        weeks = max(1, min(16, weeks))
        difficulty = str(params.get("difficulty") or "intermediate").strip().lower()
        if difficulty not in VALID_DIFFICULTY:
            difficulty = "intermediate"

        prompt = _PLAN_PROMPT.format(
            topic=topic,
            subject=subject,
            goal=goal or "完成项目并掌握相关技能",
            weeks=weeks,
            difficulty_label=DIFFICULTY_LABELS.get(difficulty, difficulty),
            min_ms=MIN_MILESTONES,
            max_ms=MAX_MILESTONES,
            total_days=weeks * 7,
        )
        system_prompt = "你是 PBL 课程设计专家，输出严格符合要求的 JSON。"

        raw_plan: dict | None = None
        for attempt in range(2):
            try:
                text = _get_llm().advanced(prompt, max_tokens=4000, system_prompt=system_prompt)
                raw_plan = _extract_json(text)
                if raw_plan:
                    break
                warning(f"PBL 计划 JSON 解析失败（第 {attempt + 1} 次）")
            except Exception as e:
                warning(f"PBL 计划生成异常（第 {attempt + 1} 次）: {e}")

        plan = _normalize_plan(
            raw_plan, topic=topic, subject=subject, goal=goal,
            weeks=weeks, difficulty=difficulty,
        )
        if not raw_plan:
            warning("PBL 计划使用内置默认里程碑模板兜底")

        progress = _compute_progress(plan["milestones"])
        status = _derive_status(plan["milestones"])
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        self._ensure_tables()
        conn = self._conn()
        try:
            cur = conn.execute(
                """INSERT INTO pbl_projects
                   (user_id, title, subject, goal, summary, plan, status, progress, created_at, updated_at)
                   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    user_id,
                    plan["title"],
                    subject,
                    plan["goal"],
                    plan["summary"],
                    json.dumps(plan, ensure_ascii=False),
                    status,
                    progress,
                    now,
                    now,
                ),
            )
            conn.commit()
            project_id = cur.lastrowid
        except Exception as e:
            conn.rollback()
            error(f"PBL 项目创建失败: {e}")
            return {"success": False, "message": f"项目创建失败：{e}"}
        finally:
            conn.close()

        info(f"PBL 项目创建成功: id={project_id} user={user_id} title={plan['title']}")
        return {
            "success": True,
            "message": "项目创建成功" + ("" if raw_plan else "（已使用默认计划模板）"),
            "data": {"id": project_id, "status": status, "progress": progress, "plan": plan},
        }

    # ---------- B. 查询 ----------

    def list_projects(self, user_id: int) -> dict:
        """我的项目列表（不含 plan 全文，附进度/状态）。"""
        self._ensure_tables()
        conn = self._conn()
        try:
            cur = conn.execute(
                """SELECT id, user_id, title, subject, goal, summary, status, progress,
                          created_at, updated_at
                   FROM pbl_projects WHERE user_id = ? ORDER BY updated_at DESC""",
                (user_id,),
            )
            items = self._rows(cur)
        except Exception as e:
            error(f"PBL 项目列表查询失败: {e}")
            return {"success": False, "message": str(e), "data": []}
        finally:
            conn.close()
        return {"success": True, "message": "ok", "data": items}

    def _get_project_row(self, project_id: int, user_id: int) -> dict | None:
        conn = self._conn()
        try:
            cur = conn.execute(
                "SELECT * FROM pbl_projects WHERE id = ? AND user_id = ?",
                (project_id, user_id),
            )
            return self._row(cur)
        finally:
            conn.close()

    def get_project(self, project_id: int, user_id: int) -> dict:
        """项目详情：计划 + 消息 + 结项报告。"""
        self._ensure_tables()
        try:
            row = self._get_project_row(project_id, user_id)
        except Exception as e:
            error(f"PBL 项目详情查询失败: {e}")
            return {"success": False, "message": str(e), "data": None}
        if not row:
            return {"success": False, "message": "项目不存在或无权限", "data": None}

        plan = self._load_plan(row)
        messages = self.get_messages(project_id, user_id).get("data") or []
        detail = {
            "id": row.get("id"),
            "user_id": row.get("user_id"),
            "title": row.get("title"),
            "subject": row.get("subject"),
            "goal": row.get("goal"),
            "summary": row.get("summary"),
            "status": row.get("status"),
            "progress": row.get("progress"),
            "plan": plan,
            "milestones": plan.get("milestones") or [],
            "review": self._load_review(row),
            "messages": messages,
            "created_at": str(row.get("created_at") or ""),
            "updated_at": str(row.get("updated_at") or ""),
        }
        return {"success": True, "message": "ok", "data": detail}

    # ---------- C. 里程碑推进 ----------

    def update_milestone(self, project_id: int, user_id: int, idx: int, patch: dict) -> dict:
        """更新里程碑状态 / notes / deliverable_text，并重算项目进度。"""
        self._ensure_tables()
        try:
            row = self._get_project_row(project_id, user_id)
        except Exception as e:
            error(f"PBL 里程碑更新失败: {e}")
            return {"success": False, "message": str(e), "data": None}
        if not row:
            return {"success": False, "message": "项目不存在或无权限", "data": None}

        plan = self._load_plan(row)
        milestones = plan.get("milestones") or []
        target = None
        for m in milestones:
            if int(m.get("idx", -1)) == int(idx):
                target = m
                break
        if target is None:
            return {"success": False, "message": f"里程碑 {idx} 不存在", "data": None}

        status = patch.get("status")
        if status is not None:
            status = str(status).strip().lower()
            if status not in MILESTONE_STATUSES:
                return {"success": False, "message": f"非法状态：{status}", "data": None}
            target["status"] = status
        if patch.get("notes") is not None:
            target["notes"] = str(patch.get("notes") or "")[:5000]
        if patch.get("deliverable_text") is not None:
            target["deliverable_text"] = str(patch.get("deliverable_text") or "")[:20000]

        progress = _compute_progress(milestones)
        project_status = _derive_status(milestones)
        plan["milestones"] = milestones
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")

        conn = self._conn()
        try:
            conn.execute(
                """UPDATE pbl_projects
                   SET plan = ?, progress = ?, status = ?, updated_at = ?
                   WHERE id = ? AND user_id = ?""",
                (
                    json.dumps(plan, ensure_ascii=False),
                    progress,
                    project_status,
                    now,
                    project_id,
                    user_id,
                ),
            )
            conn.commit()
        except Exception as e:
            conn.rollback()
            error(f"PBL 里程碑保存失败: {e}")
            return {"success": False, "message": f"保存失败：{e}", "data": None}
        finally:
            conn.close()

        info(f"PBL 里程碑更新: project={project_id} idx={idx} status={target.get('status')} progress={progress}")
        return {
            "success": True,
            "message": "里程碑已更新",
            "data": {
                "milestone": target,
                "progress": progress,
                "status": project_status,
                "milestones": milestones,
            },
        }

    # ---------- 消息 ----------

    def add_message(self, project_id: int, milestone_idx: int, role: str, content: str) -> dict | None:
        """写入一条对话消息，返回消息记录。"""
        self._ensure_tables()
        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        try:
            conn = self._conn()
            try:
                cur = conn.execute(
                    """INSERT INTO pbl_messages (project_id, milestone_idx, role, content, created_at)
                       VALUES (?, ?, ?, ?, ?)""",
                    (int(project_id), int(milestone_idx), role, content or "", now),
                )
                conn.commit()
                msg_id = cur.lastrowid
            finally:
                conn.close()
        except Exception as e:
            error(f"PBL 消息写入失败: {e}")
            return None
        return {
            "id": msg_id,
            "project_id": int(project_id),
            "milestone_idx": int(milestone_idx),
            "role": role,
            "content": content or "",
            "created_at": now,
        }

    def get_messages(self, project_id: int, user_id: int | None = None,
                     milestone_idx: int | None = None) -> dict:
        """查询项目消息；milestone_idx 不为空时按里程碑过滤。"""
        self._ensure_tables()
        try:
            conn = self._conn()
            try:
                sql = "SELECT id, project_id, milestone_idx, role, content, created_at FROM pbl_messages WHERE project_id = ?"
                params: list = [int(project_id)]
                if milestone_idx is not None:
                    sql += " AND milestone_idx = ?"
                    params.append(int(milestone_idx))
                sql += " ORDER BY id ASC LIMIT 500"
                cur = conn.execute(sql, params)
                items = self._rows(cur)
            finally:
                conn.close()
        except Exception as e:
            error(f"PBL 消息查询失败: {e}")
            return {"success": False, "message": str(e), "data": []}
        return {"success": True, "message": "ok", "data": items}

    # ---------- C. AI 导师（流式） ----------

    def _mentor_prompt(self, plan: dict, milestone: dict, history: list[dict], user_message: str) -> str:
        """组装导师对话 prompt（带最近上下文）。"""
        ctx_lines = []
        for m in history[-10:]:
            role = "学生" if m.get("role") == "user" else "导师"
            text = str(m.get("content") or "")[:400]
            if text:
                ctx_lines.append(f"{role}：{text}")
        context = "\n".join(ctx_lines) if ctx_lines else "（暂无历史对话）"
        return (
            f"## 项目最近对话记录\n{context}\n\n"
            f"## 学生本次提问\n{user_message}\n\n"
            f"请作为 PBL 导师回应学生：先回应他的问题，再对照任务清单给出下一步引导。"
        )

    def mentor_chat_stream(self, project_id: int, user_id: int, milestone_idx: int,
                           user_message: str):
        """AI 导师流式对话：逐 chunk 产出文本，消息自动入库。"""
        user_message = str(user_message or "").strip()
        if not user_message:
            yield "请先输入你想问导师的问题。"
            return

        self._ensure_tables()
        try:
            row = self._get_project_row(project_id, user_id)
        except Exception as e:
            error(f"PBL 导师对话加载项目失败: {e}")
            yield "项目加载失败，请稍后重试。"
            return
        if not row:
            yield "项目不存在或无权限。"
            return

        plan = self._load_plan(row)
        milestones = plan.get("milestones") or []
        target = None
        for m in milestones:
            if int(m.get("idx", -1)) == int(milestone_idx):
                target = m
                break
        if target is None and milestones:
            target = milestones[0]
            milestone_idx = int(target.get("idx", milestone_idx))
        if target is None:
            yield "该项目还没有里程碑，请先创建项目计划。"
            return

        self.add_message(project_id, milestone_idx, "user", user_message)
        history = self.get_messages(project_id, user_id).get("data") or []

        system_prompt = _MENTOR_SYSTEM_PROMPT.format(
            title=plan.get("title") or row.get("title") or "项目",
            idx=target.get("idx", milestone_idx),
            ms_title=target.get("title") or "",
            objective=target.get("objective") or "",
            tasks="；".join(target.get("tasks") or []) or "（无）",
            deliverable=target.get("deliverable") or "（无）",
            check_criteria="；".join(target.get("check_criteria") or []) or "（无）",
        )
        prompt = self._mentor_prompt(plan, target, history, user_message)

        buf: list[str] = []
        try:
            for chunk in _get_llm().chat_stream(
                prompt, max_tokens=1500, system_prompt=system_prompt
            ):
                if chunk:
                    buf.append(chunk)
                    yield chunk
        except Exception as e:
            error(f"PBL 导师流式对话失败: {e}")
            fallback = "导师暂时无法回应，请稍后重试。"
            if not buf:
                buf.append(fallback)
                yield fallback
        finally:
            text = "".join(buf).strip()
            if text:
                self.add_message(project_id, milestone_idx, "assistant", text)

    # ---------- D. 结项评审 ----------

    def generate_review(self, project_id: int, user_id: int) -> dict:
        """LLM 生成结项报告（坏 JSON 兜底默认报告），写入项目 review 字段。"""
        self._ensure_tables()
        try:
            row = self._get_project_row(project_id, user_id)
        except Exception as e:
            error(f"PBL 结项评审加载失败: {e}")
            return {"success": False, "message": str(e), "data": None}
        if not row:
            return {"success": False, "message": "项目不存在或无权限", "data": None}

        plan = self._load_plan(row)
        milestones = plan.get("milestones") or []
        progress = int(row.get("progress") or _compute_progress(milestones))

        ms_desc_parts = []
        for m in milestones:
            ms_desc_parts.append(
                f"- 里程碑 {m.get('idx')}：{m.get('title')}（状态：{m.get('status')}；"
                f"交付物：{m.get('deliverable') or '无'}；"
                f"学生提交：{(m.get('deliverable_text') or '无')[:200]}）"
            )
        messages = self.get_messages(project_id, user_id).get("data") or []
        msg_desc = "\n".join(
            f"- {'学生' if m.get('role') == 'user' else '导师'}：{str(m.get('content') or '')[:160]}"
            for m in messages[-12:]
        ) or "（暂无过程记录）"

        prompt = _REVIEW_PROMPT.format(
            title=plan.get("title") or row.get("title") or "",
            goal=plan.get("goal") or row.get("goal") or "",
            skills="、".join(plan.get("skills_target") or []) or "（未设定）",
            progress=progress,
            milestone_desc="\n".join(ms_desc_parts) or "（无里程碑）",
            messages_desc=msg_desc,
        )
        system_prompt = "你是严谨的 PBL 项目评审专家，输出严格符合要求的 JSON。"

        review = None
        for attempt in range(2):
            try:
                text = _get_llm().advanced(prompt, max_tokens=3000, system_prompt=system_prompt)
                parsed = _extract_json(text)
                review = _normalize_review(parsed, plan)
                if review:
                    break
                warning(f"PBL 结项报告 JSON 解析失败（第 {attempt + 1} 次）")
            except Exception as e:
                warning(f"PBL 结项报告生成异常（第 {attempt + 1} 次）: {e}")

        used_fallback = review is None
        if used_fallback:
            review = _default_review(plan)
            warning("PBL 结项报告使用内置兜底报告")

        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn = self._conn()
        try:
            conn.execute(
                "UPDATE pbl_projects SET review = ?, updated_at = ? WHERE id = ? AND user_id = ?",
                (json.dumps(review, ensure_ascii=False), now, project_id, user_id),
            )
            conn.commit()
        except Exception as e:
            conn.rollback()
            error(f"PBL 结项报告保存失败: {e}")
            return {"success": False, "message": f"报告保存失败：{e}", "data": None}
        finally:
            conn.close()

        info(f"PBL 结项报告生成: project={project_id} score={review.get('overall_score')} fallback={used_fallback}")
        return {
            "success": True,
            "message": "结项报告生成完成" + ("（默认模板）" if used_fallback else ""),
            "data": review,
        }


# 单例
pbl_service = PBLService()
