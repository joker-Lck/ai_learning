"""SSH exec helper for deployment.

密码通过环境变量 QIZHI_SSH_PASS 传入，勿写入仓库。
"""
import os
import sys
import paramiko

HOST = os.environ.get("QIZHI_SSH_HOST", "101.201.80.167")
USER = os.environ.get("QIZHI_SSH_USER", "root")
PASS = os.environ.get("QIZHI_SSH_PASS", "")


def ssh_exec(cmd, timeout=120):
    if not PASS:
        raise SystemExit("请设置环境变量 QIZHI_SSH_PASS")
    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(HOST, username=USER, password=PASS, timeout=30, banner_timeout=30, auth_timeout=30)
    stdin, stdout, stderr = client.exec_command(cmd, timeout=timeout)
    out = stdout.read().decode("utf-8", errors="replace")
    err = stderr.read().decode("utf-8", errors="replace")
    code = stdout.channel.recv_exit_status()
    client.close()
    return code, out, err


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "uname -a; cat /etc/os-release | head -5"
    code, out, err = ssh_exec(cmd)
    print(out)
    if err:
        print("STDERR:", err)
    print("EXIT", code)
