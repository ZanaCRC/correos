@echo off
setlocal
title Correos - desactivar autoarranque

set "LNK=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\Correos.lnk"

if exist "%LNK%" (
  del "%LNK%"
  echo Autoarranque desactivado.
) else (
  echo El autoarranque no estaba activado.
)
pause
