import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import bcrypt from 'bcryptjs'
import { cookies } from 'next/headers'
import { getSession, COOKIE } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { reservarTentativa, zerarTrava } from '@/lib/travaLogin'

/* POST /api/user/change-password  body: { currentPassword, newPassword } */
export async function POST(req: NextRequest) {
  try {
    const sessionUser = await getSession()
    if (!sessionUser) return NextResponse.json({ error: 'Não autenticado' }, { status: 401 })
    // 23/12: parceiro dentro da conta do cliente não troca a senha dele.
    if (sessionUser.parceiro) return NextResponse.json({ error: 'Só o dono da conta pode trocar a senha.' }, { status: 403 })
    // 28/10 (varredura): a demo é usada em apresentação ao vivo (senha conhecida) — trocar a senha dela tranca a equipe.
    if (sessionUser.role === 'demo') return NextResponse.json({ error: 'A senha da conta demo é definida pelo admin.' }, { status: 403 })

    const { currentPassword, newPassword } = await req.json()

    if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword)
      return NextResponse.json({ error: 'Preencha todos os campos' }, { status: 400 })

    if (newPassword.length < 8)
      return NextResponse.json({ error: 'A nova senha deve ter pelo menos 8 caracteres' }, { status: 400 })

    const user = await prisma.user.findUnique({ where: { id: sessionUser.id } })
    if (!user) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

    // 23/12: conta na MESMA trava do login (reserva antes do bcrypt), igual ao excluir conta — com um cookie roubado
    // dava para chutar a senha trocando de IP.
    const reserva = await reservarTentativa(user.id)
    if (!reserva)
      return NextResponse.json({ error: 'Muitas tentativas. Tente de novo mais tarde.' }, { status: 429 })
    const valid = await bcrypt.compare(currentPassword, user.password)
    if (!valid)
      return NextResponse.json({ error: 'Senha atual incorreta' }, { status: 401 })
    await zerarTrava(user.id)

    const same = await bcrypt.compare(newPassword, user.password)
    if (same)
      return NextResponse.json({ error: 'A nova senha deve ser diferente da atual' }, { status: 400 })

    const hashed = await bcrypt.hash(newPassword, 12)

    await prisma.user.update({
      where: { id: user.id },
      // 13/12 (varredura 3): trocou a senha → o link de "esqueci a senha" pedido antes (por terceiro, numa caixa
      // comprometida) morre junto. Antes só o reset-password limpava o token, e ele seguia valendo por até 1 h.
      data: { password: hashed, resetToken: null, resetTokenExpAt: null },
    })

    // Por segurança, encerra as demais sessões (outros dispositivos) — mantém a atual
    const cookieStore = await cookies()
    const currentToken = cookieStore.get(COOKIE)?.value
    await prisma.session.deleteMany({
      where: { userId: user.id, token: { not: currentToken ?? '' } },
    })

    return NextResponse.json({ ok: true })
  } catch (e: any) {
    console.error('[change-password]', e)
    return NextResponse.json({ error: 'Erro interno' }, { status: 500 })
  }
}
