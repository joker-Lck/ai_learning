# -*- coding: utf-8 -*-
from pathlib import Path
import re

for p in Path("data/mobile_app/_next/static/chunks").rglob("*.js"):
    t = p.read_text(encoding="utf-8", errors="replace")
    if "界面热更新" in t or "修改密码" in t:
        print("FILE", p.name, len(t))
        # find save button context
        for key in ["修改密码", "保存", "恢复默认"]:
            i = t.find(key)
            while i != -1 and i < len(t):
                ctx = t[max(0, i-250):i+50]
                if "className" in ctx:
                    print(f"\n--- {key} @ {i} ---")
                    print(ctx.replace("\n", " ")[:350])
                    break
                i = t.find(key, i + 1)
        break
