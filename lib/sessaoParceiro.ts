// 23/12: SESSÃO DE PARCEIRO (link /entrar-parceiro). Antes era igual à do cliente: 30 dias, renovava sozinha, expulsava os
// aparelhos dele e continuava viva depois de o cliente revogar o parceiro.
//
// A marca fica no próprio id da linha de Session: "parceiro:<quem>:<aleatório>" (o id do cliente é um cuid, sem ":").
// Assim não precisa de coluna nova. Quem escreve o id é só o servidor; o navegador nunca vê nem manda esse valor.
// O backend apaga por este mesmo prefixo (oraculo-backend/src/routes/partner.ts) — mudar nos dois.
import { chavesParceiro, estadoParceiro } from './parceiros.ts'

export const PREFIXO_SESSAO_PARCEIRO = 'parceiro:'
export const TTL_PARCEIRO_MS = 12 * 60 * 60 * 1000

export const prefixoDoParceiro = (parceiro: string) => `${PREFIXO_SESSAO_PARCEIRO}${parceiro}:`
export const idSessaoParceiro = (parceiro: string, aleatorio: string) => prefixoDoParceiro(parceiro) + aleatorio

/** Qual parceiro abriu esta sessão; null = sessão do próprio cliente. */
export function parceiroDaSessao(id: string): string | null {
  if (!id.startsWith(PREFIXO_SESSAO_PARCEIRO)) return null
  return id.slice(PREFIXO_SESSAO_PARCEIRO.length).split(':')[0] || 'desconhecido'
}

/** A sessão do parceiro ainda vale? Precisa do consentimento de pé AGORA e de ter sido aberta depois da última
 *  autorização (autorizar de novo não ressuscita uma sessão antiga). Na dúvida, não vale. */
export function sessaoParceiroValida(meta: Record<string, unknown> | null | undefined, parceiro: string, abertaEm: Date): boolean {
  if (estadoParceiro(meta, parceiro) !== 'autorizado') return false
  const d = (meta ?? {})[chavesParceiro(parceiro).decisao] as { em?: unknown } | undefined
  if (d?.em == null) return true   // consentimento antigo (antes de 13/12) não tem data
  const em = Date.parse(String(d.em))
  return Number.isFinite(em) && abertaEm.getTime() >= em
}
