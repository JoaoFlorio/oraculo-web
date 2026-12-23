import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { getSession } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { TERMS_VERSION, historicoDeAceites, type Aceite } from '@/lib/terms'
import { ipReal } from '@/lib/testeProxy'

// Registra o aceite dos Termos de Uso + Política de Privacidade (versão + data/hora + IP).
// É a prova do aceite eletrônico do contrato de adesão — exigido no 1º acesso ao painel
// (e novamente quando a versão dos termos muda). Guardado em metadata.terms do usuário.
export async function POST(req: NextRequest) {
  const user = await getSession()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  // 23/12: o aceite é prova de contrato — parceiro não aceita no lugar do cliente.
  if (user.parceiro) return NextResponse.json({ error: 'Só o dono da conta pode aceitar os termos.' }, { status: 403 })

  // 13/12 (varredura 3): IP = 1º hop PÚBLICO do X-Forwarded-For (ipReal, igual login/proxy/teste). O comentário de 23/09
  // pegava o ÚLTIMO hop, que a medição de 07/10 mostrou ser a borda compartilhada do Railway — igual para todo mundo.
  const aceite: Aceite = {
    version: TERMS_VERSION, acceptedAt: new Date().toISOString(), ip: ipReal(req),
    ua: (req.headers.get('user-agent') || '').slice(0, 200),
  }
  const u = await prisma.user.findUnique({ where: { id: user.id }, select: { metadata: true } })
  const historico = historicoDeAceites(u?.metadata as Record<string, unknown> | null, aceite)
  // Grava só as duas chaves (jsonb ||), sem reescrever o metadata inteiro (não apaga o que outra rota gravou em paralelo).
  await prisma.$executeRaw`UPDATE "User" SET metadata = COALESCE(metadata, '{}'::jsonb) || jsonb_build_object('terms', ${JSON.stringify(aceite)}::jsonb, 'termsHistorico', ${JSON.stringify(historico)}::jsonb) WHERE id = ${user.id}`

  return NextResponse.json({ ok: true, version: TERMS_VERSION })
}
