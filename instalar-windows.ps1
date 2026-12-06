# Instalador do robo de comentarios no Windows.
# Uso (PowerShell): irm https://raw.githubusercontent.com/thiagodepaulamkt-hue/comentarios-bot/main/instalar-windows.ps1 | iex
$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/thiagodepaulamkt-hue/comentarios-bot.git'
$pasta = Join-Path $env:USERPROFILE 'comentarios-bot'

Write-Host 'Instalando o robo de comentarios...'
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  throw 'Falta o Git. Instale em https://git-scm.com/download/win e rode este comando de novo.'
}
if (Test-Path (Join-Path $pasta '.git')) {
  Write-Host 'Ja instalado, atualizando...'
  git -C $pasta fetch origin main
  git -C $pasta reset --hard origin/main
} else {
  git clone --depth 1 $repo $pasta
}
if (-not (Test-Path (Join-Path $pasta 'config.json'))) { Copy-Item (Join-Path $pasta 'config.example.json') (Join-Path $pasta 'config.json') }
if (-not (Test-Path (Join-Path $pasta 'node\node.exe'))) {
  Write-Host 'Baixando o Node.js (so na primeira vez, 1 a 2 minutos)...'
  & powershell -NoProfile -ExecutionPolicy Bypass -File (Join-Path $pasta 'windows\baixar-node.ps1')
  if ($LASTEXITCODE -ne 0) { throw 'Nao consegui baixar o Node.js. Verifique a internet e rode de novo.' }
}

# Atalhos: area de trabalho (abre o painel) e Inicializar (liga escondido quando o Windows inicia)
$sh = New-Object -ComObject WScript.Shell
function Novo-Atalho($arquivo, $argumento) {
  $l = $sh.CreateShortcut($arquivo)
  $l.TargetPath = Join-Path $env:WINDIR 'System32\wscript.exe'
  $l.Arguments = ('"{0}" {1}' -f (Join-Path $pasta 'windows\ligar-escondido.vbs'), $argumento).Trim()
  $l.WorkingDirectory = $pasta
  $l.IconLocation = (Join-Path $pasta 'src\icone.ico') + ',0'
  $l.Description = 'Robo de Comentarios (Instagram e Facebook)'
  $l.Save()
}
$coment = "Coment$([char]0xE1)rios"
Novo-Atalho (Join-Path ([Environment]::GetFolderPath('Desktop')) "$coment.lnk") ''
Novo-Atalho (Join-Path ([Environment]::GetFolderPath('Startup')) "Rob$([char]0xF4) de $coment.lnk") '--fundo'

Write-Host ''
Write-Host "Pronto! Abrindo o painel... (atalho '$coment' na area de trabalho)"
Start-Process (Join-Path $env:WINDIR 'System32\wscript.exe') ('"{0}"' -f (Join-Path $pasta 'windows\ligar-escondido.vbs'))
