"""Package deploy bundle and upload to server via SFTP."""
import os
import sys
import zipfile
from pathlib import Path

ROOT = Path(r"F:\项目\ai教学辅助系统")
OUT = ROOT / "exports" / "deploy-bundle.zip"

INCLUDE = [
    "backend",
    "services",
    "core",
    "scripts",
    "requirements.txt",
    "pyproject.toml",
]
# data 只打包代码 + mobile_app + settings（跳过巨大缓存可按需）
DATA_INCLUDE = [
    "data/mobile_app",
    "data/settings",
    "data/*.py",
    "data/rag_knowledge_base",
]

def add_tree(zf, src: Path, arc_prefix=""):
    if src.is_file():
        zf.write(src, (arc_prefix + src.name).replace("\\", "/"))
        return
    for p in src.rglob("*"):
        if p.is_file():
            if "__pycache__" in str(p) or p.suffix in {".pyc", ".log"}:
                continue
            rel = p.relative_to(src.parent if not arc_prefix else src)
            if arc_prefix:
                rel = Path(arc_prefix) / p.relative_to(src)
            zf.write(p, str(rel).replace("\\", "/"))

def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(OUT, "w", zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for name in INCLUDE:
            p = ROOT / name
            if p.exists():
                add_tree(zf, p)
        for pattern in DATA_INCLUDE:
            if "*" in pattern:
                for p in (ROOT / "data").glob(pattern.split("/")[-1]):
                    if p.is_file():
                        zf.write(p, f"data/{p.name}")
            else:
                p = ROOT / pattern
                if p.exists():
                    add_tree(zf, p, arc_prefix=pattern + "/")
    print("bundle", OUT, f"{OUT.stat().st_size/1024/1024:.1f} MB")

if __name__ == "__main__":
    main()
