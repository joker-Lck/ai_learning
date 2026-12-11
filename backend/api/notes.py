"""
手写笔记 API — 触控手写笔迹存档、结构化、关联讲解内容
"""

from pathlib import Path

from fastapi import APIRouter, Body, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse

from backend.dependencies import require_auth
from backend.schemas.models import BaseResponse
from services import note_service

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


@router.post("", response_model=BaseResponse)
async def create_note(
    file: UploadFile | None = File(None),
    title: str = Form(""),
    note_text: str = Form(""),
    strokes: str = Form("[]"),
    linked_resource_id: str = Form(""),
    linked_resource_title: str = Form(""),
    knowledge_points: str = Form("[]"),
    pin_review: bool = Form(False),
    user: dict = Depends(require_auth),
):
    """新建手写笔记（multipart：笔迹 JSON + 可选渲染图 + 关联资源）"""
    import json

    try:
        strokes_obj = json.loads(strokes) if strokes else []
    except Exception:
        strokes_obj = []
    try:
        kps = json.loads(knowledge_points) if knowledge_points else []
    except Exception:
        kps = []
    if not isinstance(kps, list):
        kps = []

    res_id = None
    if str(linked_resource_id).strip().isdigit():
        res_id = int(linked_resource_id)

    image_bytes = await _read_image(file) if file and file.filename else None

    result = note_service.create_note(
        user_id=user["id"],
        title=title,
        note_text=note_text,
        strokes=strokes_obj,
        image_bytes=image_bytes,
        filename=(file.filename if file else "") or "",
        linked_resource_id=res_id,
        linked_resource_title=linked_resource_title,
        knowledge_points=kps,
    )
    if result.get("success") and pin_review:
        try:
            from services.sync_service import sync_service

            sync_service.add_review_item(
                user["id"],
                {"source": "note", "ref_id": result["data"]["id"], "title": result["data"]["title"]},
            )
        except Exception:
            pass
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
        error=result.get("error"),
    )


@router.get("/list", response_model=BaseResponse)
def list_notes(
    limit: int = Query(20, ge=1, le=100),
    offset: int = Query(0, ge=0),
    user: dict = Depends(require_auth),
):
    result = note_service.list_notes(user["id"], limit=limit, offset=offset)
    return BaseResponse(success=True, data=result.get("data"))


@router.get("/{note_id}", response_model=BaseResponse)
def get_note(note_id: int, user: dict = Depends(require_auth)):
    row = note_service.get_note(note_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="笔记不存在或无权限")
    return BaseResponse(success=True, data=row)


@router.get("/{note_id}/image")
def get_note_image(note_id: int, user: dict = Depends(require_auth)):
    row = note_service.get_note(note_id, user["id"])
    if not row or not row.get("image_path"):
        raise HTTPException(status_code=404, detail="图片不存在")
    p = Path(row["image_path"])
    if not p.exists():
        raise HTTPException(status_code=404, detail="图片文件缺失")
    return FileResponse(str(p), media_type=_MEDIA.get(p.suffix.lower(), "image/png"))


@router.put("/{note_id}", response_model=BaseResponse)
def update_note(note_id: int, payload: dict = Body(...), user: dict = Depends(require_auth)):
    """更新笔记（标题/正文/笔迹/关联资源/知识点）"""
    result = note_service.update_note(note_id, user["id"], **payload)
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        error=result.get("error"),
    )


@router.post("/{note_id}/review", response_model=BaseResponse)
def pin_review(note_id: int, user: dict = Depends(require_auth)):
    row = note_service.get_note(note_id, user["id"])
    if not row:
        raise HTTPException(status_code=404, detail="笔记不存在或无权限")
    from services.sync_service import sync_service

    result = sync_service.add_review_item(
        user["id"],
        {"source": "note", "ref_id": row["id"], "title": row.get("title") or ""},
    )
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        data=result.get("data"),
    )


@router.delete("/{note_id}", response_model=BaseResponse)
def delete_note(note_id: int, user: dict = Depends(require_auth)):
    result = note_service.delete_note(note_id, user["id"])
    return BaseResponse(
        success=result.get("success", False),
        message=result.get("message", ""),
        error=result.get("error"),
    )
