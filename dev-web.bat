@echo off
title swebpanel web
cd /d "%~dp0"
call pnpm --filter swebpanel-web dev
pause
