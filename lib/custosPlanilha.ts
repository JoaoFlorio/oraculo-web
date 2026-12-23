// 23/12: o que o "DRE por planilha" guarda na conta (metadata `financeiro_v1`). Puro, com teste.
// Os custos valem por NOME do produto e passam de um período para o outro: salvar nunca remove os de outro período.

export type CustoSalvo = { unitCost: number; extraPerUnit: number }
export type FinanceiroSalvo = {
  costs: Record<string, CustoSalvo>
  expenses: { id: string; label: string; value: number }[]
  cfg: { amazonFee: number; fbaFee: number } | null
}

const num = (v: unknown) => { const n = Number(v); return isFinite(n) ? n : 0 }

/** Lê o guardado sem confiar no formato (vazio, antigo ou estragado → vazio). */
export function lerFinanceiroSalvo(v: unknown): FinanceiroSalvo {
  const m = (v && typeof v === 'object' ? v : {}) as Record<string, any>
  const costs: Record<string, CustoSalvo> = {}
  if (m.costs && typeof m.costs === 'object') for (const [k, c] of Object.entries(m.costs as Record<string, any>)) {
    if (c && typeof c === 'object') costs[k] = { unitCost: num(c.unitCost), extraPerUnit: num(c.extraPerUnit) }
  }
  const expenses = Array.isArray(m.expenses)
    ? m.expenses.filter((e: any) => e && typeof e === 'object').map((e: any, i: number) => ({ id: String(e.id || `d${i}`), label: String(e.label ?? ''), value: num(e.value) }))
    : []
  const cfg = m.cfg && typeof m.cfg === 'object' && isFinite(Number(m.cfg.amazonFee)) && isFinite(Number(m.cfg.fbaFee))
    ? { amazonFee: num(m.cfg.amazonFee), fbaFee: num(m.cfg.fbaFee) } : null
  return { costs, expenses, cfg }
}

/** Custos da tela por cima dos guardados. Produto sem custo e nunca guardado não ocupa lugar. */
export function custosParaSalvar(guardados: Record<string, CustoSalvo>, produtos: { name: string; unitCost: number; extraPerUnit: number }[]): Record<string, CustoSalvo> {
  const out = { ...guardados }
  for (const p of produtos) {
    const k = p.name.trim().toLowerCase()
    if (!k || (!(k in out) && !p.unitCost && !p.extraPerUnit)) continue
    out[k] = { unitCost: num(p.unitCost), extraPerUnit: num(p.extraPerUnit) }
  }
  return out
}
