// Responde a fila, um comentário por vez, com pausa aleatória entre um e outro.
import { cfg } from './config.js'
import { getEstado, salvarEstado, HORA, DIA } from './estado.js'
import { responderComentario, enviarDM } from './meta.js'
import { acharRegra, sortear, preencher, montarDM } from './regras.js'
import { contasAtivas, tratarErroConta } from './coletor.js'

// A Meta só aceita a DM a partir do comentário até 7 dias depois; 1 hora de folga.
export const prazoDM = (item) => item.criado + 7 * DIA - HORA

/** Link da DM: o da palavra-chave; se ela não tiver, o link padrão da conta. */
export const linkDaDM = (regra, chave) => regra.link || cfg.contas[chave]?.link || ''

const curto = (s, n = 60) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
const aleatorio = (a, b) => a + Math.random() * (b - a)

let liberadoEm = 0

export function enviosUltimaHora(chave) {
  const e = getEstado()
  return (e.envios[chave] || []).filter((t) => Date.now() - t < HORA).length
}

/** Ordem: DM perto de vencer > comentário ao vivo > recuperados (mais antigos primeiro). */
export function ordenarFila(fila, agora = Date.now()) {
  const peso = (i) => {
    const urgente = !i.feitoDM && prazoDM(i) > agora && prazoDM(i) - agora < DIA
    return (urgente ? 0 : 2) + (i.origem === 'ao vivo' ? 0 : 1)
  }
  return [...fila].sort((a, b) => peso(a) - peso(b) || a.criado - b.criado)
}

function escolher() {
  const e = getEstado()
  const agora = Date.now()
  const contas = new Map(contasAtivas().map((c) => [c.chave, c]))
  for (const item of ordenarFila(e.fila, agora)) {
    const conta = contas.get(item.chave)
    if (!conta || (item.proxima || 0) > agora || (e.pausaConta[item.chave] || 0) > agora) continue
    if (!cfg.modoTeste && enviosUltimaHora(item.chave) >= cfg.maxRespostasPorHoraPorConta) continue
    return { item, conta }
  }
  return null
}

function tirarDaFila(item) {
  const e = getEstado()
  e.fila = e.fila.filter((i) => i.id !== item.id)
}

function registrar(item, regra, teste) {
  const e = getEstado()
  e.historico.unshift({
    quando: Date.now(),
    conta: item.conta,
    chave: item.chave,
    nome: item.nome,
    comentario: item.texto,
    regra: regra.nome,
    origem: item.origem,
    post: item.post,
    resposta: item.msgComentario || item.statusComentario || '',
    respondeu: !!item.msgComentario,
    dm: item.msgDM || item.statusDM || '',
    dmEnviada: !!item.msgDM,
    teste,
  })
  e.historico = e.historico.slice(0, 400)
}

function escolherMsg(regra, tipo, dados) {
  const e = getEstado()
  const chave = `${regra.id}:${tipo}`
  const listaMsgs = tipo === 'c' ? regra.respostasComentario : regra.respostasDM
  const { texto, indice } = sortear(listaMsgs, e.ultimasMsgs[chave] ?? -1)
  return {
    texto: tipo === 'c' ? preencher(texto, dados) : montarDM(texto, dados),
    usar: () => { e.ultimasMsgs[chave] = indice },
  }
}

/** Devolve true se é para seguir em frente (desistiu dessa parte) e false se é para tentar depois. */
function falhou(item, conta, parte, erro, log) {
  if (['token', 'limite', 'bloqueio'].includes(erro.tipo)) {
    tratarErroConta(conta, erro, log)
    return false
  }
  item.tentativas = (item.tentativas || 0) + 1
  const desiste = erro.tipo === 'temporario' ? item.tentativas >= 5 : item.tentativas >= 2
  const oQue = parte === 'comentario' ? 'responder o comentário' : 'mandar a DM'
  if (!desiste) {
    item.proxima = Date.now() + 5 * 60_000 * item.tentativas
    log(`⚠️  ${conta.nome}: não consegui ${oQue} de ${item.nome || 'alguém'} (${erro.message}). Tento de novo em ${5 * item.tentativas} min.`)
    salvarEstado()
    return false
  }
  if (parte === 'comentario') {
    item.feitoComentario = true
    item.statusComentario = 'erro: ' + erro.message
  } else {
    item.feitoDM = true
    item.statusDM = 'erro: ' + erro.message
  }
  item.tentativas = 0
  log(`❌ ${conta.nome}: desisti de ${oQue} de ${item.nome || 'alguém'}: ${erro.message}${erro.code ? ` (código ${erro.code})` : ''}`)
  return true
}

async function processar(item, conta, log) {
  const e = getEstado()
  const regra = cfg.regras.find((r) => r.id === item.regraId && r.ativo) || acharRegra(cfg.regras, item.texto)
  if (!regra) {
    tirarDaFila(item)
    log(`↩️  ${conta.nome}: tirei da fila o comentário de ${item.nome || 'alguém'} (a palavra-chave foi apagada ou desligada).`)
    return salvarEstado()
  }
  const dados = { nome: item.nome, link: linkDaDM(regra, item.chave) }

  if (cfg.modoTeste) {
    const c = escolherMsg(regra, 'c', dados)
    const d = escolherMsg(regra, 'd', dados)
    c.usar(); d.usar()
    item.msgComentario = c.texto
    item.msgDM = d.texto
    e.simulados[item.id] = Date.now()
    tirarDaFila(item)
    registrar(item, regra, true)
    log(`🧪 TESTE ${conta.nome} · ${item.nome || 'alguém'}: "${curto(item.texto)}" → responderia "${curto(c.texto)}" e mandaria DM`)
    return salvarEstado()
  }

  if (!item.feitoComentario) {
    const msg = escolherMsg(regra, 'c', dados)
    try {
      await responderComentario(conta, item.id, msg.texto)
      msg.usar()
      item.feitoComentario = true
      item.msgComentario = msg.texto
      item.tentativas = 0
      salvarEstado()
    } catch (erro) {
      if (!falhou(item, conta, 'comentario', erro, log)) return
    }
  }

  if (!item.feitoDM) {
    const pessoa = `${item.chave}:${item.deId}`
    const ultimaDM = e.dmPorPessoa[pessoa] || 0
    if (Date.now() > prazoDM(item)) {
      item.feitoDM = true
      item.statusDM = 'fora do prazo (a Meta só deixa até 7 dias)'
    } else if (cfg.dmMesmaPessoaHoras && item.deId && Date.now() - ultimaDM < cfg.dmMesmaPessoaHoras * HORA) {
      item.feitoDM = true
      item.statusDM = `já recebeu DM nas últimas ${cfg.dmMesmaPessoaHoras}h`
    } else if (!dados.link) { // toda DM leva link: sem link, não manda
      item.feitoDM = true
      item.statusDM = `sem link: coloque o link em "${regra.nome}" (aba Respostas)`
    } else {
      const msg = escolherMsg(regra, 'd', dados)
      try {
        await enviarDM(conta, item.id, msg.texto)
        msg.usar()
        item.feitoDM = true
        item.msgDM = msg.texto
        if (item.deId) e.dmPorPessoa[pessoa] = Date.now()
      } catch (erro) {
        if (erro.tipo === 'jaFeito') {
          item.feitoDM = true
          item.statusDM = 'já tinha recebido DM por esse comentário'
        } else if (!falhou(item, conta, 'dm', erro, log)) return
      }
    }
  }

  e.envios[item.chave] = [...(e.envios[item.chave] || []).filter((t) => Date.now() - t < HORA), Date.now()]
  e.feitos[item.id] = Date.now()
  tirarDaFila(item)
  registrar(item, regra, false)
  const partes = [item.msgComentario && 'respondeu', item.msgDM && 'mandou DM'].filter(Boolean).join(' e ') || 'nada enviado'
  log(`✅ ${conta.nome} · ${item.nome || 'alguém'}: "${curto(item.texto)}" → ${partes}`)
  salvarEstado()
}

/** Chamado a cada poucos segundos: responde o próximo da fila quando passou a pausa. */
export async function passoFila(log) {
  const e = getEstado()
  if (e.pausado || Date.now() < liberadoEm) return
  const proximo = escolher()
  if (!proximo) return
  await processar(proximo.item, proximo.conta, log)
  const [a, b] = cfg.intervaloEntreRespostasSegundos
  liberadoEm = cfg.modoTeste ? 0 : Date.now() + aleatorio(a, b) * 1000
}
