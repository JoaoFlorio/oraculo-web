import test from 'node:test'
import assert from 'node:assert/strict'
import { estadoParceiro, listarParceiros, registroDecisao, ehParceiro, chavesParceiro, PARCEIROS_VERSAO } from '../lib/parceiros.ts'

/* 13/12 (varredura 3): o parceiro só PEDE; quem autoriza é o cliente. Gêmeo do estadoConsentimento do backend. */
test('pedido sem decisão = pendente; consentimento antigo (true) segue autorizado', () => {
  assert.equal(estadoParceiro({ partner_sellion_pedido: { em: '2026-12-13T10:00:00Z' } }, 'sellion'), 'pendente')
  assert.equal(estadoParceiro({ partner_sellion: true }, 'sellion'), 'autorizado')
  assert.equal(estadoParceiro({ partner_mentoria: true, partner_mentoria_pedido: { em: 'x' } }, 'mentoria'), 'autorizado')
})
test('recusado, revogado ou nunca pedido = não; um parceiro não vale pelo outro', () => {
  assert.equal(estadoParceiro({ partner_sellion: false }, 'sellion'), 'nao')
  assert.equal(estadoParceiro(null, 'sellion'), 'nao')
  assert.equal(estadoParceiro({ partner_sellion: true }, 'mentoria'), 'nao')
  assert.equal(estadoParceiro({ partner_sellion: 'true' }, 'sellion'), 'nao')
})
test('lista os dois parceiros com estado e data do pedido', () => {
  const l = listarParceiros({ partner_mentoria_pedido: { em: '2026-12-13T10:00:00Z' } })
  assert.deepEqual(l.map(p => [p.id, p.estado, p.pedidoEm]), [['sellion', 'nao', null], ['mentoria', 'pendente', '2026-12-13T10:00:00Z']])
  assert.equal(l[0].entraNoPainel, true)
  assert.equal(l[1].entraNoPainel, false)
})
test('registro da decisão leva data, versão do texto e IP', () => {
  const r = registroDecisao('autorizado', '200.1.2.3', new Date('2026-12-13T12:00:00Z'))
  assert.deepEqual(r, { decisao: 'autorizado', em: '2026-12-13T12:00:00.000Z', versao: PARCEIROS_VERSAO, ip: '200.1.2.3' })
})
test('só parceiros conhecidos; chaves sempre partner_* (reservadas no /api/user/metadata)', () => {
  assert.equal(ehParceiro('sellion'), true)
  assert.equal(ehParceiro('terms'), false)
  assert.equal(ehParceiro(undefined), false)
  for (const k of Object.values(chavesParceiro('sellion'))) assert.ok(k.startsWith('partner_'))
})
