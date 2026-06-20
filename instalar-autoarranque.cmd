@echo off
setlocal
title Correos - activar autoarranque

set "TARGET=%~dp0iniciar.cmd"
set "WORKDIR=%~dp0"
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
set "LNK=%STARTUP%\Correos.lnk"

powershell -NoProfile -Command "$s=(New-Object -ComObject WScript.Shell).CreateShortcut('%LNK%'); $s.TargetPath='%TARGET%'; $s.WorkingDirectory='%WORKDIR%'; $s.WindowStyle=7; $s.Description='Lector de correos Microsoft'; $s.Save()"

if errorlevel 1 (
  echo No se pudo crear el acceso directo de inicio.
  pause
  exit /b 1
)

echo.
echo Listo. "Correos" se iniciara automaticamente al encender la PC (ventana minimizada).
echo Acceso directo creado en:
echo   %LNK%
echo.
echo Para desactivarlo, ejecuta desinstalar-autoarranque.cmd
pause
