// 23/12: um caminho só para ler e gravar o que o cliente digita (/api/user/metadata).
// Regra: leitura que falhou NUNCA vira "vazio", e gravação só conta como salva com resposta ok.
import type { Itens, OpcoesLista } from './mesclaMetadata.ts'

export type MotivoFalha = 'sessao' | 'limite' | 'falha'
export type Leitura = { ok: true; valor: unknown } | { ok: false; motivo: MotivoFalha }
export type Gravacao = { ok: true } | { ok: false; motivo: MotivoFalha }

const URL_META = '/api/user/metadata'
const motivoDe = (status: number): MotivoFalha => (status === 401 ? 'sessao' : status === 413 ? 'limite' : 'falha')
const esperar = (ms: number) => new Promise<void>(r => setTimeout(r, ms))

/** Chama e tenta de novo só em queda de rede ou erro do servidor (5xx). 4xx não adianta repetir. */
async function chamar(url: string, init: RequestInit | undefined, tentativas: number, pausaMs: number): Promise<Response | null> {
  for (let i = 0; i < tentativas; i++) {
    if (i) await esperar(pausaMs * i)
    try {
      const r = await fetch(url, init)
      if (r.ok || r.status < 500) return r
    } catch { /* rede caiu: tenta de novo */ }
  }
  return null
}

export async function lerPreferencia(chave: string, pausaMs = 700): Promise<Leitura> {
  const r = await chamar(`${URL_META}?key=${encodeURIComponent(chave)}`, undefined, 3, pausaMs)
  if (!r) return { ok: false, motivo: 'falha' }
  if (!r.ok) return { ok: false, motivo: motivoDe(r.status) }
  try {
    const d = await r.json()
    if (!d || typeof d !== 'object' || !('value' in d)) return { ok: false, motivo: 'falha' }
    return { ok: true, valor: d.value }
  } catch { return { ok: false, motivo: 'falha' } }
}

async function gravar(metodo: 'POST' | 'PATCH', corpo: unknown, pausaMs: number): Promise<Gravacao> {
  const r = await chamar(URL_META, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }, 3, pausaMs)
  if (!r) return { ok: false, motivo: 'falha' }
  return r.ok ? { ok: true } : { ok: false, motivo: motivoDe(r.status) }
}

/** Troca o valor inteiro da chave (número único, configuração). */
export const salvarPreferencia = (chave: string, valor: unknown, pausaMs = 700) => gravar('POST', { key: chave, value: valor }, pausaMs)

/** Grava só os itens mexidos; `null` remove. Com `lista`, a chave guarda uma lista e o item é achado pelo id. */
export const salvarItens = (chave: string, itens: Itens, lista?: OpcoesLista, pausaMs = 700) =>
  gravar('PATCH', { key: chave, itens, ...(lista ? { lista } : {}) }, pausaMs)

export function textoNaoSalvou(motivo: MotivoFalha): string {
  if (motivo === 'sessao') return 'Não salvou: sua sessão terminou. Entre de novo.'
  if (motivo === 'limite') return 'Não salvou: você chegou ao limite de dados guardados na conta. Fale com o suporte.'
  return 'Não salvou. Confira sua internet e tente de novo.'
}

export interface EstadoFila { salvando: boolean; erro: MotivoFalha | null }

/**
 * Fila de gravação: junta o que mudou, manda um lote por vez (na ordem) e, se falhar,
 * guarda o lote para tentar de novo. O valor digitado por último sempre vence.
 */
export function criarFila(enviar: (itens: Itens) => Promise<Gravacao>, aoMudar: (e: EstadoFila) => void) {
  let pendentes: Itens = {}
  let rodando = false
  const descarregar = async (): Promise<void> => {
    if (rodando || !Object.keys(pendentes).length) return
    rodando = true
    aoMudar({ salvando: true, erro: null })
    let erro: MotivoFalha | null = null
    while (!erro && Object.keys(pendentes).length) {
      const lote = pendentes
      pendentes = {}
      const r = await enviar(lote).catch((): Gravacao => ({ ok: false, motivo: 'falha' }))
      if (!r.ok) { pendentes = { ...lote, ...pendentes }; erro = r.motivo }
    }
    rodando = false
    aoMudar({ salvando: false, erro })
  }
  return {
    por: (id: string, valor: unknown) => { pendentes[id] = valor },
    descarregar,
    temPendente: () => rodando || Object.keys(pendentes).length > 0,
  }
}
