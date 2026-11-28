"""把 experiments/corpus_textbook 下的教材语料批量导入 RAG 知识库。

走正式的 /api/agent/upload-to-rag 接口，与界面上传完全一致。
"""
import json
import os
import sys
import time
import urllib.request
import urllib.error
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

BASE = "http://127.0.0.1:8000"
CORPUS = ROOT / "experiments" / "corpus_textbook"
LOG = Path("F:/aitunnel/rag_import.log")

BOUNDARY = "----RagImportBoundary7f3a"


def log(msg: str) -> None:
    line = f"[{time.strftime('%H:%M:%S')}] {msg}"
    print(line, flush=True)
    with open(LOG, "a", encoding="utf-8") as f:
        f.write(line + "\n")


def login():
    body = json.dumps({"username": "admin", "password": "Admin@2026demo"}).encode("utf-8")
    req = urllib.request.Request(
        f"{BASE}/api/auth/login", data=body, method="POST",
        headers={"Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode("utf-8"))["token"]


def multipart(filename: str, content: bytes, subject: str):
    """构造 multipart/form-data 请求体（上传文件 + subject 字段）"""
    parts = []
    parts.append(f"--{BOUNDARY}\r\n".encode())
    parts.append(
        f'Content-Disposition: form-data; name="files"; filename="{filename}"\r\n'.encode()
    )
    parts.append(b"Content-Type: application/octet-stream\r\n\r\n")
    parts.append(content)
    parts.append(b"\r\n")
    parts.append(f"--{BOUNDARY}\r\n".encode())
    parts.append(b'Content-Disposition: form-data; name="subject"\r\n\r\n')
    parts.append(subject.encode("utf-8"))
    parts.append(b"\r\n")
    parts.append(f"--{BOUNDARY}--\r\n".encode())
    return b"".join(parts)


def upload(token: str, path: Path, subject: str) -> dict:
    content = path.read_bytes()
    body = multipart(path.name, content, subject)
    req = urllib.request.Request(
        f"{BASE}/api/agent/upload-to-rag", data=body, method="POST",
        headers={
            "Content-Type": f"multipart/form-data; boundary={BOUNDARY}",
            "Authorization": f"Bearer {token}",
        },
    )
    with urllib.request.urlopen(req, timeout=300) as r:
        return json.loads(r.read().decode("utf-8"))


def main():
    if LOG.exists():
        LOG.unlink()
    files = sorted(CORPUS.rglob("*.md"))
    log(f"共发现 {len(files)} 个 .md 文件，开始导入...")
    token = login()
    log("登录成功")

    ok = 0
    fail = 0
    for i, p in enumerate(files, 1):
        subject = p.parent.name if p.parent != CORPUS else "综合"
        t = time.time()
        try:
            res = upload(token, p, subject)
            data = (res.get("data") or {}).get("results") or []
            first = data[0] if data else {}
            if first.get("success"):
                ok += 1
                log(f"[{i}/{len(files)}] OK  {p.name[:44]:44s} kp={first.get('knowledge_points')} {time.time()-t:.1f}s")
            else:
                fail += 1
                log(f"[{i}/{len(files)}] FAIL {p.name[:44]:44s} {first.get('message')}")
        except Exception as e:
            fail += 1
            log(f"[{i}/{len(files)}] ERR  {p.name[:44]:44s} {type(e).__name__}: {str(e)[:80]}")

    log(f"导入完成：成功 {ok} / 失败 {fail} / 共 {len(files)}")


if __name__ == "__main__":
    main()
