import test from 'node:test'
import assert from 'node:assert/strict'
import { relatorioDaConta, planilhaDaConta, numBR } from '../lib/relatorioConta.ts'

const itens = [
  // custo, preço e tarifa: tudo medido
  { sku: 'A', name: 'Mouse', fulfillable: 100, inbound: 20, reserved: 5, unavailable: 0, total: 125, preco: 50, comissao: 6, tarifaFba: 8, velocidadeDia: 4 },
  // sem custo do produto, mas com prep pago
  { sku: 'B', name: 'Saco', fulfillable: 10, inbound: 0, reserved: 0, unavailable: 2, total: 12, preco: 30, comissao: 3, tarifaFba: 6 },
  // sem preço (anúncio inativo)
  { sku: 'C', name: 'Fio', fulfillable: 4, total: 4, preco: null },
]

test('investido conta TODAS as unidades; prep entra mesmo sem custo do produto', () => {
  const { resumo: R, linhas } = relatorioDaConta(itens, { A: 20, C: 5 }, { A: 1, B: 0.5 }, 4, true)
  assert.equal(R.skus, 3); assert.equal(R.unidades, 141); assert.equal(R.disponivel, 114)
  assert.equal(R.investidoProduto, 125 * 20 + 4 * 5)            // 2520
  assert.equal(R.investidoExtra, 125 * 1 + 12 * 0.5)             // 131
  assert.equal(R.investido, 125 * 21 + 4 * 5 + 12 * 0.5)         // 2651: A completo + C + prep do B
  assert.equal(R.investidoDisponivel, 100 * 21 + 4 * 5)
  assert.equal(R.valorVenda, 120 * 50 + 10 * 30)                 // vendável (disp. + a caminho); C sem preço fica fora
  assert.equal(R.semCusto, 1); assert.equal(R.semPreco, 1)
  assert.equal(R.lucroPotencial, null)                           // B e C sem lucro → não soma pela metade
  const a = linhas.find(l => l.sku === 'A')!
  assert.equal(a.lucroUnit, 50 - 6 - 8 - 2 - 21)                 // 13
  assert.equal(a.lucroPotencial, 120 * 13)                        // reservado não conta 2× a venda
  assert.equal(a.margemPct, 26)
  assert.equal(a.coberturaDias, 25)
  assert.equal(linhas[0].sku, 'A')                               // maior investimento primeiro
})

test('tarifa não garantida pelo backend → sem lucro (nunca inventa)', () => {
  const { linhas, resumo } = relatorioDaConta([itens[0]], { A: 20 }, {}, 0, false)
  assert.equal(linhas[0].lucroUnit, null); assert.equal(resumo.semTarifa, 1); assert.equal(resumo.lucroPotencial, null)
})

test('planilha: resumo + tabela, número no formato do Excel brasileiro', () => {
  const rel = relatorioDaConta([itens[0]], { A: 20 }, { A: 1 }, 4, true)
  const p = planilhaDaConta(rel, new Date('2026-12-04T15:00:00Z'))
  const total = p.find(r => String(r[0]).startsWith('TOTAL INVESTIDO'))!
  assert.equal(total[1], '2625,00')
  const cab = p.findIndex(r => r[0] === 'Produto')
  assert.ok(cab > 0); assert.equal(p[cab + 1][1], 'A')
  assert.equal(numBR(null), ''); assert.equal(numBR(1234.5), '1234,50')
})
