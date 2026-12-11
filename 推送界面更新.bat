@echo off
chcp 65001 >nul
title 启智AI - 一键推送界面更新到手机 App
cd /d "F:\项目\ai教学辅助系统\mobile"

echo 正在构建并发布界面...
call npm run push-ui

echo.
echo 完成！手机端打开 App 会自动加载新界面（无需重装 APK）。
echo 如需强制同步：App → 设置 → 界面热更新 → 立即同步最新界面
echo.
pause
