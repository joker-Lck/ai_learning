# -*- coding: utf-8 -*-
"""自动化改进循环：Web tsc → Android build → API 自测"""
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(r"F:\项目\ai教学辅助系统")
ok = True


def run(title, cmd, cwd, timeout=400, extra_env=None):
    global ok
    print("\n=== " + title + " ===")
    env = os.environ.copy()
    if extra_env:
        env.update(extra_env)
    r = subprocess.run(cmd, cwd=str(cwd), timeout=timeout, capture_output=True, text=True, shell=isinstance(cmd, str), env=env)
    out = (r.stdout or "") + (r.stderr or "")
    for ln in [x for x in out.splitlines() if x.strip()][-18:]:
        print(ln)
    if r.returncode != 0:
        ok = False
        print(">>> FAILED:", title)
    else:
        print(">>> OK:", title)
    return r.returncode == 0


run(
    "Web TypeScript",
    "npx.cmd tsc --noEmit",
    ROOT / "frontend",
    timeout=180,
)

run(
    "Android assembleDebug",
    "gradlew.bat assembleDebug --no-daemon",
    ROOT / "mobile/android",
    timeout=500,
    extra_env={
        "JAVA_HOME": r"C:\Program Files\Java\jdk-17",
        "ANDROID_HOME": r"C:\Android\Sdk",
        "PATH": r"C:\Program Files\Java\jdk-17\bin;" + os.environ.get("PATH", ""),
    },
)

run(
    "API suite",
    f'"{sys.executable}" tools/deploy/auto_test.py',
    ROOT,
    timeout=500,
)

print("\n=== AUTO IMPROVE SUMMARY ===")
print("ALL OK" if ok else "HAS FAILURES - fix above")
sys.exit(0 if ok else 1)
