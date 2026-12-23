// 23/12: regras da visão "Tudo" (Amazon + Mercado Livre). Puras, com teste em test/somaLojas.test.ts.

export type SituacaoLoja = 'ok' | 'desconectada' | 'erro'

/** Só a resposta clara do servidor diz "desconectada". Rede, 5xx ou corpo sem `connected` = erro. */
export function situacaoLoja(httpOk: boolean, corpo: unknown): SituacaoLoja {
  const c = (corpo as { connected?: unknown } | null)?.connected
  if (c === false) return 'desconectada'
  return httpOk && c === true ? 'ok' : 'erro'
}

export type LojaNaSoma = { nome: string; faturamento: number; temCusto: boolean; receitaSemCusto: number }

/** Lucro somado só quando TODA loja com venda tem custo. Custo parcial soma, mas a receita descoberta é avisada. */
export function coberturaDeCusto(lojas: LojaNaSoma[]): { podeSomarLucro: boolean; lojasSemCusto: string[]; receitaSemCusto: number } {
  const comVenda = lojas.filter(l => l.faturamento > 0)
  const lojasSemCusto = comVenda.filter(l => !l.temCusto).map(l => l.nome)
  return {
    podeSomarLucro: comVenda.length > 0 && lojasSemCusto.length === 0,
    lojasSemCusto,
    receitaSemCusto: Math.round(comVenda.reduce((s, l) => s + (l.temCusto ? Math.max(0, l.receitaSemCusto) : l.faturamento), 0) * 100) / 100,
  }
}
