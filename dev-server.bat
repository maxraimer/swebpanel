@echo off
title swebpanel server
cd /d "%~dp0"
call pnpm --filter swebpanel-server dev
pause
