# -*- coding: utf-8 -*-
"""Scan for unmasked api_key formatting in backend/services/core."""
from pathlib import Path
import re

roots = ["backend", "services", "core"]
for root in roots:
    for p in Path(root).rglob("*.py"):
        t = p.read_text(encoding="utf-8", errors="replace")
        for m in re.finditer(r".{0,50}api_key.{0,60}", t):
            s = m.group(0)
            if any(k in s for k in ("api_key_env", "api_key_masked", "fallback_api_key_env", "mask_key", "mask(self)", "getenv", "os.getenv", "os.environ")):
                continue
            if 'k != "api_key"' in s or "k != 'api_key'" in s:
                continue
            if "input_data.get" in s or "prov.get" in s or "self.api_key" in s:
                continue
            print(p.name, ":", s.strip()[:130])
