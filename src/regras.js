// Escolhe a palavra-chave do comentário e monta as mensagens.

export const normalizarTexto = (s) => String(s || '')
  .normalize('NFD').replace(/[̀-ͯ]/g, '')
  .toLowerCase().replace(/\s+/g, ' ').trim()

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Palavra inteira para texto comum ("quero" não pega "querosene"); emoji e símbolos valem em qualquer lugar. */
export function temPalavra(textoNormalizado, palavra) {
  const p = normalizarTexto(palavra)
  if (!p) return false
  if (p === '*') return true
  if (/^[a-z0-9 ]+$/.test(p)) return new RegExp(`(^|[^a-z0-9])${escapar(p)}($|[^a-z0-9])`).test(textoNormalizado)
  return textoNormalizado.includes(p)
}

/** Primeira palavra-chave ligada (na ordem do painel) que aparece no comentário. */
export function acharRegra(regras, texto) {
  const t = normalizarTexto(texto)
  return regras.find((r) => r.ativo && r.palavras.some((p) => temPalavra(t, p))) || null
}

/** Sorteia uma mensagem da lista, sem repetir a última usada (quando há mais de uma). */
export function sortear(listaMsgs, ultimo, aleatorio = Math.random) {
  if (!listaMsgs.length) return { texto: '', indice: -1 }
  if (listaMsgs.length === 1) return { texto: listaMsgs[0], indice: 0 }
  let i = Math.floor(aleatorio() * (listaMsgs.length - 1))
  if (i >= ultimo && ultimo >= 0) i++
  return { texto: listaMsgs[i], indice: i }
}

/** Troca {nome} e {link}; se não tiver nome, tira o {nome} sem deixar vírgula sobrando. */
export function preencher(modelo, { nome = '', link = '' }) {
  let t = modelo.replace(/\{link\}/gi, link)
  if (nome) return t.replace(/\{nome\}/gi, nome)
  return t
    .replace(/,?\s*\{nome\}\s*,?/gi, (m) => (m.trim().startsWith(',') && m.trim().endsWith(',') ? ',' : ' '))
    .replace(/[ \t]+([!?.,])/g, '$1')
    .replace(/^[ \t,]+/gm, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
    .replace(/^\p{Ll}/u, (c) => c.toUpperCase())
}

/** Toda DM leva o link: se a mensagem não tiver, ele vai no fim. */
export function montarDM(modelo, dados) {
  const texto = preencher(modelo, dados)
  if (!dados.link || texto.includes(dados.link)) return texto
  return `${texto}\n\n${dados.link}`
}
