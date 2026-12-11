"""Upload file via SFTP to ECS.

密码通过环境变量 QIZHI_SSH_PASS 传入，勿写入仓库。
"""
import os
import sys
import paramiko

HOST = os.environ.get("QIZHI_SSH_HOST", "101.201.80.167")
USER = os.environ.get("QIZHI_SSH_USER", "root")
PASS = os.environ.get("QIZHI_SSH_PASS", "")


def upload(local, remote):
    if not PASS:
        raise SystemExit("请设置环境变量 QIZHI_SSH_PASS")
    c = paramiko.SSHClient()
    c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    c.connect(HOST, username=USER, password=PASS, timeout=60)
    sftp = c.open_sftp()
    rdir = os.path.dirname(remote).replace("\\", "/")
    parts = [p for p in rdir.split("/") if p]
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
    sftp.put(local, remote)
    st = sftp.stat(remote)
    print(f"uploaded {local} -> {remote} ({st.st_size} bytes)")
    sftp.close()
    c.close()


if __name__ == "__main__":
    upload(sys.argv[1], sys.argv[2])
