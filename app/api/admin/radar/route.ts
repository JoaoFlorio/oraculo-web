import { NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { getSession } from '@/lib/auth'

// 23/12: Radar de produtos — só ADMIN. O backend já devolve agregado (2+ contas, sem conta, fornecedor nem custo).
const BACKEND = process.env.BACKEND_URL || 'https://oraculo-backend-production.up.railway.app'

export async function GET() {
  const user = await getSession()
  if (!user || user.role !== 'admin') return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  try {
    const r = await fetch(`${BACKEND}/api/radar?limite=500`, { cache: 'no-store', signal: AbortSignal.timeout(45_000), headers: { 'x-internal-key': process.env.INTERNAL_KEY || '' } })
    return NextResponse.json(await r.json().catch(() => ({ error: 'resposta inválida' })), { status: r.status })
  } catch { return NextResponse.json({ error: 'backend indisponível' }, { status: 502 }) }
}
