@echo off
rem Robo de Comentarios no Windows: liga o robo e abre o painel. Se cair, religa em 10s.
rem   --fundo  liga sem abrir o painel (usado quando o Windows inicia)
chcp 65001 >nul
cd /d "%~dp0"
title Robo de Comentarios

if not exist "node\node.exe" (
  echo Baixando o Node.js, so na primeira vez...
  powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0windows\baixar-node.ps1"
  if errorlevel 1 (
    echo Nao consegui baixar o Node.js. Verifique a internet e tente de novo.
    pause
    exit /b 1
  )
)
if not exist "config.json" copy /y "config.example.json" "config.json" >nul

set "ABRIR_PAINEL=1"
if /i "%~1"=="--fundo" set "ABRIR_PAINEL=0"

:loop
"node\node.exe" src\index.js
set "CODIGO=%errorlevel%"
rem codigo 3 = o robo ja estava ligado: so abre o painel
if "%CODIGO%"=="3" goto jaligado
echo Robo parou (codigo %CODIGO%). Religando em 10s...
set "ABRIR_PAINEL=0"
timeout /t 10 /nobreak >nul
goto loop

:jaligado
if "%ABRIR_PAINEL%"=="1" call "%~dp0windows\abrir-painel.bat"
exit /b 0
