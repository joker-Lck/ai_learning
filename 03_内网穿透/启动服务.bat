@echo off
chcp 65001 >nul
title AI教学辅助系统 - 本地服务
setlocal
cd /d "%~dp0.."
set "ROOT=%CD%\"

echo ============================================
echo   AI教学辅助系统 - 启动本地服务
echo   MySQL :3306  后端 :8000  前端 :3001
echo ============================================

:: ---- MySQL ----
netstat -ano -p TCP | findstr /R /C:":3306 .*LISTENING" >nul 2>&1
if errorlevel 1 (
    echo [1/3] 启动 MySQL...
    start "MySQL" /min cmd /c ""%ROOT%03_内网穿透\start_mysql.bat""
    timeout /t 8 /nobreak >nul
) else (
    echo [1/3] MySQL 已在运行
)

:: ---- 后端 ----
netstat -ano -p TCP | findstr /R /C:":8000 .*LISTENING" >nul 2>&1
if errorlevel 1 (
    echo [2/3] 启动后端 :8000 ...
    start "Backend" /min cmd /c ""%ROOT%03_内网穿透\start_backend.bat""
    echo       等待后端就绪（需加载嵌入模型，约 20 秒）...
    :wait_be
    timeout /t 3 /nobreak >nul
    curl -s http://localhost:8000/api/health >nul 2>&1
    if errorlevel 1 goto wait_be
    echo       [OK] 后端就绪
) else (
    echo [2/3] 后端已在运行
)

:: ---- 前端 ----
netstat -ano -p TCP | findstr /R /C:":3001 .*LISTENING" >nul 2>&1
if errorlevel 1 (
    echo [3/3] 启动前端 :3001 ...
    start "Frontend" /min cmd /c ""%ROOT%03_内网穿透\start_frontend.bat""
    :wait_fe
    timeout /t 3 /nobreak >nul
    curl -s http://localhost:3001 >nul 2>&1
    if errorlevel 1 goto wait_fe
    echo       [OK] 前端就绪
) else (
    echo [3/3] 前端已在运行
)

echo.
echo ============================================
echo   本地访问:  http://localhost:3001
echo   接口文档:  http://localhost:8000/api/docs
echo.
echo   下一步: 运行「启动穿透.bat」生成公网链接
echo ============================================
pause
