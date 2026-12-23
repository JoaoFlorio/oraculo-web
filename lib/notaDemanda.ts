// 23/12: notas da mineração. "Sem ranking" é falta de dado, não campeão de vendas:
// antes bsr 0 caía em `bsr <= 50` e ganhava a nota máxima de demanda.

const degrau = (v: number, passos: Array<[number, number]>, resto: number) => passos.find(([ate]) => v <= ate)?.[1] ?? resto

/** Nota do card (busca): ranking + vendas + genérico. null = sem ranking e sem venda, não dá para dar nota. */
export function notaCard(bsr: number, vendas: number, generico: boolean): number | null {
  const temRanking = bsr > 0, temVenda = vendas > 0
  if (!temRanking && !temVenda) return null
  const b = temRanking ? degrau(bsr, [[50, 40], [200, 35], [500, 28], [1000, 22], [3000, 16], [10000, 10], [30000, 6]], 2) : 0
  const s = !temVenda ? 0 : vendas >= 600 ? 35 : vendas >= 280 ? 28 : vendas >= 200 ? 22 : vendas >= 140 ? 16 : vendas >= 100 ? 12 : vendas >= 65 ? 8 : vendas >= 35 ? 5 : 2
  return Math.min(100, Math.max(5, b + s + (generico ? 14 : 0) + 11))
}

/** Nota para ordenar: sem nota vai para o fim da lista. */
export const notaParaOrdenar = (n: number | null) => n ?? -1

type Parte = { score: number; max: number } | null | undefined
export interface DadosNotaReal {
  bsr: number
  margem: number | null                       // null = sem preço ou sem custo
  generico: boolean
  breakdown: { bullets?: Parte; title?: Parte } | null
  imagens: number
  avaliacoes: number | null                   // null = ainda não coletadas
}

const TOTAL = 102   // 35 demanda + 14 imagens + 12 tópicos + 8 título + 8 genérico + 15 avaliações + 10 margem

/** Nota do detalhe. Sem ranking = 0 em demanda. Avaliação e margem desconhecidas saem da conta (não tiram nem dão ponto). */
export function notaReal(d: DadosNotaReal): number {
  const demanda = d.bsr > 0 ? degrau(d.bsr, [[10, 35], [50, 30], [100, 25], [200, 20], [500, 16], [1000, 12], [5000, 7], [30000, 4]], 2) : 0
  const imagens = d.imagens >= 7 ? 14 : d.imagens >= 5 ? 11 : d.imagens >= 3 ? 7 : d.imagens >= 1 ? 3 : 0
  const parte = (p: Parte, pontos: number, neutro: number) => (p && p.max > 0 ? Math.round((p.score / p.max) * pontos) : neutro)
  const topicos = parte(d.breakdown?.bullets, 12, 6), titulo = parte(d.breakdown?.title, 8, 4)
  let soma = demanda + imagens + topicos + titulo + (d.generico ? 8 : 0)
  let possivel = TOTAL
  if (d.avaliacoes === null) possivel -= 15
  else soma += d.avaliacoes >= 1000 ? 15 : d.avaliacoes >= 200 ? 11 : d.avaliacoes >= 50 ? 7 : d.avaliacoes >= 10 ? 4 : 1
  if (d.margem === null) possivel -= 10
  else soma += d.margem >= 35 ? 10 : d.margem >= 25 ? 8 : d.margem >= 15 ? 5 : d.margem >= 5 ? 2 : 0
  const nota = possivel === TOTAL ? soma : Math.round((soma / possivel) * TOTAL)
  return Math.min(100, Math.max(5, nota))
}
