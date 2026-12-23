import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { createHash } from 'crypto'
import { prisma } from '@/lib/db'
import { createPartnerToken, COOKIE } from '@/lib/auth'
import { TTL_PARCEIRO_MS } from '@/lib/sessaoParceiro'

// Consome o link de acesso único gerado pelo Sellion (backend /api/partner/impersonate)
// e loga o operador COMO o cliente. O token é de uso único e curta duração; o
// consentimento (User.metadata.partner_sellion) é reconferido aqui. Desde 13/12 o consentimento é dado pelo PRÓPRIO
// cliente no painel (cartão do dashboard → /api/user/parceiros) e ele pode revogar no Meu perfil.
// Redirect com Location RELATIVO — o backend do Railway enxerga o host interno
// (localhost:8080), então montar URL absoluta a partir de req.url manda o browser
// pro lugar errado. Location relativo o navegador resolve no domínio público.
function redirect(path: string, cookie?: { value: string; maxAgeS: number }): NextResponse {
  const res = new NextResponse(null, { status: 307, headers: { Location: path } })
  if (cookie) {
    res.cookies.set(COOKIE, cookie.value, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: cookie.maxAgeS,
      path: '/',
    })
  }
  return res
}

export async function GET(req: NextRequest) {
  const t = req.nextUrl.searchParams.get('t') || ''
  const falhar = (msg: string) =>
    redirect(`/login?erro=${encodeURIComponent(msg)}`)

  if (!t) return falhar('Link inválido.')

  const hash = createHash('sha256').update(t).digest('hex')

  // 23/12: uso único de verdade — confere e queima o link no MESMO comando. Com dois cliques juntos, o Postgres
  // serializa os UPDATEs na linha e só um deles recebe o e-mail de volta (antes era SELECT e depois UPDATE).
  const rows = await prisma.$queryRaw<{ email: string }[]>`
    UPDATE partner_login SET used_at = now()
    WHERE token_hash = ${hash} AND used_at IS NULL AND expires_at > now()
    RETURNING email`
  const email = rows[0]?.email
  if (!email) return falhar('Link expirado ou já usado.')

  // Reconfere o consentimento e acha o cliente.
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, active: true, metadata: true, role: true },
  })
  const consentiu = (user?.metadata as { partner_sellion?: boolean } | null)?.partner_sellion === true
  if (!user || !user.active || !consentiu) return falhar('Cliente não autorizou o acesso.')
  // 13/12 (varredura 3): o parceiro só entra em conta de CLIENTE — admin/suporte/staff/demo ganhavam sessão de 30 dias
  // sem 2FA por este link. O backend (/api/partner/impersonate) já recusa; aqui é a 2ª trava.
  if (user.role !== 'client') return falhar('Este acesso vale só para contas de cliente.')

  // 23/12: sessão marcada como de parceiro (12 h, não renova, cai quando o cliente revoga) — ver lib/sessaoParceiro.ts.
  const token = await createPartnerToken(user.id, 'sellion')
  // direto pro painel: a raiz do app agora leva pra página de vendas (oraculojf.com)
  return redirect('/dashboard', { value: token, maxAgeS: TTL_PARCEIRO_MS / 1000 })
}
