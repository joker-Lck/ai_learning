# -*- coding: utf-8 -*-
import os
import paramiko

os.environ.setdefault("QIZHI_SSH_PASS", "051026_Lu")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=os.environ["QIZHI_SSH_PASS"], timeout=60)
stdin, stdout, stderr = c.exec_command(
    "grep -rhoE 'http://[0-9a-zA-Z\\.:\\-]+/api' /opt/qizhi/data/mobile_app/_next/static/chunks/*.js 2>/dev/null | sort | uniq -c",
    timeout=60,
)
print(stdout.read().decode())
print(stderr.read().decode()[:200])
c.close()
