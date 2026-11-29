"""
模型插槽管理 API — 查看/热切换 provider 与模型（换模型不改代码）
"""
from fastapi import APIRouter, Depends

from backend.dependencies import get_current_user
from backend.schemas.models import BaseResponse
from core.logger import info
from services.model_registry import model_registry

router = APIRouter(prefix="/models", tags=["模型插槽"])


@router.get("/slots", response_model=BaseResponse)
def list_slots(user: dict = Depends(get_current_user)):
    """列出全部槽位绑定（密钥脱敏）"""
    return BaseResponse(success=True, data={"slots": model_registry.list_slots()})


@router.get("/providers", response_model=BaseResponse)
def list_providers(user: dict = Depends(get_current_user)):
    """列出全部 provider"""
    return BaseResponse(success=True, data={"providers": model_registry.list_providers()})


@router.put("/slots/{slot_name}", response_model=BaseResponse)
def update_slot(slot_name: str, input_data: dict, user: dict = Depends(get_current_user)):
    """
    更新槽位绑定

    请求体: {"provider": "mimo", "model": "mimo-v2.5-pro"}
    """
    provider = (input_data.get("provider") or "").strip()
    model = (input_data.get("model") or "").strip()
    try:
        binding = model_registry.set_slot(slot_name, provider, model)
    except ValueError as e:
        return BaseResponse(success=False, message=str(e))
    info(f"用户 {user['id']} 切换模型槽位 {slot_name} -> {provider}:{model}")
    return BaseResponse(success=True, message="槽位已更新", data=binding)


@router.post("/providers", response_model=BaseResponse)
def upsert_provider(input_data: dict, user: dict = Depends(get_current_user)):
    """
    新增/更新 provider

    请求体: {"name": "local", "base_url": "http://127.0.0.1:11434/v1",
            "api_key_env": "LOCAL_LLM_API_KEY", "fallback_api_key_env": "MIMO_API_KEY"}
    """
    name = (input_data.get("name") or "").strip()
    base_url = (input_data.get("base_url") or "").strip()
    try:
        prov = model_registry.set_provider(
            name=name,
            base_url=base_url,
            api_key_env=input_data.get("api_key_env"),
            api_key=input_data.get("api_key"),
            fallback_api_key_env=input_data.get("fallback_api_key_env"),
        )
    except ValueError as e:
        return BaseResponse(success=False, message=str(e))
    return BaseResponse(success=True, message="provider 已保存", data=prov)


@router.post("/reload", response_model=BaseResponse)
def reload_config(user: dict = Depends(get_current_user)):
    """强制重新加载 config/model_slots.yaml"""
    model_registry.reload()
    return BaseResponse(success=True, message="已重新加载", data={"slots": model_registry.list_slots()})
