import { NextRequest, NextResponse } from 'next/server'
export const dynamic = 'force-dynamic'
import { getSession } from '@/lib/auth'
import { origemEstranha } from '@/lib/origem'
import { lerComTeto, tamanhoDeclarado } from '@/lib/corpoComTeto'

// Proxy do CATÁLOGO DE FORNECEDOR do NEO (minerador). 24/09: LIBERADO pra todos os
// clientes na Amazon (pedido do João). 01/10: o cruzamento no Mercado Livre também.
// Mesmo encanamento dos demais proxies: sessão → user.email (nunca da URL),
// BACKEND_URL + INTERNAL_KEY. O corpo do POST é o PDF cru (stream até o backend).
const BACKEND = process.env.BACKEND_URL || 'https://oraculo-backend-production.up.railway.app'
const KEY = process.env.INTERNAL_KEY || ''

// 🔒 13/12 (varredura 3): esta rota fica fora do teto de 10 MB do proxy, e lia o corpo INTEIRO antes de conferir os
// 200 MB — um corpo de GBs (ou vários de 200 MB em paralelo) estourava a memória e derrubava o painel de todos.
// Agora: Content-Length acima do teto é recusado antes de ler; a leitura para no teto; 1 upload por vez por conta e
// no máximo 3 ao mesmo tempo no servidor (catálogo é raro — o 4º espera alguns segundos e tenta de novo).
const TETO_PDF = 200 * 1048576
const MAX_SIMULTANEOS = 3
const subindo = new Set<string>()
const MSG_GRANDE = 'PDF acima de 200MB — comprime ou divide o catálogo'

// POST /api/agent/fornecedor  (body = PDF)  → sobe o catálogo e dispara a extração
// 09/11: esta rota fica FORA do proxy.ts (o proxy cortava o PDF em 10 MB) — a checagem de origem (CSRF) é feita aqui.
export async function POST(req: NextRequest) {
  if (origemEstranha(req)) return NextResponse.json({ error: 'Origem não permitida' }, { status: 403 })
  const user = await getSession()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  // Conta demo (credencial pública do lançamento) não gasta Gemini nem o token compartilhado.
  if (user.role === 'demo') return NextResponse.json({ error: 'a conta demo não sobe catálogo — na sua conta o NEO lê e varre o PDF do seu fornecedor' }, { status: 403 })
  // ?op=varrer → dispara a varredura completa do catálogo (sem body).
  // ?marketplace=ml cruza o MESMO catálogo no Mercado Livre (default amazon) — admin-only.
  if (req.nextUrl.searchParams.get('op') === 'varrer') {
    const mkt = req.nextUrl.searchParams.get('marketplace') === 'ml' ? 'ml' : 'amazon'
    try {
      const res = await fetch(`${BACKEND}/api/fornecedor/varrer?email=${encodeURIComponent(user.email)}&marketplace=${mkt}`, {
        method: 'POST', headers: { 'x-internal-key': KEY }, signal: AbortSignal.timeout(20_000),
      })
      return NextResponse.json(await res.json().catch(() => ({ error: 'resposta inválida' })), { status: res.status })
    } catch { return NextResponse.json({ error: 'falha ao disparar a varredura' }, { status: 502 }) }
  }
  const nome = encodeURIComponent(req.nextUrl.searchParams.get('nome') || 'catalogo.pdf')
  const declarado = tamanhoDeclarado(req.headers.get('content-length'))
  if ((declarado ?? 0) > TETO_PDF) return NextResponse.json({ error: MSG_GRANDE }, { status: 413 })
  if (subindo.has(user.id)) return NextResponse.json({ error: 'Já tem um catálogo subindo — aguarde ele terminar.' }, { status: 429 })
  if (subindo.size >= MAX_SIMULTANEOS) return NextResponse.json({ error: 'Muitos catálogos subindo agora — tente de novo em alguns segundos.' }, { status: 429 })
  subindo.add(user.id)
  try {
    const body = await lerComTeto(req.body, TETO_PDF, declarado)
    if (!body) return NextResponse.json({ error: MSG_GRANDE }, { status: 413 })
    const res = await fetch(`${BACKEND}/api/fornecedor/upload?email=${encodeURIComponent(user.email)}&nome=${nome}`, {
      method: 'POST', body,
      headers: { 'content-type': 'application/pdf', 'x-internal-key': KEY },
      signal: AbortSignal.timeout(180_000),
    })
    return NextResponse.json(await res.json().catch(() => ({ error: 'resposta inválida' })), { status: res.status })
  } catch {
    return NextResponse.json({ error: 'falha ao enviar o catálogo' }, { status: 502 })
  } finally { subindo.delete(user.id) }
}

// GET /api/agent/fornecedor            → status do catálogo mais recente (polling do card)
// GET /api/agent/fornecedor?resultados=1 → resultados completos da varredura (cards da Mineração)
export async function GET(req: NextRequest) {
  const user = await getSession()
  if (!user) return NextResponse.json({ error: 'Não autorizado' }, { status: 401 })
  const endpoint = req.nextUrl.searchParams.get('resultados') === '1' ? 'resultados' : 'status'
  const mkt = req.nextUrl.searchParams.get('marketplace') === 'ml' ? 'ml' : 'amazon'
  if (user.role === 'demo') return NextResponse.json({ status: 'nenhum' })
  // streaming: repassa ?parcial=1 (resultados da varredura ainda rodando)
  const parcial = req.nextUrl.searchParams.get('parcial') === '1' ? '&parcial=1' : ''
  try {
    const res = await fetch(`${BACKEND}/api/fornecedor/${endpoint}?email=${encodeURIComponent(user.email)}&marketplace=${mkt}${parcial}`, {
      cache: 'no-store', headers: { 'x-internal-key': KEY }, signal: AbortSignal.timeout(30_000),
    })
    return NextResponse.json(await res.json().catch(() => ({ error: 'resposta inválida' })), { status: res.status })
  } catch {
    return NextResponse.json({ error: 'falha ao consultar o catálogo' }, { status: 502 })
  }
}
