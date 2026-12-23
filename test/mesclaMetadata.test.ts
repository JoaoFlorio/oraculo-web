import test from 'node:test'
import assert from 'node:assert/strict'
import { lerItens, mesclarLista, mesclarMapa } from '../lib/mesclaMetadata.ts'

test('um custo digitado não apaga os outros', () => {
  assert.deepEqual(mesclarMapa({ A: 10, B: 20 }, { C: 5 }), { A: 10, B: 20, C: 5 })
  assert.deepEqual(mesclarMapa({ A: 10, B: 20 }, { A: null, B: 21 }), { B: 21 })
  assert.deepEqual(mesclarMapa(null, { A: 1 }), { A: 1 })
})

test('formato inesperado é recusado, não sobrescrito', () => {
  assert.equal(mesclarMapa([1, 2], { A: 1 }), null)
  assert.equal(mesclarMapa('x', { A: 1 }), null)
  assert.equal(mesclarLista({ A: 1 }, { a: { id: 'a' } }, { campoId: 'id' }), null)
})

test('lista: troca no lugar, remove, entra no início ou no fim, respeita o limite', () => {
  const atual = [{ id: 'a', v: 1 }, { id: 'b', v: 2 }]
  assert.deepEqual(mesclarLista(atual, { b: { id: 'b', v: 9 } }, { campoId: 'id' }), [{ id: 'a', v: 1 }, { id: 'b', v: 9 }])
  assert.deepEqual(mesclarLista(atual, { a: null }, { campoId: 'id' }), [{ id: 'b', v: 2 }])
  assert.deepEqual(mesclarLista(atual, { c: { id: 'c' } }, { campoId: 'id' })?.at(-1), { id: 'c' })
  assert.deepEqual(mesclarLista(atual, { c: { id: 'c' } }, { campoId: 'id', inicio: true, limite: 2 }), [{ id: 'c' }, { id: 'a', v: 1 }])
})

test('corpo do PATCH: recusa vazio, nome perigoso e id que não bate', () => {
  assert.equal(lerItens({}), null)
  assert.equal(lerItens({ itens: {} }), null)
  assert.equal(lerItens({ itens: JSON.parse('{"__proto__":1}') }), null)
  assert.equal(lerItens({ itens: { a: { id: 'b' } }, lista: { campoId: 'id' } }), null)
  assert.ok(lerItens({ itens: { a: null, b: { id: 'b' } }, lista: { campoId: 'id' } }))
  assert.deepEqual(lerItens({ itens: { S1: 10 } }), { itens: { S1: 10 }, lista: null })
})
