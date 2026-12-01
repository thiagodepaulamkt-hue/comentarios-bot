import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acharRegra, temPalavra, normalizarTexto, sortear, preencher, montarDM } from '../src/regras.js'

const regras = [
  { id: 'a', nome: 'Preço', ativo: true, palavras: ['preço', 'quanto custa'] },
  { id: 'b', nome: 'Quero', ativo: true, palavras: ['quero', '🔥'] },
  { id: 'c', nome: 'Desligada', ativo: false, palavras: ['link'] },
]

test('acha palavra sem ligar para acento e maiúscula', () => {
  assert.equal(acharRegra(regras, 'Qual o PRECO??')?.id, 'a')
  assert.equal(acharRegra(regras, 'quanto   custa isso')?.id, 'a')
  assert.equal(acharRegra(regras, 'Eu quero!')?.id, 'b')
})

test('palavra inteira: "quero" não pega "querosene"', () => {
  assert.equal(acharRegra(regras, 'querosene'), null)
  assert.equal(temPalavra(normalizarTexto('queroooo'), 'quero'), false)
})

test('emoji vale em qualquer lugar e regra desligada é ignorada', () => {
  assert.equal(acharRegra(regras, 'top🔥🔥')?.id, 'b')
  assert.equal(acharRegra(regras, 'manda o link'), null)
})

test('vale a primeira regra da lista', () => {
  assert.equal(acharRegra(regras, 'quero saber o preço')?.id, 'a')
})

test('sorteio nunca repete a última mensagem', () => {
  const l = ['x', 'y', 'z']
  for (let ultimo = 0; ultimo < 3; ultimo++) {
    for (const r of [0, 0.4, 0.99]) assert.notEqual(sortear(l, ultimo, () => r).indice, ultimo)
  }
  assert.equal(sortear(['só'], 0).texto, 'só')
})

test('preenche nome e limpa quando não tem nome', () => {
  assert.equal(preencher('Oi {nome}! Tudo bem?', { nome: 'Ana' }), 'Oi Ana! Tudo bem?')
  assert.equal(preencher('Oi {nome}! Tudo bem?', {}), 'Oi! Tudo bem?')
  assert.equal(preencher('{nome}, olha seu direct', {}), 'Olha seu direct')
  assert.equal(preencher('Mandei no direct, {nome}!', {}), 'Mandei no direct!')
  assert.equal(preencher('Oi, {nome}, tudo certo?', {}), 'Oi, tudo certo?')
})

test('toda DM leva o link, sem duplicar', () => {
  const link = 'https://loja.com/x'
  assert.equal(montarDM('Oi {nome}, veja:', { nome: 'Ana', link }), `Oi Ana, veja:\n\n${link}`)
  assert.equal(montarDM('Aqui: {link} 😉', { nome: 'Ana', link }), `Aqui: ${link} 😉`)
})
