"""
多设备学习状态同步 API — 手机采集 → 云端 → Web 接着学

- GET  /api/sync/state  取当前状态（最后位置 + 待复习清单 + 到期错题提醒）
- PUT  /api/sync/state  上报当前学习位置
- POST /api/sync/review / DELETE /api/sync/review/{review_id}  待复习清单增删
"""

from fastapi import APIRouter, Body, Depends

from backend.dependencies import require_auth
from backend.schemas.models import BaseResponse
from services.sync_service import sync_service

router = APIRouter()


@router.get("/state", response_model=BaseResponse)
def get_state(user: dict = Depends(require_auth)):
    """读取跨设备接续状态"""
    result = sync_service.get_state(user["id"])
    return BaseResponse(success=True, data=result.get("data"))


@router.put("/state", response_model=BaseResponse)
def update_state(payload: dict = Body(...), user: dict = Depends(require_auth)):
    """上报当前学习位置（路由/标题/细粒度位置）"""
    route = str(payload.get("route") or "").strip()
    if not route:
        return BaseResponse(success=False, message="缺少 route", error="missing_route")
    result = sync_service.update_position(
        user["id"],
        route=route,
        title=str(payload.get("title") or ""),
        position=payload.get("position") or {},
        device_id=str(payload.get("device_id") or ""),
    )
    return BaseResponse(success=result.get("success", False), message=result.get("message", ""))


@router.post("/review", response_model=BaseResponse)
def add_review(payload: dict = Body(...), user: dict = Depends(require_auth)):
    """加入待复习清单"""
    result = sync_service.add_review_item(user["id"], payload)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
        error=result.get("error"),
    )


@router.delete("/review/{review_id}", response_model=BaseResponse)
def remove_review(review_id: str, user: dict = Depends(require_auth)):
    """移出待复习清单"""
    result = sync_service.remove_review_item(user["id"], review_id)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )
