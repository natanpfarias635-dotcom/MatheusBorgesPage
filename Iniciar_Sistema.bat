@echo off
chcp 65001 >nul
title Dr. Matheus Borges — Consultoria Medica

cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] Node.js nao encontrado neste computador.
  echo Instale a versao LTS em https://nodejs.org e tente novamente.
  echo.
  pause
  exit /b 1
)

node "%~dp0scripts\dev-win.mjs" --open
if %errorlevel% neq 0 (
  echo.
  echo [ERRO] O servidor foi encerrado com erro. Verifique a mensagem acima.
  echo.
  pause
)
