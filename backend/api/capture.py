"""
随身采集 API — 手机拍板书/讲义/错题/笔记 → 识别 → 结构化 → 入知识库

前端入口：<input type="file" accept="image/*" capture="environment"> 即拍即传。
"""

from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from backend.dependencies import require_auth
from backend.schemas.models import BaseResponse
from services import capture_service

router = APIRouter()

MAX_IMAGE_SIZE = 15 * 1024 * 1024
ALLOWED_IMAGE_EXT = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}

_MEDIA = {
    ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png",
    ".bmp": "image/bmp", ".webp": "image/webp",
}


async def _read_image(file: UploadFile) -> bytes:
    ext = Path(file.filename or "").suffix.lower()
    if ext and ext not in ALLOWED_IMAGE_EXT:
        raise HTTPException(status_code=400, detail="仅支持 jpg/png/bmp/webp 图片")
    data = await file.read()
    if len(data) > MAX_IMAGE_SIZE:
        raise HTTPException(status_code=400, detail="图片不能超过 15MB")
    if not data:
        raise HTTPException(status_code=400, detail="图片内容为空")
    return data


@router.post("/ingest", response_model=BaseResponse)
async def ingest_capture(
    file: UploadFile = File(...),
    kind: str = Form("board"),
    title: str = Form(""),
    subject: str = Form(""),
    pin_review: bool = Form(False),
    user: dict = Depends(require_auth),
):
    """拍摄采集：上传图片 → OCR/视觉识别 → 结构化 → 写入 RAG 知识库"""
    data = await _read_image(file)
    result = capture_service.ingest(
        user_id=user["id"],
        image_bytes=data,
        filename=file.filename or "",
        kind=kind,
        title=title,
        subject=subject,
        pin_review=pin_review,
    )
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
        error=result.get("error"),
    )


@router.get("/list", response_model=BaseResponse)
def list_captures(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    kind: str = Query(""),
    user: dict = Depends(require_auth),
):
    """我的采集列表"""
    result = capture_service.list_captures(user["id"], limit=limit, offset=offset, kind=kind)
    return BaseResponse(success=True, data=result.get("data"))


@router.get("/{capture_id}", response_model=BaseResponse)
def get_capture(capture_id: int, user: dict = Depends(require_auth)):
    """采集详情（含识别正文）"""
    row = capture_service.get_capture(capture_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="采集不存在或无权限")
    return BaseResponse(success=True, data=row)


@router.get("/{capture_id}/image")
def get_capture_image(capture_id: int, user: dict = Depends(require_auth)):
    """查看采集原图"""
    row = capture_service.get_capture(capture_id, user["id"])
    if not row or not row.get("image_path"):
        raise HTTPException(status_code=404, detail="图片不存在")
    p = Path(row["image_path"])
    if not p.exists():
        raise HTTPException(status_code=404, detail="图片文件缺失")
    return FileResponse(str(p), media_type=_MEDIA.get(p.suffix.lower(), "image/jpeg"))


@router.post("/{capture_id}/review", response_model=BaseResponse)
def pin_review(capture_id: int, user: dict = Depends(require_auth)):
    """把该条采集挂入待复习清单（多端可见）"""
    row = capture_service.get_capture(capture_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="采集不存在或无权限")
    from services.sync_service import sync_service

    result = sync_service.add_review_item(
        user["id"],
        {
            "source": "capture",
            "ref_id": row["id"],
            "title": row.get("title") or "",
            "kind": row.get("kind") or "",
        },
    )
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
        error=result.get("error"),
    )


@router.delete("/{capture_id}", response_model=BaseResponse)
def delete_capture(capture_id: int, user: dict = Depends(require_auth)):
    """删除采集（连同知识库文档与图片）"""
    result = capture_service.delete_capture(capture_id, user["id"])
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        error=result.get("error"),
    )
