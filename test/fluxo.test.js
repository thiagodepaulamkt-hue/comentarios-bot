// Fluxo completo com a API da Meta simulada: ao vivo, recuperação, DM e respostas.
// Roda numa cópia temporária do robô para não mexer no config.json/dados de verdade.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'comentarios-bot-'))
fs.cpSync(path.join(RAIZ, 'src'), path.join(TMP, 'src'), { recursive: true })
fs.copyFileSync(path.join(RAIZ, 'config.example.json'), path.join(TMP, 'config.example.json'))

const H = 3600_000
const agora = Date.now()
const iso = (ms) => new Date(ms).toISOString()
const LINK_IG = 'https://loja.com/ig'
const LINK_FB = 'https://loja.com/fb'

const config = JSON.parse(fs.readFileSync(path.join(TMP, 'config.example.json'), 'utf8'))
config.modoTeste = false
config.contas = {
  'ig:1': { nome: '@loja', ativo: true, link: LINK_IG },
  'fb:p1': { nome: 'Loja', ativo: true, link: LINK_FB },
}
fs.writeFileSync(path.join(TMP, 'config.json'), JSON.stringify(config))
fs.mkdirSync(path.join(TMP, 'dados'))
fs.writeFileSync(path.join(TMP, 'dados', 'contas.json'), JSON.stringify({
  contas: [
    { chave: 'fb:p1', plataforma: 'facebook', id: 'p1', nome: 'Loja', paginaId: 'p1', token: 'TK' },
    { chave: 'ig:1', plataforma: 'instagram', id: '1', nome: '@loja', usuario: 'loja', paginaId: 'p1', token: 'TK' },
  ],
}))
fs.writeFileSync(path.join(TMP, 'dados', 'estado.json'), JSON.stringify({ desde: { 'ig:1': agora - 2 * H, 'fb:p1': agora - 2 * H } }))

// ---------------------------------------------------------------- Meta falsa
const enviados = []
let igComentarios = [
  { id: 'c1', text: 'Qual o preço?', timestamp: iso(agora - H), username: 'ana.lu', from: { id: 'u1', username: 'ana.lu' } },
  { id: 'c2', text: 'Lindo demais', timestamp: iso(agora - H), username: 'bia', from: { id: 'u2', username: 'bia' } },
  { id: 'c3', text: 'quero', timestamp: iso(agora - H), username: 'loja', from: { id: '1', username: 'loja' } },
  { id: 'c4', text: 'valor?? quanto custa', timestamp: iso(agora - 30 * H), username: 'caio', from: { id: 'u4', username: 'caio' } },
  { id: 'c5', text: 'preço', timestamp: iso(agora - 30 * H), username: 'dani', from: { id: 'u5', username: 'dani' }, replies: { data: [{ username: 'loja', from: { id: '1' } }] } },
]
const fbComentarios = [
  { id: 'f1', message: 'Quanto custa?', created_time: iso(agora - H / 2), from: { id: 'x1', name: 'Maria Souza' } },
  { id: 'f0', message: 'quero', created_time: iso(agora - 3 * H), from: { id: 'x0', name: 'Velho' } },
]

globalThis.fetch = async (url, opcoes = {}) => {
  const u = new URL(url)
  const caminho = u.pathname.replace(/^\/v\d+\.\d+\//, '')
  const responder = (obj, status = 200) => new Response(JSON.stringify(obj), { status })
  if (opcoes.method === 'POST') {
    const corpo = Object.fromEntries(new URLSearchParams(opcoes.body))
    enviados.push({ caminho, ...corpo })
    const dmsF1 = enviados.filter((e) => e.caminho === 'p1/messages' && JSON.parse(e.recipient).comment_id === 'f1').length
    if (caminho === 'p1/messages' && JSON.parse(corpo.recipient).comment_id === 'f1' && dmsF1 === 1) {
      return responder({ error: { message: 'Temporary', code: 2 } }, 500) // falha 1x, depois funciona
    }
    return responder({ id: 'ok' })
  }
  if (caminho === '1/media') return responder({ data: [{ id: 'm1', comments_count: igComentarios.length, permalink: 'https://ig/p/1' }] })
  if (caminho === 'm1/comments') return responder({ data: igComentarios })
  if (caminho === 'p1/published_posts') return responder({ data: [{ id: 'p1_10', comments: { summary: { total_count: fbComentarios.length } } }] })
  if (caminho === 'p1/ads_posts') return responder({ error: { message: 'sem permissão de anúncios', code: 10 } }, 400)
  if (caminho === 'p1_10/comments') return responder({ data: fbComentarios })
  return responder({ error: { message: 'rota não simulada ' + caminho, code: 100 } }, 400)
}

const importar = (f) => import(pathToFileURL(path.join(TMP, 'src', f)).href)
const { carregarConfig, cfg } = await importar('config.js')
const { carregarEstado, getEstado, salvarEstado } = await importar('estado.js')
const { varrer, sincronizarContas } = await importar('coletor.js')
const { passoFila } = await importar('fila.js')

carregarConfig()
carregarEstado()
sincronizarContas()
cfg.intervaloEntreRespostasSegundos = [0, 0]
const logs = []
const log = (m) => logs.push(m)
async function esvaziarFila() {
  for (let i = 0; i < 20 && getEstado().fila.some((x) => (x.proxima || 0) <= Date.now()); i++) await passoFila(log)
}

test('ao vivo: só pega comentário novo, com palavra-chave e de outra pessoa', async () => {
  const novos = await varrer({ log })
  assert.equal(novos, 2)
  assert.deepEqual(getEstado().fila.map((i) => i.id).sort(), ['c1', 'f1'])
  assert.ok(getEstado().feitos.c5 === undefined, 'c5 é de antes do "desde", nem olha')
  assert.ok(logs.some((l) => l.includes('posts de anúncio')), 'avisa que não leu anúncios e segue')
})

test('responde no comentário e manda DM com o link de cada conta', async () => {
  await esvaziarFila()
  const respIG = enviados.find((e) => e.caminho === 'c1/replies')
  assert.match(respIG.message, /ana\.lu/)
  const dmIG = enviados.find((e) => e.caminho === 'p1/messages' && JSON.parse(e.recipient).comment_id === 'c1')
  assert.ok(JSON.parse(dmIG.message).text.includes(LINK_IG))
  assert.ok(enviados.find((e) => e.caminho === 'f1/comments').message.length > 0)
  assert.ok(getEstado().feitos.c1)
  // a DM do f1 falhou 1x (erro temporário) e ficou na fila para tentar de novo
  const f1 = getEstado().fila.find((i) => i.id === 'f1')
  assert.ok(f1 && f1.feitoComentario && !f1.feitoDM && f1.proxima > Date.now())
})

test('tentativa seguinte manda a DM que falhou, sem responder o comentário de novo', async () => {
  getEstado().fila.find((i) => i.id === 'f1').proxima = 0
  await esvaziarFila()
  const tentativasDM = enviados.filter((e) => e.caminho === 'p1/messages' && JSON.parse(e.recipient).comment_id === 'f1')
  assert.equal(tentativasDM.length, 2)
  assert.equal(enviados.filter((e) => e.caminho === 'f1/comments').length, 1)
  assert.equal(getEstado().fila.length, 0)
})

test('nada muda nos posts: não relê nem responde de novo', async () => {
  const antes = enviados.length
  assert.equal(await varrer({ log }), 0)
  await esvaziarFila()
  assert.equal(enviados.length, antes)
})

test('recuperar 48h pega o antigo perdido e pula o que já foi respondido à mão', async () => {
  const novos = await varrer({ janelaHoras: 48, log })
  assert.equal(novos, 2) // c4 (IG) e f0 (FB)
  assert.ok(getEstado().feitos.c5, 'c5 já tinha resposta da conta')
  await esvaziarFila()
  const dmCaio = enviados.find((e) => e.caminho === 'p1/messages' && JSON.parse(e.recipient).comment_id === 'c4')
  assert.ok(JSON.parse(dmCaio.message).text.includes(LINK_IG))
  const h = getEstado().historico.find((x) => x.comentario.startsWith('valor'))
  assert.equal(h.origem, 'recuperado')
})

test('mesma pessoa comentando de novo: responde, mas não manda outra DM em 24h', async () => {
  igComentarios = [...igComentarios, { id: 'c6', text: 'preço?', timestamp: iso(Date.now()), username: 'ana.lu', from: { id: 'u1', username: 'ana.lu' } }]
  const antesDM = enviados.filter((e) => e.caminho === 'p1/messages').length
  assert.equal(await varrer({ log }), 1)
  await esvaziarFila()
  assert.ok(enviados.find((e) => e.caminho === 'c6/replies'))
  assert.equal(enviados.filter((e) => e.caminho === 'p1/messages').length, antesDM)
  assert.match(getEstado().historico[0].dm, /já recebeu DM/)
})

test('limite da Meta pausa a conta e mantém o comentário na fila', async () => {
  igComentarios = [...igComentarios, { id: 'c7', text: 'quero', timestamp: iso(Date.now()), username: 'zeca', from: { id: 'u7', username: 'zeca' } }]
  const fetchOriginal = globalThis.fetch
  globalThis.fetch = async (url, opcoes = {}) => opcoes.method === 'POST'
    ? new Response(JSON.stringify({ error: { message: 'Application request limit reached', code: 4 } }), { status: 400 })
    : fetchOriginal(url, opcoes)
  await varrer({ log })
  await passoFila(log)
  globalThis.fetch = fetchOriginal
  assert.ok(getEstado().pausaConta['ig:1'] > Date.now())
  assert.ok(getEstado().fila.find((i) => i.id === 'c7'))
})

test('modo teste não envia nada e guarda como simulado', async () => {
  getEstado().fila = []
  delete getEstado().pausaConta['ig:1']
  cfg.modoTeste = true
  igComentarios = [...igComentarios, { id: 'c8', text: 'quero', timestamp: iso(Date.now()), username: 'leo', from: { id: 'u8', username: 'leo' } }]
  const antes = enviados.length
  await varrer({ log })
  await esvaziarFila()
  assert.equal(enviados.length, antes)
  assert.ok(getEstado().simulados.c8 && !getEstado().feitos.c8)
  assert.equal(getEstado().historico[0].teste, true)
  cfg.modoTeste = false
})

test('link da palavra-chave vai na DM no lugar do link da conta', async () => {
  const quero = cfg.regras.find((r) => r.id === 'quero')
  quero.link = 'https://loja.com/oferta-quero'
  igComentarios = [...igComentarios, { id: 'c9', text: 'eu quero!', timestamp: iso(Date.now()), username: 'rita', from: { id: 'u9', username: 'rita' } }]
  await varrer({ log })
  await esvaziarFila()
  const dm = enviados.find((e) => e.caminho === 'p1/messages' && JSON.parse(e.recipient).comment_id === 'c9')
  const texto = JSON.parse(dm.message).text
  assert.ok(texto.includes('https://loja.com/oferta-quero'))
  assert.ok(!texto.includes(LINK_IG))
})

test('validação: conta sem link padrão só pode ligar se toda palavra-chave tiver link', async () => {
  const { normalizar } = await importar('config.js')
  const base = JSON.parse(fs.readFileSync(path.join(TMP, 'config.example.json'), 'utf8'))
  base.contas = { 'ig:1': { nome: '@loja', ativo: true, link: '' } }
  assert.throws(() => normalizar(base), /sem link/)
  for (const r of base.regras) r.link = 'https://loja.com/' + r.id
  assert.doesNotThrow(() => normalizar(base))
  base.regras[0].link = 'loja.com'
  assert.throws(() => normalizar(base), /https/)
})

test.after(() => {
  salvarEstado(true) // cancela a gravação agendada antes de apagar a pasta
  fs.rmSync(TMP, { recursive: true, force: true })
})
