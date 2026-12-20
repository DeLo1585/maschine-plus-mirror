@echo off
title M+ Mirror
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js not found. Please install it: winget install OpenJS.NodeJS.LTS & pause & exit /b 1)
node server.mjs
if errorlevel 1 pause
