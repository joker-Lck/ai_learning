"""
PBL 项目式学习 API — 项目创建 / 里程碑推进 / AI 导师对话（SSE）/ 结项评审
"""

import json

from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse

from backend.dependencies import get_current_user
from backend.schemas.models import BaseResponse
from core.logger import error, info
from services.pbl_service import pbl_service

router = APIRouter(prefix="/pbl", tags=["PBL项目式学习"])


# ==================== A. 创建项目 ====================


@router.post("/projects", response_model=BaseResponse)
def create_project(input_data: dict, user: dict = Depends(get_current_user)):
    """
    创建 PBL 项目（LLM 生成项目计划）

    请求体:
    {
        "topic": "主题（必填）",
        "subject": "学科（可选）",
        "goal": "学习目标（可选）",
        "weeks": 2,                          // 周期，可选
        "difficulty": "beginner|intermediate|advanced"  // 可选
    }
    """
    user_id = user["id"]
    info(f"用户 {user_id} 创建 PBL 项目: {input_data.get('topic')}")
    result = pbl_service.create_project(user_id, input_data or {})
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


# ==================== B. 查询 ====================


@router.get("/projects", response_model=BaseResponse)
def list_projects(user: dict = Depends(get_current_user)):
    """我的 PBL 项目列表"""
    result = pbl_service.list_projects(user["id"])
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


@router.get("/projects/{project_id}", response_model=BaseResponse)
def get_project(project_id: int, user: dict = Depends(get_current_user)):
    """项目详情（含计划、里程碑、消息、结项报告）"""
    result = pbl_service.get_project(project_id, user["id"])
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


# ==================== C. 里程碑推进 ====================


@router.put("/projects/{project_id}/milestones/{idx}", response_model=BaseResponse)
def update_milestone(project_id: int, idx: int, input_data: dict,
                     user: dict = Depends(get_current_user)):
    """
    更新里程碑状态 / 笔记 / 交付物（完成时自动重算项目进度）

    请求体:
    {
        "status": "pending|in_progress|done",   // 可选
        "notes": "阶段笔记",                     // 可选
        "deliverable_text": "交付物内容"          // 可选
    }
    """
    patch = {
        "status": input_data.get("status"),
        "notes": input_data.get("notes"),
        "deliverable_text": input_data.get("deliverable_text"),
    }
    result = pbl_service.update_milestone(project_id, user["id"], idx, patch)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


@router.post("/projects/{project_id}/milestones/{idx}/chat")
def milestone_chat(project_id: int, idx: int, input_data: dict,
                   user: dict = Depends(get_current_user)):
    """
    AI 导师对话（SSE 流式输出）

    请求体:
    {
        "message": "学生提问内容"
    }

    SSE 事件:
    - data: {"type": "chunk", "content": "..."}
    - data: {"type": "done",  "content": "完整回复"}
    """
    message = str(input_data.get("message") or "").strip()
    if not message:
        return BaseResponse(success=False, message="消息内容不能为空")

    user_id = user["id"]
    info(f"用户 {user_id} PBL 导师对话: project={project_id} milestone={idx}")

    def event_generator():
        full: list[str] = []
        try:
            for chunk in pbl_service.mentor_chat_stream(project_id, user_id, idx, message):
                if chunk:
                    full.append(chunk)
                    yield f"data: {json.dumps({'type': 'chunk', 'content': chunk}, ensure_ascii=False)}\n\n"
            yield f"data: {json.dumps({'type': 'done', 'content': ''.join(full)}, ensure_ascii=False)}\n\n"
        except Exception as e:
            error(f"PBL 导师 SSE 推送失败: {e}")
            yield f"data: {json.dumps({'type': 'error', 'content': str(e)}, ensure_ascii=False)}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/projects/{project_id}/messages", response_model=BaseResponse)
def get_messages(project_id: int,
                 milestone_idx: int | None = Query(default=None),
                 user: dict = Depends(get_current_user)):
    """查询项目对话消息（可按里程碑过滤）"""
    result = pbl_service.get_messages(project_id, user["id"], milestone_idx)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


# ==================== D. 结项评审 ====================


@router.post("/projects/{project_id}/review", response_model=BaseResponse)
def generate_review(project_id: int, user: dict = Depends(get_current_user)):
    """生成结项评审报告（LLM 生成，坏 JSON 兜底默认报告）"""
    info(f"用户 {user['id']} 生成 PBL 结项报告: project={project_id}")
    result = pbl_service.generate_review(project_id, user["id"])
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )
