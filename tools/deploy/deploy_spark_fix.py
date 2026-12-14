# -*- coding: utf-8 -*-
"""Upload fixed spark_client.py to server and restart API."""
import os
import paramiko

PASS = os.environ.get("QIZHI_SSH_PASS")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=PASS, timeout=60)
sftp = c.open_sftp()
sftp.put(r"F:\项目\ai教学辅助系统\services\spark_client.py", "/opt/qizhi/services/spark_client.py")
print("uploaded spark_client.py")
sftp.close()
stdin, stdout, stderr = c.exec_command("systemctl restart qizhi-api && sleep 2 && systemctl is-active qizhi-api", timeout=60)
print("restart:", stdout.read().decode(), stderr.read().decode())

# quick smoke test
stdin2, stdout2, stderr2 = c.exec_command(
    "curl -s -m 15 http://127.0.0.1:8000/api/health", timeout=30
)
print("health:", stdout2.read().decode()[:200])
c.close()
