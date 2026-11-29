# -*- coding: utf-8 -*-
"""沉浸式互动课堂 API — 生成 / 会话 / SSE 播放 / 课堂提问 / 旁白音频

路由前缀 /classroom（由主会话注册到 /api/classroom）。
"""

from __future__ import annotations

import asyncio
import json

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import FileResponse, StreamingResponse

from backend.dependencies import get_current_user
from backend.schemas.models import BaseResponse
from core.logger import error, info
from services.classroom_service import classroom_service

router = APIRouter(prefix="/classroom", tags=["沉浸式课堂"])


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


# ─────────────────────────────────────────────
# 课堂生成
# ─────────────────────────────────────────────
@router.post("/generate", response_model=BaseResponse)
def generate_classroom(input_data: dict, user: dict = Depends(get_current_user)):
    """生成沉浸式互动课堂脚本并创建会话。

    请求体: {topic, subject?, grade?, duration_minutes?, mode?: standard|deep_interactive}
    """
    topic = str(input_data.get("topic") or "").strip()
    if not topic:
        return BaseResponse(success=False, message="课堂主题不能为空")
    params = {
        "topic": topic,
        "subject": input_data.get("subject"),
        "grade": input_data.get("grade"),
        "duration_minutes": input_data.get("duration_minutes"),
        "mode": input_data.get("mode"),
        "user_id": user.get("id", 0),
    }
    result = classroom_service.generate(params)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


# ─────────────────────────────────────────────
# 会话管理
# ─────────────────────────────────────────────
@router.get("/sessions", response_model=BaseResponse)
def list_sessions(user: dict = Depends(get_current_user)):
    """我的课堂会话列表（按创建时间倒序）。"""
    result = classroom_service.list_sessions(int(user.get("id", 0)))
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


@router.get("/sessions/{session_id}", response_model=BaseResponse)
def get_session(session_id: int, user: dict = Depends(get_current_user)):
    """课堂会话全量 JSON（含 scenes、白板 actions、互动 widget）。"""
    session = classroom_service.get_session(session_id, int(user.get("id", 0)))
    if not session:
        return BaseResponse(success=False, message="课堂会话不存在")
    session["interactions"] = classroom_service.list_interactions(session_id)
    return BaseResponse(success=True, message="ok", data=session)


# ─────────────────────────────────────────────
# SSE 播放
# ─────────────────────────────────────────────
@router.get("/sessions/{session_id}/play")
async def play_session(
    session_id: int,
    from_idx: int = Query(0, ge=0, description="起始场景下标"),
    user: dict = Depends(get_current_user),
):
    """SSE 按场景顺序推送播放事件。

    event: scene_start / chat / whiteboard / quiz / interactive / narration / scene_end / session_end
    data:  JSON
    """
    session = classroom_service.get_session(session_id, int(user.get("id", 0)))
    if not session:
        raise HTTPException(status_code=404, detail="课堂会话不存在")

    info(f"课堂播放 SSE: session={session_id} user={user.get('id')} from={from_idx}")

    async def event_generator():
        pending_chat_gap = False
        for event, data in classroom_service.iter_play_events(session, from_idx=from_idx):
            if event == "chat" and pending_chat_gap:
                await asyncio.sleep(0.25)
            yield _sse(event, data)
            pending_chat_gap = event == "chat"
            if event == "scene_end":
                pending_chat_gap = False
                await asyncio.sleep(0.3)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


# ─────────────────────────────────────────────
# 课堂提问
# ─────────────────────────────────────────────
@router.post("/sessions/{session_id}/ask", response_model=BaseResponse)
def ask_in_class(
    session_id: int,
    input_data: dict,
    user: dict = Depends(get_current_user),
):
    """课堂中向 AI 教师提问（带当前场景上下文）。

    请求体: {question, scene_idx?}
    """
    question = str(input_data.get("question") or "").strip()
    scene_idx = input_data.get("scene_idx")
    try:
        scene_idx = int(scene_idx) if scene_idx is not None else None
    except (TypeError, ValueError):
        scene_idx = None
    result = classroom_service.ask(
        session_id, int(user.get("id", 0)), question, scene_idx
    )
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


# ─────────────────────────────────────────────
# 教师旁白音频
# ─────────────────────────────────────────────
@router.get("/sessions/{session_id}/scenes/{scene_idx}/audio")
def scene_audio(session_id: int, scene_idx: int, user: dict = Depends(get_current_user)):
    """教师旁白 mp3（缓存于 uploads/classroom/）。TTS 失败返回 404，前端静音降级。"""
    path = classroom_service.get_scene_audio(session_id, scene_idx)
    if not path:
        raise HTTPException(status_code=404, detail="旁白音频不可用")
    return FileResponse(path=path, media_type="audio/mpeg", filename=f"classroom_{session_id}_{scene_idx}.mp3")
