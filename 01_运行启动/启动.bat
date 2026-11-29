@echo off
chcp 936 >nul
title AI教学辅助系统 - 一键启动器
setlocal EnableDelayedExpansion
cd /d "%~dp0.."
set "ROOT=%CD%\"

rem ==========================================================
rem  AI教学辅助系统 — 唯一启动入口（其余启动脚本已合并到这里）
rem
rem  用法：
rem    启动.bat                 本地启动（5 秒菜单，默认 1）
rem    启动.bat local           本地启动
rem    启动.bat local standalone 本地启动（前端用生产构建）
rem    启动.bat tunnel          本地启动 + 临时公网链接
rem    启动.bat tunnel-fixed    本地启动 + 固定公网链接
rem    启动.bat stop            停止全部服务
rem
rem  终端窗口最多 2 个：后端 + 前端；
rem  MySQL 与公网隧道在后台隐藏运行，日志见 logs\ 与 03_内网穿透\tunnel.log
rem ==========================================================

set "BE_PORT=8000"
set "FE_PORT=3001"
set "MYSQL_PORT=3306"
set "MYSQL_HOME=C:\Program Files\MySQL\MySQL Server 8.4"
set "MYSQL_DATADIR=C:\ProgramData\MySQL\MySQL Server 8.4\data"
set "TUNNEL_NAME=aijiaoxue"
set "TUNNEL_KEY=F:\aitunnel\id_ed25519"
set "SSH=%SystemRoot%\System32\OpenSSH\ssh.exe"
set "TUNNEL_DIR=%ROOT%03_内网穿透"
set "FRONTEND_MODE=dev"
set "TUNNEL_MODE="

set "ACTION=%~1"
set "MODE2=%~2"
if not "%MODE2%"=="" set "FRONTEND_MODE=%MODE2%"
if "%ACTION%"=="" goto menu
goto dispatch

:menu
echo.
echo   ============================================
echo    AI 教学辅助系统 — 一键启动
echo   ============================================
echo    [1] 本地启动（默认）
echo    [2] 本地启动 + 临时公网链接
echo    [3] 本地启动 + 固定公网链接
echo    [4] 停止全部服务
echo   ============================================
choice /C 1234 /T 5 /D 1 /N /M "请选择（5 秒后默认 [1]）: "
if errorlevel 4 (set "ACTION=stop") else if errorlevel 3 (set "ACTION=tunnel-fixed") else if errorlevel 2 (set "ACTION=tunnel") else (set "ACTION=local")
goto dispatch

:dispatch
if /I "%ACTION%"=="stop" goto stop_all
if /I "%ACTION%"=="tunnel" set "TUNNEL_MODE=temp"
if /I "%ACTION%"=="tunnel-fixed" set "TUNNEL_MODE=fixed"
if /I "%ACTION%"=="standalone" set "FRONTEND_MODE=standalone"
if /I "%ACTION%"=="local" set "FRONTEND_MODE=%FRONTEND_MODE%"
goto preflight

rem ==================== 启动前检查 ====================
:preflight
echo.
echo   [检查] 运行环境...
if not exist "%ROOT%.venv\Scripts\python.exe" (
    echo   [X] 缺少 .venv，请先运行 scripts\setup.bat
    pause & exit /b 1
)
node --version >nul 2>&1
if errorlevel 1 (
    echo   [X] 未找到 Node.js
    pause & exit /b 1
)
if not exist "%ROOT%.env" (
    if exist "%ROOT%.env.example" (
        copy "%ROOT%.env.example" "%ROOT%.env" >nul
        echo   [!] 已从 .env.example 生成 .env，请填写配置后重新启动
        pause & exit /b 1
    ) else (
        echo   [X] 缺少 .env
        pause & exit /b 1
    )
)
echo   [OK] venv / Node / .env

rem ==================== MySQL（隐藏后台） ====================
call :port_busy %MYSQL_PORT%
if not errorlevel 1 goto mysql_ready
echo   [1/4] 启动 MySQL（后台隐藏）...
if not exist "%MYSQL_HOME%\bin\mysqld.exe" (
    echo   [X] 未找到 mysqld：%MYSQL_HOME%
    pause & exit /b 1
)
for %%I in ("%MYSQL_HOME%\bin\mysqld.exe") do set "MYSQLD_EXE=%%~sI"
for %%I in ("%MYSQL_DATADIR%") do set "ARG_DATADIR=--datadir=%%~sI"
set "ARG_PORT=--port=%MYSQL_PORT%"
powershell -NoProfile -Command "Start-Process -FilePath $env:MYSQLD_EXE -ArgumentList $env:ARG_DATADIR,$env:ARG_PORT -WindowStyle Hidden"
call :wait_port %MYSQL_PORT% 30
if errorlevel 1 (
    echo   [X] MySQL 启动超时，详见 logs\mysqld.err.log
    pause & exit /b 1
)
echo   [OK] MySQL :%MYSQL_PORT%
goto backend_start
:mysql_ready
echo   [1/4] MySQL 已在运行

rem ==================== 后端（终端 1/2） ====================
:backend_start
call :port_busy %BE_PORT%
if not errorlevel 1 goto frontend_start
echo   [2/4] 启动后端 :%BE_PORT% （终端 1/2）
start "AI教学辅助系统 - 后端 :%BE_PORT%" /D "%ROOT%" cmd /k ""%ROOT%.venv\Scripts\python.exe" -m uvicorn backend.main:app --host 0.0.0.0 --port %BE_PORT%"
echo         等待后端就绪（加载嵌入模型约 20-60 秒）...
call :wait_http http://localhost:%BE_PORT%/api/health 90
if errorlevel 1 (
    echo   [X] 后端启动超时，请查看「后端」终端窗口
    pause & exit /b 1
)
echo   [OK] 后端就绪
goto frontend_start2
:frontend_start
echo   [2/4] 后端已在运行 :%BE_PORT%

rem ==================== 前端（终端 2/2） ====================
:frontend_start2
call :port_busy %FE_PORT%
if not errorlevel 1 goto frontend_ready
echo   [3/4] 启动前端 :%FE_PORT% （终端 2/2，模式=%FRONTEND_MODE%）
if /I "%FRONTEND_MODE%"=="standalone" goto fe_standalone
start "AI教学辅助系统 - 前端 :%FE_PORT%" /D "%ROOT%frontend" cmd /k "set PORT=%FE_PORT%&& npx next dev --turbo --port %FE_PORT%"
goto fe_wait
:fe_standalone
if not exist "%ROOT%frontend\.next\standalone\server.js" (
    echo   [!] 未找到生产构建，回退开发模式（如需构建：cd frontend ^&^& npm run build）
    start "AI教学辅助系统 - 前端 :%FE_PORT%" /D "%ROOT%frontend" cmd /k "set PORT=%FE_PORT%&& npx next dev --turbo --port %FE_PORT%"
    goto fe_wait
)
if exist "%ROOT%frontend\.next\static" (
    powershell -NoProfile -Command "New-Item -ItemType Directory -Force -Path '%ROOT%frontend\.next\standalone\.next' | Out-Null; Copy-Item -Recurse -Force '%ROOT%frontend\.next\static' '%ROOT%frontend\.next\standalone\.next\static'"
)
start "AI教学辅助系统 - 前端 :%FE_PORT%" /D "%ROOT%frontend" cmd /k "set NODE_ENV=production&& set PORT=%FE_PORT%&& set HOSTNAME=0.0.0.0&& node .next\standalone\server.js"
:fe_wait
call :wait_http http://localhost:%FE_PORT%/ 90
if errorlevel 1 (
    echo   [X] 前端启动超时，请查看「前端」终端窗口
    pause & exit /b 1
)
echo   [OK] 前端就绪
goto tunnel_start
:frontend_ready
echo   [3/4] 前端已在运行 :%FE_PORT%

rem ==================== 公网隧道（隐藏后台） ====================
:tunnel_start
if "%TUNNEL_MODE%"=="" goto summary
if not exist "%SSH%" (
    echo   [X] 未找到 OpenSSH ssh.exe，无法穿透
    goto summary
)
echo   [4/4] 建立公网隧道（后台隐藏）...
del "%TUNNEL_DIR%\tunnel.log" 2>nul
if "%TUNNEL_MODE%"=="fixed" goto tunnel_fixed
goto tunnel_temp

:tunnel_fixed
if not exist "%TUNNEL_KEY%" (
    echo   [X] 缺少隧道密钥：%TUNNEL_KEY%
    goto summary
)
powershell -NoProfile -Command "Start-Process -FilePath '%SSH%' -ArgumentList '-o','StrictHostKeyChecking=accept-new','-o','ServerAliveInterval=30','-o','ServerAliveCountMax=3','-o','ExitOnForwardFailure=yes','-i','%TUNNEL_KEY%','-R','%TUNNEL_NAME%:80:localhost:%FE_PORT%','serveo.net' -WindowStyle Hidden -RedirectStandardOutput '%TUNNEL_DIR%\tunnel.log' -RedirectStandardError '%TUNNEL_DIR%\tunnel.err'"
set "PUBLIC_URL=https://%TUNNEL_NAME%.serveousercontent.com"
echo   [OK] 固定公网链接: %PUBLIC_URL%
goto summary

:tunnel_temp
powershell -NoProfile -Command "Start-Process -FilePath '%SSH%' -ArgumentList '-o','StrictHostKeyChecking=accept-new','-o','ServerAliveInterval=30','-o','ExitOnForwardFailure=yes','-R','80:localhost:%FE_PORT%','serveo.net' -WindowStyle Hidden -RedirectStandardOutput '%TUNNEL_DIR%\tunnel.log' -RedirectStandardError '%TUNNEL_DIR%\tunnel.err'"
echo         等待临时公网链接...
set /a _tn=0
:tunnel_wait
ping -n 3 127.0.0.1 >nul
findstr /C:"serveousercontent.com" "%TUNNEL_DIR%\tunnel.log" >nul 2>&1
if not errorlevel 1 goto tunnel_ok
set /a _tn+=1
if !_tn! LSS 30 goto tunnel_wait
echo   [!] 隧道建立超时，可稍后查看 03_内网穿透\tunnel.log
goto summary
:tunnel_ok
for /f "tokens=*" %%u in ('findstr /C:"serveousercontent.com" "%TUNNEL_DIR%\tunnel.log"') do set "PUBLIC_URL=%%u"
echo   [OK] 临时公网链接: %PUBLIC_URL%
goto summary

rem ==================== 汇总 ====================
:summary
echo.
echo   ============================================
echo    启动完成（服务在后台/独立终端运行）
echo    本地:  http://localhost:%FE_PORT%
echo    API:   http://localhost:%BE_PORT%/api/docs
if defined PUBLIC_URL echo    公网:  %PUBLIC_URL%
echo.
echo    停止全部: 启动.bat stop
echo   ============================================
if defined PUBLIC_URL start "" "%PUBLIC_URL%"
start "" "http://localhost:%FE_PORT%"
ping -n 6 127.0.0.1 >nul
exit /b 0

rem ==================== 停止全部 ====================
:stop_all
echo.
echo   正在停止全部服务...
call :kill_port %BE_PORT% python
call :kill_port %FE_PORT% node
call :kill_port 3000 node
call :kill_port 3002 node
call :kill_port %MYSQL_PORT% mysqld
if exist "%SSH%" (
    for /f "tokens=2" %%p in ('tasklist /FI "IMAGENAME eq ssh.exe" /FO LIST ^| findstr /I "PID"') do taskkill /F /PID %%p >nul 2>&1
)
echo   [OK] 已停止后端 / 前端 / MySQL / 隧道
ping -n 4 127.0.0.1 >nul
exit /b 0

rem ==================== 工具函数 ====================
:port_busy
rem 用法 call :port_busy 端口 —— 占用返回 0，空闲返回 1
netstat -ano -p TCP | findstr /R /C:":%1 .*LISTENING" >nul 2>&1
exit /b %errorlevel%

:wait_port
rem 用法 call :wait_port 端口 秒数
set /a _w=0
:wait_port_loop
call :port_busy %1
if not errorlevel 1 exit /b 0
ping -n 2 127.0.0.1 >nul
set /a _w+=1
if !_w! LSS %2 goto wait_port_loop
exit /b 1

:wait_http
rem 用法 call :wait_http URL 秒数
set /a _h=0
:wait_http_loop
curl -s -o nul --max-time 3 %1 && exit /b 0
ping -n 3 127.0.0.1 >nul
set /a _h+=2
if !_h! LSS %2 goto wait_http_loop
exit /b 1

:kill_port
rem 用法 call :kill_port 端口 进程名 —— 仅当占用者是指定进程才杀，避免误伤
for /f "tokens=5" %%p in ('netstat -ano -p TCP ^| findstr /R /C:":%1 .*LISTENING"') do (
    tasklist /FI "PID eq %%p" /FO CSV /NH 2>nul | findstr /I "%2" >nul && (
        echo        停止 %2 (PID %%p, 端口 %1)
        taskkill /F /PID %%p >nul 2>&1
    )
)
exit /b 0
