# -*- coding: utf-8 -*-
import os, paramiko, re

PASS = os.environ.get("QIZHI_SSH_PASS")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=PASS, timeout=60)
stdin, stdout, stderr = c.exec_command("grep -E 'MIMO_|MODEL' /opt/qizhi/.env", timeout=30)
out = stdout.read().decode("utf-8", errors="replace")
err = stderr.read().decode("utf-8", errors="replace")

def mask(line):
    return re.sub(r"(=sk-.{6})\S+", r"\1********", line)

for line in out.splitlines():
    print(mask(line))
if err:
    print("STDERR:", err)

# also test the chat endpoint quickly
stdin2, stdout2, stderr2 = c.exec_command(
    "curl -s -m 20 -X POST http://127.0.0.1:8000/api/tutor/ask -H 'Content-Type: application/json' -d '{\"question\":\"hi\"}' | head -c 300",
    timeout=40,
)
print("TEST:", stdout2.read().decode("utf-8", errors="replace"))
c.close()
