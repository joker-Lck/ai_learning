# -*- coding: utf-8 -*-
"""Harden set_provider: never persist raw api_key into yaml; write to env file instead."""
from pathlib import Path

p = Path(r"F:\项目\ai教学辅助系统\services\model_registry.py")
c = p.read_text(encoding="utf-8")

old = """        if api_key:
            warning(f"provider [{name}] 直接写入了 api_key 明文，存在泄露风险，建议改用 api_key_env")
            prov["api_key"] = api_key
        cfg.setdefault("providers", {})[name.strip()] = prov
        self._save()
        self.invalidate_clients()
        return {"name": name.strip(), **{k: v for k, v in prov.items() if k != "api_key"}}"""

new = """        if api_key:
            # 安全加固：明文密钥绝不落盘到 yaml，改为写入本地 .env（不进 git）
            env_name = (api_key_env or f"{name.strip().upper().replace('-', '_')}_API_KEY").strip()
            prov["api_key_env"] = env_name
            try:
                env_path = os.path.join(_BASE_DIR, ".env")
                line = f"{env_name}={api_key.strip()}\\n"
                existing = ""
                if os.path.exists(env_path):
                    with open(env_path, "r", encoding="utf-8") as f:
                        existing = f.read()
                import re as _re
                if _re.search(rf"^{_re.escape(env_name)}=.*$", existing, flags=_re.M):
                    existing = _re.sub(rf"^{_re.escape(env_name)}=.*$", line.rstrip("\\n"), existing, flags=_re.M)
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
        return {"name": name.strip(), **{k: v for k, v in prov.items() if k != "api_key"}}"""

if old in c:
    c = c.replace(old, new, 1)
    print("patched set_provider: raw key -> .env")
else:
    print("pattern not found")

p.write_text(c, encoding="utf-8")
t = p.read_text(encoding="utf-8")
print("no yaml api_key persist:", 'prov["api_key"] = api_key' not in t)
