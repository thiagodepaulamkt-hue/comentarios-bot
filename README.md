# 💬 Robô de Comentários: Instagram + Facebook

Responde sozinho aos comentários dos seus Instagrams e páginas do Facebook que tiverem uma das **palavras-chave**. Para cada um:

1. **responde no comentário** com uma das mensagens que você escreveu (sorteada, sem repetir a última);
2. **manda uma DM** para a pessoa com outra mensagem sorteada e **o link da página de vendas daquela conta**, que vai em toda DM.

- **Sempre ligado**: verifica os comentários novos a cada 3 minutos (dá para mudar).
- **Recuperar perdidos**: botões de **24h, 48h, 72h e 7 dias** no painel. Ele relê o período e responde só quem ficou sem resposta. Quem você já respondeu na mão fica de fora.
- Várias contas ao mesmo tempo (ex.: 3 Instagrams + 3 páginas), cada uma com o seu link.
- **Modo teste** (vem ligado): mostra o que responderia, sem enviar nada.
- Pausa aleatória entre as respostas, limite por hora e no máximo 1 DM por pessoa a cada 24h, para não cair como spam.
- Gratuito. Roda no próprio Android, pelo Termux. Painel em `http://localhost:8081`.

### Limites da Meta (valem para qualquer ferramenta)
- A DM a partir de um comentário só pode ser enviada **até 7 dias** depois do comentário, e **uma vez por comentário**. Passou disso, o robô só responde no comentário.
- Para responder **qualquer pessoa**, o app da Meta precisa passar pela **Análise do app** (acesso avançado) e pela **verificação da empresa**. Antes disso, só funciona com quem é administrador ou testador do app, o que serve para testar.
- O robô olha os **últimos 15 posts** de cada conta (dá para mudar até 50) e, no Facebook, os **posts de anúncio** também. Comentários em anúncios do Instagram que não foram publicados no perfil não aparecem para o robô.

---

## Instalação no notebook (Windows)

1. Precisa do **Git** (https://git-scm.com/download/win).
2. Abra o **PowerShell**, cole e aperte Enter:
   ```powershell
   irm https://raw.githubusercontent.com/thiagodepaulamkt-hue/comentarios-bot/main/instalar-windows.ps1 | iex
   ```
   Instala em `C:\Users\<você>\comentarios-bot`, com o Node.js dentro da pasta (não instala nada no Windows).
3. Aparece o atalho **Comentários** na área de trabalho. Ele abre o painel numa janela própria.
4. O robô liga sozinho (sem janela) quando o Windows inicia. Para desligar de vez: `windows\desligar.bat`.

Com o notebook dormindo, o robô para. Quando o notebook acorda, ele volta e pega o que chegou nesse tempo.
**Use em um aparelho só** (notebook *ou* celular), senão cada comentário recebe duas respostas.

## Instalação (no celular)

1. Termux pelo **F-Droid** (se já tem o robô de achadinhos, pule).
2. No Termux, cole e aperte Enter:
   ```bash
   curl -fsSL https://raw.githubusercontent.com/thiagodepaulamkt-hue/comentarios-bot/main/instalar.sh | bash
   ```
3. O painel abre em `http://localhost:8081`.
4. **Vire app:** no Chrome, toque em **Instalar app** (aparece no topo do painel) ou em **⋮ → Instalar app / Adicionar à tela inicial**. Aparece o ícone **Comentários** na tela inicial, que abre em tela cheia, separado do robô de achadinhos. Se o robô estiver desligado, o app avisa para abrir o Termux.

Ele liga sozinho, em segundo plano, toda vez que o Termux abre. Funciona junto com o robô de achadinhos (que usa a porta 8080).

## Primeira configuração

1. **Contas → Conectar à Meta**: siga o "Passo a passo" do painel (criar o app, copiar o ID e a chave, gerar o token no Explorador da Graph API) → **Conectar contas**.
2. Em cada conta: cole o **link da página de vendas** e marque **Responder os comentários desta conta** → **Salvar**.
3. **Respostas**: palavras-chave, respostas do comentário e mensagens da DM (uma linha em branco entre cada mensagem). Use **Testar um comentário** para ver como fica.
4. Deixe rodar um pouco no **modo teste** e confira as "Últimas respostas" no Início.
5. **Início → Desligar modo teste**. Se quiser pegar os que perdeu: **Recuperar → 24h / 48h / 72h / 7 dias**.

## Pra não parar quando a tela apagar
Igual ao robô de achadinhos: "Acquire wakelock" na notificação do Termux, bateria **Sem restrições**, Termux travado nos recentes e o app **Termux:Boot** para ligar quando o celular reiniciar.

## Atualizar
Painel → **Registro → Atualizar robô**.

## Onde ficam os dados
Tudo fica só no celular: `config.json` (mensagens, links, ID e chave do app) e `dados/` (tokens, histórico, fila). Nenhum desses arquivos vai para o GitHub.
