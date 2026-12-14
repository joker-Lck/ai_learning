# -*- coding: utf-8 -*-
"""Strip BOM from model_registry.py and verify syntax."""
from pathlib import Path

p = Path(r"F:\项目\ai教学辅助系统\services\model_registry.py")
raw = p.read_bytes()
if raw.startswith(b"\xef\xbb\xbf"):
    raw = raw[3:]
    p.write_bytes(raw)
    print("stripped BOM")
else:
    print("no BOM")

import ast
ast.parse(p.read_text(encoding="utf-8"))
print("syntax ok")
