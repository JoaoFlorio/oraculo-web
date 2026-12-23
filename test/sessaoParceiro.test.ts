import test from 'node:test'
import assert from 'node:assert/strict'
import { TTL_PARCEIRO_MS, idSessaoParceiro, parceiroDaSessao, prefixoDoParceiro, sessaoParceiroValida } from '../lib/sessaoParceiro.ts'
import { registroDecisao } from '../lib/parceiros.ts'

/* 23/12: a sessão do parceiro é marcada no id, dura 12 h e só vale com o consentimento de pé. */
const T = (iso: string) => new Date(iso)
const autorizadoEm = (iso: string) => ({ partner_sellion: true, partner_sellion_decisao: registroDecisao('autorizado', '1.2.3.4', T(iso)) })

test('id marcado diz qual parceiro abriu; id de cliente (cuid) = null', () => {
  const id = idSessaoParceiro('sellion', 'abc-123')
  assert.equal(parceiroDaSessao(id), 'sellion')
  assert.ok(id.startsWith(prefixoDoParceiro('sellion')))   // é por este prefixo que a revogação apaga
  assert.equal(id.startsWith(prefixoDoParceiro('mentoria')), false)
  assert.equal(parceiroDaSessao('clx3k9f2a0000abcd1234efgh'), null)
  assert.equal(parceiroDaSessao('parceiro:'), 'desconhecido')   // marca quebrada não vira sessão de cliente
  assert.equal(TTL_PARCEIRO_MS, 12 * 3600_000)
})
test('autorizado: vale; revogado ou recusado: cai na hora', () => {
  assert.equal(sessaoParceiroValida(autorizadoEm('2026-12-20T10:00:00Z'), 'sellion', T('2026-12-23T10:00:00Z')), true)
  assert.equal(sessaoParceiroValida({ partner_sellion: false, partner_sellion_decisao: registroDecisao('revogado', 'x') }, 'sellion', new Date()), false)
  assert.equal(sessaoParceiroValida({ partner_sellion_pedido: { em: 'x' } }, 'sellion', new Date()), false)
})
test('autorizar de novo não ressuscita a sessão aberta antes', () => {
  const meta = autorizadoEm('2026-12-23T12:00:00Z')
  assert.equal(sessaoParceiroValida(meta, 'sellion', T('2026-12-23T11:59:59Z')), false)
  assert.equal(sessaoParceiroValida(meta, 'sellion', T('2026-12-23T12:00:01Z')), true)
})
test('na dúvida, não vale: sem metadata, outro parceiro, parceiro desconhecido, data quebrada', () => {
  assert.equal(sessaoParceiroValida(null, 'sellion', new Date()), false)
  assert.equal(sessaoParceiroValida({ partner_mentoria: true }, 'sellion', new Date()), false)
  assert.equal(sessaoParceiroValida({ partner_sellion: true }, 'desconhecido', new Date()), false)
  assert.equal(sessaoParceiroValida({ partner_sellion: true, partner_sellion_decisao: { em: 'ontem' } }, 'sellion', new Date()), false)
  assert.equal(sessaoParceiroValida({ partner_sellion: true }, 'sellion', new Date()), true)   // consentimento antigo, sem data
})
