#!/data/data/com.termux/files/usr/bin/bash
# Liga o robô de comentários e abre o painel. Se cair, volta sozinho em 10s.
# Com --fundo (usado no .bashrc) não abre o navegador.
cd "$(dirname "$0")"
PAINEL="http://localhost:8081"
ABRIR=1
[ "$1" = "--fundo" ] && ABRIR=0
abrir() { [ "$ABRIR" = 1 ] && command -v termux-open-url >/dev/null && termux-open-url "$PAINEL"; }

# já está rodando? só abre o painel
if curl -s -m 2 "$PAINEL/api/resumo" >/dev/null 2>&1; then
  echo "💬 O robô de comentários já está ligado."
  abrir
  exit 0
fi

command -v termux-wake-lock >/dev/null && termux-wake-lock
( sleep 5; abrir ) &

echo "💬 Ligando o robô de comentários... (painel: $PAINEL)"
while true; do
  node src/index.js
  CODIGO=$?
  [ "$CODIGO" = 3 ] && exit 0 # já tinha outro ligado
  echo "Robô parou (código $CODIGO). Religando em 10s..."
  sleep 10
done
