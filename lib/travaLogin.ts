import { prisma } from '@/lib/db'
import { LIMITE_ERROS, duracaoTravaMs, type Trava } from '@/lib/travaLoginRegra'

// 🔒 13/12 (varredura 3): RESERVA ATÔMICA da tentativa ANTES do bcrypt/código 2FA.
// Antes a rota lia a trava uma vez, rodava o bcrypt e só DEPOIS contava o erro: ~1.000 pedidos em paralelo (100 IPs ×
// 10/min do proxy) passavam todos pela checagem antes do 1º erro ser contado → ~1.000 senhas (ou códigos 2FA) por rajada
// em vez de 5/h. Agora um único UPDATE conta a tentativa e, ao chegar no limite, já grava a trava; o Postgres serializa
// UPDATEs na mesma linha e reavalia o WHERE, então o 6º pedido simultâneo já encontra a conta travada.
// Toda tentativa conta como erro até dar certo: sucesso zera (zerarTrava). Regra em JS (testada): lib/travaLoginRegra.ts.

/** null = conta travada (ou sumiu): NÃO confira a senha — responda o erro genérico (com o bcrypt-isca no login). */
export async function reservarTentativa(userId: string): Promise<Trava | null> {
  const agora = Date.now()
  const d = (n: number) => String(agora + duracaoTravaMs(n))
  const rows = await prisma.$queryRaw<{ n: number; until: bigint | number | null }[]>`
    UPDATE "User"
       SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('loginLock', jsonb_build_object(
             'n', COALESCE((metadata->'loginLock'->>'n')::int, 0) + 1,
             'until', CASE
                        WHEN COALESCE((metadata->'loginLock'->>'n')::int, 0) + 1 < ${LIMITE_ERROS}::int
                          THEN COALESCE((metadata->'loginLock'->>'until')::bigint, 0)
                        WHEN COALESCE((metadata->'loginLock'->>'n')::int, 0) + 1 = ${LIMITE_ERROS}::int THEN ${d(LIMITE_ERROS)}::bigint
                        WHEN COALESCE((metadata->'loginLock'->>'n')::int, 0) + 1 = ${LIMITE_ERROS + 1}::int THEN ${d(LIMITE_ERROS + 1)}::bigint
                        ELSE ${d(LIMITE_ERROS + 2)}::bigint
                      END))
     WHERE id = ${userId}
       AND COALESCE((metadata->'loginLock'->>'until')::bigint, 0) <= ${String(agora)}::bigint
    RETURNING (metadata->'loginLock'->>'n')::int AS n, (metadata->'loginLock'->>'until')::bigint AS until`
  if (!rows?.length) return null
  return { n: Number(rows[0].n || 0), until: Number(rows[0].until || 0) }
}

/** Senha certa, mas o código 2FA ainda não veio (1ª etapa do login): devolve a reserva — tira 1 e desfaz a trava só se
 *  foi ESTA reserva que a pôs (espelho de devolver() em travaLoginRegra.ts). Sem isso, o dono com 2FA gastaria 2 por login. */
export async function devolverTentativa(userId: string, reserva: Trava): Promise<void> {
  const nossa = String(reserva.n >= LIMITE_ERROS ? reserva.until : -1)
  await prisma.$executeRaw`
    UPDATE "User"
       SET metadata = metadata || jsonb_build_object('loginLock', jsonb_build_object(
             'n', GREATEST(COALESCE((metadata->'loginLock'->>'n')::int, 0) - 1, 0),
             'until', CASE WHEN COALESCE((metadata->'loginLock'->>'until')::bigint, 0) = ${nossa}::bigint THEN 0
                           ELSE COALESCE((metadata->'loginLock'->>'until')::bigint, 0) END))
     WHERE id = ${userId} AND metadata->'loginLock' IS NOT NULL`.catch(e => console.error('[trava] devolver falhou:', e))
}

/** Acertou: zera só a chave loginLock (jsonb -), sem read-modify-write que apagaria o totp gravado em paralelo. */
export async function zerarTrava(userId: string): Promise<void> {
  await prisma.$executeRaw`UPDATE "User" SET metadata = COALESCE(metadata, '{}'::jsonb) - 'loginLock' WHERE id = ${userId}`.catch(() => {})
}
