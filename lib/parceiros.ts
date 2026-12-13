// CONSENTIMENTO DO CLIENTE PARA PARCEIROS (Sellion / Mentoria) — 13/12/2026, varredura 3.
//
// O parceiro (backend /api/partner/consent) só PEDE: grava `partner_<id>_pedido`. Quem autoriza ou recusa é o cliente,
// no cartão do dashboard; a decisão fica em `partner_<id>_decisao` (data, versão do texto, IP) e no histórico.
// `partner_<id> = true` é o que libera a leitura no backend — consentimento antigo (true) segue valendo.
// Todas as chaves começam com `partner_`: reservadas no /api/user/metadata (o cliente não grava nem lê por lá).
// Gêmeo do estadoConsentimento do oraculo-backend (src/routes/partner.ts) — mudar nos dois.

export const PARCEIROS = [
  { id: 'sellion', nome: 'Sellion', entraNoPainel: true },
  { id: 'mentoria', nome: 'Mentoria', entraNoPainel: false },
] as const
export type ParceiroId = (typeof PARCEIROS)[number]['id']

/** Versão do texto do pedido de autorização (mudou o texto do cartão → muda a versão). */
export const PARCEIROS_VERSAO = '2026-12-13'

export const chavesParceiro = (id: string) => ({
  flag: `partner_${id}`,
  pedido: `partner_${id}_pedido`,
  decisao: `partner_${id}_decisao`,
  historico: `partner_${id}_historico`,
})

export const ehParceiro = (id: unknown): id is ParceiroId => PARCEIROS.some(p => p.id === id)

export type EstadoParceiro = 'autorizado' | 'pendente' | 'nao'
export function estadoParceiro(meta: Record<string, unknown> | null | undefined, id: string): EstadoParceiro {
  const m = meta ?? {}
  const k = chavesParceiro(id)
  if (m[k.flag] === true) return 'autorizado'
  if (m[k.pedido]) return 'pendente'
  return 'nao'
}

export type ParceiroVisto = { id: ParceiroId; nome: string; entraNoPainel: boolean; estado: EstadoParceiro; pedidoEm: string | null }
export function listarParceiros(meta: Record<string, unknown> | null | undefined): ParceiroVisto[] {
  return PARCEIROS.map(p => {
    const pedido = (meta ?? {})[chavesParceiro(p.id).pedido] as { em?: unknown } | undefined
    return { id: p.id, nome: p.nome, entraNoPainel: p.entraNoPainel, estado: estadoParceiro(meta, p.id), pedidoEm: typeof pedido?.em === 'string' ? pedido.em : null }
  })
}

export type Decisao = 'autorizado' | 'recusado' | 'revogado'
/** Registro da decisão (prova do consentimento: o quê, quando, qual texto, de onde). */
export function registroDecisao(decisao: Decisao, ip: string, agora = new Date()) {
  return { decisao, em: agora.toISOString(), versao: PARCEIROS_VERSAO, ip }
}
