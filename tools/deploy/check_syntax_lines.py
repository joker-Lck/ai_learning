# -*- coding: utf-8 -*-
from pathlib import Path
p = Path(r"F:\项目\ai教学辅助系统\frontend\app\settings\models\page.tsx")
lines = p.read_text(encoding="utf-8").splitlines()
for n in range(505, 560):
    if n <= len(lines):
        print(n, repr(lines[n-1][:130]))
