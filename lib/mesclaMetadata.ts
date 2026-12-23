// 23/12: gravação POR ITEM no metadata do usuário (custos por SKU, lançamentos, produtos salvos).
// Antes a tela mandava o mapa/lista INTEIRO; se a leitura tinha falhado, um custo digitado apagava os outros.
// Aqui fica só a conta (pura e testada); a rota /api/user/metadata aplica dentro da transação.

export type Itens = Record<string, unknown>            // valor null = remover
export interface OpcoesLista { campoId: string; inicio?: boolean; limite?: number }

export const MAX_ITENS = 5000
const MAX_NOME_ITEM = 300
const NOMES_PROIBIDOS = new Set(['__proto__', 'constructor', 'prototype'])

const ehObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)

/** Corpo do PATCH válido? Devolve os itens (e as opções de lista) ou null. */
export function lerItens(body: unknown): { itens: Itens; lista: OpcoesLista | null } | null {
  if (!ehObjeto(body) || !ehObjeto(body.itens)) return null
  const nomes = Object.keys(body.itens)
  if (!nomes.length || nomes.length > MAX_ITENS) return null
  if (nomes.some(n => !n || n.length > MAX_NOME_ITEM || NOMES_PROIBIDOS.has(n))) return null
  if (body.lista === undefined || body.lista === null) return { itens: body.itens, lista: null }
  const l = body.lista
  if (!ehObjeto(l) || typeof l.campoId !== 'string' || !l.campoId || NOMES_PROIBIDOS.has(l.campoId)) return null
  const limite = Number(l.limite)
  for (const [id, v] of Object.entries(body.itens)) {
    if (v !== null && (!ehObjeto(v) || String(v[l.campoId]) !== id)) return null   // id do item tem que bater
  }
  return { itens: body.itens, lista: { campoId: l.campoId, inicio: l.inicio === true, limite: limite > 0 ? Math.floor(limite) : undefined } }
}

/** Mescla no mapa guardado. Devolve null se o que está guardado não é um mapa (melhor recusar do que apagar). */
export function mesclarMapa(atual: unknown, itens: Itens): Record<string, unknown> | null {
  if (atual !== null && atual !== undefined && !ehObjeto(atual)) return null
  const novo: Record<string, unknown> = { ...(atual ?? {}) }
  for (const [k, v] of Object.entries(itens)) {
    if (v === null) delete novo[k]
    else novo[k] = v
  }
  return novo
}

/** Mescla na lista guardada: item com o mesmo id é trocado no lugar, novo entra no início ou no fim. */
export function mesclarLista(atual: unknown, itens: Itens, op: OpcoesLista): unknown[] | null {
  if (atual !== null && atual !== undefined && !Array.isArray(atual)) return null
  const idDe = (x: unknown) => (ehObjeto(x) ? String(x[op.campoId]) : '')
  const vistos = new Set<string>()
  const lista: unknown[] = []
  for (const x of (atual ?? []) as unknown[]) {
    const id = idDe(x)
    if (!Object.hasOwn(itens, id)) { lista.push(x); continue }
    if (itens[id] !== null && !vistos.has(id)) lista.push(itens[id])
    vistos.add(id)
  }
  const novos = Object.entries(itens).filter(([id, v]) => v !== null && !vistos.has(id)).map(([, v]) => v)
  const junto = op.inicio ? [...novos, ...lista] : [...lista, ...novos]
  if (!op.limite || junto.length <= op.limite) return junto
  return op.inicio ? junto.slice(0, op.limite) : junto.slice(-op.limite)
}
