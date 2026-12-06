# Baixa o Node.js portatil para a pasta node\ do robo (nao instala nada no Windows).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$raiz = Split-Path -Parent $PSScriptRoot
$versao = 'v22.11.0'
$nome = "node-$versao-win-x64"
$zip = Join-Path $env:TEMP "$nome.zip"
$tmp = Join-Path $env:TEMP 'comentarios-bot-node'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Invoke-WebRequest -UseBasicParsing "https://nodejs.org/dist/$versao/$nome.zip" -OutFile $zip
if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
Expand-Archive -Path $zip -DestinationPath $tmp
if (Test-Path (Join-Path $raiz 'node')) { Remove-Item (Join-Path $raiz 'node') -Recurse -Force }
Move-Item (Join-Path $tmp $nome) (Join-Path $raiz 'node')
Remove-Item $zip, $tmp -Recurse -Force
Write-Host "Node.js $versao pronto."
