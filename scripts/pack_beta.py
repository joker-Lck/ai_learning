# -*- coding: utf-8 -*-
"""打包 Beta 版程序：脱敏源代码 zip + APK + 运行说明"""
import os
import re
import shutil
import zipfile

ROOT = r"F:\项目\ai教学辅助系统"
OUT_DIR = os.path.join(ROOT, "提交材料", "02-Beta版程序")
ZIP_PATH = os.path.join(OUT_DIR, "启智-源代码.zip")
APK_SRC = os.path.join(ROOT, "mobile", "android", "app", "build", "outputs", "apk", "debug", "app-debug.apk")
APK_DST = os.path.join(OUT_DIR, "启智AI-debug.apk")

INCLUDE_TOP = {
    "backend", "frontend", "mobile", "core", "services", "data", "scripts",
    "tests", "docs", "config", "tools", "models", "experiments",
    "01_运行启动", "02_打包构建",
    ".github",
}
INCLUDE_FILES = {
    "pyproject.toml", "docker-compose.yml", "Dockerfile", ".dockerignore",
    "README.md", "LICENSE.txt", ".gitignore", ".pre-commit-config.yaml",
    ".env.example", ".gitattributes",
}

EXCLUDE_DIR_NAMES = {
    ".git", ".venv", "node_modules", "__pycache__", ".next", ".next-mobile",
    ".pytest_cache", ".ruff_cache", "build", ".gradle", "www", "logs",
    "uploads", "exports", "archive",
}
EXCLUDE_FILE_GLOBS = [
    r"\.env$", r"\.env\.", r"\.pyc$", r"\.pyo$", r"\.log$",
    r"\.apk$", r"\.keystore$", r"\.jks$", r"id_ed25519", r"id_rsa",
    r"\.pem$", r"\.key$", r"\.pt$", r"\.pth$", r"\.onnx$", r"\.bin$",
    r"\.sqlite$", r"\.db$",
]


def excluded_file(name: str) -> bool:
    return any(re.search(p, name, re.I) for p in EXCLUDE_FILE_GLOBS)


def build_zip():
    os.makedirs(OUT_DIR, exist_ok=True)
    n = 0
    with zipfile.ZipFile(ZIP_PATH, "w", zipfile.ZIP_DEFLATED) as z:
        for top in sorted(INCLUDE_TOP | INCLUDE_FILES):
            src = os.path.join(ROOT, top)
            if not os.path.exists(src):
                continue
            if os.path.isfile(src):
                if excluded_file(top):
                    continue
                z.write(src, top)
                n += 1
                continue
            for r, ds, fs in os.walk(src):
                ds[:] = sorted(d for d in ds if d not in EXCLUDE_DIR_NAMES)
                rel_r = os.path.relpath(r, ROOT)
                for f in sorted(fs):
                    if excluded_file(f):
                        continue
                    p = os.path.join(r, f)
                    arc = os.path.join(rel_r, f).replace("\\", "/")
                    try:
                        z.write(p, arc)
                        n += 1
                    except OSError:
                        pass
    print(f"zip entries: {n}  size: {os.path.getsize(ZIP_PATH)/1024/1024:.1f} MB")


def scrub_check():
    """安全自检：zip 内不得出现密钥类文件/内容"""
    bad = []
    with zipfile.ZipFile(ZIP_PATH) as z:
        for name in z.namelist():
            base = os.path.basename(name).lower()
            if base in {".env", "id_ed25519", "id_rsa"} or base.startswith(".env."):
                if base != ".env.example":
                    bad.append(f"sensitive file: {name}")
            if re.search(rb"-----BEGIN (OPENSSH|RSA|EC) PRIVATE KEY", z.read(name)[:200] if not name.endswith(("/", ".png", ".jpg", ".webp", ".ico", ".woff", ".woff2", ".ttf")) else b""):
                bad.append(f"private key content: {name}")
    print("scrub:", "FAIL -> " + "; ".join(bad) if bad else "OK (无 .env / 私钥)")
    return not bad


def main():
    build_zip()
    if not scrub_check():
        raise SystemExit("打包含敏感内容，已停止")
    shutil.copy2(APK_SRC, APK_DST)
    print("APK copied:", APK_DST, os.path.getsize(APK_DST) / 1024 / 1024, "MB")


if __name__ == "__main__":
    main()
