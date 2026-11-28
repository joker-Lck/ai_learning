@echo off
chcp 65001 >nul
title AI教学辅助系统 - 公网穿透（临时链接）
cd /d "%~dp0"

echo ============================================
echo   内网穿透 - 临时公网链接
echo   通过 serveo.net 将本机 :3001 暴露到公网
echo ============================================
echo.
echo   本窗口不能关闭，关闭即断开链接。
echo   链接每次重启都会变，适合临时演示。
echo   要长期固定链接请运行「启动穿透_固定链接.bat」
echo.
echo   正在建立隧道...
echo.

del tunnel.log 2>nul
start /b "" "%SystemRoot%\System32\OpenSSH\ssh.exe" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:localhost:3001 serveo.net > tunnel.log 2>&1

:wait
timeout /t 2 /nobreak >nul
findstr /C:"serveousercontent.com" tunnel.log >nul 2>&1
if errorlevel 1 goto wait

echo ============================================
echo   公网链接已就绪：
echo.
findstr /C:"Forwarding HTTP" tunnel.log
echo.
echo   把上面的 https://... 链接发给任何人即可打开
echo   （首次打开会有一个安全提示页，点继续访问）
echo ============================================
echo.
echo   按 Ctrl+C 结束隧道，或直接关掉本窗口
echo.
"%SystemRoot%\System32\OpenSSH\ssh.exe" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ExitOnForwardFailure=yes -R 80:localhost:3001 serveo.net
