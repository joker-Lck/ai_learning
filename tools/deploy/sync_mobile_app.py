# -*- coding: utf-8 -*-
"""Sync local data/mobile_app to server /opt/qizhi/data/mobile_app and verify settings assets."""
from __future__ import annotations

import os
import sys
from pathlib import Path

import paramiko

ROOT = Path(r"F:\项目\ai教学辅助系统")
LOCAL = ROOT / "data" / "mobile_app"
HOST = os.environ.get("QIZHI_SSH_HOST", "101.201.80.167")
USER = os.environ.get("QIZHI_SSH_USER", "root")
PASS = os.environ.get("QIZHI_SSH_PASS", "")
REMOTE = "/opt/qizhi/data/mobile_app"


def connect():
    if not PASS:
        raise SystemExit("Set QIZHI_SSH_PASS")
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PASS, timeout=60)
    return c


def sftp_mkdirs(sftp, remote_dir: str) -> None:
    parts = [p for p in remote_dir.split("/") if p]
    path = ""
    for p in parts:
        path += "/" + p
        try:
            sftp.stat(path)
        except IOError:
            try:
                sftp.mkdir(path)
            except Exception:
                pass


def upload_tree(sftp, local: Path, remote: str) -> int:
    n = 0
    for p in local.rglob("*"):
        if not p.is_file():
            continue
        if "__pycache__" in str(p) or p.suffix == ".pyc":
            continue
        rel = p.relative_to(local).as_posix()
        rpath = remote.rstrip("/") + "/" + rel
        sftp_mkdirs(sftp, str(Path(rpath).parent).replace("\\", "/"))
        sftp.put(str(p), rpath)
        n += 1
    return n


def main() -> int:
    if not LOCAL.exists():
        print("MISSING", LOCAL)
        return 1

    client = connect()
    sftp = client.open_sftp()
    print("uploading", LOCAL, "->", REMOTE)
    n = upload_tree(sftp, LOCAL, REMOTE)
    print("uploaded files:", n)

    # verify remote settings html refs
    check = (
        "python3 - <<'PY'\n"
        "import re, pathlib\n"
        "p = pathlib.Path('/opt/qizhi/data/mobile_app/settings/models.html')\n"
        "t = p.read_text(encoding='utf-8')\n"
        "refs = re.findall(r'(?:src|href)=\"([^\"]+)\"', t)\n"
        "print('refs', len(refs))\n"
        "bad = 0\n"
        "for r in refs:\n"
        "    if r.startswith(('http','data:','#','//')): continue\n"
        "    target = (p.parent / r).resolve()\n"
        "    if not target.exists():\n"
        "        print('BAD', r, '->', target)\n"
        "        bad += 1\n"
        "print('bad', bad)\n"
        "css = list(pathlib.Path('/opt/qizhi/data/mobile_app/_next').rglob('*.css'))\n"
        "for c in css:\n"
        "    u = re.findall(r'url\\(([^)]+)\\)', c.read_text(encoding='utf-8', errors='replace'))\n"
        "    print('css', c.name, u[:6])\n"
        "    for x in u:\n"
        "        x = x.strip(\"'\\\"\")\n"
        "        if x.startswith('http') or x.startswith('data:'): continue\n"
        "        tp = (c.parent / x).resolve()\n"
        "        print(' font', x, 'OK' if tp.exists() else 'MISSING '+str(tp))\n"
        "PY\n"
    )
    stdin, stdout, stderr = client.exec_command(check, timeout=60)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    print(out)
    if err:
        print("STDERR:", err)

    # restart api to pick up any mount changes (harmless)
    stdin, stdout, stderr = client.exec_command("systemctl restart qizhi-api && sleep 1 && systemctl is-active qizhi-api", timeout=60)
    print("restart:", stdout.read().decode(), stderr.read().decode())
    sftp.close()
    client.close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
