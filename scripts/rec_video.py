# -*- coding: utf-8 -*-
"""MuMu 录屏驱动 — 分段 screenrecord + 输入脚本化
用法: python rec_video.py <segment_name> [--stop-only]
"""
import subprocess
import sys
import time

ADB = ["adb", "-s", "127.0.0.1:16384"]


def sh(*args, check=False):
    return subprocess.run(ADB + list(args), capture_output=True, text=True, encoding="utf-8", errors="replace")


def tap(x, y):
    sh("shell", "input", "tap", str(int(x)), str(int(y)))


def swipe(x1, y1, x2, y2, ms=400):
    sh("shell", "input", "swipe", str(int(x1)), str(int(y1)), str(int(x2)), str(int(y2)), str(int(ms)))


def type_text(s):
    s = s.replace(" ", "%s")
    sh("shell", "input", "text", s)


def key(code):
    sh("shell", "input", "keyevent", str(code))


def start_rec(name):
    sh("shell", "mkdir", "-p", "/sdcard/rec")
    subprocess.Popen(
        ADB + ["shell", "screenrecord", "--bit-rate", "8000000", "--size", "1080x1920",
               "--time-limit", "170", f"/sdcard/rec/{name}.mp4"],
        stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    time.sleep(1.2)


def stop_rec():
    sh("shell", "pkill", "-INT", "screenrecord")
    time.sleep(2.5)


# ── 各分段动作表：(等待秒, callable) ──────────────────────

def seg_s1():
    """S1 登录 + 工作台速览（约 30s）"""
    start_rec("s1")
    time.sleep(1.5)
    tap(540, 948); time.sleep(0.8)          # 用户名框
    type_text("student01"); time.sleep(0.8)
    tap(540, 1080); time.sleep(0.8)         # 密码框
    type_text("Demo123456"); time.sleep(0.8)
    tap(540, 1172)                           # 登录系统
    time.sleep(6)                            # 等工作台加载
    # 慢速浏览工作台
    swipe(540, 1500, 540, 700, 2500); time.sleep(2.5)
    swipe(540, 1500, 540, 900, 2000); time.sleep(2.5)
    swipe(540, 1500, 540, 800, 2200); time.sleep(2)
    swipe(540, 600, 540, 1400, 1500)         # 回顶部
    time.sleep(2)
    stop_rec()
    print("s1 done")


def seg_s2():
    """S2 随身采集（约 45s）：工作台→采集→相册选板书→识别入库"""
    start_rec("s2")
    time.sleep(1.5)
    tap(789, 1217); time.sleep(3.5)         # 工作台「随身采集」卡片
    tap(617, 342); time.sleep(2)            # 相册选择
    tap(322, 1795); time.sleep(2)           # 媒体选择工具（若弹出选择器）
    tap(105, 1216); time.sleep(2.5)         # 选中板书图
    tap(45, 1074); time.sleep(0.8)          # 勾选加入待复习
    tap(540, 1134); time.sleep(3)           # 识别并存入知识库
    # 等待云端 OCR + AI 结构化
    time.sleep(18)
    swipe(540, 1500, 540, 900, 1800); time.sleep(2)   # 下滑看结果
    swipe(540, 1400, 540, 800, 1800); time.sleep(3)
    stop_rec()
    print("s2 done")


def seg_s3():
    """S3 智能辅导（约 35s）：AI 问答提问 → 流式回答"""
    start_rec("s3")
    time.sleep(1.5)
    tap(275, 466); time.sleep(3.5)          # 工作台「AI 问答」卡片
    tap(550, 1277); time.sleep(1)           # 聚焦输入框
    type_text("什么是极限请举例说明"); time.sleep(1.5)
    tap(1018, 1277)                          # 提问
    time.sleep(22)                           # 等待 AI 流式回答
    swipe(540, 1400, 540, 700, 2500); time.sleep(2.5)  # 浏览回答
    swipe(540, 1400, 540, 800, 2200); time.sleep(3)
    stop_rec()
    print("s3 done")


def seg_s4():
    """S4 学习资源生成（录约 60s，后期加速到 25s）：填参数→流式生成→预览"""
    start_rec("s4")
    time.sleep(1.5)
    tap(789, 466); time.sleep(3.5)          # 工作台「学习资源」
    tap(540, 345); time.sleep(0.8)          # 学科
    type_text("高等数学"); time.sleep(0.8)
    tap(540, 441); time.sleep(0.8)          # 主题
    type_text("极限的定义"); time.sleep(0.8)
    tap(151, 568); time.sleep(0.4)          # 取消勾选 思维导图
    tap(251, 568); time.sleep(0.4)          # 取消勾选 题库（只生成文档）
    tap(540, 795)                            # 开始生成资源
    time.sleep(45)                           # SSE 流式生成
    swipe(540, 1500, 540, 700, 2500); time.sleep(2.5)
    swipe(540, 1500, 540, 900, 2200); time.sleep(3)
    stop_rec()
    print("s4 done")


def seg_s4b():
    """S4b 生成结果：展开文档内容 → 导出（约 25s）"""
    start_rec("s4b")
    time.sleep(1.2)
    tap(941, 928); time.sleep(2)            # 展开文档内容
    swipe(540, 1400, 540, 700, 2500); time.sleep(2)
    swipe(540, 1400, 540, 800, 2500); time.sleep(2)
    swipe(540, 1400, 540, 900, 2200); time.sleep(2)
    tap(941, 928); time.sleep(1)            # 收起（按钮回到视野）
    tap(1003, 928); time.sleep(4)           # 导出
    stop_rec()
    print("s4b done")


def seg_s5():
    """S5 在线做题（约 35s）：配置→AI 出题→答题→即时反馈"""
    start_rec("s5")
    time.sleep(1.5)
    tap(275, 770); time.sleep(3)            # 在线做题
    tap(112, 681); time.sleep(0.6)          # 学科：数学
    tap(112, 861); time.sleep(0.6)          # 5 题
    tap(540, 931); time.sleep(13)           # 开始做题（AI 出题）
    tap(540, 400); time.sleep(1.2)          # 选 A
    tap(955, 725); time.sleep(4)            # 提交答案
    swipe(540, 1300, 540, 700, 1800); time.sleep(3)  # 看解析
    stop_rec()
    print("s5 done")


SEGS = {"s1": seg_s1, "s2": seg_s2, "s3": seg_s3, "s4": seg_s4, "s4b": seg_s4b, "s5": seg_s5}

if __name__ == "__main__":
    name = sys.argv[1] if len(sys.argv) > 1 else ""
    if name == "--stop-only":
        stop_rec()
    elif name in SEGS:
        SEGS[name]()
    else:
        print("segments:", list(SEGS))
        sys.exit(1)
