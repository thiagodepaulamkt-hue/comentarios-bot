#!/data/data/com.termux/files/usr/bin/bash
# Instalador do robô de comentários no Termux (Android).
# Uso: curl -fsSL https://raw.githubusercontent.com/thiagodepaulamkt-hue/comentarios-bot/main/instalar.sh | bash
set -e
REPO="https://github.com/thiagodepaulamkt-hue/comentarios-bot.git"
PASTA="$HOME/comentarios-bot"

echo "💬 Instalando o robô de comentários..."
yes | pkg upgrade -y -o Dpkg::Options::="--force-confnew" || true
pkg install -y -o Dpkg::Options::="--force-confnew" nodejs-lts git curl termux-tools

if [ -d "$PASTA/.git" ]; then
  echo "➡️  Já instalado, atualizando..."
  git -C "$PASTA" pull --ff-only
else
  git clone --depth 1 "$REPO" "$PASTA"
fi

cd "$PASTA"
[ -f config.json ] || cp config.example.json config.json

# liga o robô sempre que abrir o Termux. Vai no COMEÇO do .bashrc e em segundo
# plano, para não travar nem ser travado pelo robô de achadinhos (que fica em primeiro plano).
mkdir -p dados
if ! grep -q "comentarios-bot/iniciar.sh" "$HOME/.bashrc" 2>/dev/null; then
  touch "$HOME/.bashrc"
  {
    echo '# robô de comentários: liga em segundo plano ao abrir o Termux (registro em ~/comentarios-bot/dados/terminal.log)'
    echo '(bash ~/comentarios-bot/iniciar.sh --fundo >> ~/comentarios-bot/dados/terminal.log 2>&1 &)'
    echo ''
    cat "$HOME/.bashrc"
  } > "$HOME/.bashrc.novo"
  mv "$HOME/.bashrc.novo" "$HOME/.bashrc"
fi

# Termux:Boot (opcional): liga o robô quando o celular reiniciar
mkdir -p "$HOME/.termux/boot"
cat > "$HOME/.termux/boot/robo-comentarios.sh" <<'EOF'
#!/data/data/com.termux/files/usr/bin/sh
bash ~/comentarios-bot/iniciar.sh --fundo >> ~/comentarios-bot/dados/terminal.log 2>&1
EOF
chmod +x "$HOME/.termux/boot/robo-comentarios.sh"

echo ""
echo "✅ Instalado! Ligando o robô e abrindo o painel no navegador..."
echo "   (se o navegador não abrir sozinho, acesse: http://localhost:8081)"
echo ""
(bash "$PASTA/iniciar.sh" >> "$PASTA/dados/terminal.log" 2>&1 &)
