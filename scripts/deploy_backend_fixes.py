# -*- coding: utf-8 -*-
"""部署后端修复到阿里服务器并重启 qizhi-api"""
import os
import paramiko

os.environ.setdefault("QIZHI_SSH_PASS", "051026_Lu")
ROOT = r"F:\项目\ai教学辅助系统"
FILES = {
    rf"{ROOT}\backend\api\auth.py": "/opt/qizhi/backend/api/auth.py",
    rf"{ROOT}\backend\api\lesson.py": "/opt/qizhi/backend/api/lesson.py",
    rf"{ROOT}\services\student_data_service.py": "/opt/qizhi/services/student_data_service.py",
    rf"{ROOT}\services\collaboration_service.py": "/opt/qizhi/services/collaboration_service.py",
    rf"{ROOT}\data\collaboration_db.py": "/opt/qizhi/data/collaboration_db.py",
}

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect("101.201.80.167", username="root", password=os.environ["QIZHI_SSH_PASS"], timeout=60)
sftp = c.open_sftp()
for local, remote in FILES.items():
    sftp.put(local, remote)
    print("uploaded", remote)
sftp.close()

stdin, stdout, stderr = c.exec_command(
    "systemctl restart qizhi-api && sleep 3 && systemctl is-active qizhi-api", timeout=90
)
print("restart:", stdout.read().decode().strip(), stderr.read().decode().strip())

stdin2, stdout2, stderr2 = c.exec_command(
    "curl -s -m 15 http://127.0.0.1:8000/api/health", timeout=30
)
print("health:", stdout2.read().decode()[:200])
c.close()
