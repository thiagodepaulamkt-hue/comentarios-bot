// Painel no navegador do celular: http://localhost:8081
// Só abre no próprio aparelho (127.0.0.1), ninguém de fora acessa.
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execSync } from 'node:child_process'
import { RAIZ, lerConfigBruta, salvarConfigBruta } from './config.js'
import { salvarEstado } from './estado.js'

const PORTA = Number(process.env.PORTA_PAINEL) || 8081
const HTML = path.join(RAIZ, 'src', 'painel.html')

function lerCorpo(req) {
  return new Promise((ok, erro) => {
    let dados = ''
    req.on('data', (c) => { dados += c; if (dados.length > 2e6) req.destroy() })
    req.on('end', () => { try { ok(dados ? JSON.parse(dados) : {}) } catch (e) { erro(e) } })
    req.on('error', erro)
  })
}

function json(res, status, obj) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(obj))
}

const SEM_INTERNET = /could not (connect|resolve)|failed to connect|timed out|network is unreachable|temporary failure in name resolution|unable to access/i
const pausa = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
const git = (args) => execSync(`git ${args}`, { cwd: RAIZ, encoding: 'utf8', timeout: 2 * 60 * 1000, stdio: 'pipe', windowsHide: true })

function explicarFalha(api, e) {
  const detalhe = String(e.stderr || e.stdout || e.message).trim().split('\n').slice(-4).join(' | ')
  api.log('❌ Falha ao atualizar: ' + detalhe)
  if (SEM_INTERNET.test(detalhe)) {
    return 'Sem internet agora (não alcançou o GitHub). Nada foi alterado. Confira a conexão e tente de novo.'
  }
  return 'Falha ao atualizar: ' + detalhe
}

function atualizarRobo(api) {
  api.log('⬇️  Atualizando o robô...')
  // Iguala o código ao do GitHub. config.json, dados/ e node/ não são controlados pelo git, então ficam intactos.
  // Funciona igual no celular (Termux) e no Windows. A internet oscila: tenta baixar 3 vezes antes de desistir.
  let saida
  try {
    let erro = null
    for (const espera of [0, 5000, 15000]) {
      if (espera) pausa(espera)
      try { git('fetch origin main'); erro = null; break } catch (e) { erro = e }
    }
    if (erro) throw erro
    saida = git('reset --hard origin/main')
  } catch (e) {
    throw new Error(explicarFalha(api, e))
  }
  api.log(saida.trim().split('\n').slice(-3).join(' | '))
  api.log('🔄 Reiniciando com a versão nova...')
  salvarEstado(true)
  setTimeout(() => process.exit(0), 1500) // o iniciar.sh / Comentarios.bat liga de novo
}

/** aoAbrir só roda quando a porta abriu: se o robô já estiver ligado em outra sessão, este sai (código 3) e não responde em dobro. */
export function iniciarPainel(api, aoAbrir) {
  const servidor = http.createServer(async (req, res) => {
    try {
      // proteção simples contra sites externos chamando a API pelo navegador
      if (req.method === 'POST' && req.headers.origin && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.origin)) {
        return json(res, 403, { erro: 'origem não permitida' })
      }
      const url = new URL(req.url, 'http://localhost')

      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' })
        return res.end(fs.readFileSync(HTML))
      }
      // arquivos do "app" (ícone na tela inicial)
      const ARQUIVO_APP = { '/manifest.webmanifest': 'application/manifest+json', '/sw.js': 'text/javascript', '/icone-192.png': 'image/png', '/icone-512.png': 'image/png' }
      if (req.method === 'GET' && ARQUIVO_APP[url.pathname]) {
        res.writeHead(200, { 'Content-Type': ARQUIVO_APP[url.pathname], 'Cache-Control': url.pathname.endsWith('.png') ? 'max-age=86400' : 'no-cache' })
        return res.end(fs.readFileSync(path.join(RAIZ, 'src', url.pathname.slice(1))))
      }
      if (req.method === 'GET' && url.pathname === '/api/resumo') return json(res, 200, api.resumo())
      if (req.method === 'GET' && url.pathname === '/api/config') return json(res, 200, lerConfigBruta())

      if (req.method === 'POST' && url.pathname === '/api/config') {
        salvarConfigBruta(await lerCorpo(req))
        await api.salvouConfig()
        return json(res, 200, { ok: true })
      }

      if (req.method === 'POST' && url.pathname === '/api/acao') {
        const corpo = await lerCorpo(req)
        switch (corpo.acao) {
          case 'pausar': api.pausar(true); return json(res, 200, { ok: true })
          case 'voltar': api.pausar(false); return json(res, 200, { ok: true })
          case 'verificar': api.verificarAgora(); return json(res, 200, { ok: true, msg: 'Verificando agora...' })
          case 'recuperar': api.recuperar(Number(corpo.horas)); return json(res, 200, { ok: true, msg: 'Recuperando... acompanhe no Início.' })
          case 'modoTeste': api.modoTeste(corpo.ligado); return json(res, 200, { ok: true })
          case 'conectar': return json(res, 200, { ok: true, msg: await api.conectar(corpo.token) })
          case 'simular': return json(res, 200, api.simular(String(corpo.texto || ''), corpo.chave))
          case 'limparFila': api.limparFila(); return json(res, 200, { ok: true, msg: 'Fila limpa.' })
          case 'atualizar': atualizarRobo(api); return json(res, 200, { ok: true, msg: 'Atualizado! O robô vai reiniciar. Recarregue a página em 20 segundos.' })
          default: return json(res, 400, { erro: 'ação desconhecida' })
        }
      }
      json(res, 404, { erro: 'não encontrado' })
    } catch (e) {
      json(res, 400, { erro: e.message })
    }
  })
  servidor.on('error', (e) => {
    if (e.code === 'EADDRINUSE') {
      console.log(`💬 O robô de comentários já está ligado (porta ${PORTA} em uso). Saindo para não responder em dobro.`)
      process.exit(3)
    }
    api.log('Painel: ' + e.message)
  })
  servidor.listen(PORTA, '127.0.0.1', () => {
    api.log(`🖥️  Painel aberto em http://localhost:${PORTA}`)
    aoAbrir()
  })
}
