// Memória do robô (fica só no celular, na pasta dados/):
// - estado.json: o que já foi respondido, fila, histórico, pausas
// - contas.json: as páginas e Instagrams conectados, com os tokens
import fs from 'node:fs'
import path from 'node:path'
import { RAIZ } from './config.js'

const PASTA = path.join(RAIZ, 'dados')
const ARQ_ESTADO = path.join(PASTA, 'estado.json')
const ARQ_CONTAS = path.join(PASTA, 'contas.json')
export const HORA = 60 * 60 * 1000
export const DIA = 24 * HORA

const VAZIO = () => ({
  pausado: false,
  desde: {}, // chave da conta -> a partir de quando responde "ao vivo"
  contagens: {}, // id do post -> nº de comentários na última olhada
  feitos: {}, // id do comentário -> quando foi respondido (ou descartado)
  simulados: {}, // id do comentário -> quando foi simulado no modo teste
  fila: [],
  historico: [],
  ultimasMsgs: {}, // "idDaRegra:c" / "idDaRegra:d" -> índice da última mensagem usada
  dmPorPessoa: {}, // "conta:pessoa" -> quando recebeu a última DM
  envios: {}, // conta -> horários das respostas da última hora
  pausaConta: {}, // conta -> até quando fica parada (limite da Meta)
  avisoConta: {}, // conta -> último problema mostrado no painel
})

let estado = VAZIO()
let contas = { contas: [], conectadoEm: null }

function lerJson(arquivo, padrao) {
  if (!fs.existsSync(arquivo)) return padrao
  try {
    return { ...padrao, ...JSON.parse(fs.readFileSync(arquivo, 'utf8')) }
  } catch {
    console.warn(`⚠️  ${path.basename(arquivo)} corrompido, começando do zero.`)
    return padrao
  }
}

function gravar(arquivo, obj) {
  const tmp = arquivo + '.tmp'
  fs.writeFileSync(tmp, JSON.stringify(obj, null, 2))
  fs.renameSync(tmp, arquivo)
}

export function carregarEstado() {
  fs.mkdirSync(PASTA, { recursive: true })
  estado = lerJson(ARQ_ESTADO, VAZIO())
  contas = lerJson(ARQ_CONTAS, contas)
  return estado
}

export const getEstado = () => estado
export const getContas = () => contas.contas
export const getConexao = () => contas

export function salvarContas(novas) {
  contas = { contas: novas, conectadoEm: new Date().toISOString() }
  gravar(ARQ_CONTAS, contas)
}

let agendado = null
/** Grava logo (ou junta várias mudanças seguidas numa gravação só). */
export function salvarEstado(jaJa = false) {
  if (jaJa) {
    clearTimeout(agendado)
    agendado = null
    return gravar(ARQ_ESTADO, estado)
  }
  agendado ||= setTimeout(() => { agendado = null; gravar(ARQ_ESTADO, estado) }, 1500)
}

/** Apaga o que é velho para o arquivo não crescer para sempre. */
export function limparVelhos() {
  const agora = Date.now()
  for (const k of Object.keys(estado.feitos)) if (agora - estado.feitos[k] > 30 * DIA) delete estado.feitos[k]
  for (const k of Object.keys(estado.simulados)) if (agora - estado.simulados[k] > 30 * DIA) delete estado.simulados[k]
  for (const k of Object.keys(estado.dmPorPessoa)) if (agora - estado.dmPorPessoa[k] > 30 * DIA) delete estado.dmPorPessoa[k]
  for (const k of Object.keys(estado.pausaConta)) if (estado.pausaConta[k] < agora) delete estado.pausaConta[k]
  for (const k of Object.keys(estado.envios)) estado.envios[k] = estado.envios[k].filter((t) => agora - t < HORA)
  const ids = Object.keys(estado.contagens)
  if (ids.length > 1500) for (const k of ids.slice(0, ids.length - 1500)) delete estado.contagens[k]
  estado.historico = estado.historico.slice(0, 400)
  salvarEstado()
}

export function diaDe(ms, fuso) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms))
}
