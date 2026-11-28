@echo off
rem Start Next.js frontend on port 3001 — PRODUCTION standalone server.
rem 3000 is occupied by vmnat.exe (VMware NAT) on this machine.
rem
rem 独立服务器是 Next.js 官方推荐的生产运行方式，页面秒开。
rem 改了前端代码后需要重新构建：
rem     cd frontend && npm run build
rem     然后把 .next\static 复制到 .next\standalone\.next\static
cd /d "%~dp0..\frontend"
set NODE_ENV=production
set PORT=3001
set HOSTNAME=0.0.0.0
node .next\standalone\server.js
