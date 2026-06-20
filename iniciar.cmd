@echo off
setlocal
title Correos - lector de codigos
cd /d "%~dp0"

REM --- Verifica Node.js ---
where node >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js. Instalalo desde https://nodejs.org ^(version LTS^) y vuelve a intentar.
  pause
  exit /b 1
)

REM --- Verifica pnpm (lo instala si falta) ---
where pnpm >nul 2>nul
if errorlevel 1 (
  echo Instalando pnpm...
  call npm install -g pnpm || (echo Error instalando pnpm. & pause & exit /b 1)
)

REM --- Instala dependencias la primera vez ---
if not exist "node_modules" (
  echo Instalando dependencias ^(solo la primera vez^)...
  call pnpm install || (echo Error en pnpm install. & pause & exit /b 1)
)

REM --- Construye si no hay build ---
if not exist ".next" (
  echo Construyendo la app ^(solo la primera vez^)...
  call pnpm build || (echo Error en pnpm build. & pause & exit /b 1)
)

REM --- Abre el navegador unos segundos despues, sin bloquear ---
start "" /min powershell -NoProfile -Command "Start-Sleep -Seconds 5; Start-Process 'http://localhost:3000'"

echo.
echo Iniciando Correos en http://localhost:3000
echo Deja esta ventana abierta mientras uses la app. Cierrala para detenerla.
echo.

REM --- Arranca el servidor (bloquea esta ventana) ---
call pnpm start
