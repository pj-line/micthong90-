@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
title ไมค์ทอง 90

where node >nul 2>nul
if errorlevel 1 (
  echo [ไมค์ทอง 90] ไม่พบ Node.js — กรุณาติดตั้ง Node.js 20 ขึ้นไปจาก https://nodejs.org แล้วลองอีกครั้ง
  pause
  exit /b 1
)

if not exist "backend\.venv\Scripts\python.exe" (
  echo [ไมค์ทอง 90] ครั้งแรก: กำลังติดตั้ง Python, PyTorch, FFmpeg และ build หน้าเว็บ ...
  call npm run setup
  if errorlevel 1 (
    echo [ไมค์ทอง 90] ติดตั้งไม่สำเร็จ — ดูข้อความด้านบนแล้วลองใหม่
    pause
    exit /b 1
  )
)

call npm start
echo.
pause
