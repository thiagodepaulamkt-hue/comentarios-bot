import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ARQUIVO = path.join(RAIZ, 'config.json')
const EXEMPLO = path.join(RAIZ, 'config.example.json')

const lista = (v) => (Array.isArray(v) ? v : String(v || '').split(','))
  .map((s) => String(s).trim()).filter(Boolean)

const numero = (v, padrao, min, max = Infinity) => {
  const n = Number(v ?? padrao)
  return Math.min(max, Math.max(min, Number.isFinite(n) ? n : padrao))
}

/** Lê o config.json do jeito que está no arquivo (é o que o painel edita). */
export function lerConfigBruta() {
  if (!fs.existsSync(ARQUIVO)) fs.copyFileSync(EXEMPLO, ARQUIVO)
  return JSON.parse(fs.readFileSync(ARQUIVO, 'utf8').replace(/^﻿/, ''))
}

/** Valida e completa a config. Lança erro com mensagem amigável se algo estiver errado. */
export function normalizar(bruta) {
  const cfg = structuredClone(bruta)
  cfg.modoTeste = cfg.modoTeste ?? true

  cfg.meta ||= {}
  cfg.meta.appId = String(cfg.meta.appId || '').trim()
  cfg.meta.appSecret = String(cfg.meta.appSecret || '').trim()
  cfg.meta.versaoApi = String(cfg.meta.versaoApi || 'v23.0').trim()
  if (!/^v\d+\.\d+$/.test(cfg.meta.versaoApi)) throw new Error('Versão da API inválida (exemplo: v23.0)')

  cfg.contas ||= {}
  for (const [chave, c] of Object.entries(cfg.contas)) {
    c.nome = String(c.nome || chave)
    c.ativo = !!c.ativo
    c.link = String(c.link || '').trim()
    if (c.link && !/^https?:\/\/\S+$/.test(c.link)) throw new Error(`O link de ${c.nome} precisa começar com https://`)
  }

  cfg.regras = (cfg.regras || []).map((r, i) => ({
    id: String(r.id || `regra${i + 1}`),
    nome: String(r.nome || '').trim() || `Palavra-chave ${i + 1}`,
    ativo: r.ativo ?? true,
    palavras: lista(r.palavras),
    link: String(r.link || '').trim(), // link de vendas desta palavra-chave (vai na DM)
    respostasComentario: (r.respostasComentario || []).map((s) => String(s).trim()).filter(Boolean),
    respostasDM: (r.respostasDM || []).map((s) => String(s).trim()).filter(Boolean),
  }))
  for (const r of cfg.regras) {
    if (r.link && !/^https?:\/\/\S+$/.test(r.link)) throw new Error(`"${r.nome}": o link precisa começar com https://`)
    if (!r.ativo) continue
    if (!r.palavras.length) throw new Error(`"${r.nome}": coloque pelo menos uma palavra-chave`)
    if (!r.respostasComentario.length) throw new Error(`"${r.nome}": coloque pelo menos uma resposta para o comentário`)
    if (!r.respostasDM.length) throw new Error(`"${r.nome}": coloque pelo menos uma mensagem para a DM`)
  }
  // Toda DM leva um link: o da palavra-chave ou, se ela não tiver, o link padrão da conta.
  const semLink = cfg.regras.filter((r) => r.ativo && !r.link)
  for (const c of Object.values(cfg.contas)) {
    if (c.ativo && !c.link && semLink.length) {
      throw new Error(`"${semLink[0].nome}" está sem link. Coloque o link nessa palavra-chave, ou um link padrão em ${c.nome} (aba Contas).`)
    }
  }

  cfg.verificarACadaMinutos = numero(cfg.verificarACadaMinutos, 3, 1, 60)
  cfg.postsVerificados = numero(cfg.postsVerificados, 15, 1, 50)
  cfg.incluirAnunciosFacebook = cfg.incluirAnunciosFacebook ?? true
  const [a, b] = Array.isArray(cfg.intervaloEntreRespostasSegundos) ? cfg.intervaloEntreRespostasSegundos : [20, 50]
  const min = numero(a, 20, 5, 600)
  cfg.intervaloEntreRespostasSegundos = [min, Math.max(min, numero(b, 50, 5, 900))]
  cfg.maxRespostasPorHoraPorConta = numero(cfg.maxRespostasPorHoraPorConta, 40, 1, 200)
  cfg.dmMesmaPessoaHoras = numero(cfg.dmMesmaPessoaHoras, 24, 0, 720)
  cfg.fusoHorario ||= 'America/Sao_Paulo'
  return cfg
}

export function salvarConfigBruta(bruta) {
  // cada palavra-chave ganha um id fixo (é com ele que o robô lembra a última mensagem usada)
  for (const r of bruta.regras || []) r.id ||= 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  normalizar(bruta) // lança erro se inválida, sem gravar nada
  const tmp = ARQUIVO + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(bruta, null, 2))
  fs.renameSync(tmp, ARQUIVO)
}

/** Objeto único e vivo: o painel salva e todo o robô passa a usar a config nova sem reiniciar. */
export const cfg = {}

export function recarregarConfig() {
  const nova = normalizar(lerConfigBruta())
  for (const k of Object.keys(cfg)) delete cfg[k]
  Object.assign(cfg, nova)
  return cfg
}

export function carregarConfig() {
  try {
    return recarregarConfig()
  } catch (e) {
    console.error('❌ Erro no config.json: ' + e.message)
    process.exit(1)
  }
}
