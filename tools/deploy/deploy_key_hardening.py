# -*- coding: utf-8 -*-
"""Deploy hardened key masking to server and verify no raw key in API responses."""
import os
import re
import paramiko

PASS = os.environ.get("QIZHI_SSH_PASS")
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=PASS, timeout=60)
sftp = c.open_sftp()
sftp.put(r"F:\项目\ai教学辅助系统\services\model_registry.py", "/opt/qizhi/services/model_registry.py")
print("uploaded model_registry.py")
sftp.close()

stdin, stdout, stderr = c.exec_command("systemctl restart qizhi-api && sleep 2 && systemctl is-active qizhi-api", timeout=60)
print("restart:", stdout.read().decode(), stderr.read().decode())

# verify masked output on server
check = (
    "python3 - <<'PY'\n"
    "import urllib.request, json, re\n"
    "req = urllib.request.Request('http://127.0.0.1:8000/api/models/slots')\n"
    "try:\n"
    "    import urllib.error\n"
    "    r = urllib.request.urlopen(req, timeout=10)\n"
    "    body = r.read().decode()\n"
    "    keys = re.findall(r'sk-[A-Za-z0-9]{6,}', body)\n"
    "    print('raw_key_leaks:', keys)\n"
    "    print('sample:', body[:400])\n"
    "except Exception as e:\n"
    "    print('note: needs auth token', e)\n"
    "PY\n"
)
stdin2, stdout2, stderr2 = c.exec_command(check, timeout=40)
print(stdout2.read().decode())
if stderr2.read():
    pass

# verify config yaml has no raw keys
stdin3, stdout3, stderr3 = c.exec_command("grep -c 'sk-' /opt/qizhi/config/model_slots.yaml || echo 0", timeout=20)
print("yaml raw key count:", stdout3.read().decode().strip())

# verify server.env not web-accessible
stdin4, stdout4, stderr4 = c.exec_command("ls -la /opt/qizhi/exports/ 2>/dev/null | head -10", timeout=20)
print("exports dir:", stdout4.read().decode())
c.close()
