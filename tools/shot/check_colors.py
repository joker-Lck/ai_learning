# -*- coding: utf-8 -*-
"""校验截图配色：琥珀强调色生效、无绿色残留。"""
import sys
from PIL import Image

sys.stdout.reconfigure(encoding="utf-8")


def to_hex(c):
    return "#{:02X}{:02X}{:02X}".format(*c[:3])


def analyze(name):
    im = Image.open(f"output/playwright/{name}.png").convert("RGB")
    small = im.resize((160, 100))
    pixels = list(small.getdata())
    amber = green = 0
    for r, g, b in pixels:
        if r > 120 and g > 60 and b < 90 and r > b + 60 and g > b + 30:
            amber += 1
        if g > 90 and g > r + 35 and g > b + 25:
            green += 1
    colors = {}
    for c in pixels:
        colors[c] = colors.get(c, 0) + 1
    top = sorted(colors.items(), key=lambda kv: -kv[1])[:5]
    print(f"== {name}")
    print(f"   amber-ish: {amber}  green-ish: {green}  (total {len(pixels)})")
    print("   dominant:", ", ".join(f"{to_hex(c)} x{n}" for c, n in top))


for n in ["home-dark", "home-light", "quiz-dark", "quiz-light"]:
    analyze(n)
