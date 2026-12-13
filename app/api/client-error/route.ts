import { NextRequest, NextResponse } from 'next/server'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { lerComTeto, tamanhoDeclarado } from '@/lib/corpoComTeto'
import { TetoJanela } from '@/lib/tetoJanela'
export const dynamic = 'force-dynamic'

/* 05/11 (caso ludeluciano10): o card "Algo travou nesta tela" só fazia console.error NO NAVEGADOR do cliente — a gente
 * ficava deduzindo a causa por foto do notebook. Agora o card manda o erro pra cá e ele fica numa tabela consultável
 * (client_errors): mensagem, tipo, onde, página e navegador. Sem senha, sem dado de venda; corpo pequeno; o mesmo erro do
 * mesmo aparelho entra uma vez a cada 5 min; linhas com mais de 30 dias saem sozinhas. */
let tabelaPronta: Promise<unknown> | null = null
const garantirTabela = () => tabelaPronta ??= prisma.$executeRawUnsafe(`
  CREATE TABLE IF NOT EXISTS client_errors (
    id    BIGSERIAL PRIMARY KEY,
    em    TIMESTAMPTZ NOT NULL DEFAULT now(),
    email TEXT,
    onde  TEXT,
    nome  TEXT,
    msg   TEXT,
    stack TEXT,
    url   TEXT,
    ua    TEXT
  )`).catch(e => { tabelaPronta = null; throw e })

const vistos = new Map<string, number>()
// 🔒 13/12 (varredura 3): a rota é pública (o card de erro também aparece fora do login) e cada relatório era um INSERT —
// um script com msg aleatória furava o anti-repetição e enchia o disco do Postgres do web (onde ficam usuários e sessões).
// Agora: corpo de no máximo 8 KB (lido com teto), balde por IP no proxy.ts e teto GLOBAL de gravações — o excesso é descartado.
const MAX_CORPO = 8000
const porMinuto = new TetoJanela(30, 60_000)
const porDia = new TetoJanela(1000, 24 * 3600_000)
const corta = (v: unknown, n: number) => String(v ?? '').slice(0, n)

export async function POST(req: NextRequest) {
  try {
    if ((tamanhoDeclarado(req.headers.get('content-length')) ?? 0) > MAX_CORPO) return new NextResponse(null, { status: 204 })
    const corpo = await lerComTeto(req.body, MAX_CORPO)
    if (!corpo) return new NextResponse(null, { status: 204 })
    const j = JSON.parse(corpo.toString('utf8') || '{}')
    const user = await getSession().catch(() => null)
    const ua = corta(req.headers.get('user-agent'), 300)
    const msg = corta(j.msg, 500)
    const chave = `${user?.id || req.headers.get('x-forwarded-for')?.split(',')[0] || '?'}|${msg}`
    const agora = Date.now()
    if ((vistos.get(chave) || 0) > agora - 5 * 60_000) return new NextResponse(null, { status: 204 })
    vistos.set(chave, agora); if (vistos.size > 2000) vistos.clear()
    if (!porMinuto.permite(agora) || !porDia.permite(agora)) return new NextResponse(null, { status: 204 })

    await garantirTabela()
    await prisma.$executeRaw`INSERT INTO client_errors (email, onde, nome, msg, stack, url, ua)
      VALUES (${user?.email ?? null}, ${corta(j.onde, 40)}, ${corta(j.nome, 80)}, ${msg}, ${corta(j.stack, 2000)}, ${corta(j.url, 200)}, ${ua})`
    if (Math.random() < 0.02) await prisma.$executeRaw`DELETE FROM client_errors WHERE em < now() - interval '30 days'`.catch(() => {})
    console.warn(`[client-error] ${j.onde || '?'}: ${corta(j.nome, 40)} ${msg.slice(0, 160)}`)
  } catch { /* relatório malformado: ignora */ }
  return new NextResponse(null, { status: 204 })
}
