@echo off
rem Desliga o robo de comentarios de vez (ate abrir o atalho de novo ou reiniciar o Windows).
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$p = Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'cmd.exe' -and $_.CommandLine -like '*Comentarios.bat*') -or ($_.Name -eq 'node.exe' -and $_.ExecutablePath -like '*comentarios-bot\node\node.exe') };" ^
  "$p | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue };" ^
  "if ($p) { 'Robo de comentarios desligado.' } else { 'O robo ja estava desligado.' }"
timeout /t 3 >nul
