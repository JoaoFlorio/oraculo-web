// Versão vigente dos Termos de Uso — espelha TERMS_VERSION em
// oraculo-backend/src/routes/legal.ts. Mudou o texto dos termos?
// Bump nos DOIS lugares: o painel exige novo aceite de todos quando a versão muda.
export const TERMS_VERSION = '2026-12-13'

// 13/12 (varredura 3): prova do aceite. Antes cada aceite APAGAVA o anterior (metadata.terms sobrescrito) — num processo
// só existia o último. Agora metadata.termsHistorico guarda todos (versão, data, IP, navegador), do mais antigo ao mais
// novo; metadata.terms continua sendo o aceite vigente (o painel lê dele). Quem aceitou antes disto entra com o aceite antigo.
export interface Aceite { version: string; acceptedAt: string; ip: string; ua?: string }
export const MAX_ACEITES = 50

export function historicoDeAceites(meta: Record<string, unknown> | null | undefined, novo: Aceite): Aceite[] {
  const m = meta ?? {}
  const anterior = Array.isArray(m.termsHistorico)
    ? (m.termsHistorico as Aceite[])
    : (m.terms && typeof m.terms === 'object' ? [m.terms as Aceite] : [])
  return [...anterior, novo].slice(-MAX_ACEITES)
}
