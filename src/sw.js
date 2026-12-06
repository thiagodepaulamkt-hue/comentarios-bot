// Service worker mínimo: só existe para o Chrome oferecer "Instalar app".
// Não guarda nada em cache: o painel sempre mostra os dados ao vivo do robô.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return
  e.respondWith(fetch(e.request).catch(() => new Response(
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<body style="font:16px system-ui;padding:24px;background:#3b4fd8;color:#fff">' +
    '<h2>💬 O robô está desligado</h2><p>No notebook: abra o atalho <b>Comentários</b> na área de trabalho. No celular: abra o <b>Termux</b>. Depois volte aqui.</p>' +
    '<button onclick="location.reload()" style="font:inherit;padding:12px 18px;border:0;border-radius:10px">Tentar de novo</button>',
    { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
  )))
})
