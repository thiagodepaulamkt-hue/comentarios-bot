@echo off
rem Abre o painel numa janela propria (modo app do Chrome ou do Edge); sem eles, no navegador padrao.
set "URL=http://localhost:8081"
for %%C in (
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"
) do (
  if exist %%C (
    start "" %%C --app=%URL%
    exit /b 0
  )
)
start "" %URL%
