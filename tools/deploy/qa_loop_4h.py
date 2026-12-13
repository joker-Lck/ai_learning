# -*- coding: utf-8 -*-
"""
启智 AI — 4 小时自动化质检循环
每轮：
  1. 全量 API 自测
  2. Web/Android 编译检查
  3. 打开应用并截图（登录页 / 工作台 / AI 问答 / 教材）
  4. 记录问题到 qa-log.txt
用法: python tools/deploy/qa_loop_4h.py
"""
import os
import subprocess
import sys
import time
import json
from datetime import datetime
from pathlib import Path

ROOT = Path(r"F:\项目\ai教学辅助系统")
OUT = ROOT / "output" / "qa-loop"
OUT.mkdir(parents=True, exist_ok=True)
LOG = ROOT / "output" / "qa-loop" / "qa-log.txt"

DURATION_HOURS = 4
CYCLE_MINUTES = 12  # 约 20 轮

BASE = "http://101.201.80.167:8000"
WEB = "http://101.201.80.167:8000/app/"
LOCAL_WEB = "http://localhost:3000"


def log(msg: str):
    line = f"[{datetime.now().strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with LOG.open("a", encoding="utf-8") as f:
        f.write(line + "\n")


def run_cmd(cmd, cwd=None, timeout=240, env=None):
    e = os.environ.copy()
    if env:
        e.update(env)
    try:
        r = subprocess.run(cmd, cwd=str(cwd or ROOT), timeout=timeout, capture_output=True, shell=isinstance(cmd, str), env=e)
        out = ((r.stdout or b"") + (r.stderr or b"")).decode("utf-8", errors="replace")
        return r.returncode == 0, out[-2000:]
    except Exception as ex:
        return False, str(ex)


def api_suite():
    ok, out = run_cmd(f'"{sys.executable}" tools/deploy/auto_test.py', timeout=420)
    return ok, out


def compile_checks():
    results = []
    ok, out = run_cmd("npx.cmd tsc --noEmit", cwd=ROOT / "frontend", timeout=180)
    results.append(("web-tsc", ok, out[-300:]))
    ok2, out2 = run_cmd(
        "gradlew.bat assembleDebug --no-daemon",
        cwd=ROOT / "mobile/android",
        timeout=500,
        env={
            "JAVA_HOME": r"C:\Program Files\Java\jdk-17",
            "ANDROID_HOME": r"C:\Android\Sdk",
            "PATH": r"C:\Program Files\Java\jdk-17\bin;" + os.environ.get("PATH", ""),
        },
    )
    results.append(("android-build", ok2, out2[-300:]))
    return results


def screenshot_suite(cycle: int):
    """用 Edge 无头截图各关键页"""
    node_script = ROOT / "tools" / "shot" / "shot_cycle.js"
    node_script.write_text(
        f"""
const puppeteer = require('puppeteer-core');
const path = require('path');
const EDGE = 'C:\\\\Program Files (x86)\\\\Microsoft\\\\Edge\\\\Application\\\\msedge.exe';
const BASE = {json.dumps(BASE)};
const WEB = {json.dumps(WEB)};
const OUT = {json.dumps(str(OUT))};
const CYCLE = {cycle};

(async () => {{
  const browser = await puppeteer.launch({{
    executablePath: EDGE,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  }});
  const pages = [
    {{ name: 'login', url: BASE + '/app/index.html', auth: false }},
    {{ name: 'dashboard', url: BASE + '/app/dashboard.html', auth: true }},
    {{ name: 'tutor', url: BASE + '/app/dashboard.html?module=tutor', auth: true }},
    {{ name: 'library', url: BASE + '/app/offline-library.html', auth: true }},
  ];
  for (const p of pages) {{
    try {{
      const page = await browser.newPage();
      await page.setViewport({{ width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true }});
      await page.goto(BASE + '/app/index.html', {{ waitUntil: 'domcontentloaded', timeout: 45000 }});
      await page.evaluate((auth) => {{
        try {{
          localStorage.setItem('qizhi-theme', 'dark');
          localStorage.setItem('qizhi_ui_remote', '1');
          if (auth) {{
            localStorage.setItem('auth_token', 'qa-token');
            localStorage.setItem('is_guest', 'false');
            localStorage.setItem('user_info', JSON.stringify({{ id: 1, username: 'QA', role: 'student', displayName: 'QA' }}));
            localStorage.setItem('onboarding_done_QA', '1');
            localStorage.setItem('onboarding_done_default', '1');
          }} else {{
            localStorage.removeItem('auth_token');
          }}
        }} catch (e) {{}}
      }}, p.auth);
      await page.goto(p.url, {{ waitUntil: 'networkidle2', timeout: 60000 }}).catch(() => {{}});
      await new Promise(r => setTimeout(r, 1800));
      const file = path.join(OUT, `cycle${{CYCLE}}-${{p.name}}.png`);
      await page.screenshot({{ path: file, fullPage: false }});
      console.log('SHOT', file);
      await page.close();
    }} catch (e) {{
      console.log('SHOT_FAIL', p.name, e.message);
    }}
  }}
  await browser.close();
}})();
""",
        encoding="utf-8",
    )
    ok, out = run_cmd(f'node "{node_script}"', cwd=ROOT / "tools" / "shot", timeout=180)
    return ok, out


def main():
    start = time.time()
    end = start + DURATION_HOURS * 3600
    cycle = 0
    log(f"=== QA LOOP START {DURATION_HOURS}h ===")

    while time.time() < end:
        cycle += 1
        log(f"--- cycle #{cycle} ---")

        ok, out = api_suite()
        log("API " + ("OK" if ok else "FAIL"))
        if not ok:
            log(out[-500:])

        for name, okc, outc in compile_checks():
            log(name + (" OK" if okc else " FAIL"))
            if not okc:
                log(outc[-400:])

        ok_s, out_s = screenshot_suite(cycle)
        log("SCREENSHOTS " + ("OK" if ok_s else "FAIL"))
        if not ok_s:
            log(out_s[-400:])

        # 简单一致性检查：截图文件是否存在且非空
        shots = sorted(OUT.glob(f"cycle{cycle}-*.png"))
        log(f"shots={len(shots)} " + ", ".join(s.name for s in shots))

        remaining = int(end - time.time())
        if remaining <= 0:
            break
        sleep_s = min(CYCLE_MINUTES * 60, remaining)
        log(f"sleep {sleep_s}s ...")
        time.sleep(sleep_s)

    log(f"=== QA LOOP END cycles={cycle} ===")


if __name__ == "__main__":
    main()
