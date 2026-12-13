# -*- coding: utf-8 -*-
"""
发布界面时注入真实构建版本，避免“版本号更新了、界面没变”。
同时生成 /ui-version.js 供前端读取。
"""
from pathlib import Path
import json
import sys

ROOT = Path(r"F:\项目\ai教学辅助系统")
WWW = ROOT / "data" / "mobile_app"
PUB = WWW  # same

def main():
    meta_path = WWW / "version.json"
    meta = {}
    if meta_path.exists():
        try:
            meta = json.loads(meta_path.read_text(encoding="utf-8"))
        except Exception:
            meta = {}
    ver = meta.get("ui_version") or "0.0.0"
    js = f"window.__QIZHI_UI_VERSION__ = {json.dumps(ver)};\n"
    (WWW / "ui-version.js").write_text(js, encoding="utf-8")
    # also copy to public for next builds
    pub = ROOT / "frontend" / "public"
    pub.mkdir(parents=True, exist_ok=True)
    (pub / "ui-version.js").write_text(js, encoding="utf-8")
    print("ui-version.js =>", ver)

if __name__ == "__main__":
    main()
