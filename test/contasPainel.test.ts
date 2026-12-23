// 23/12: contas puras das correções do painel (número digitado, FBA, notas, soma das lojas, planilha, aviso de conexão).
import test from 'node:test'
import assert from 'node:assert/strict'
import { lerNumeroBR } from '../lib/numeroBR.ts'
import { fbaEstimada, fbaPadrao } from '../lib/tarifaFba.ts'
import { notaCard, notaReal } from '../lib/notaDemanda.ts'
import { coberturaDeCusto, situacaoLoja } from '../lib/somaLojas.ts'
import { custosParaSalvar, lerFinanceiroSalvo } from '../lib/custosPlanilha.ts'
import { avisoConexao } from '../lib/avisoConexao.ts'

test('número digitado', () => {
  const casos: [string, number | null][] = [['49.90', 49.9], ['49,90', 49.9], ['1.234,56', 1234.56], ['1,234.56', 1234.56], ['1.234', 1234], ['1.234.567', 1234567], ['0.500', 0.5], ['6.5', 6.5], ['R$ 1.500', 1500], ['1234.5', 1234.5], ['', null], ['abc', null], ['0', 0]]
  for (const [t, n] of casos) assert.equal(lerNumeroBR(t), n, t)
})

test('FBA estimada segue a tabela e a campanha da data', () => {
  const dez = new Date('2026-12-23T12:00:00-03:00'), fev = new Date('2027-02-01T12:00:00-03:00'), jul = new Date('2026-07-15T12:00:00-03:00')
  assert.equal(fbaEstimada(100, 0, dez), 6)
  assert.equal(fbaEstimada(60, 0, dez), 6.05)
  assert.equal(fbaEstimada(100, 0, fev), 12.05)
  assert.equal(fbaEstimada(100, 0, jul), 0)
  assert.equal(fbaPadrao(250, 12), 51.35 + 2 * 3.5)
})

test('sem ranking não ganha nota de demanda', () => {
  assert.equal(notaCard(0, 0, true), null)
  assert.ok(notaCard(0, 50, false)! < notaCard(40, 50, false)!)
  const base = { margem: 20, generico: false, breakdown: null, imagens: 5, avaliacoes: 60 }
  assert.ok(notaReal({ ...base, bsr: 0 }) < notaReal({ ...base, bsr: 30000 }))
})

test('situação da loja: só o servidor diz "desconectada"', () => {
  assert.equal(situacaoLoja(true, { connected: true }), 'ok')
  assert.equal(situacaoLoja(true, { connected: false }), 'desconectada')
  assert.equal(situacaoLoja(false, { error: 'x', connected: false }), 'desconectada')
  assert.equal(situacaoLoja(false, { error: 'x' }), 'erro')
  assert.equal(situacaoLoja(true, { error: 'x' }), 'erro')
  assert.equal(situacaoLoja(false, { connected: true }), 'erro')
  assert.equal(situacaoLoja(false, null), 'erro')
})

test('lucro somado exige custo em toda loja com venda', () => {
  const amz = { nome: 'Amazon', faturamento: 5000, temCusto: true, receitaSemCusto: 300 }
  const ml = { nome: 'Mercado Livre', faturamento: 10000, temCusto: false, receitaSemCusto: 10000 }
  assert.deepEqual(coberturaDeCusto([amz, ml]), { podeSomarLucro: false, lojasSemCusto: ['Mercado Livre'], receitaSemCusto: 10300 })
  assert.deepEqual(coberturaDeCusto([amz, { ...ml, faturamento: 0 }]), { podeSomarLucro: true, lojasSemCusto: [], receitaSemCusto: 300 })
  assert.equal(coberturaDeCusto([]).podeSomarLucro, false)
})

test('DRE por planilha: salvar mantém os custos de outros períodos', () => {
  const guardado = { cabo: { unitCost: 10, extraPerUnit: 1 } }
  assert.deepEqual(custosParaSalvar(guardado, []), guardado)
  assert.deepEqual(custosParaSalvar(guardado, [{ name: ' Fone ', unitCost: 30, extraPerUnit: 0 }, { name: 'Novo produto', unitCost: 0, extraPerUnit: 0 }]),
    { ...guardado, fone: { unitCost: 30, extraPerUnit: 0 } })
  assert.deepEqual(lerFinanceiroSalvo(null), { costs: {}, expenses: [], cfg: null })
  assert.deepEqual(lerFinanceiroSalvo({ costs: { a: { unitCost: 5 } }, expenses: [{ id: 'x', label: 'Luz', value: 90 }], cfg: { amazonFee: 0, fbaFee: 12 } }),
    { costs: { a: { unitCost: 5, extraPerUnit: 0 } }, expenses: [{ id: 'x', label: 'Luz', value: 90 }], cfg: { amazonFee: 0, fbaFee: 12 } })
})

test('volta da conexão: todo erro tem texto', () => {
  assert.equal(avisoConexao('?amazon=connected'), null)
  assert.equal(avisoConexao(''), null)
  assert.match(avisoConexao('?ml=error&reason=exchange') || '', /Mercado Livre/)
  assert.match(avisoConexao('?ads=error&reason=motivo-novo') || '', /Amazon Ads/)
  assert.ok(avisoConexao('?amazon=error&reason=constructor'))
})
