// 13/12 (varredura 3): regra PURA da trava de senha/código por conta (sem banco — o teste importa direto).
// 5 erros seguidos → trava 15 min, dobrando a cada erro novo depois disso, com teto de 1 h (28/10).
export const LIMITE_ERROS = 5

export function duracaoTravaMs(n: number): number {
  if (n < LIMITE_ERROS) return 0
  return Math.min(3600_000, 15 * 60_000 * Math.pow(2, n - LIMITE_ERROS))
}

/** Estado da trava como fica no metadata.loginLock. */
export interface Trava { n: number; until: number }

/** O que a reserva atômica faz no banco (espelho em JS da regra do UPDATE em lib/travaLogin.ts):
 *  conta travada → null (não confere a senha); senão soma 1 ANTES de conferir e, se chegou ao limite, já trava. */
export function reservar(t: Trava, agora: number): Trava | null {
  if (t.until > agora) return null
  const n = t.n + 1
  return { n, until: n >= LIMITE_ERROS ? agora + duracaoTravaMs(n) : t.until }
}

/** Devolve a reserva (senha certa mas o código 2FA ainda não veio): tira 1 e desfaz a trava SÓ se foi esta reserva que a pôs. */
export function devolver(t: Trava, reserva: Trava): Trava {
  const nossa = reserva.n >= LIMITE_ERROS ? reserva.until : -1
  return { n: Math.max(t.n - 1, 0), until: t.until === nossa ? 0 : t.until }
}
