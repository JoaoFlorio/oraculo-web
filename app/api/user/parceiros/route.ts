import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { encerrarSessoesParceiro, getSessionOrExpired } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { ipReal } from '@/lib/testeProxy'
import { chavesParceiro, ehParceiro, listarParceiros, registroDecisao, PARCEIROS, type Decisao } from '@/lib/parceiros'

// 13/12 (varredura 3): o CLIENTE decide se a Sellion/Mentoria vê os números dele (antes o parceiro ligava sozinho).
// GET  → estado de cada parceiro (pendente / autorizado / não).
// POST { parceiro, acao: 'autorizar' | 'recusar' } → responde ao pedido pendente.
// POST { acao: 'revogar', parceiro? } → tira o acesso (sem parceiro = de todos). Vale também com o plano vencido (LGPD:
// revogar tem que ser fácil). Cada decisão grava data, versão do texto e IP (1º hop público) — ver lib/parceiros.ts.

export async function GET() {
  const { user } = await getSessionOrExpired()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const u = await prisma.user.findUnique({ where: { id: user.id }, select: { metadata: true } })
  return NextResponse.json({ parceiros: listarParceiros((u?.metadata ?? {}) as Record<string, unknown>) })
}

export async function POST(req: NextRequest) {
  const { user } = await getSessionOrExpired()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  // 23/12: o parceiro, de dentro da conta do cliente, não decide sobre o próprio acesso (nem sobre o de outro).
  if (user.parceiro) return NextResponse.json({ error: 'Só o dono da conta pode autorizar ou revogar parceiros.' }, { status: 403 })
  const body = await req.json().catch(() => null) as { parceiro?: unknown; acao?: unknown } | null
  const acao = String(body?.acao ?? '')
  const ip = ipReal(req)

  if (acao === 'autorizar' || acao === 'recusar') {
    if (!ehParceiro(body?.parceiro)) return NextResponse.json({ error: 'parceiro inválido' }, { status: 400 })
    const k = chavesParceiro(body.parceiro)
    const reg = JSON.stringify(registroDecisao(acao === 'autorizar' ? 'autorizado' : 'recusado', ip))
    const libera = JSON.stringify(acao === 'autorizar')
    // Só responde a um pedido PENDENTE (o cliente não liga parceiro que não pediu). Merge atômico no jsonb.
    const n = await prisma.$executeRaw`
      UPDATE "User"
      SET metadata = (COALESCE(metadata, '{}'::jsonb) - ${k.pedido}::text) || jsonb_build_object(
        ${k.flag}::text, ${libera}::jsonb,
        ${k.decisao}::text, ${reg}::jsonb,
        ${k.historico}::text, COALESCE(metadata -> ${k.historico}::text, '[]'::jsonb) || jsonb_build_array(${reg}::jsonb))
      WHERE id = ${user.id}
        AND (metadata -> ${k.pedido}::text) IS NOT NULL
        AND (metadata ->> ${k.flag}::text) IS DISTINCT FROM 'true'
    `
    if (n === 0) return NextResponse.json({ error: 'não há pedido pendente deste parceiro' }, { status: 409 })
    return NextResponse.json({ ok: true })
  }

  if (acao === 'revogar') {
    if (body?.parceiro != null && !ehParceiro(body.parceiro)) return NextResponse.json({ error: 'parceiro inválido' }, { status: 400 })
    const alvos = body?.parceiro != null ? [String(body.parceiro)] : PARCEIROS.map(p => p.id)
    const reg = JSON.stringify(registroDecisao('revogado' satisfies Decisao, ip))
    let revogados = 0
    for (const id of alvos) {
      const k = chavesParceiro(id)
      revogados += await prisma.$executeRaw`
        UPDATE "User"
        SET metadata = (COALESCE(metadata, '{}'::jsonb) - ${k.pedido}::text) || jsonb_build_object(
          ${k.flag}::text, 'false'::jsonb,
          ${k.decisao}::text, ${reg}::jsonb,
          ${k.historico}::text, COALESCE(metadata -> ${k.historico}::text, '[]'::jsonb) || jsonb_build_array(${reg}::jsonb))
        WHERE id = ${user.id}
          AND ((metadata ->> ${k.flag}::text) = 'true' OR (metadata -> ${k.pedido}::text) IS NOT NULL)
      `
      // 23/12: derruba na hora quem está dentro. Se este DELETE falhar, a sessão já não entra: o getSession reconfere
      // o consentimento que acabou de ser desligado acima.
      await encerrarSessoesParceiro(user.id, id).catch(e => console.error('[parceiros] encerrar sessões:', (e as Error)?.message))
    }
    return NextResponse.json({ ok: true, revogados })
  }

  return NextResponse.json({ error: 'ação inválida' }, { status: 400 })
}
