// Procura comentários novos (ou perdidos) e coloca na fila os que têm palavra-chave.
import { cfg } from './config.js'
import { getEstado, getContas, salvarEstado, HORA } from './estado.js'
import { listarPosts, listarComentarios } from './meta.js'
import { acharRegra } from './regras.js'

export function contasAtivas() {
  return getContas().filter((c) => cfg.contas[c.chave]?.ativo)
}

/** Conta ligada agora passa a responder dali pra frente; desligar tira os pendentes dela da fila. */
export function sincronizarContas() {
  const e = getEstado()
  const ativas = new Set(contasAtivas().map((c) => c.chave))
  for (const ch of ativas) e.desde[ch] ||= Date.now()
  for (const ch of Object.keys(e.desde)) if (!ativas.has(ch)) delete e.desde[ch]
  e.fila = e.fila.filter((i) => ativas.has(i.chave))
  salvarEstado()
}

/** Pausa a conta quando a Meta reclama e deixa o aviso no painel. */
export function tratarErroConta(conta, erro, log) {
  const e = getEstado()
  const ch = conta.chave
  const pausar = (min, aviso) => {
    e.pausaConta[ch] = Date.now() + min * 60_000
    e.avisoConta[ch] = aviso
  }
  if (erro.tipo === 'token') pausar(30, 'O acesso desta conta venceu ou foi removido. Vá em Contas e conecte de novo.')
  else if (erro.tipo === 'bloqueio') pausar(120, 'A Meta bloqueou as respostas desta conta por um tempo (suspeita de spam). Pausei 2 horas. Vale colocar mais variações de mensagem e diminuir o ritmo.')
  else if (erro.tipo === 'limite') pausar(20, 'A Meta pediu para ir mais devagar. Pausei 20 minutos.')
  else e.avisoConta[ch] = erro.message
  salvarEstado()
  log(`⚠️  ${conta.nome}: ${erro.message}${erro.code ? ` (código ${erro.code})` : ''}`)
}

function avaliar(conta, post, c, origem) {
  const e = getEstado()
  if (e.feitos[c.id]) return false
  if (cfg.modoTeste && e.simulados[c.id]) return false
  if (e.fila.some((i) => i.id === c.id)) return false
  if (c.daPropriaConta) return false
  if (c.contaJaRespondeu) { // alguém já respondeu na mão
    e.feitos[c.id] = Date.now()
    return false
  }
  const regra = acharRegra(cfg.regras, c.texto)
  if (!regra) return false
  e.fila.push({
    id: c.id,
    chave: conta.chave,
    conta: conta.nome,
    texto: c.texto.slice(0, 500),
    nome: c.nome,
    deId: c.deId,
    criado: c.criado,
    regraId: regra.id,
    origem,
    post: post.link || '',
    tentativas: 0,
    proxima: 0,
    feitoComentario: false,
    feitoDM: false,
  })
  return true
}

/**
 * Sem janela: modo "ao vivo", só olha posts cujo nº de comentários mudou e
 * pega o que chegou depois que a conta foi ligada.
 * Com janela (24, 48, 72 ou 168 horas): relê tudo desse período e recupera o
 * que ficou sem resposta.
 */
export async function varrer({ janelaHoras = 0, log }) {
  const e = getEstado()
  let novos = 0
  for (const conta of contasAtivas()) {
    if ((e.pausaConta[conta.chave] || 0) > Date.now()) continue
    const desde = janelaHoras ? Date.now() - janelaHoras * HORA : e.desde[conta.chave] || Date.now()
    try {
      const posts = await listarPosts(conta, cfg.postsVerificados, log)
      for (const p of posts) {
        if (!janelaHoras && e.contagens[p.id] === p.comentarios) continue
        if (p.comentarios > 0) {
          const comentarios = await listarComentarios(conta, p.id, desde)
          for (const c of comentarios) if (avaliar(conta, p, c, janelaHoras ? 'recuperado' : 'ao vivo')) novos++
        }
        e.contagens[p.id] = p.comentarios
        salvarEstado()
      }
      delete e.avisoConta[conta.chave]
    } catch (erro) {
      tratarErroConta(conta, erro, log)
    }
  }
  return novos
}
