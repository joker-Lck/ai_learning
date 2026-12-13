# -*- coding: utf-8 -*-
"""视觉检查：截图关键页，空白自动重试"""
import subprocess
from pathlib import Path

ROOT = Path(r"F:\项目\ai教学辅助系统")
OUT = ROOT / "output" / "qa-loop"
LOG = OUT / "qa-log.txt"
SHOTS = ROOT / "tools" / "shot"


def log(msg):
    print(msg)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(msg + "\n")


def take_shots():
    r = subprocess.run("node shot_cycle.js", cwd=str(SHOTS), capture_output=True, shell=True)
    return ((r.stdout or b"") + (r.stderr or b"")).decode("utf-8", errors="replace")


def check_files():
    files = sorted(OUT.glob("cycle*-*.png"), key=lambda p: p.stat().st_mtime)[-4:]
    bad = []
    for f in files:
        size = f.stat().st_size
        min_size = 20000 if ("dashboard" in f.name or "tutor" in f.name or "login" in f.name) else 9000
        if size < min_size and "library" not in f.name:
            log(f"[visual] WARN {f.name} size={size}")
            bad.append(f.name)
        else:
            log(f"[visual] OK {f.name} size={size}")
    return bad


def main():
    take_shots()
    bad = check_files()
    if bad:
        log("[visual] retry blank pages ...")
        take_shots()
        bad = check_files()
    return 0 if not bad else 1


if __name__ == "__main__":
    raise SystemExit(main())
