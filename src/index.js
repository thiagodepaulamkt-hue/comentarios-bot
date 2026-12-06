// Robô de comentários: Instagram + Facebook.
// Fica ligado verificando os comentários e responde por palavra-chave
// (resposta no comentário + DM com o link da página de vendas).
import { carregarConfig, recarregarConfig, lerConfigBruta, salvarConfigBruta, cfg } from './config.js'
import { carregarEstado, getEstado, getContas, getConexao, salvarContas, salvarEstado, limparVelhos, diaDe } from './estado.js'
import { conectar } from './meta.js'
import { varrer, sincronizarContas, contasAtivas } from './coletor.js'
import { passoFila, ordenarFila, enviosUltimaHora, linkDaDM } from './fila.js'
import { acharRegra, sortear, preencher, montarDM } from './regras.js'
import { iniciarPainel } from './painel.js'
import { spawn } from 'node:child_process'
import path from 'node:path'
import { RAIZ } from './config.js'

const logs = []
function log(msg) {
  const hora = new Intl.DateTimeFormat('pt-BR', { timeZone: cfg.fusoHorario || 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date())
  const linha = `${hora} ${msg}`
  console.log(linha)
  logs.push(linha)
  if (logs.length > 400) logs.shift()
}

carregarConfig()
carregarEstado()
sincronizarContas()

const JANELAS = { 24: '24 horas', 48: '48 horas', 72: '72 horas', 168: '7 dias' }
let varrendo = ''
let ultimaVarredura = 0
let proximaVarredura = 0
let pedidoRecuperar = 0

async function cicloVarredura() {
  if (varrendo) return
  const janela = pedidoRecuperar
  if (!janela && (getEstado().pausado || Date.now() < proximaVarredura)) return
  pedidoRecuperar = 0
  if (!contasAtivas().length) {
    proximaVarredura = Date.now() + cfg.verificarACadaMinutos * 60_000
    if (janela) log('⚠️  Nenhuma conta ligada. Ligue as contas na aba Contas.')
    return
  }
  varrendo = janela ? `Recuperando as últimas ${JANELAS[janela]}...` : 'Verificando comentários...'
  try {
    if (janela) log(`🔎 Recuperando comentários das últimas ${JANELAS[janela]}...`)
    const novos = await varrer({ janelaHoras: janela, log })
    if (janela) log(`🔎 Recuperação terminou: ${novos} comentário(s) sem resposta foram para a fila.`)
    else if (novos) log(`💬 ${novos} comentário(s) novo(s) com palavra-chave.`)
    ultimaVarredura = Date.now()
  } catch (e) {
    log('❌ Erro ao verificar: ' + e.message)
  } finally {
    varrendo = ''
    proximaVarredura = Date.now() + cfg.verificarACadaMinutos * 60_000
    limparVelhos()
  }
}

async function loopFila() {
  for (;;) {
    try {
      await passoFila(log)
    } catch (e) {
      log('❌ Erro na fila: ' + e.message)
    }
    await new Promise((r) => setTimeout(r, 3000))
  }
}

function resumo() {
  const e = getEstado()
  const hoje = diaDe(Date.now(), cfg.fusoHorario)
  const deHoje = e.historico.filter((h) => diaDe(h.quando, cfg.fusoHorario) === hoje)
  return {
    pausado: e.pausado,
    modoTeste: cfg.modoTeste,
    varrendo,
    ultimaVarredura,
    proximaVarredura,
    conectadoEm: getConexao().conectadoEm,
    contas: getContas().map((c) => ({
      chave: c.chave,
      plataforma: c.plataforma,
      nome: c.nome,
      ativo: !!cfg.contas[c.chave]?.ativo,
      link: cfg.contas[c.chave]?.link || '',
      aviso: e.avisoConta[c.chave] || '',
      pausadaAte: (e.pausaConta[c.chave] || 0) > Date.now() ? e.pausaConta[c.chave] : 0,
      naFila: e.fila.filter((i) => i.chave === c.chave).length,
      ultimaHora: enviosUltimaHora(c.chave),
    })),
    hoje: {
      respostas: deHoje.filter((h) => !h.teste && h.respondeu).length,
      dms: deHoje.filter((h) => !h.teste && h.dmEnviada).length,
      testes: deHoje.filter((h) => h.teste).length,
    },
    fila: e.fila.length,
    filaItens: ordenarFila(e.fila).slice(0, 15).map((i) => ({ conta: i.conta, nome: i.nome, texto: i.texto, origem: i.origem, criado: i.criado })),
    historico: e.historico.slice(0, 50),
    logs: logs.slice(-250),
  }
}

function mudarConfig(alterar) {
  const bruta = lerConfigBruta()
  alterar(bruta)
  salvarConfigBruta(bruta)
  recarregarConfig()
  sincronizarContas()
}

const api = {
  log,
  resumo,
  async salvouConfig() {
    recarregarConfig()
    sincronizarContas()
    log('💾 Configurações salvas.')
  },
  pausar(sim) {
    getEstado().pausado = sim
    salvarEstado(true)
    log(sim ? '⏸️  Robô pausado.' : '▶️  Robô ligado de novo.')
  },
  verificarAgora() {
    proximaVarredura = 0
  },
  recuperar(horas) {
    if (!JANELAS[horas]) throw new Error('Escolha 24h, 48h, 72h ou 7 dias')
    if (!contasAtivas().length) throw new Error('Ligue pelo menos uma conta (aba Contas) antes de recuperar')
    if (varrendo || pedidoRecuperar) throw new Error('Já estou verificando, espere terminar e tente de novo')
    pedidoRecuperar = horas
  },
  modoTeste(ligado) {
    mudarConfig((b) => { b.modoTeste = !!ligado })
    log(ligado ? '🧪 Modo teste LIGADO: nada é enviado, só aparece no registro.' : '🚀 Modo teste DESLIGADO: o robô passa a responder de verdade.')
  },
  async conectar(token) {
    const novas = await conectar(token)
    salvarContas(novas)
    mudarConfig((b) => {
      b.contas ||= {}
      for (const c of novas) b.contas[c.chave] = { ativo: false, link: '', ...b.contas[c.chave], nome: c.nome }
    })
    const ig = novas.filter((c) => c.plataforma === 'instagram').length
    let msg = `Conectado: ${novas.length - ig} página(s) do Facebook e ${ig} Instagram(s). Agora coloque o link de cada uma e ligue.`
    if (!cfg.meta.appId || !cfg.meta.appSecret) msg += ' Atenção: sem o ID e a chave do app salvos, esse acesso vence em cerca de 1 hora. Salve os dois e conecte de novo.'
    log('🔗 ' + msg)
    return msg
  },
  simular(texto, chave) {
    const regra = acharRegra(cfg.regras, texto)
    if (!regra) return { regra: null }
    const conta = getContas().find((c) => c.chave === chave)
    const dados = { nome: conta?.plataforma === 'facebook' ? 'Maria' : 'maria.silva', link: linkDaDM(regra, chave) || '(sem link: coloque o link desta palavra-chave)' }
    return {
      regra: regra.nome,
      comentario: preencher(sortear(regra.respostasComentario, -1).texto, dados),
      dm: montarDM(sortear(regra.respostasDM, -1).texto, dados),
    }
  },
  limparFila() {
    const e = getEstado()
    const n = e.fila.length
    e.fila = []
    salvarEstado(true)
    log(`🗑️  Fila limpa (${n} comentário(s) removidos sem resposta).`)
  },
}

iniciarPainel(api, () => {
  log(`🤖 Robô de comentários ligado. ${contasAtivas().length} conta(s) ligada(s).${cfg.modoTeste ? ' (modo teste)' : ''}`)
  setInterval(() => void cicloVarredura(), 5000)
  void cicloVarredura()
  void loopFila()
  // No Windows, o Comentarios.bat pede para abrir o painel numa janela própria quando o robô liga.
  if (process.platform === 'win32' && process.env.ABRIR_PAINEL === '1') {
    spawn('cmd.exe', ['/c', path.join(RAIZ, 'windows', 'abrir-painel.bat')], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  }
})

process.on('unhandledRejection', (e) => log('❌ ' + (e?.message || e)))
for (const sinal of ['SIGINT', 'SIGTERM']) {
  process.on(sinal, () => {
    salvarEstado(true)
    process.exit(0)
  })
}
