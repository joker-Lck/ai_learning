@echo off
chcp 65001 >nul
title AI教学辅助系统 - 公网穿透（固定链接）
cd /d "%~dp0"

rem ==========================================================
rem  固定公网链接（长期不变，已注册公钥）：
rem    https://aijiaoxue.serveousercontent.com
rem
rem  想换名字：改下面的 TUNNEL_NAME（英文小写），
rem  改完需到 https://console.serveo.net 重新注册一次公钥。
rem
rem  密钥固定放在纯英文路径，中文路径会被 cmd 批处理破坏
rem ==========================================================
set "TUNNEL_NAME=aijiaoxue"
set "KEY=F:\aitunnel\id_ed25519"

echo ============================================
echo   固定公网链接
echo   https://%TUNNEL_NAME%.serveousercontent.com
echo ============================================
echo.
echo   本窗口保持开着，隧道就一直在。
echo   断线会自动重连，链接不变。
echo.

:loop
echo [%date% %time%] 建立隧道...
"%SystemRoot%\System32\OpenSSH\ssh.exe" -o StrictHostKeyChecking=accept-new -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -o ExitOnForwardFailure=yes -i "%KEY%" -R %TUNNEL_NAME%:80:localhost:3001 serveo.net
echo [%date% %time%] 隧道断开，10 秒后自动重连...
timeout /t 10 /nobreak >nul
goto loop
