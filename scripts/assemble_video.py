# -*- coding: utf-8 -*-
"""合成产品展示成片 v2：压缩等待 + LEAR 段 + 缩小字幕 + 背景音乐"""
import json
import os
import subprocess

BASE = r"F:\项目\ai教学辅助系统\提交材料\03-展示视频"
REC = os.path.join(BASE, "素材", "rec")
VOICE = os.path.join(BASE, "配音")
WORK = os.path.join(BASE, "_build")
os.makedirs(WORK, exist_ok=True)

# (输出名, 源, 起点, 取用秒, 倍速, 目标秒)
SEGMENTS = [
    ("s00", "card-open.png",  0,   0, 1.0, 13),
    ("s01", "s1.mp4",         0,  25, 1.0, 25),
    ("s02", "s2.mp4",         0,  28, 1.0, 28),
    ("s03", "s3.mp4",         0,  22, 1.0, 22),
    ("s04", "s4.mp4",         0,  33, 1.4, 24),
    ("s05", "s4b.mp4",        0,  21, 1.5, 14),
    ("s06", "s5.mp4",         3,  23, 1.3, 18),
    ("s07", "s5b.mp4",        0,  12, 1.0, 12),
    ("s08", "s6.mp4",         0,  20, 1.0, 20),
    ("s09", "s7.mp4",         0,  12, 1.0, 12),
    ("s10", "card-lear.png",  0,   0, 1.0, 24),
    ("s11", "s8.mp4",         0,  10, 1.2,  8),
    ("s12", "s8b.mp4",        0,  15, 1.3, 12),
    ("s13", "s9.mp4",         0,  11, 1.2,  9),
    ("s14", "s9b.mp4",        0,  17, 1.5, 12),
    ("s15", "s10.mp4",        2,  12, 1.0, 12),
    ("s16", "s10c.mp4",       0,  14, 1.0, 14),
    ("s17", "s11.mp4",        0,  33, 1.8, 19),
    ("s18", "s12.mp4",        0,  26, 1.0, 26),
    ("s19", "card-end.png",   0,   0, 1.0, 12),
]

# 画面段 -> (配音文件, 解说词)；s10 有两段解说
NARR = {
    "s00": [("seg00.wav", "启智，面向移动终端的 AI 学习平台。")],
    "s01": [("seg01.wav", "登录后进入学习工作台，十二个模块一屏直达。")],
    "s02": [("seg02.wav", "看到好板书，掏出手机就拍，自动识别、提取知识点，直接进知识库。")],
    "s03": [("seg03.wav", "有问题随时问，AI 辅导用你自己的资料作答。")],
    "s04": [("seg04.wav", "输入学科主题，一键生成讲解文档，还能导出 Word。")],
    "s06": [("seg05.wav", "学完就练，AI 针对性出题，即时判分、给出解析。")],
    "s08": [("seg06.wav", "学习画像、路径规划、学情分析全程伴随。")],
    "s09": [("seg07.wav", "拍过的板书、传过的资料，都在知识库里统一检索。")],
    "s10": [("seg_lear1.wav", "针对教育场景，团队自研 LEAR 可信检索增强方法。"),
            ("seg_lear2.wav", "让 AI 回答有据可查、检索更准、评估更懂学习成效。")],
    "s11": [("seg08.wav", "沉浸式课堂把知识点变成可交互的讲解。")],
    "s13": [("seg09.wav", "项目式学习按里程碑推进，AI 导师全程陪跑。")],
    "s15": [("seg10.wav", "作业支持拍照交卷，手写答案自动识别。")],
    "s17": [("seg11.wav", "教师端智能命题组卷，逐题预览、一键发布。")],
    "s18": [("seg12.wav", "手写主观题自动批改，教师复核把关。")],
    "s19": [("seg13.wav", "启智，让学习记录成为学习力。感谢观看。")],
}


def run(cmd):
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        print("FFMPEG FAIL:", " ".join(str(c) for c in cmd)[:320])
        print(r.stderr.decode("utf-8", "ignore")[-500:])
        raise SystemExit(1)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "quiet", "-print_format", "json", "-show_format", path], capture_output=True)
    return float(json.loads(out.stdout)["format"]["duration"])


def build_segment(name, src, ss, take, speed, target):
    out = os.path.join(WORK, f"{name}.mp4")
    if src.endswith(".png"):
        run(["ffmpeg", "-y", "-loop", "1", "-t", str(target), "-i", os.path.join(BASE, src),
             "-vf", "scale=1080:1920,fps=30,format=yuv420p",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-an", out])
    else:
        inner = take / speed
        pad = max(0.0, target - inner)
        vf = f"scale=1080:1920,fps=30,setpts=PTS/{speed}"
        if pad > 0.05:
            vf += f",tpad=stop_mode=clone:stop_duration={pad:.3f}"
        run(["ffmpeg", "-y", "-ss", str(ss), "-t", str(take), "-i", os.path.join(REC, src),
             "-vf", vf + ",format=yuv420p", "-t", f"{target:.3f}",
             "-c:v", "libx264", "-preset", "veryfast", "-crf", "23", "-an", out])
    print(f"[seg] {name} <- {src} {target}s")


def ts(sec):
    h = int(sec // 3600); m = int(sec % 3600 // 60); s = sec % 60
    return f"{h:02d}:{m:02d}:{s:06.3f}".replace(".", ",")


def wrap(text, width=15):
    if len(text) <= width:
        return text
    mid = len(text) // 2
    # 找最近的标点/空格断开
    for k in range(mid, min(len(text) - 2, mid + 8)):
        if text[k] in "，。、；：！？ ,.;":
            return text[: k + 1].rstrip("，、；： ") + "\n" + text[k + 1 :].lstrip("，、 ")
    return text[:mid] + "\n" + text[mid:]


def main():
    # 1) 归一段
    starts, total, files = {}, 0.0, []
    for name, src, ss, take, speed, target in SEGMENTS:
        starts[name] = total
        total += target
        build_segment(name, src, ss, take, speed, target)
        files.append(os.path.join(WORK, f"{name}.mp4"))
    print("video total: %.0fs (%d:%02d)" % (total, int(total)//60, int(total)%60))

    lst = os.path.join(WORK, "concat.txt")
    open(lst, "w", encoding="utf-8").write("\n".join(f"file '{p}'" for p in files))
    video = os.path.join(WORK, "video_only.mp4")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", lst, "-c", "copy", video])

    # 2) 音轨：段内配音 + 静音 pad → concat → 与 BGM 混音
    afiles = []
    for name, src, ss, take, speed, target in SEGMENTS:
        aout = os.path.join(WORK, f"a_{name}.m4a")
        if name in NARR:
            # 该段配音铺满段长（多条串接，单条直接补白）
            parts = NARR[name]
            if len(parts) == 1:
                run(["ffmpeg", "-y", "-i", os.path.join(VOICE, parts[0][0]),
                     "-af", f"apad=whole_dur={target:.3f}",
                     "-t", f"{target:.3f}", "-ar", "44100", "-ac", "2",
                     "-c:a", "aac", "-b:a", "128k", aout])
            else:
                inputs, filters, mix = [], [], []
                for i, (wav, _t) in enumerate(parts):
                    inputs += ["-i", os.path.join(VOICE, wav)]
                    filters.append(f"[{i}:a]apad=whole_dur={target/len(parts):.3f}[a{i}]")
                    mix.append(f"[a{i}]")
                fc = ";".join(filters) + ";" + "".join(mix) + f"concat=n={len(parts)}:v=0:a=1[c]"
                run(["ffmpeg", "-y", *inputs, "-filter_complex", fc,
                     "-map", "[c]", "-t", f"{target:.3f}",
                     "-ar", "44100", "-ac", "2", "-c:a", "aac", "-b:a", "128k", aout])
        else:
            run(["ffmpeg", "-y", "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo",
                 "-t", f"{target:.3f}", "-c:a", "aac", "-b:a", "128k", aout])
        afiles.append(aout)
    alst = os.path.join(WORK, "concat_a.txt")
    open(alst, "w", encoding="utf-8").write("\n".join(f"file '{p}'" for p in afiles))
    narration = os.path.join(WORK, "narration.m4a")
    run(["ffmpeg", "-y", "-f", "concat", "-safe", "0", "-i", alst, "-c", "copy", narration])

    # 混入背景音乐（低音量垫底）
    mixed = os.path.join(WORK, "audio_mix.m4a")
    run(["ffmpeg", "-y", "-i", narration, "-i", os.path.join(VOICE, "bgm.wav"),
         "-filter_complex", "[1:a]volume=0.42[b];[0:a][b]amix=inputs=2:duration=first:normalize=0[a]",
         "-map", "[a]", "-c:a", "aac", "-b:a", "160k", mixed])

    # 3) 字幕（小字号 + 自动折行；每条解说铺在对应画面段前段）
    srt = os.path.join(BASE, "字幕.srt")
    idx, blocks = 1, []
    order = [s[0] for s in SEGMENTS]
    for name in order:
        for j, (wav, text) in enumerate(NARR.get(name, [])):
            segdur = SEGMENTS[order.index(name)][5]
            st = starts[name] + 0.4 + j * (segdur / 2)
            en = min(starts[name] + segdur - 0.3, st + min(5.5, probe(os.path.join(VOICE, wav)) + 0.8))
            blocks.append(f"{idx}\n{ts(st)} --> {ts(en)}\n{wrap(text)}\n")
            idx += 1
    open(srt, "w", encoding="utf-8").write("\n".join(blocks))
    print("srt ok:", idx - 1, "lines")

    # 4) 终稿：小字幕 + faststart
    final = os.path.join(BASE, "启智-产品展示.mp4")
    srt_ff = srt.replace("\\", "/").replace(":", "\\:")
    style = "FontName=Microsoft YaHei,FontSize=34,PrimaryColour=&H00FFFFFF,OutlineColour=&H80000000,Outline=1.6,Shadow=0.8,MarginV=56,Spacing=0.2"
    run(["ffmpeg", "-y", "-i", video, "-i", mixed,
         "-vf", f"subtitles='{srt_ff}':original_size=1080x1920:force_style='{style}'",
         "-c:v", "libx264", "-preset", "medium", "-crf", "21",
         "-c:a", "copy", "-shortest", "-movflags", "+faststart", final])
    print("FINAL:", final, "%.1fMB" % (os.path.getsize(final)/1024/1024))


if __name__ == "__main__":
    main()
