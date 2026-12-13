import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { origemEstranha } from './lib/origem'

// ── RATE LIMIT DAS ROTAS DE AUTH (auditoria de lançamento, 23/07/2026) ────────
// O app web não tinha NENHUMA trava no login. Dois estragos ao mesmo tempo:
//   1. brute force / credential stuffing sem barreira (a lista de e-mails dos
//      100 clientes é alvo previsível);
//   2. DoS por CPU: cada tentativa força um bcrypt pesado — um flood satura o
//      core do Node no Railway e DERRUBA o app pros 100 clientes de uma vez.
// O proxy roda ANTES da rota (antes do bcrypt), então corta o flood na porta.
//
// ⚠️ No Next 16 o `proxy` roda em runtime NODEJS (não edge) e, no `next start`
// do Railway (1 processo), o estado de módulo abaixo PERSISTE entre requisições.
// A doc alerta contra depender de globals SE for deploy em CDN/edge — não é o
// nosso caso (Railway, self-hosted, instância única). Se um dia migrar pra
// edge/multi-instância, trocar este mapa por um store compartilhado (Redis/Postgres).
//
// Balde único por IP cobrindo TODAS as rotas sensíveis juntas — assim o atacante
// não escapa espalhando entre login/registro/reset. Ajustável por env, sem deploy.
const JANELA_MS = parseInt(process.env.AUTH_RL_WINDOW_MS || '60000')  // 1 min
const MAX = parseInt(process.env.AUTH_RL_MAX || '10')                 // 10 tentativas/min/IP

interface Balde { count: number; resetAt: number }
const baldes = new Map<string, Balde>()

function ipDe(req: NextRequest): string {
  // 07/10/2026 (bug de produção, MEDIDO): no Railway o XFF chega "<cliente>, <borda 46.151.x.x>" e a borda DESCARTA
  // XFF/X-Real-IP forjados pelo navegador (testado mandando valores falsos). O ÚLTIMO hop é a BORDA — compartilhada
  // por muita gente: este balde de 10/min virava um só pra vários clientes (login e cadastro do teste davam "Muitas
  // tentativas" num pico). O cliente é o 1º hop público. (O comentário antigo, de 06/08, supunha que o Envoy anexava.)
  const privado = (ip: string) => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|::1$|fc|fd|fe80)/i.test(ip)
  const hops = (req.headers.get('x-forwarded-for') || '').split(',').map(s => s.trim()).filter(Boolean)
  const real = (req.headers.get('x-real-ip') || '').trim()
  return hops.find(h => !privado(h)) || (real && !privado(real) ? real : '') || hops[0] || real || 'desconhecido'
}

// 🔒 28/10 (varredura): CSRF. O cookie é SameSite=Lax, que deixa passar formulário de OUTRO site enviado como navegação
// (ex.: <form enctype="text/plain"> fazendo POST em /api/auth/login → a vítima entra logada na conta do atacante e, se
// conectar a Amazon dela ali, os dados vão pra ele). Pedido que MUDA estado só vale vindo do próprio painel: navegador
// manda Sec-Fetch-Site/Origin; servidor-a-servidor (backend → /api/admin/record-sale, curl) não manda nenhum dos dois
// e também não carrega cookie de ninguém, então segue. A regra mora em lib/origem.ts (a rota do catálogo usa a mesma).
const ROTAS_RL = new Set([
  '/api/auth/login', '/api/auth/register', '/api/auth/forgot-password', '/api/auth/reset-password',
  '/api/user/change-password', '/api/auth/totp',
  '/api/teste/iniciar', '/api/teste/reenviar', '/api/teste/confirmar',
  '/api/conta/excluir',   // 13/12 (varredura 3): roda bcrypt com qualquer sessão — sem balde, um loop saturava a CPU
])

// 🔒 13/12 (varredura 3): /api/client-error é público e grava no banco. Balde PRÓPRIO por IP (não divide com o login:
// uma tela quebrando em laço não pode tirar as tentativas de login daquele IP). O excesso é descartado.
const ROTA_ERRO = '/api/client-error'
const MAX_ERRO = 10                                   // 10 relatórios/min/IP
const baldesErro = new Map<string, Balde>()

/** Conta 1 no balde do IP; devolve o balde se passou do teto nesta janela (senão null). */
function estourou(mapa: Map<string, Balde>, ip: string, max: number, agora: number): Balde | null {
  const b = mapa.get(ip)
  if (!b || b.resetAt < agora) mapa.set(ip, { count: 1, resetAt: agora + JANELA_MS })
  else if (++b.count > max) return b
  // Limpeza preguiçosa dos baldes expirados quando o mapa cresce (memória sob
  // controle num ataque de muitos IPs, sem timer rodando à toa).
  if (mapa.size > 5000) for (const [k, v] of mapa) if (v.resetAt < agora) mapa.delete(k)
  return null
}

export function proxy(req: NextRequest) {
  if (origemEstranha(req)) return NextResponse.json({ error: 'Origem não permitida' }, { status: 403 })
  const rota = req.nextUrl.pathname.replace(/\/+$/, '')
  if (rota === ROTA_ERRO) {
    if (estourou(baldesErro, ipDe(req), MAX_ERRO, Date.now())) return new NextResponse(null, { status: 429 })
    return NextResponse.next()
  }
  if (!ROTAS_RL.has(rota)) return NextResponse.next()
  const agora = Date.now()
  const b = estourou(baldes, ipDe(req), MAX, agora)
  if (b) {
    const retry = Math.max(1, Math.ceil((b.resetAt - agora) / 1000))
    return NextResponse.json(
      { error: 'Muitas tentativas. Aguarde um minuto e tente de novo.' },
      { status: 429, headers: { 'Retry-After': String(retry) } },
    )
  }
  return NextResponse.next()
}

// Rate limit: só as rotas de ROTAS_RL + o /api/client-error em balde próprio (13/12) (bcrypt/envio de e-mail/WhatsApp/código 2FA — teste grátis desde 05/10, 2FA desde
// 28/10). A checagem de origem (CSRF) vale pra toda a /api.
//
// ⚠️ 09/11 (bug de produção): o proxy faz o Next guardar uma cópia do corpo na memória e CORTA em 10 MB
// (experimental.proxyClientMaxBodySize). Desde 28/10, quando o matcher passou a cobrir toda a /api, todo catálogo PDF
// acima de 10 MB chegava cortado ao backend ("Não consegui abrir esse PDF") — nenhum passou de 28/10 a 09/11.
// O upload do catálogo (/api/agent/fornecedor, até 200 MB) fica FORA do proxy e faz a mesma checagem de origem na rota.
export const config = {
  matcher: ['/api/((?!agent/fornecedor).*)'],
}
