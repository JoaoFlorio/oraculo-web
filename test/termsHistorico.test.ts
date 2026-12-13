import test from 'node:test'
import assert from 'node:assert/strict'
import { historicoDeAceites, MAX_ACEITES, type Aceite } from '../lib/terms.ts'

/* 13/12 (varredura 3): um aceite novo apagava o anterior — agora o histórico guarda todos. */
const novo: Aceite = { version: 'v2', acceptedAt: '2026-12-13T00:00:00Z', ip: '200.1.1.1' }

test('primeiro aceite com histórico vazio', () => {
  assert.deepEqual(historicoDeAceites({}, novo), [novo])
  assert.deepEqual(historicoDeAceites(null, novo), [novo])
})

test('quem aceitou antes desta mudança entra com o aceite antigo', () => {
  const antigo = { version: 'v1', acceptedAt: '2026-07-20T00:00:00Z', ip: '46.151.0.1' }
  assert.deepEqual(historicoDeAceites({ terms: antigo }, novo), [antigo, novo])
})

test('acumula e respeita o teto', () => {
  const muitos = Array.from({ length: MAX_ACEITES }, (_, i) => ({ ...novo, version: 'v' + i }))
  const h = historicoDeAceites({ terms: muitos.at(-1), termsHistorico: muitos }, novo)
  assert.equal(h.length, MAX_ACEITES)
  assert.deepEqual(h.at(-1), novo)
  assert.equal(h[0].version, 'v1')
})
