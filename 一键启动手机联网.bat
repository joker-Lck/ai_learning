@echo off
chcp 65001 >nul
title 启智AI - 手机联网服务
cd /d "F:\项目\ai教学辅助系统"

echo [1/4] MySQL...
tasklist /FI "IMAGENAME eq mysqld.exe" 2>nul | findstr /I "mysqld" >nul || start "MySQL" /min "F:\项目\ai教学辅助系统\logs\start-mysql.bat"

echo [2/4] 后端 API...
tasklist /FI "IMAGENAME eq python.exe" 2>nul | findstr /I "python" >nul || start "Backend" /min "F:\项目\ai教学辅助系统\logs\start-backend.bat"

timeout /t 8 /nobreak >nul

echo [3/4] 公网隧道...
taskkill /F /IM ssh.exe >nul 2>&1
timeout /t 1 /nobreak >nul
start "Tunnel" /min cmd /c ""C:\Windows\System32\OpenSSH\ssh.exe" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:127.0.0.1:8000 serveo.net > F:\aitunnel\now.log 2> F:\aitunnel\now.err"

echo [4/4] 等待公网地址...
timeout /t 12 /nobreak >nul
echo.
echo ========== 公网地址 ==========
type F:\aitunnel\now.log
echo.
echo 手机 App 设置里填:  <上面地址>/api
echo 例: https://xxxx.serveousercontent.com/api
echo ==============================
echo 注意: 免费隧道约 10 分钟换一次地址。
echo 若手机连不上，重新运行本脚本，把新地址填进 App 设置。
echo.
pause
