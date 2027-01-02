# -*- coding: utf-8 -*-
"""部署前置检查：SSH 连通 + 服务器现状（服务状态/模型配置/Ollama）"""
import os
import paramiko

os.environ.setdefault("QIZHI_SSH_PASS", "051026_Lu")
PASS = os.environ["QIZHI_SSH_PASS"]
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=PASS, timeout=60)


def run(cmd, t=60):
    stdin, stdout, stderr = c.exec_command(cmd, timeout=t)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    print(f"$ {cmd}\n[rc={code}]\n{out.strip()[:1500]}")
    if err.strip():
        print(f"[err] {err.strip()[:300]}")
    print("-" * 60)


run("systemctl is-active qizhi-api; ls /opt/qizhi | head -20")
run("grep -E 'provider|model:' /opt/qizhi/config/model_slots.yaml | head -20")
run("grep -E 'MIMO|OLLAMA|LOCAL' /opt/qizhi/.env | sed 's/=.\\{6\\}.*/=***/'")
run("curl -s -m 10 http://127.0.0.1:8000/api/health; echo; curl -s -m 10 http://127.0.0.1:8000/api/app/version | head -c 300")
run("ss -tlnp | grep -E ':8000|:3306|:11434' | head -5")
c.close()
