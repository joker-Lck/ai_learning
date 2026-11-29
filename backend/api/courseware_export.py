"""
课件导出 API — PPTX / 离线 HTML / MP4
"""
from pathlib import Path

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse

from backend.dependencies import get_current_user
from backend.schemas.models import BaseResponse
from core.logger import info, warning
from services.courseware_export_service import courseware_export_service

router = APIRouter(prefix="/courseware", tags=["课件导出"])

_EXPORT_DIR = Path("exports")


@router.post("/export", response_model=BaseResponse)
def export_courseware(input_data: dict, user: dict = Depends(get_current_user)):
    """
    导出课件

    请求体:
    {
        "slides": {...}  |  "session_scenes": [...]  |  "session_id": 12,
        "title": "函数的概念",
        "format": "pptx" | "html" | "mp4",
        "style": "amber",            // 可选
        "with_narration": true,      // 可选，TTS 配音
        "student_version": false     // 可选，PPTX 学生版（答案隐藏）
    }
    返回 data: {export_id, file_path, download_url, ...}
    """
    title = (input_data.get("title") or "").strip()
    fmt = str(input_data.get("format") or "").strip().lower()
    if not title:
        return BaseResponse(success=False, message="标题不能为空")
    if fmt not in ("pptx", "html", "mp4"):
        return BaseResponse(success=False, message="format 必须为 pptx/html/mp4")

    info(f"用户 {user['id']} 导出课件: {title} [{fmt}]")
    result = courseware_export_service.export(input_data, user_id=user.get("id", 0) or 0)
    return BaseResponse(
        success=bool(result.get("success")),
        message=result.get("message", ""),
        data=result,
    )


@router.get("/exports", response_model=BaseResponse)
def list_exports(user: dict = Depends(get_current_user)):
    """我的导出记录列表"""
    records = courseware_export_service.list_export_records(user.get("id", 0) or 0)
    return BaseResponse(success=True, data={"exports": records})


@router.get("/{export_id}/download")
def download_export(export_id: int, format: str = "", user: dict = Depends(get_current_user)):
    """
    下载导出产物（兼容前端 getCoursewareDownloadUrl: /api/courseware/{id}/download?format=...）
    """
    record = courseware_export_service.get_export_record(export_id)
    if not record:
        return BaseResponse(success=False, message="导出记录不存在")

    file_path = Path(record.get("file_path") or "")
    if not file_path.name or not file_path.exists() or not file_path.is_file():
        warning(f"导出文件缺失: {record.get('file_path')}")
        return BaseResponse(success=False, message="导出文件不存在或已被清理")

    # 仅允许下载 exports 目录内文件（防御路径穿越）
    try:
        resolved = file_path.resolve()
        export_root = _EXPORT_DIR.resolve()
        if export_root not in resolved.parents and resolved.parent != export_root:
            warning(f"拒绝越界下载: {resolved}")
            return BaseResponse(success=False, message="非法文件路径")

        media = "application/octet-stream"
        suffix = resolved.suffix.lower()
        if suffix == ".pptx":
            media = "application/vnd.openxmlformats-officedocument.presentationml.presentation"
        elif suffix == ".html":
            media = "text/html; charset=utf-8"
        elif suffix == ".mp4":
            media = "video/mp4"
        elif suffix == ".zip":
            media = "application/zip"

        return FileResponse(
            path=str(resolved),
            filename=resolved.name,
            media_type=media,
        )
    except Exception as e:
        warning(f"下载失败 export_id={export_id}: {e}")
        return BaseResponse(success=False, message=f"下载失败: {e}")
