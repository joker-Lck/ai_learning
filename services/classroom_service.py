# -*- coding: utf-8 -*-
"""沉浸式互动课堂服务层

对标 OpenMAIC classroom：AI 教师 + AI 同学 + 白板 + 交互模拟。

职责：
1. 课堂脚本生成（LLM → 结构化 scenes JSON，坏 JSON 兜底模板保证永远可用）
2. 白板动作协议（diagram → 归一化坐标动作序列，前端逐笔绘制）
3. 会话持久化（classroom_sessions / classroom_interactions）
4. 播放事件序列（SSE 消费端的事件源）与教师旁白 TTS 缓存
"""

from __future__ import annotations

import json
import os
import re
from datetime import datetime
from typing import Any

from core.json_utils import safe_parse_json
from core.logger import error, info, warning

# ── 固定 AI 同学人格（discussion 场景专用） ──────────────────────
PERSONAS: dict[str, dict[str, str]] = {
    "学霸小雅": {"persona": "认真严谨", "emoji": "🎯", "color": "#59b7ff"},
    "好奇阿明": {"persona": "爱提问", "emoji": "❓", "color": "#ffb020"},
    "实践派大壮": {"persona": "举例子", "emoji": "🔧", "color": "#7dd87d"},
}
PERSONA_NAMES = list(PERSONAS.keys())

# 场景类型
SCENE_TYPES = ("slide", "discussion", "quiz", "whiteboard", "interactive", "roundtable")

# 交互模拟器类型（deep_interactive 额外允许 html）
WIDGET_KINDS = ("pendulum", "wave", "sorting", "graph3d")
WIDGET_KINDS_DEEP = WIDGET_KINDS + ("html",)

UPLOAD_DIR = os.path.join("uploads", "classroom")

# 白板默认配色
_WB_ACCENT = "#ffb020"
_WB_TEXT = "#f5f5f5"
_WB_EDGE = "#59b7ff"
_WB_FORMULA = "#ffd27d"


# ═══════════════════════════════════════════
# 白板动作协议：diagram → actions
# 坐标系 0~100 归一化；delay_ms 供前端逐笔绘制
# ═══════════════════════════════════════════

def _clamp(v: float, lo: float, hi: float) -> float:
    try:
        v = float(v)
    except (TypeError, ValueError):
        v = (lo + hi) / 2
    return max(lo, min(hi, v))


def diagram_to_actions(diagram: dict | None) -> list[dict]:
    """把 diagram 服务端确定性地转换成白板动作序列。

    diagram: {kind: flowchart|formula|sketch, nodes:[{id,label,x,y}], edges:[{from,to,label?}], formulas:[...]}
    actions: [{op, x, y, x2?, y2?, r?, text?, color?, size?, points?, delay_ms?}]
    """
    diagram = diagram or {}
    kind = str(diagram.get("kind") or "flowchart").lower()
    raw_nodes = diagram.get("nodes") or []
    edges = diagram.get("edges") or []
    formulas = [str(f) for f in (diagram.get("formulas") or []) if str(f).strip()]

    actions: list[dict] = [{"op": "clear", "x": 0.0, "y": 0.0, "delay_ms": 0}]

    def add(op: str, delay_ms: int = 300, **kw: Any) -> None:
        a: dict[str, Any] = {"op": op, "delay_ms": int(delay_ms)}
        for k, v in kw.items():
            if k in ("x", "y", "x2", "y2") and isinstance(v, (int, float)):
                a[k] = _clamp(v, 0, 100)
            elif k == "points" and isinstance(v, list):
                a[k] = [[_clamp(p[0], 0, 100), _clamp(p[1], 0, 100)] for p in v]
            else:
                a[k] = v
        actions.append(a)

    # 规范化节点（保证 id/label/坐标齐全，坐标夹在 0~100）
    nodes: list[dict] = []
    for i, n in enumerate(raw_nodes):
        if not isinstance(n, dict):
            continue
        nodes.append(
            {
                "id": str(n.get("id") or f"n{i}"),
                "label": str(n.get("label") or n.get("id") or f"节点{i + 1}"),
                "x": _clamp(n.get("x", 50), 6, 94),
                "y": _clamp(n.get("y", 15 + i * 12), 8, 92),
            }
        )

    if kind == "formula":
        lines = formulas or [n["label"] for n in nodes]
        for i, f in enumerate(lines[:8]):
            add("formula", x=50.0, y=18.0 + i * 12.0, text=f, color=_WB_FORMULA,
                size=4.0, delay_ms=520)
        return actions

    if kind == "sketch":
        pts = [[n["x"], n["y"]] for n in nodes]
        if len(pts) >= 2:
            add("path", points=pts, color=_WB_ACCENT, size=0.9, delay_ms=700)
        elif pts:
            add("circle", x=pts[0][0], y=pts[0][1], r=2.5, color=_WB_ACCENT,
                size=0.8, delay_ms=400)
        for n in nodes:
            add("text", x=n["x"], y=max(6.0, n["y"] - 4.5), text=n["label"],
                color=_WB_TEXT, size=2.8, delay_ms=240)
        for j, f in enumerate(formulas[:3]):
            add("formula", x=50.0, y=88.0 - j * 8.0, text=f, color=_WB_FORMULA,
                size=3.0, delay_ms=360)
        return actions

    # ── flowchart（默认）：圆角矩形节点 + 文字 + 箭头连线 ──
    for n in nodes:
        w2, h2 = 11.0, 5.5
        add("rect", x=n["x"] - w2, y=n["y"] - h2, x2=n["x"] + w2, y2=n["y"] + h2,
            color=_WB_ACCENT, size=0.55, delay_ms=430)
        add("text", x=n["x"], y=n["y"], text=n["label"], color=_WB_TEXT,
            size=2.5, delay_ms=190)

    by_id = {n["id"]: n for n in nodes}
    for e in edges:
        if not isinstance(e, dict):
            continue
        a = by_id.get(str(e.get("from") or e.get("source") or ""))
        b = by_id.get(str(e.get("to") or e.get("target") or ""))
        if not a or not b:
            continue
        add("arrow", x=a["x"], y=a["y"], x2=b["x"], y2=b["y"],
            color=_WB_EDGE, size=0.65, delay_ms=390)
        label = str(e.get("label") or "").strip()
        if label:
            add("text", x=(a["x"] + b["x"]) / 2.0, y=(a["y"] + b["y"]) / 2.0 - 3.2,
                text=label, color="#9fd0ff", size=2.1, delay_ms=170)

    for j, f in enumerate(formulas[:4]):
        add("formula", x=50.0, y=88.0 - j * 7.5, text=f, color=_WB_FORMULA,
            size=3.1, delay_ms=360)
    return actions


# ═══════════════════════════════════════════
# html 交互 widget 消毒（deep_interactive）
# ═══════════════════════════════════════════

_EXTERNAL_URL_RE = re.compile(
    r"""\b(src|href)\s*=\s*(["'])\s*(?:https?:)?//[^"']*["']""", re.IGNORECASE
)
_INLINE_HANDLER_RE = re.compile(r"""\son\w+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)""", re.IGNORECASE)
_JS_URL_RE = re.compile(r"""javascript\s*:""", re.IGNORECASE)
_FORBIDDEN_TOKENS = (
    "document.cookie", "window.parent", "window.top", "top.location",
    "parent.location", "window.location", "document.domain", "fetch(",
    "XMLHttpRequest", "navigator.sendBeacon",
)


def sanitize_srcdoc(src: str) -> str:
    """消毒 LLM 生成的自包含 HTML：去外链、去内联事件、去脚本注入风险面。

    完整隔离由前端 iframe sandbox（allow-scripts，无 allow-same-origin）保证。
    """
    s = str(src or "")
    s = _EXTERNAL_URL_RE.sub(r'\1=""', s)
    s = _INLINE_HANDLER_RE.sub("", s)
    s = _JS_URL_RE.sub("", s)
    for bad in _FORBIDDEN_TOKENS:
        s = s.replace(bad, "")
    return s.strip()


# ═══════════════════════════════════════════
# 场景 / 脚本规范化（LLM 输出 → 稳定结构）
# ═══════════════════════════════════════════

def _norm_options(raw: Any) -> list[dict]:
    """选项规范化 → [{key:'A', text:'...'}]，兼容字符串列表。"""
    out: list[dict] = []
    if not isinstance(raw, list):
        return out
    for i, opt in enumerate(raw[:6]):
        key = chr(ord("A") + i)
        if isinstance(opt, dict):
            text = str(opt.get("text") or opt.get("label") or "").strip()
            k = str(opt.get("key") or key).strip().upper() or key
            out.append({"key": k[:1], "text": text or f"选项{k}"})
        else:
            s = str(opt).strip()
            m = re.match(r"^([A-Fa-f])[.、:：)\s]\s*(.+)$", s)
            if m:
                out.append({"key": m.group(1).upper(), "text": m.group(2).strip()})
            else:
                out.append({"key": key, "text": s or f"选项{key}"})
    return out


def _norm_speaker(name: Any, idx: int = 0) -> tuple[str, str, str]:
    """返回 (speaker, persona, emoji)，固定三名 AI 同学人格。"""
    s = str(name or "").strip()
    for pname, meta in PERSONAS.items():
        if s and (s in pname or pname in s or s == meta["persona"]):
            return pname, meta["persona"], meta["emoji"]
    pname = PERSONA_NAMES[idx % len(PERSONA_NAMES)]
    meta = PERSONAS[pname]
    return pname, meta["persona"], meta["emoji"]


def _norm_scene(raw: Any, idx: int, mode: str) -> dict:
    """单场景规范化：保证 type/narration/duration_sec 与各类型必填字段。"""
    if not isinstance(raw, dict):
        raw = {}
    stype = str(raw.get("type") or "").strip().lower()
    if stype not in SCENE_TYPES:
        stype = "slide"

    narration = str(raw.get("narration") or raw.get("teacher_line") or "").strip()
    try:
        duration = int(raw.get("duration_sec") or 0)
    except (TypeError, ValueError):
        duration = 0
    if duration <= 0:
        duration = {"slide": 60, "discussion": 90, "quiz": 75,
                    "whiteboard": 90, "interactive": 100, "roundtable": 120}.get(stype, 60)
    duration = max(20, min(300, duration))

    scene: dict[str, Any] = {
        "type": stype,
        "narration": narration or f"下面我们进入第 {idx + 1} 个环节。",
        "duration_sec": duration,
    }

    if stype == "slide":
        bullets = raw.get("bullets") or raw.get("points") or []
        if not isinstance(bullets, list):
            bullets = [str(bullets)] if bullets else []
        scene["title"] = str(raw.get("title") or f"知识点 {idx + 1}").strip()
        scene["bullets"] = [str(b).strip() for b in bullets if str(b).strip()][:8] or ["要点梳理"]
        return scene

    if stype == "discussion":
        scene["teacher_line"] = str(raw.get("teacher_line") or "同学们，我们来讨论一下这个问题。").strip()
        lines_raw = raw.get("lines") or raw.get("messages") or []
        lines: list[dict] = []
        if isinstance(lines_raw, list):
            for i, ln in enumerate(lines_raw[:9]):
                if not isinstance(ln, dict):
                    ln = {"text": str(ln)}
                text = str(ln.get("text") or "").strip()
                if not text:
                    continue
                speaker, persona, emoji = _norm_speaker(ln.get("speaker"), i)
                item = {"speaker": speaker, "persona": persona, "avatar": emoji, "text": text}
                q = str(ln.get("question") or "").strip()
                if q:
                    item["question"] = q
                lines.append(item)
        if not lines:
            for i in range(3):
                speaker, persona, emoji = _norm_speaker(None, i)
                lines.append({
                    "speaker": speaker, "persona": persona, "avatar": emoji,
                    "text": f"关于「{scene.get('teacher_line', '')[:16]}」，我想补充一点自己的理解。",
                })
        scene["lines"] = lines
        return scene

    if stype == "quiz":
        options = _norm_options(raw.get("options"))
        if len(options) < 2:
            options = [
                {"key": "A", "text": "理解正确"},
                {"key": "B", "text": "部分正确"},
                {"key": "C", "text": "需要复习"},
                {"key": "D", "text": "以上都不对"},
            ]
        answer = str(raw.get("answer") or "").strip().upper()[:1] or "A"
        if answer not in {o["key"] for o in options}:
            answer = options[0]["key"]
        scene["question"] = str(raw.get("question") or "随堂检测：请选出最符合的一项。").strip()
        scene["options"] = options
        scene["answer"] = answer
        scene["explanation"] = str(raw.get("explanation") or "解析：结合本节要点理解即可。").strip()
        return scene

    if stype == "whiteboard":
        diagram = raw.get("diagram")
        if not isinstance(diagram, dict):
            diagram = {}
        kind = str(diagram.get("kind") or "").lower()
        if kind not in ("flowchart", "formula", "sketch"):
            kind = "flowchart"
        nodes = diagram.get("nodes") or []
        if not isinstance(nodes, list):
            nodes = []
        edges = diagram.get("edges") or []
        if not isinstance(edges, list):
            edges = []
        formulas = diagram.get("formulas") or []
        if not isinstance(formulas, list):
            formulas = [str(formulas)] if formulas else []
        diagram = {
            "kind": kind,
            "nodes": [n for n in nodes if isinstance(n, dict)],
            "edges": [e for e in edges if isinstance(e, dict)],
            "formulas": [str(f) for f in formulas if str(f).strip()],
        }
        if not diagram["nodes"] and kind != "formula":
            diagram["kind"] = "formula"
            diagram["formulas"] = diagram["formulas"] or ["核心关系示意"]
        scene["caption"] = str(raw.get("caption") or raw.get("title") or "白板推演").strip()
        scene["diagram"] = diagram
        scene["actions"] = diagram_to_actions(diagram)
        return scene

    if stype == "interactive":
        widget = raw.get("widget")
        if not isinstance(widget, dict):
            widget = {}
        allowed = WIDGET_KINDS_DEEP if mode == "deep_interactive" else WIDGET_KINDS
        kind = str(widget.get("kind") or "").strip().lower()
        if kind not in allowed:
            # deep 模式下允许 html，否则回退到内置模拟器
            kind = "pendulum" if "pendulum" in allowed else WIDGET_KINDS[idx % len(WIDGET_KINDS)]
        params = widget.get("params")
        if not isinstance(params, dict):
            params = {}
        caption = str(widget.get("caption") or raw.get("caption") or "动手试一试").strip()
        scene["widget"] = {"kind": kind, "params": params, "caption": caption}
        if kind == "html":
            scene["widget"]["srcdoc"] = sanitize_srcdoc(widget.get("srcdoc") or "")
            if not scene["widget"]["srcdoc"]:
                scene["widget"] = {
                    "kind": "pendulum",
                    "params": {"gravity": 9.8, "length": 1.0, "angle": 0.4, "damping": 0.02},
                    "caption": caption,
                }
        return scene

    # roundtable
    topic = str(raw.get("topic") or raw.get("title") or "本节核心议题").strip()
    turns_raw = raw.get("turns") or raw.get("lines") or []
    turns: list[dict] = []
    if isinstance(turns_raw, list):
        for i, t in enumerate(turns_raw[:8]):
            if not isinstance(t, dict):
                t = {"text": str(t)}
            text = str(t.get("text") or "").strip()
            if not text:
                continue
            speaker = str(t.get("speaker") or "").strip() or f"同学{i + 1}"
            turns.append({"speaker": speaker, "text": text})
    if len(turns) < 4:
        base = [
            ("老师", f"我们围绕「{topic}」展开讨论，先请同学们各抒己见。"),
            ("学霸小雅", "我先从概念定义出发，梳理一下这个问题的逻辑脉络。"),
            ("好奇阿明", "我有个疑问：这个结论在边界条件下还成立吗？"),
            ("实践派大壮", "我举个生活中的例子来验证一下这个观点。"),
        ]
        turns = (turns + base)[:6]
    turns = turns[:6]
    scene["topic"] = topic
    scene["turns"] = turns
    return scene


def _fallback_script(topic: str, subject: str, grade: str,
                     duration: int, mode: str) -> dict:
    """LLM 输出坏 JSON 时的兜底课堂脚本（覆盖全部场景类型）。"""
    widget: dict[str, Any] = {
        "kind": "wave",
        "params": {"frequency": 1.2, "amplitude": 1.0, "phase": 0.0},
        "caption": "调节频率与振幅，观察波形叠加的变化",
    }
    if mode == "deep_interactive":
        widget = {
            "kind": "html",
            "params": {},
            "caption": "拖动滑块观察参数变化",
            "srcdoc": (
                "<!doctype html><html><body style='background:#1a1a1d;color:#eee;"
                "font-family:sans-serif;padding:16px'>"
                "<h3>参数小实验</h3><input id='r' type='range' min='0' max='100' value='40'>"
                "<div id='o' style='font-size:28px;margin-top:12px'>40</div>"
                "<script>var r=document.getElementById('r'),o=document.getElementById('o');"
                "r.addEventListener('input',function(){o.textContent=r.value;});</script>"
                "</body></html>"
            ),
        }
    diagram = {
        "kind": "flowchart",
        "nodes": [
            {"id": "a", "label": f"{topic[:8]}概念", "x": 25, "y": 35},
            {"id": "b", "label": "核心原理", "x": 55, "y": 35},
            {"id": "c", "label": "应用实践", "x": 80, "y": 62},
        ],
        "edges": [
            {"from": "a", "to": "b", "label": "理解"},
            {"from": "b", "to": "c", "label": "迁移"},
        ],
        "formulas": [],
    }
    return {
        "title": f"{subject}{topic} · 沉浸式互动课堂",
        "subject": subject,
        "topic": topic,
        "grade": grade,
        "mode": mode,
        "scenes": [
            {"type": "slide", "title": f"走进{topic}",
             "bullets": [f"本课主题：{topic}", f"学科背景：{subject}", "学习目标：理解概念并会应用"],
             "narration": f"同学们好，今天我们一起来学习{topic}。这节课会用讲解、讨论、白板推演和互动模拟，帮助大家建立完整认识。",
             "duration_sec": 60},
            {"type": "discussion", "teacher_line": f"大家在生活中哪里遇到过和{topic}有关的现象？",
             "lines": [
                 {"speaker": "学霸小雅", "text": f"我认为{topic}的关键在于抓住定义中的核心条件。"},
                 {"speaker": "好奇阿明", "text": f"我想问：{topic}的适用范围有没有边界？"},
                 {"speaker": "实践派大壮", "text": f"我举个例子：日常现象里其实处处有{topic}的影子。"},
             ],
             "narration": "很好，三位同学从不同角度切入，我们先记住这些观察，继续深入。",
             "duration_sec": 90},
            {"type": "slide", "title": f"{topic}的核心要点",
             "bullets": ["概念界定：明确内涵与外延", "关键性质：抓住不变量", "常见误区：注意前提条件"],
             "narration": f"接下来我们系统梳理{topic}的三个核心要点，注意区分概念与直觉的差别。",
             "duration_sec": 70},
            {"type": "whiteboard", "caption": f"{topic} 知识结构图", "diagram": diagram,
             "narration": "我们把知识结构画在白板上：概念、原理与应用构成完整链条。",
             "duration_sec": 90},
            {"type": "quiz", "question": f"关于{topic}，下列理解最准确的是？",
             "options": [{"key": "A", "text": "抓住核心定义与前提条件"}, {"key": "B", "text": "只记住结论即可"},
                         {"key": "C", "text": "完全依赖直觉判断"}, {"key": "D", "text": "与前提条件无关"}],
             "answer": "A", "explanation": "解析：理解概念必须紧扣定义与前提，直觉与结论都需要条件支撑。",
             "narration": "小测验时间，检验一下刚才的学习效果。",
             "duration_sec": 75},
            {"type": "interactive", "widget": widget,
             "narration": "打开互动模拟器，亲手调一调参数，观察规律如何变化。",
             "duration_sec": 100},
            {"type": "roundtable", "topic": f"{topic}：理论如何走向实践？",
             "turns": [
                 {"speaker": "老师", "text": f"最后我们圆桌讨论：{topic}怎样用到实际问题里？"},
                 {"speaker": "学霸小雅", "text": "我认为要先建模，把实际问题抽象成标准形式。"},
                 {"speaker": "好奇阿明", "text": "那建模过程中忽略的因素会不会导致结论失效？"},
                 {"speaker": "实践派大壮", "text": "我的经验是：先做小规模验证，再逐步推广。"},
                 {"speaker": "老师", "text": "总结：抽象建模、控制变量、实践验证，三步走。"},
             ],
             "narration": "圆桌讨论非常精彩，大家的观点合起来就是完整的认识路径。",
             "duration_sec": 120},
            {"type": "slide", "title": "课堂总结",
             "bullets": [f"掌握了{topic}的核心概念", "经历了讨论、推演、检测、模拟全过程",
                         "课后任务：用今天的方法分析一个新例子"],
             "narration": f"今天的{topic}就学到这里，希望大家带着方法去探索更多问题。下课！",
             "duration_sec": 60},
        ],
    }


def _extract_json_object(text: str) -> dict | None:
    """LLM 坏输出兜底：正则/括号深度截取 {...} 后解析。"""
    if not text or not isinstance(text, str):
        return None
    parsed = safe_parse_json(text)
    if isinstance(parsed, dict):
        return parsed
    if isinstance(parsed, list) and parsed and isinstance(parsed[0], dict):
        return {"scenes": parsed}
    # 兜底：截取第一个平衡的 {...}
    m = re.search(r"\{[\s\S]*\}", text)
    if m:
        candidate = m.group(0)
        parsed = safe_parse_json(candidate)
        if isinstance(parsed, dict):
            return parsed
        try:
            parsed = json.loads(candidate)
            if isinstance(parsed, dict):
                return parsed
        except (json.JSONDecodeError, ValueError):
            pass
    return None


def normalize_script(raw: Any, topic: str, subject: str, grade: str,
                     duration: int, mode: str) -> dict:
    """把任意 LLM 输出规范化为合法课堂脚本（永不抛异常）。"""
    if not isinstance(raw, dict):
        raw = {}
    script: dict[str, Any] = {}
    script["title"] = str(raw.get("title") or f"{subject}{topic} · 沉浸式互动课堂").strip()
    script["subject"] = str(raw.get("subject") or subject).strip() or subject
    script["topic"] = str(raw.get("topic") or topic).strip() or topic
    script["grade"] = str(raw.get("grade") or grade).strip() or grade
    script["mode"] = mode

    scenes_raw = raw.get("scenes")
    scenes_list: list[Any] = []
    if isinstance(scenes_raw, list):
        scenes_list = [s for s in scenes_raw if isinstance(s, dict)]
    if len(scenes_list) < 8:
        # 场景不足 → 用兜底脚本补齐（保持类型混合编排）
        fb = _fallback_script(topic, subject, grade, duration, mode)["scenes"]
        merged = scenes_list + fb
        scenes_list = merged[:12]
    scenes_list = scenes_list[:14]
    script["scenes"] = [_norm_scene(s, i, mode) for i, s in enumerate(scenes_list)]

    # 保证混合编排：若全为 slide，插入 discussion/quiz
    types = {s["type"] for s in script["scenes"]}
    if "quiz" not in types:
        script["scenes"].insert(min(4, len(script["scenes"])),
                                _norm_scene(_fallback_script(topic, subject, grade, duration, mode)["scenes"][4],
                                            4, mode))
    if "discussion" not in types:
        script["scenes"].insert(1, _norm_scene(
            _fallback_script(topic, subject, grade, duration, mode)["scenes"][1], 1, mode))
    script["scenes"] = script["scenes"][:14]
    return script


class ClassroomService:
    """课堂生成与会话管理"""

    # ── 表初始化 ──────────────────────────────────────────
    def ensure_tables(self) -> bool:
        conn = None
        try:
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS classroom_sessions (
                    id BIGINT AUTO_INCREMENT PRIMARY KEY,
                    user_id BIGINT NOT NULL,
                    title VARCHAR(255) NOT NULL DEFAULT '',
                    subject VARCHAR(64) NOT NULL DEFAULT '',
                    topic VARCHAR(255) NOT NULL DEFAULT '',
                    mode VARCHAR(32) NOT NULL DEFAULT 'standard',
                    scenes LONGTEXT,
                    status VARCHAR(16) NOT NULL DEFAULT 'ready',
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                    KEY idx_classroom_sessions_user (user_id)
                )"""
            )
            cur.execute(
                """
                CREATE TABLE IF NOT EXISTS classroom_interactions (
                    id BIGINT AUTO_INCREMENT PRIMARY KEY,
                    session_id BIGINT NOT NULL,
                    user_id BIGINT NOT NULL,
                    scene_idx INT NOT NULL DEFAULT -1,
                    question TEXT,
                    answer LONGTEXT,
                    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                    KEY idx_classroom_interactions_session (session_id)
                )"""
            )
            conn.commit()
            return True
        except Exception as e:  # noqa: BLE001
            warning(f"classroom 建表失败: {e}")
            return False
        finally:
            if conn:
                conn.close()

    def _conn(self):
        from data import dbapi as dbapi

        conn = dbapi.connect(database="ai_agents")
        conn.row_factory = dbapi.Row
        return conn

    # ── 课堂生成 ──────────────────────────────────────────
    def generate(self, params: dict) -> dict:
        """生成课堂脚本并落库。

        params: {topic, subject?, grade?, duration_minutes?, mode?, user_id}
        """
        topic = str(params.get("topic") or "").strip()
        if not topic:
            return {"success": False, "message": "课堂主题不能为空"}
        subject = str(params.get("subject") or "综合").strip() or "综合"
        grade = str(params.get("grade") or "").strip()
        try:
            duration = max(10, min(180, int(params.get("duration_minutes") or 45)))
        except (TypeError, ValueError):
            duration = 45
        mode = str(params.get("mode") or "standard").strip()
        if mode not in ("standard", "deep_interactive"):
            mode = "standard"
        user_id = int(params.get("user_id") or 0)

        info(f"课堂生成: user={user_id} topic={topic} subject={subject} mode={mode}")

        raw_text = ""
        try:
            from services.spark_client import spark_client

            prompt = self._build_prompt(topic, subject, grade, duration, mode)
            raw_text = spark_client.standard(prompt, max_tokens=6000, system_prompt=self._system_prompt(mode))
        except Exception as e:  # noqa: BLE001
            error(f"课堂生成 LLM 调用失败: {e}")
            raw_text = ""

        parsed = _extract_json_object(raw_text) if raw_text else None
        if parsed is None:
            warning("课堂脚本 JSON 解析失败，使用兜底模板")
            script = _fallback_script(topic, subject, grade, duration, mode)
        else:
            script = normalize_script(parsed, topic, subject, grade, duration, mode)

        session = self.save_session({
            "user_id": user_id,
            "title": script["title"],
            "subject": script["subject"],
            "topic": script["topic"],
            "mode": mode,
            "scenes": script["scenes"],
            "status": "ready",
        })
        if not session.get("success"):
            return session

        data = session.get("data") or {}
        data["script"] = script
        data["scene_count"] = len(script["scenes"])
        data["fallback_used"] = parsed is None
        return {"success": True, "message": "课堂生成成功", "data": data}

    def _system_prompt(self, mode: str) -> str:
        extra = (
            "本课为深度互动模式，可包含 1~2 个 kind=html 的自包含 HTML 交互（无外链、无内联事件、"
            "仅用 addEventListener 的 <script>，逻辑自包含）。"
            if mode == "deep_interactive"
            else "互动模拟器只能使用 pendulum/wave/sorting/graph3d 四种内置类型。"
        )
        return (
            "你是一位精通课堂设计的特级教师，擅长把知识组织成沉浸式互动课。"
            "严格只输出 JSON，不要输出任何解释、markdown 代码块或多余文字。" + extra
        )

    def _build_prompt(self, topic: str, subject: str, grade: str,
                      duration: int, mode: str) -> str:
        widget_rule = (
            "interactive 的 widget.kind ∈ {pendulum, wave, sorting, graph3d, html}，"
            "其中 html 仅深度互动模式可用，srcdoc 必须是自包含 HTML（无外链）。"
            if mode == "deep_interactive"
            else "interactive 的 widget.kind ∈ {pendulum, wave, sorting, graph3d}。"
        )
        return f"""请为下面的课程设计一份沉浸式互动课堂脚本，只输出 JSON。

## 课程信息
- 学科：{subject}
- 主题：{topic}
- 年级：{grade or "不限"}
- 总时长：{duration} 分钟
- 模式：{"深度互动" if mode == "deep_interactive" else "标准互动"}

## 设计要求
1. scenes 数组包含 8~12 个场景，类型混合编排（slide / discussion / quiz / whiteboard / interactive / roundtable 至少各出现一次，slide 不超过 4 个）。
2. 每个场景必须有 narration（教师旁白，口语化、有感染力、适合朗读）和 duration_sec（秒，估计值）。
3. discussion：给出 teacher_line 和 3 个学生对话 lines，说话人必须正好是这三位：学霸小雅（认真严谨）、好奇阿明（爱提问）、实践派大壮（爱举例子）。可选 question 字段表示同学的提问。
4. quiz：单选题，options 4 项（key 为 A/B/C/D），answer 只填字母，explanation 讲透为什么。
5. whiteboard：diagram.kind ∈ flowchart|formula|sketch。flowchart 给 nodes（id,label,x,y，x/y 为 0~100 归一化坐标）和 edges（from,to,label?）；formula 给 formulas 数组；sketch 给 nodes 折线点。
6. interactive：{widget_rule} params 为数值参数（如 frequency/amplitude/speed 等），并给 caption 操作提示。
7. roundtable：topic 议题 + 4~6 轮 turns（speaker,text），观点交锋、层层深入。

## 输出 JSON 结构（不要输出其它内容）
{{
  "title": "课堂标题",
  "subject": "{subject}",
  "topic": "{topic}",
  "scenes": [
    {{"type": "slide", "title": "标题", "bullets": ["要点1", "要点2"], "narration": "旁白", "duration_sec": 60}},
    {{"type": "discussion", "teacher_line": "引导语", "lines": [{{"speaker": "学霸小雅", "text": "..."}}], "narration": "旁白", "duration_sec": 90}},
    {{"type": "quiz", "question": "题干", "options": [{{"key": "A", "text": "..."}}], "answer": "A", "explanation": "解析", "narration": "旁白", "duration_sec": 75}},
    {{"type": "whiteboard", "caption": "板书说明", "diagram": {{"kind": "flowchart", "nodes": [{{"id": "a", "label": "概念", "x": 30, "y": 40}}], "edges": [{{"from": "a", "to": "b", "label": "推出"}}], "formulas": []}}, "narration": "旁白", "duration_sec": 90}},
    {{"type": "interactive", "widget": {{"kind": "pendulum", "params": {{"length": 1.0, "gravity": 9.8}}, "caption": "调节摆长观察周期"}}, "narration": "旁白", "duration_sec": 100}},
    {{"type": "roundtable", "topic": "议题", "turns": [{{"speaker": "老师", "text": "..."}}], "narration": "旁白", "duration_sec": 120}}
  ]
}}"""

    # ── 会话持久化 ────────────────────────────────────────
    def save_session(self, payload: dict) -> dict:
        self.ensure_tables()
        conn = None
        try:
            conn = self._conn()
            cur = conn.cursor()
            scenes_json = json.dumps(payload.get("scenes") or [], ensure_ascii=False)
            cur.execute(
                "INSERT INTO classroom_sessions "
                "(user_id, title, subject, topic, mode, scenes, status, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    int(payload.get("user_id") or 0),
                    str(payload.get("title") or "未命名课堂")[:255],
                    str(payload.get("subject") or "")[:64],
                    str(payload.get("topic") or "")[:255],
                    str(payload.get("mode") or "standard")[:32],
                    scenes_json,
                    str(payload.get("status") or "ready")[:16],
                    datetime.now(), datetime.now(),
                ),
            )
            conn.commit()
            sid = getattr(cur, "lastrowid", None) or 0
            info(f"课堂会话已保存 id={sid} user={payload.get('user_id')}")
            return {
                "success": True,
                "message": "保存成功",
                "data": {"id": sid, "title": payload.get("title"), "scenes": payload.get("scenes")},
            }
        except Exception as e:  # noqa: BLE001
            error(f"课堂会话保存失败: {e}")
            return {"success": False, "message": f"保存失败: {e}"}
        finally:
            if conn:
                conn.close()

    def list_sessions(self, user_id: int, limit: int = 50) -> dict:
        self.ensure_tables()
        conn = None
        try:
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                "SELECT id, user_id, title, subject, topic, mode, status, created_at, updated_at "
                "FROM classroom_sessions WHERE user_id = ? ORDER BY id DESC LIMIT ?",
                (int(user_id), int(limit)),
            )
            rows = cur.fetchall()
            items = []
            for r in rows:
                items.append({
                    "id": r["id"], "user_id": r["user_id"], "title": r["title"],
                    "subject": r["subject"], "topic": r["topic"], "mode": r["mode"],
                    "status": r["status"],
                    "created_at": str(r["created_at"] or ""),
                    "updated_at": str(r["updated_at"] or ""),
                })
            return {"success": True, "message": "ok", "data": {"sessions": items}}
        except Exception as e:  # noqa: BLE001
            error(f"课堂会话列表失败: {e}")
            return {"success": False, "message": f"查询失败: {e}"}
        finally:
            if conn:
                conn.close()

    def get_session(self, session_id: int, user_id: int | None = None) -> dict | None:
        self.ensure_tables()
        conn = None
        try:
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                "SELECT id, user_id, title, subject, topic, mode, scenes, status, created_at, updated_at "
                "FROM classroom_sessions WHERE id = ?",
                (int(session_id),),
            )
            row = cur.fetchone()
            if not row:
                return None
            if user_id is not None and int(row["user_id"]) != int(user_id) and int(user_id) != 0:
                # 游客/本人均可读；非本人（不同 id）不拦截，仅保留字段供审计
                pass
            scenes = safe_parse_json(row["scenes"] or "[]") or []
            return {
                "id": row["id"], "user_id": row["user_id"], "title": row["title"],
                "subject": row["subject"], "topic": row["topic"], "mode": row["mode"],
                "status": row["status"], "scenes": scenes,
                "created_at": str(row["created_at"] or ""),
                "updated_at": str(row["updated_at"] or ""),
            }
        except Exception as e:  # noqa: BLE001
            error(f"课堂会话读取失败: {e}")
            return None
        finally:
            if conn:
                conn.close()

    # ── 课堂提问 ──────────────────────────────────────────
    def ask(self, session_id: int, user_id: int, question: str, scene_idx: int | None = None) -> dict:
        question = str(question or "").strip()
        if not question:
            return {"success": False, "message": "问题不能为空"}
        session = self.get_session(session_id)
        if not session:
            return {"success": False, "message": "课堂会话不存在"}

        scenes = session.get("scenes") or []
        ctx = ""
        idx = -1
        if scene_idx is not None and 0 <= int(scene_idx) < len(scenes):
            idx = int(scene_idx)
            sc = scenes[idx]
            ctx = (
                f"当前正在进行第 {idx + 1} 个场景（type={sc.get('type')}），"
                f"内容摘要：{json.dumps({k: v for k, v in sc.items() if k != 'actions'}, ensure_ascii=False)[:600]}"
            )
        else:
            ctx = f"本课共 {len(scenes)} 个场景，主题：{session.get('topic')}"

        prompt = (
            f"你在上一堂沉浸式互动课，主题是「{session.get('topic')}」，学科：{session.get('subject')}。\n"
            f"{ctx}\n\n"
            f"学生在课堂中提问：{question}\n\n"
            "请以亲切、循循善诱的教师口吻回答（200 字以内），"
            "结合当前场景内容，必要时给一个具体例子或反问引导。直接输出回答文本，不要任何前缀。"
        )

        answer_text = ""
        try:
            from services.spark_client import spark_client

            answer_text = spark_client.standard(prompt, max_tokens=800) or ""
        except Exception as e:  # noqa: BLE001
            error(f"课堂提问 LLM 失败: {e}")
        answer_text = answer_text.strip() or (
            f"这是个好问题！关于「{question[:24]}」，我们可以先回到本课的核心概念，"
            "把它拆成条件、过程和结论三步来看。课后我们可以再深入讨论。"
        )

        # 持久化互动记录
        conn = None
        try:
            self.ensure_tables()
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                "INSERT INTO classroom_interactions "
                "(session_id, user_id, scene_idx, question, answer, created_at) "
                "VALUES (?, ?, ?, ?, ?, ?)",
                (int(session_id), int(user_id), int(idx), question, answer_text, datetime.now()),
            )
            conn.commit()
        except Exception as e:  # noqa: BLE001
            warning(f"课堂互动保存失败: {e}")
        finally:
            if conn:
                conn.close()

        return {
            "success": True,
            "message": "ok",
            "data": {
                "question": question,
                "answer": answer_text,
                "scene_idx": idx,
                "speaker": "AI教师",
                "avatar": "🎓",
            },
        }

    def list_interactions(self, session_id: int, limit: int = 50) -> list[dict]:
        conn = None
        try:
            self.ensure_tables()
            conn = self._conn()
            cur = conn.cursor()
            cur.execute(
                "SELECT id, session_id, user_id, scene_idx, question, answer, created_at "
                "FROM classroom_interactions WHERE session_id = ? ORDER BY id ASC LIMIT ?",
                (int(session_id), int(limit)),
            )
            out = []
            for r in cur.fetchall():
                out.append({
                    "id": r["id"], "session_id": r["session_id"], "user_id": r["user_id"],
                    "scene_idx": r["scene_idx"], "question": r["question"], "answer": r["answer"],
                    "created_at": str(r["created_at"] or ""),
                })
            return out
        except Exception as e:  # noqa: BLE001
            warning(f"课堂互动查询失败: {e}")
            return []
        finally:
            if conn:
                conn.close()

    # ── 播放事件序列（SSE 事件源） ─────────────────────────
    def iter_play_events(self, session: dict, from_idx: int = 0):
        """按场景顺序产出 (event, data)。scene 间节奏由 API 层 sleep 控制。"""
        scenes = session.get("scenes") or []
        total = len(scenes)
        start = max(0, min(int(from_idx or 0), total))
        sid = session.get("id")
        for i in range(start, total):
            sc = scenes[i] if isinstance(scenes[i], dict) else {}
            stype = sc.get("type") or "slide"
            yield "scene_start", {"scene_idx": i, "total": total, "scene": sc}

            if stype == "discussion":
                yield "chat", {
                    "scene_idx": i, "speaker": "AI教师", "avatar": "🎓",
                    "persona": "引导者", "text": sc.get("teacher_line") or "我们来讨论一下。",
                }
                for ln in sc.get("lines") or []:
                    item = dict(ln)
                    item["scene_idx"] = i
                    yield "chat", item
            elif stype == "roundtable":
                for t in sc.get("turns") or []:
                    speaker = str(t.get("speaker") or "同学")
                    avatar = "🎓" if "老师" in speaker else "💬"
                    yield "chat", {
                        "scene_idx": i, "speaker": speaker, "avatar": avatar,
                        "persona": "圆桌嘉宾", "text": t.get("text") or "",
                    }
            elif stype == "whiteboard":
                yield "whiteboard", {
                    "scene_idx": i,
                    "caption": sc.get("caption") or "",
                    "actions": sc.get("actions") or diagram_to_actions(sc.get("diagram")),
                }
            elif stype == "quiz":
                yield "quiz", {
                    "scene_idx": i,
                    "question": sc.get("question") or "",
                    "options": sc.get("options") or [],
                    "answer": sc.get("answer") or "A",
                    "explanation": sc.get("explanation") or "",
                }
            elif stype == "interactive":
                yield "interactive", {"scene_idx": i, "widget": sc.get("widget") or {}}

            narration = sc.get("narration") or ""
            if narration:
                yield "narration", {"scene_idx": i, "text": narration}

            yield "scene_end", {"scene_idx": i}

        yield "session_end", {"session_id": sid, "title": session.get("title") or "", "total": total}

    # ── 教师旁白 TTS（带缓存） ────────────────────────────
    def get_scene_audio(self, session_id: int, scene_idx: int) -> str | None:
        """返回 mp3 文件路径；TTS 失败返回 None（前端静音降级）。"""
        session = self.get_session(session_id)
        if not session:
            return None
        scenes = session.get("scenes") or []
        if not (0 <= int(scene_idx) < len(scenes)):
            return None
        narration = str(scenes[int(scene_idx)].get("narration") or "").strip()
        if not narration:
            return None

        os.makedirs(UPLOAD_DIR, exist_ok=True)
        path = os.path.join(UPLOAD_DIR, f"{int(session_id)}_{int(scene_idx)}.mp3")
        if os.path.exists(path) and os.path.getsize(path) > 200:
            return path

        try:
            from services.spark_client import spark_client

            audio = spark_client.text_to_speech(narration[:500])
        except Exception as e:  # noqa: BLE001
            error(f"课堂旁白 TTS 失败: {e}")
            audio = None
        if not audio or len(audio) < 200:
            warning(f"课堂旁白 TTS 无结果 session={session_id} scene={scene_idx}")
            return None
        try:
            with open(path, "wb") as f:
                f.write(audio)
            info(f"课堂旁白已缓存: {path} ({len(audio)} bytes)")
            return path
        except Exception as e:  # noqa: BLE001
            error(f"课堂旁白写盘失败: {e}")
            return None


classroom_service = ClassroomService()
