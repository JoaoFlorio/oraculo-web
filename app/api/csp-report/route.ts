import { NextRequest, NextResponse } from 'next/server'
import { lerComTeto, tamanhoDeclarado } from '@/lib/corpoComTeto'
import { TetoJanela } from '@/lib/tetoJanela'
import { ipReal } from '@/lib/testeProxy'
export const dynamic = 'force-dynamic'

/* 28/10 (varredura): recebe as violações da CSP em Report-Only (next.config.ts) e registra no log, AGRUPADAS — pra
 * saber o que quebraria antes de promover a CSP a bloqueante. Público por natureza (o navegador manda sem cookie),
 * então: corpo pequeno, nada guardado além de diretiva + host bloqueado, e cada par só uma vez por hora. */
const vistos = new Map<string, number>()
// 23/12: corpo lido COM teto (antes carregava tudo e cortava depois), 30 relatórios/min por IP e 60 linhas de log/min no total.
const MAX_CORPO = 8000
const porIp = new Map<string, TetoJanela>()
const logPorMinuto = new TetoJanela(60, 60_000)
const semQuebra = (v: unknown, n: number) => String(v || '').replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ').slice(0, n)
const NADA = () => new NextResponse(null, { status: 204 })
function cabeNoIp(ip: string): boolean {
  let t = porIp.get(ip)
  if (!t) { if (porIp.size > 5000) porIp.clear(); porIp.set(ip, t = new TetoJanela(30, 60_000)) }
  return t.permite()
}
export async function POST(req: NextRequest) {
  try {
    if (!cabeNoIp(ipReal(req)) || (tamanhoDeclarado(req.headers.get('content-length')) ?? 0) > MAX_CORPO) return NADA()
    const corpo = await lerComTeto(req.body, MAX_CORPO)
    if (!corpo) return NADA()
    const j = JSON.parse(corpo.toString('utf8') || '{}')
    const r = j['csp-report'] || (Array.isArray(j) ? j[0]?.body : j?.body) || {}
    const dir = semQuebra(r['effective-directive'] || r['violated-directive'] || r.effectiveDirective, 40)
    let host = semQuebra(r['blocked-uri'] || r.blockedURL, 200)
    try { if (/^https?:/.test(host)) host = new URL(host).host } catch { /* mantém */ }
    const pagina = (() => { try { return new URL(String(r['document-uri'] || r.documentURL || '')).pathname.slice(0, 60) } catch { return '' } })()
    const chave = `${dir}|${host}`
    const agora = Date.now()
    if (dir && (vistos.get(chave) || 0) < agora - 3600_000 && logPorMinuto.permite(agora)) {
      vistos.set(chave, agora); if (vistos.size > 2000) vistos.clear()
      console.warn(`[csp] report-only: ${dir} bloquearia ${host || '(inline)'} em ${pagina}`)
    }
  } catch { /* report malformado: ignora */ }
  return NADA()
}
