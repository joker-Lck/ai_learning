# -*- coding: utf-8 -*-
"""渲染演示用素材图：板书照片 + 手写错题照片（PIL，文字清晰便于 OCR）"""
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import os

OUT = r"F:\项目\ai教学辅助系统\提交材料\03-展示视频"
os.makedirs(OUT, exist_ok=True)

FONT_HEI = r"C:\Windows\Fonts\simhei.ttf"
FONT_KAI = r"C:\Windows\Fonts\simkai.ttf"
FONT_SONG = r"C:\Windows\Fonts\simsun.ttc"


def font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()


def noise(img, amount=10):
    import random
    px = img.load()
    w, h = img.size
    for _ in range(w * h // 12):
        x, y = random.randrange(w), random.randrange(h)
        r, g, b = px[x, y][:3]
        d = random.randint(-amount, amount)
        px[x, y] = (max(0, min(255, r + d)), max(0, min(255, g + d)), max(0, min(255, b + d)))
    return img


def make_board():
    W, H = 1024, 1536
    img = Image.new("RGB", (W, H), (28, 52, 44))
    d = ImageDraw.Draw(img)
    # 绿板质感：暗角 + 淡纹理
    for i in range(14):
        y = int(H * i / 14)
        shade = 34 + (i % 3) * 3
        d.rectangle([0, y, W, y + H // 14], fill=(26, shade, 42))
    f_title = font(FONT_HEI, 44)
    f_body = font(FONT_SONG, 38)
    f_math = font(FONT_SONG, 36)
    white = (236, 236, 224)
    yellow = (238, 214, 140)

    lines = [
        (f_title, white, "高等数学  第二章  极限"),
        (f_body, white, "一、极限的定义"),
        (f_math, yellow, "设函数 f(x) 在点 x0 的某去心"),
        (f_math, yellow, "邻域内有定义。若存在常数 A，"),
        (f_math, yellow, "对任意 ε > 0，存在 δ > 0，当"),
        (f_math, yellow, "0 < |x - x0| < δ 时，有"),
        (f_math, white, "|f(x) - A| < ε"),
        (f_math, yellow, "则称 x→x0 时 f(x) 以 A 为极限，"),
        (f_math, yellow, "记作 lim f(x) = A。"),
        (f_body, white, ""),
        (f_body, white, "二、例题"),
        (f_math, yellow, "证明  lim (3x + 1) = 7"),
        (f_math, yellow, "      x→2"),
        (f_body, white, "证：对任意 ε > 0，取 δ = ε / 3，"),
        (f_math, yellow, "当 0 < |x - 2| < δ 时，"),
        (f_math, yellow, "|(3x+1) - 7| = 3|x-2| < 3δ = ε"),
        (f_body, white, ""),
        (f_body, (240, 180, 160), "注意：δ 依赖于 ε，不唯一！"),
    ]
    y = 100
    for f, c, text in lines:
        if text:
            d.text((90, y), text, font=f, fill=c)
        y += 72
    img = noise(img, 8)
    img = img.filter(ImageFilter.GaussianBlur(0.6))
    img.save(os.path.join(OUT, "素材-板书.jpg"), quality=92)
    print("board saved")


def make_homework():
    W, H = 1024, 1536
    img = Image.new("RGB", (W, H), (248, 246, 240))
    d = ImageDraw.Draw(img)
    # 纸张淡横线
    for y in range(120, H - 80, 64):
        d.line([(70, y), (W - 70, y)], fill=(214, 210, 200), width=2)
    f_title = font(FONT_KAI, 42)
    f_hand = font(FONT_KAI, 38)
    f_red = font(FONT_KAI, 40)
    ink = (40, 44, 66)
    red = (200, 40, 40)

    d.text((90, 50), "高等数学  作业  第三次", font=f_title, fill=ink)
    items = [
        "1. 计算 lim (x^2 - 4) / (x - 2)   x→2",
        "",
        "解：原式 = lim (x+2)(x-2)/(x-2)",
        "    = lim (x + 2) = 4        x→2",
        "",
        "2. 证明 lim 1/x = 1/3   x→3",
        "",
        "解：取 δ = ε，则当 |x-3| < δ 时",
        "    |1/x - 1/3| = |x-3| / 3x",
        "    < δ / 3 = ε / 3",
        "",
        "    故原式成立。",
    ]
    y = 150
    for t in items:
        if t:
            d.text((100, y), t, font=f_hand, fill=ink)
        y += 78

    # 红笔批改：第 2 题处画圈 + 批注
    d.ellipse([90, 150 + 78 * 6, 700, 150 + 78 * 12 + 20], outline=red, width=4)
    d.text((720, 150 + 78 * 8), "过程不完整", font=f_red, fill=red)
    d.text((720, 150 + 78 * 6), "x→3 时 3x≠1", font=f_red, fill=red)
    d.text((100, 150 + 78 * 13), "订正：δ 应取 9ε …", font=f_red, fill=red)
    img = noise(img, 5)
    img.save(os.path.join(OUT, "素材-错题.jpg"), quality=92)
    print("homework saved")


if __name__ == "__main__":
    make_board()
    make_homework()
