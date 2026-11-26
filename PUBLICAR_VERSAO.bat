@echo off
setlocal EnableExtensions
if not exist "%~dp0ATUALIZAR_LOCAL.ps1" (
  echo [ERRO] ATUALIZAR_LOCAL.ps1 ausente. Extraia o pacote completo antes de atualizar.
  exit /b 1
)
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ATUALIZAR_LOCAL.ps1"
exit /b %ERRORLEVEL%
