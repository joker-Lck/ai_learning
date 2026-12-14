# -*- coding: utf-8 -*-
"""Harden API key masking: show only sk- prefix, never tail."""
from pathlib import Path

p = Path(r"F:\项目\ai教学辅助系统\services\model_registry.py")
c = p.read_text(encoding="utf-8")

old = """    def masked(self) -> dict[str, Any]:
        key = self.api_key
        shown = (key[:4] + "..." + key[-3:]) if len(key) > 10 else ("*" * len(key) if key else "")
        return {"""

new = """    @staticmethod
    def mask_key(key: str) -> str:
        \"\"\"脱敏密钥：只保留 sk- 前缀，其余全部星号（不暴露尾部字符）\"\"\"
        if not key:
            return ""
        if len(key) <= 6:
            return "*" * len(key)
        return key[:3] + "*" * (len(key) - 3)

    def masked(self) -> dict[str, Any]:
        shown = self.mask_key(self.api_key)
        return {"""

if old in c:
    c = c.replace(old, new, 1)
    print("patched mask_key")
else:
    print("pattern not found")

p.write_text(c, encoding="utf-8")

# verify
import re
t = p.read_text(encoding="utf-8")
print("has mask_key:", "mask_key" in t)
print("old tail leak:", 'key[-3:]' in t)
