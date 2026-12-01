// Conversa com a Graph API da Meta (Facebook + Instagram via login do Facebook).
import crypto from 'node:crypto'
import { cfg } from './config.js'

const BASE = 'https://graph.facebook.com'
const PAGINAS_COMENTARIOS = 8 // até 400 comentários por post em cada olhada

export class MetaErro extends Error {
  constructor(e, status) {
    super(e?.error_user_msg || e?.message || `HTTP ${status}`)
    this.code = e?.code
    this.subcode = e?.error_subcode
    this.status = status
    this.tipo = classificar(this)
  }
}

/**
 * token: token venceu ou foi revogado -> precisa reconectar
 * limite: a Meta pediu para ir mais devagar -> pausa a conta
 * bloqueio: conta bloqueada temporariamente por spam -> pausa longa
 * jaFeito: esse comentário já recebeu resposta privada
 * temporario: erro do lado da Meta -> tenta de novo depois
 * outro: o resto (permissão, pessoa indisponível etc.)
 */
function classificar(e) {
  if ([190, 102, 463, 467].includes(e.code)) return 'token'
  if (e.code === 368) return 'bloqueio'
  if ([4, 17, 32, 613].includes(e.code) || (e.code >= 80000 && e.code <= 80014)) return 'limite'
  if (e.code === 10900 || /already (been )?(replied|sent)/i.test(e.message)) return 'jaFeito'
  if (e.status >= 500 || e.code === 1 || e.code === 2 || e.status === 0) return 'temporario'
  return 'outro'
}

function prova(token) {
  return crypto.createHmac('sha256', cfg.meta.appSecret).update(token).digest('hex')
}

export async function graph(metodo, caminho, params = {}, token) {
  const url = new URL(caminho.startsWith('http') ? caminho : `${BASE}/${cfg.meta.versaoApi}/${caminho.replace(/^\//, '')}`)
  const corpo = new URLSearchParams()
  const alvo = metodo === 'GET' ? url.searchParams : corpo
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) alvo.set(k, typeof v === 'object' ? JSON.stringify(v) : String(v))
  }
  if (token) {
    alvo.set('access_token', token)
    if (cfg.meta.appSecret) alvo.set('appsecret_proof', prova(token))
  }
  let resp
  try {
    resp = await fetch(url, {
      method: metodo,
      body: metodo === 'GET' ? undefined : corpo,
      signal: AbortSignal.timeout(30_000),
    })
  } catch (e) {
    throw new MetaErro({ message: 'Sem conexão com a Meta: ' + (e.cause?.code || e.message) }, 0)
  }
  const texto = await resp.text()
  let dados
  try { dados = JSON.parse(texto) } catch { dados = { error: { message: texto.slice(0, 200) } } }
  if (!resp.ok || dados.error) throw new MetaErro(dados.error, resp.status)
  return dados
}

// ------------------------------------------------------------------ conexão

/**
 * Troca o token do Explorador da Graph API por um de longa duração e descobre
 * as páginas e os Instagrams ligados a elas. Os tokens de página que vêm de um
 * token de longa duração não vencem.
 */
export async function conectar(tokenCurto) {
  let tokenUsuario = String(tokenCurto || '').trim()
  if (!tokenUsuario) throw new Error('Cole o token gerado no Explorador da Graph API')
  if (cfg.meta.appId && cfg.meta.appSecret) {
    const r = await graph('GET', 'oauth/access_token', {
      grant_type: 'fb_exchange_token',
      client_id: cfg.meta.appId,
      client_secret: cfg.meta.appSecret,
      fb_exchange_token: tokenUsuario,
    })
    tokenUsuario = r.access_token
  }

  const contas = []
  let url = 'me/accounts'
  let params = { fields: 'id,name,access_token,instagram_business_account{id,username}', limit: 100 }
  while (url) {
    const r = await graph('GET', url, params, tokenUsuario)
    for (const p of r.data || []) {
      if (!p.access_token) continue
      contas.push({ chave: `fb:${p.id}`, plataforma: 'facebook', id: p.id, nome: p.name, paginaId: p.id, token: p.access_token })
      const ig = p.instagram_business_account
      if (ig?.id) {
        contas.push({ chave: `ig:${ig.id}`, plataforma: 'instagram', id: ig.id, nome: '@' + ig.username, usuario: ig.username, paginaId: p.id, token: p.access_token })
      }
    }
    url = r.paging?.next || null
    params = {}
  }
  if (!contas.length) throw new Error('Nenhuma página veio no token. Gere de novo marcando as páginas e as permissões do passo a passo.')
  return contas
}

// ------------------------------------------------------------------ leitura

/** Últimos posts da conta, com o número de comentários de cada um. */
export async function listarPosts(conta, limite, avisar) {
  if (conta.plataforma === 'instagram') {
    const r = await graph('GET', `${conta.id}/media`, { fields: 'id,timestamp,comments_count,permalink', limit: limite }, conta.token)
    return (r.data || []).map((m) => ({ id: m.id, comentarios: m.comments_count ?? 1, link: m.permalink }))
  }
  const campos = { fields: 'id,permalink_url,comments.summary(true).limit(0)', limit: limite }
  const r = await graph('GET', `${conta.id}/published_posts`, campos, conta.token)
  const posts = r.data || []
  if (cfg.incluirAnunciosFacebook && !conta.semAnuncios) {
    try {
      const a = await graph('GET', `${conta.id}/ads_posts`, { ...campos, include_inline_create: true }, conta.token)
      const vistos = new Set(posts.map((p) => p.id))
      for (const p of a.data || []) if (!vistos.has(p.id)) posts.push(p)
    } catch (e) {
      if (e.tipo === 'token' || e.tipo === 'limite' || e.tipo === 'bloqueio') throw e
      conta.semAnuncios = true // não insiste até reiniciar
      avisar?.(`${conta.nome}: não deu para ler os posts de anúncio (${e.message}). Sigo só com os posts normais.`)
    }
  }
  return posts.map((p) => ({ id: p.id, comentarios: p.comments?.summary?.total_count ?? 1, link: p.permalink_url }))
}

/** Comentários principais de um post a partir de "desde" (ms). */
export async function listarComentarios(conta, postId, desde) {
  const saida = []
  if (conta.plataforma === 'instagram') {
    let url = `${postId}/comments`
    let params = { fields: 'id,text,timestamp,username,from{id,username},replies{username,from{id}}', limit: 50 }
    for (let i = 0; url && i < PAGINAS_COMENTARIOS; i++) {
      const r = await graph('GET', url, params, conta.token)
      for (const c of r.data || []) {
        const criado = Date.parse(c.timestamp)
        if (criado < desde) continue
        const respostas = c.replies?.data || []
        saida.push({
          id: c.id,
          texto: c.text || '',
          criado,
          nome: c.username || c.from?.username || '',
          deId: c.from?.id || c.username || '',
          daPropriaConta: c.from?.id === conta.id || (!!conta.usuario && c.username === conta.usuario),
          contaJaRespondeu: respostas.some((x) => x.from?.id === conta.id || (!!conta.usuario && x.username === conta.usuario)),
        })
      }
      url = r.paging?.next || null
      params = {}
    }
    return saida
  }

  let url = `${postId}/comments`
  let params = {
    fields: 'id,message,created_time,from{id,name},comments.limit(25){from{id}}',
    filter: 'toplevel',
    order: 'reverse_chronological',
    limit: 50,
  }
  for (let i = 0; url && i < PAGINAS_COMENTARIOS; i++) {
    const r = await graph('GET', url, params, conta.token)
    let acabou = false
    for (const c of r.data || []) {
      const criado = Date.parse(c.created_time)
      if (criado < desde) { acabou = true; continue }
      saida.push({
        id: c.id,
        texto: c.message || '',
        criado,
        nome: (c.from?.name || '').split(' ')[0],
        deId: c.from?.id || '',
        daPropriaConta: c.from?.id === conta.id,
        contaJaRespondeu: (c.comments?.data || []).some((x) => x.from?.id === conta.id),
      })
    }
    url = acabou ? null : r.paging?.next || null
    params = {}
  }
  return saida
}

// ------------------------------------------------------------------ envio

export function responderComentario(conta, comentarioId, texto) {
  const caminho = conta.plataforma === 'instagram' ? `${comentarioId}/replies` : `${comentarioId}/comments`
  return graph('POST', caminho, { message: texto }, conta.token)
}

/** Resposta privada: abre a DM a partir do comentário (1 por comentário, até 7 dias). */
export function enviarDM(conta, comentarioId, texto) {
  return graph('POST', `${conta.paginaId}/messages`, {
    recipient: { comment_id: comentarioId },
    message: { text: texto },
  }, conta.token)
}
