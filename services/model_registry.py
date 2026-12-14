"""
模型插槽注册中心 — 换模型只改 config/model_slots.yaml（或调 API），不改代码

设计对齐 OpenMAIC 的 provider/slot 配置：
  providers —— 接入点（base_url + 密钥来源）
  slots     —— 用途（llm/vision/image/tts/...）→ provider + model

运行时行为：
  · 首次访问加载 YAML，之后按文件 mtime 热更新
  · 密钥只从环境变量解析（api_key_env / fallback_api_key_env），也支持直接写 api_key
  · base_url 支持 ${VAR} / ${VAR:-default} 插值
  · 未配置 YAML 或槽位缺失时回退到 .env（MIMO_*），保证旧配置零迁移可用
"""

from __future__ import annotations

import os
import re
import threading
from dataclasses import dataclass
from typing import Any, Optional

import yaml
from dotenv import load_dotenv

from core.logger import info, warning

load_dotenv(override=True)

_BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CONFIG_PATH = os.path.join(_BASE_DIR, "config", "model_slots.yaml")

# 槽位 → 旧 .env 变量兜底映射
_ENV_FALLBACK: dict[str, dict[str, str]] = {
    "llm": {"model": "MIMO_MODEL", "base_url": "MIMO_BASE_URL", "api_key": "MIMO_API_KEY"},
    "llm_fast": {"model": "MIMO_MODEL", "base_url": "MIMO_BASE_URL", "api_key": "MIMO_API_KEY"},
    "llm_deep": {"model": "MIMO_MODEL", "base_url": "MIMO_BASE_URL", "api_key": "MIMO_API_KEY"},
    "vision": {"model": "MIMO_VISION_MODEL", "base_url": "MIMO_CLOUD_BASE_URL", "api_key": "MIMO_CLOUD_API_KEY"},
    "image": {"model": "MIMO_IMAGE_MODEL", "base_url": "MIMO_CLOUD_BASE_URL", "api_key": "MIMO_CLOUD_API_KEY"},
    "tts": {"model": "MIMO_TTS_MODEL", "base_url": "MIMO_CLOUD_BASE_URL", "api_key": "MIMO_CLOUD_API_KEY"},
    "ocr": {"model": "MIMO_OCR_MODEL", "base_url": "MIMO_CLOUD_BASE_URL", "api_key": "MIMO_CLOUD_API_KEY"},
}

# vision/image/tts/ocr 未配置云端密钥时回退主密钥
_CLOUD_KEY_FALLBACK = ("MIMO_CLOUD_API_KEY", "MIMO_API_KEY")
_CLOUD_URL_FALLBACK = ("MIMO_CLOUD_BASE_URL", "MIMO_BASE_URL")

_VAR_RE = re.compile(r"\$\{([A-Za-z_][A-Za-z0-9_]*)(?::-([^}]*))?\}")

DEFAULT_CONFIG: dict[str, Any] = {
    "providers": {
        "mimo": {"base_url": "https://api.xiaomimimo.com/v1", "api_key_env": "MIMO_API_KEY"},
    },
    "slots": {
        "llm": {"provider": "mimo", "model": "mimo-v2.6-pro"},
        "llm_fast": {"provider": "mimo", "model": "mimo-v2.6-pro"},
        "llm_deep": {"provider": "mimo", "model": "mimo-v2.6-pro"},
        "vision": {"provider": "mimo", "model": "mimo-v2.6-pro"},
        "image": {"provider": "mimo", "model": "mimo-image"},
        "tts": {"provider": "mimo", "model": "mimo-tts"},
        "ocr": {"provider": "mimo", "model": "mimo-ocr"},
    },
}


@dataclass
class SlotBinding:
    """解析后的槽位绑定（可直接喂给 OpenAI 客户端）"""

    slot: str
    provider: str
    model: str
    base_url: str
    api_key: str
    source: str = "yaml"  # yaml | env-fallback

    @staticmethod
    def mask_key(key: str) -> str:
        """脱敏密钥：只保留 sk- 前缀，其余全部星号（不暴露尾部字符）"""
        if not key:
            return ""
        if len(key) <= 6:
            return "*" * len(key)
        return key[:3] + "*" * (len(key) - 3)

    def masked(self) -> dict[str, Any]:
        shown = self.mask_key(self.api_key)
        return {
            "slot": self.slot,
            "provider": self.provider,
            "model": self.model,
            "base_url": self.base_url,
            "api_key_masked": shown,
            "source": self.source,
        }


def _interp_env(value: str) -> str:
    """展开 ${VAR} / ${VAR:-default}"""

    def _rep(m: re.Match) -> str:
        name, default = m.group(1), m.group(2)
        return os.getenv(name) or (default if default is not None else "")

    return _VAR_RE.sub(_rep, value)


class ModelRegistry:
    """模型插槽注册中心（线程安全，mtime 热更新）"""

    _instance: Optional["ModelRegistry"] = None
    _lock = threading.Lock()

    def __new__(cls) -> "ModelRegistry":
        with cls._lock:
            if cls._instance is None:
                cls._instance = super().__new__(cls)
                cls._instance._config: dict[str, Any] = {}
                cls._instance._mtime: float = 0.0
                cls._instance._clients: dict[tuple, Any] = {}
            return cls._instance

    # ── 加载/持久化 ──────────────────────────────────────────
    def _load(self) -> dict[str, Any]:
        mtime = 0.0
        if os.path.exists(CONFIG_PATH):
            mtime = os.path.getmtime(CONFIG_PATH)
        if self._config and abs(mtime - self._mtime) < 1e-6:
            return self._config

        cfg: dict[str, Any] = {"providers": dict(DEFAULT_CONFIG["providers"]), "slots": {}}
        if os.path.exists(CONFIG_PATH):
            try:
                with open(CONFIG_PATH, encoding="utf-8") as f:
                    loaded = yaml.safe_load(f) or {}
                if isinstance(loaded.get("providers"), dict):
                    cfg["providers"].update(loaded["providers"])
                if isinstance(loaded.get("slots"), dict):
                    cfg["slots"].update(loaded["slots"])
            except Exception as e:  # YAML 坏了不要让整个服务起不来
                warning(f"model_slots.yaml 解析失败，使用默认配置: {e}")
        for name, binding in DEFAULT_CONFIG["slots"].items():
            cfg["slots"].setdefault(name, dict(binding))

        self._config = cfg
        self._mtime = mtime
        self._clients.clear()
        return cfg

    def reload(self) -> None:
        self._config = {}
        self._load()

    def _save(self) -> None:
        try:
            os.makedirs(os.path.dirname(CONFIG_PATH), exist_ok=True)
            header = (
                "# 模型插槽配置 — 运行时写回（由 PUT /api/models/slots 修改）\n"
                "# 密钥请用 api_key_env 引用环境变量，避免明文落盘\n"
            )
            with open(CONFIG_PATH, "w", encoding="utf-8", newline="\n") as f:
                f.write(header)
                yaml.safe_dump(self._config, f, allow_unicode=True, sort_keys=False)
            self._mtime = os.path.getmtime(CONFIG_PATH)
        except Exception as e:
            warning(f"model_slots.yaml 写回失败: {e}")

    # ── 解析 ────────────────────────────────────────────────
    def _resolve_provider(self, provider_name: str) -> tuple[str, str, str]:
        cfg = self._load()
        prov = (cfg.get("providers") or {}).get(provider_name) or {}
        base_url = _interp_env(str(prov.get("base_url") or "")) or os.getenv(
            "MIMO_BASE_URL", "https://api.xiaomimimo.com/v1"
        )

        api_key = ""
        key_env = prov.get("api_key_env")
        if key_env:
            api_key = os.getenv(str(key_env), "") or ""
        if not api_key and prov.get("fallback_api_key_env"):
            api_key = os.getenv(str(prov.get("fallback_api_key_env")), "") or ""
        if not api_key and prov.get("api_key"):
            api_key = str(prov.get("api_key"))
        return provider_name, base_url, api_key

    def resolve(self, slot: str) -> SlotBinding:
        """把槽位解析成可用的 (provider, model, base_url, api_key)"""
        cfg = self._load()
        binding = (cfg.get("slots") or {}).get(slot) or {}
        provider_name = str(binding.get("provider") or "mimo")
        model = str(binding.get("model") or "")
        provider, base_url, api_key = self._resolve_provider(provider_name)

        source = "yaml"
        fb = _ENV_FALLBACK.get(slot, {})
        if not model:
            model = os.getenv(fb.get("model", ""), "") or os.getenv("MIMO_MODEL", "mimo-v2.6-pro")
            source = "env-fallback"
        if not api_key:
            # 槽位级旧变量兜底
            for env_name in (fb.get("api_key"), *_CLOUD_KEY_FALLBACK):
                if env_name and os.getenv(env_name):
                    api_key = os.getenv(env_name)
                    break
        if not base_url or base_url == "https://api.xiaomimimo.com/v1":
            env_url = os.getenv(fb.get("base_url", ""), "") or (
                os.getenv(_CLOUD_URL_FALLBACK[0], "") or os.getenv(_CLOUD_URL_FALLBACK[1], "")
            )
            if env_url and provider_name != "mimo":
                base_url = env_url
        return SlotBinding(
            slot=slot,
            provider=provider,
            model=model,
            base_url=base_url,
            api_key=api_key,
            source=source,
        )

    def resolve_text_model(self) -> str:
        return self.resolve("llm").model

    def resolve_vision_model(self) -> str:
        return self.resolve("vision").model

    # ── OpenAI 客户端（按 provider+base_url 缓存） ─────────────
    def get_client(self, slot: str):
        from openai import OpenAI

        import httpx

        binding = self.resolve(slot)
        cache_key = (binding.provider, binding.base_url, binding.model)
        if cache_key in self._clients:
            return self._clients[cache_key]
        if not binding.api_key:
            raise RuntimeError(
                f"槽位 [{slot}] 的 API Key 未配置：provider={binding.provider}，"
                f"请在 .env 中设置对应环境变量或在 model_slots.yaml 配置 api_key_env"
            )
        client = OpenAI(
            api_key=binding.api_key,
            base_url=binding.base_url,
            timeout=90.0,  # float，避免 httpx / httpx2 Timeout 类型不兼容
            max_retries=3,
        )
        self._clients[cache_key] = client
        info(f"模型槽位 [{slot}] -> {binding.provider}:{binding.model} @ {binding.base_url}")
        return client

    def invalidate_clients(self) -> None:
        self._clients.clear()

    # ── 查询/更新（供 API 使用） ─────────────────────────────
    def list_slots(self) -> list[dict[str, Any]]:
        cfg = self._load()
        out = []
        for slot in sorted(cfg.get("slots", {}).keys()):
            try:
                out.append(self.resolve(slot).masked())
            except Exception as e:
                out.append({"slot": slot, "error": str(e)})
        return out

    def list_providers(self) -> list[dict[str, Any]]:
        cfg = self._load()
        out = []
        for name, prov in (cfg.get("providers") or {}).items():
            key_env = str(prov.get("api_key_env") or "")
            has_key = bool(prov.get("api_key")) or bool(os.getenv(key_env, "")) or bool(
                os.getenv(str(prov.get("fallback_api_key_env") or ""), "")
            )
            out.append(
                {
                    "name": name,
                    "base_url": _interp_env(str(prov.get("base_url") or "")),
                    "api_key_env": key_env,
                    "has_api_key": has_key,
                }
            )
        return out

    def set_slot(self, slot: str, provider: str, model: str) -> dict[str, Any]:
        cfg = self._load()
        if provider not in (cfg.get("providers") or {}):
            raise ValueError(f"provider [{provider}] 不存在，可选: {sorted(cfg.get('providers', {}).keys())}")
        if not model.strip():
            raise ValueError("model 不能为空")
        cfg.setdefault("slots", {})[slot] = {"provider": provider, "model": model.strip()}
        self._save()
        self.invalidate_clients()
        info(f"插槽更新: {slot} -> {provider}:{model}")
        return self.resolve(slot).masked()

    def set_provider(
        self,
        name: str,
        base_url: str,
        api_key_env: str | None = None,
        api_key: str | None = None,
        fallback_api_key_env: str | None = None,
    ) -> dict[str, Any]:
        cfg = self._load()
        if not name.strip():
            raise ValueError("provider 名称不能为空")
        if not base_url.strip():
            raise ValueError("base_url 不能为空")
        prov: dict[str, Any] = {"base_url": base_url.strip()}
        if api_key_env:
            prov["api_key_env"] = api_key_env.strip()
        if fallback_api_key_env:
            prov["fallback_api_key_env"] = fallback_api_key_env.strip()
        if api_key:
            # 安全加固：明文密钥绝不落盘到 yaml，改为写入本地 .env（不进 git）
            env_name = (api_key_env or f"{name.strip().upper().replace('-', '_')}_API_KEY").strip()
            prov["api_key_env"] = env_name
            try:
                env_path = os.path.join(_BASE_DIR, ".env")
                line = f"{env_name}={api_key.strip()}\n"
                existing = ""
                if os.path.exists(env_path):
                    with open(env_path, "r", encoding="utf-8") as f:
                        existing = f.read()
                import re as _re
                if _re.search(rf"^{_re.escape(env_name)}=.*$", existing, flags=_re.M):
                    existing = _re.sub(rf"^{_re.escape(env_name)}=.*$", line.rstrip("\n"), existing, flags=_re.M)
                    with open(env_path, "w", encoding="utf-8") as f:
                        f.write(existing)
                else:
                    with open(env_path, "a", encoding="utf-8") as f:
                        f.write(line)
                os.environ[env_name] = api_key.strip()
                info(f"provider [{name}] 密钥已写入 .env 变量 {env_name}（不明文落 yaml）")
            except Exception as e:
                warning(f"写入 .env 失败，密钥仅本次会话生效: {e}")
                os.environ[env_name] = api_key.strip()
        cfg.setdefault("providers", {})[name.strip()] = prov
        self._save()
        self.invalidate_clients()
        return {"name": name.strip(), **{k: v for k, v in prov.items() if k != "api_key"}}


model_registry = ModelRegistry()


