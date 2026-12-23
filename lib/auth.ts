import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { prisma } from './db'
import { randomUUID } from 'crypto'
import { PREFIXO_SESSAO_PARCEIRO, TTL_PARCEIRO_MS, idSessaoParceiro, parceiroDaSessao, prefixoDoParceiro, sessaoParceiroValida } from './sessaoParceiro'

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET ausente em produção — defina no Railway (oraculo-web).')
}
const SECRET = new TextEncoder().encode(process.env.JWT_SECRET || 'oraculo-secret-dev-only')
export const COOKIE = 'oraculo_session'

// Sessões simultâneas por usuário. Subiu pra 3 (João, 06/08/2026): com 2, se o
// dono logava DUAS vezes no PC (o web cria sessão nova a cada login), a 3ª
// empurrava a sessão do CELULAR pra fora e ele perdia a notificação push do app.
// Com 3 há folga pra PC + celular sem derrubar o telefone. Anti-compartilhamento
// continua: o 4º aparelho derruba o mais antigo. Ajustável por env.
const MAX_SESSIONS = parseInt(process.env.MAX_SESSIONS || '3')

// 23/09: sessão de conta PRIVILEGIADA (admin/support/staff) dura 8h e não desliza;
// cliente continua 30d. Senha do João vazada não vira 30 dias de controle total.
export const PRIVILEGIADO = new Set(['admin', 'support', 'staff'])
export function ttlMsDe(role?: string | null): number {
  return PRIVILEGIADO.has(String(role || '')) ? 8 * 60 * 60 * 1000 : 30 * 24 * 60 * 60 * 1000
}
export async function createToken(userId: string, role?: string | null): Promise<string> {
  const ttl = ttlMsDe(role)
  const expiresAt = new Date(Date.now() + ttl)

  const token = await new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setExpirationTime(PRIVILEGIADO.has(String(role || '')) ? '8h' : '30d')
    .sign(SECRET)

  await prisma.$transaction(async (tx) => {
    await tx.session.create({ data: { userId, token, expiresAt } })
    // 23/12: sessão de parceiro não conta nem é derrubada aqui — o limite é dos aparelhos do cliente.
    const doCliente = { userId, NOT: { id: { startsWith: PREFIXO_SESSAO_PARCEIRO } } }
    const keep = await tx.session.findMany({
      where: doCliente, orderBy: { createdAt: 'desc' }, take: MAX_SESSIONS, select: { id: true },
    })
    await tx.session.deleteMany({ where: { ...doCliente, id: { notIn: keep.map(k => k.id) } } })
  })

  return token
}

/** 23/12: sessão que o PARCEIRO abre na conta do cliente: marcada, 12 h, sem renovação e fora da conta de aparelhos. */
export async function createPartnerToken(userId: string, parceiro: string): Promise<string> {
  const agora = new Date()
  const expiresAt = new Date(agora.getTime() + TTL_PARCEIRO_MS)
  const token = await new SignJWT({ userId })
    .setProtectedHeader({ alg: 'HS256' })
    .setJti(randomUUID())
    .setExpirationTime(expiresAt)
    .sign(SECRET)
  await prisma.session.create({ data: { id: idSessaoParceiro(parceiro, randomUUID()), userId, token, expiresAt, createdAt: agora } })
  // Faxina das que já venceram (se falhar, tanto faz: vencida não entra).
  await prisma.session.deleteMany({ where: { userId, id: { startsWith: PREFIXO_SESSAO_PARCEIRO }, expiresAt: { lt: agora } } }).catch(() => {})
  return token
}

/** 23/12: derruba na hora as sessões abertas pelo parceiro nesta conta. */
export async function encerrarSessoesParceiro(userId: string, parceiro: string): Promise<number> {
  const r = await prisma.session.deleteMany({ where: { userId, id: { startsWith: prefixoDoParceiro(parceiro) } } })
  return r.count
}

/** Sessão de parceiro reconfere o consentimento a cada pedido (o cliente não paga por isto: só roda se a sessão tem a
 *  marca). Erro de banco = não entra. Devolve quem é o parceiro, null = sessão do cliente, false = barrada. */
async function conferirParceiro(session: { id: string; userId: string; createdAt: Date }): Promise<string | null | false> {
  const parceiro = parceiroDaSessao(session.id)
  if (!parceiro) return null
  try {
    const u = await prisma.user.findUnique({ where: { id: session.userId }, select: { metadata: true, role: true } })
    if (u?.role !== 'client') return false
    return sessaoParceiroValida(u.metadata as Record<string, unknown> | null, parceiro, session.createdAt) ? parceiro : false
  } catch { return false }
}

export async function verifyToken(token: string) {
  try {
    const { payload } = await jwtVerify(token, SECRET)
    return payload as { userId: string }
  } catch {
    return null
  }
}

// Folga após o vencimento. ZERO (09/09/2026, decisão do João): venceu, bloqueia
// NA HORA. A proteção contra "cortar quem está renovando" agora é outra: o
// vencido não é DESLOGADO — ele entra e vê a tela "seu acesso venceu + pagar"
// (getSessionOrExpired), e o pagamento libera na hora via webhook. Antes o grace
// de 2 dias mascarava o vencimento e o overlay de renovação nem aparecia.
const GRACE_MS = 0

type AccessUser = { active?: boolean; plan?: string; expiresAt?: Date | null; role?: string }
// Regra de acesso do Oráculo: NÃO existe plano grátis. Sem pagamento = sem acesso.
// Retorna o motivo da negação, ou null se o acesso está liberado.
export function accessDenied(user: AccessUser | null): 'notfound' | 'inactive' | 'free' | 'expired' | null {
  if (!user) return 'notfound'
  if (!user.active) return 'inactive'
  if (user.role === 'admin' || user.role === 'staff' || user.role === 'support' || user.role === 'demo') return null // equipe/demo entram independente de plano
  if (user.plan === 'free' || !user.plan) return 'free'           // sem plano pago = bloqueado
  if (user.plan === 'lifetime') return null                       // vitalício nunca expira
  // 06/10 (auditoria): plano pago NÃO vitalício sem data de vencimento = negado (antes NULL = liberado pra sempre).
  // Medido no banco: 0 contas assim — é trava de defesa, gêmea do backend (lib/acesso.ts).
  if (!user.expiresAt) return 'expired'
  if (new Date(user.expiresAt).getTime() + GRACE_MS < Date.now()) return 'expired'
  return null
}

export async function getSession() {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE)?.value
  if (!token) return null

  const payload = await verifyToken(token)
  if (!payload) return null

  // Verifica se sessão ainda está registrada no banco (anti-compartilhamento)
  const session = await prisma.session.findUnique({ where: { token } })
  if (!session || session.expiresAt < new Date()) return null
  const parceiro = await conferirParceiro(session)
  if (parceiro === false) return null

  const user = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, email: true, plan: true, active: true, expiresAt: true, role: true, phone: true },
  })
  // `parceiro`: quem abriu a sessão (null = o próprio cliente). Rotas sensíveis recusam quando vem preenchido.
  return user && !accessDenied(user) ? { ...user, parceiro } : null
}

/* Como getSession, MAS deixa o VENCIDO entrar (marcado `expired: true`) pra ver a
 * tela "seu acesso venceu + pagar" — em vez de ser jogado pro /login sem entender
 * por quê (09/09/2026). Só 'expired' entra; sem conta / inativo (reembolso) / sem
 * plano / sessão inválida continuam barrados (user: null → login).
 * ⚠️ NÃO usar isto pra servir DADOS: as APIs seguem no getSession() (o vencido
 * leva 401). Isto é só pra a CASCA do dashboard renderizar o overlay bloqueante. */
export async function getSessionOrExpired(): Promise<{ user: Awaited<ReturnType<typeof getSession>>; expired: boolean; motivo?: 'expired' | 'inactive' | 'free' }> {
  const cookieStore = await cookies()
  const token = cookieStore.get(COOKIE)?.value
  if (!token) return { user: null, expired: false }
  const payload = await verifyToken(token)
  if (!payload) return { user: null, expired: false }
  const session = await prisma.session.findUnique({ where: { token } })
  if (!session || session.expiresAt < new Date()) return { user: null, expired: false }
  const parceiro = await conferirParceiro(session)
  if (parceiro === false) return { user: null, expired: false }
  const conta = await prisma.user.findUnique({
    where: { id: payload.userId },
    select: { id: true, name: true, email: true, plan: true, active: true, expiresAt: true, role: true, phone: true },
  })
  if (!conta) return { user: null, expired: false }
  const user = { ...conta, parceiro }
  const deny = accessDenied(user)
  if (!deny) return { user, expired: false }
  // 01/10 (João: "o cara coloca e-mail e senha, entra, e está tudo travado com a tela de planos"): vencido,
  // bloqueado/reembolsado e sem plano entram SÓ pra ver a TELA DE PAGAMENTO (dashboard/Paywall). Dados seguem 401.
  if (deny === 'expired' || deny === 'inactive' || deny === 'free') return { user, expired: true, motivo: deny }
  return { user: null, expired: false }                     // notfound → login
}

// Sessão de equipe (admin/staff) — usada pelas rotas /api/admin e pela página /admin.
export async function getStaffSession() {
  const user = await getSession()
  if (!user || (user.role !== 'admin' && user.role !== 'staff')) return null
  return user
}

// Sessão só de admin — para dados sensíveis (dashboard/faturamento, licenças).
export async function getAdminSession() {
  const user = await getSession()
  if (!user || user.role !== 'admin') return null
  return user
}

// Sessão com acesso à GESTÃO DE CLIENTES (listar + reenviar senha): admin OU
// support. O papel `support` é um admin RESTRITO — enxerga só a tela de clientes
// e reenvia senha; NUNCA vê vendas/faturamento/equipe (essas usam getAdminSession).
export async function getClientsSession() {
  const user = await getSession()
  if (!user || (user.role !== 'admin' && user.role !== 'support')) return null
  return user
}

export async function invalidateToken(token: string) {
  await prisma.session.deleteMany({ where: { token } })
}
