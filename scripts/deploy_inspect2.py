# -*- coding: utf-8 -*-
"""检查服务器现有 UI 包的 API 地址 + qizhi-api 服务文件清单"""
import os
import paramiko

os.environ.setdefault("QIZHI_SSH_PASS", "051026_Lu")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=os.environ["QIZHI_SSH_PASS"], timeout=60)


def run(cmd, t=60):
    stdin, stdout, stderr = c.exec_command(cmd, timeout=t)
    out = stdout.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    print(f"$ {cmd}\n[rc={code}]\n{out.strip()[:1200]}")
    print("-" * 60)


run("grep -rhoE 'http://[0-9a-zA-Z\\.:\\-]+/api|NEXT_PUBLIC_API_URL[^,;]{0,40}' /opt/qizhi/data/mobile_app/_next/static/chunks/*.js 2>/dev/null | sort | uniq -c | head")
run("ls /opt/qizhi/services | head; ls /opt/qizhi/backend/api | head; ls /opt/qizhi/data | head")
c.close()
