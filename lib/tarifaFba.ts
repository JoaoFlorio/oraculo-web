// 23/12: tarifa FBA para ESTIMATIVA na mineração. Cópia fiel de oraculo-backend/src/routes/calc.ts
// (fbaStandardFee e fbaPromoFee) — mudou lá, mude aqui. Antes a tela chutava R$ 12/18/24/32.

const FAIXAS_PESO = [0.1, 0.2, 0.3, 0.4, 0.5, 0.75, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 9, 10]
// Colunas por preço: [79–99,99 · 100–119,99 · 120–149,99 · 150–199,99 · a partir de 200]
const TABELA_79: number[][] = [
  [10.05, 12.05, 14.05, 15.05, 15.55],
  [10.45, 12.45, 14.45, 15.45, 16.05],
  [10.95, 12.95, 14.95, 15.95, 16.55],
  [11.45, 13.45, 15.45, 16.95, 17.15],
  [11.95, 13.95, 15.95, 17.05, 17.85],
  [12.05, 14.05, 16.05, 18.45, 18.55],
  [12.45, 14.45, 16.45, 19.05, 19.25],
  [12.95, 14.95, 16.95, 19.45, 20.35],
  [13.05, 15.05, 17.05, 19.95, 21.35],
  [14.05, 16.05, 18.05, 20.05, 22.35],
  [15.05, 17.05, 19.05, 21.95, 23.35],
  [16.05, 18.05, 20.05, 22.95, 24.35],
  [24.05, 27.05, 29.05, 30.05, 30.35],
  [25.05, 28.05, 30.05, 31.05, 33.35],
  [26.05, 29.05, 31.05, 32.05, 35.35],
  [27.05, 30.05, 32.05, 33.05, 37.35],
  [35.05, 40.05, 46.05, 51.05, 51.35],
]
const KG_ADICIONAL = [3.05, 3.05, 3.05, 3.50, 3.50]
const CAMPANHA_AGO26 = new Date('2026-08-01T00:00:00-03:00')
const FIM_CAMPANHA = new Date('2027-01-31T23:59:59-03:00')

/** Tarifa padrão por preço e peso. Sem peso, assume a faixa mais leve (igual ao backend). */
export function fbaPadrao(preco: number, pesoKg = 0): number {
  if (preco < 79) return preco < 30 ? 5.65 : preco < 50 ? 5.85 : 6.05
  const w = pesoKg > 0 ? pesoKg : 0.1
  const col = preco < 100 ? 0 : preco < 120 ? 1 : preco < 150 ? 2 : preco < 200 ? 3 : 4
  const lin = FAIXAS_PESO.findIndex(f => w <= f)
  return lin >= 0 ? TABELA_79[lin][col] : TABELA_79[16][col] + Math.ceil(w - 10) * KG_ADICIONAL[col]
}

/** Tarifa com a campanha vigente na data (é o padrão da calculadora do Oráculo). */
export function fbaEstimada(preco: number, pesoKg = 0, quando = new Date()): number {
  if (quando > FIM_CAMPANHA) return fbaPadrao(preco, pesoKg)
  if (quando >= CAMPANHA_AGO26) return preco >= 79 ? 6 : fbaPadrao(preco, pesoKg)
  return preco >= 100 ? 0 : 6
}

/** De onde saiu a estimativa, para o rótulo da tela. */
export function origemFba(preco: number, quando = new Date()): string {
  if (preco >= 79 && quando >= CAMPANHA_AGO26 && quando <= FIM_CAMPANHA) return 'estimada, com a campanha de R$ 6 da Amazon. Sem ela, a taxa sobe com o peso'
  return preco < 79 ? 'estimada pela tabela da Amazon' : 'estimada pela tabela da Amazon, para produto leve'
}
