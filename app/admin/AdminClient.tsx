'use client'
import { useEffect, useMemo, useState } from 'react'

/* ─── Tokens premium (grafite + ouro, identidade Oráculo) ─────────────────── */
import RadarProdutos from './RadarProdutos'
import CancelarNaGreenn from './CancelarNaGreenn'
import PedidosTrocaEmail from './PedidosTrocaEmail'
import { sairDaConta } from '@/lib/sairDaConta'

// 05/10/2026: visual novo — mesma linguagem do site oraculojf.com e do login (obsidiana + ouro, Archivo/Instrument Sans).
const C = {
  bg: '#05060A', card: '#0E0F0E', cardHov: '#15160F', line: 'rgba(243,238,226,0.08)',
  lineG: 'rgba(255,200,61,0.38)', gold: '#FFC83D', green: '#34D399', red: '#F87171',
  amber: '#FBBF24', violet: '#A78BFA', blue: '#6EA8E8',
  t1: '#F3EEE2', t2: '#B9B3A6', t3: '#7E796E',
}
const GOLD_GRAD = 'linear-gradient(180deg,#FFE7A3 0%,#FFC83D 50%,#EBA31A 100%)'
const FUNDO = 'radial-gradient(70vmax 55vmax at -10% -20%, rgba(255,200,61,0.13), transparent 60%), radial-gradient(55vmax 45vmax at 115% 120%, rgba(255,170,40,0.08), transparent 60%), linear-gradient(rgba(255,255,255,0.018) 1px, transparent 1px) 0 0 / 64px 64px, linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px) 0 0 / 64px 64px, #05060A'
const DISPLAY = "var(--tg-display),'Archivo',sans-serif"
const PLAN_LABEL: Record<string, string> = { free: 'Gratuito', monthly: 'Mensal', biannual: 'Semestral', annual: 'Anual', lifetime: 'Vitalício' }
const PLAN_COLOR: Record<string, string> = { free: C.t3, monthly: C.blue, biannual: C.gold, annual: C.green, lifetime: C.violet }
const PLANS = ['monthly', 'biannual', 'annual', 'lifetime']

const brl = (n: number) => 'R$ ' + (n || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const brlAbbr = (n: number) => n >= 1000
  ? 'R$ ' + (n / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k'
  : 'R$ ' + Math.round(n).toLocaleString('pt-BR')
const waLink = (phone?: string | null) => { const d = String(phone || '').replace(/\D/g, ''); if (!d) return null; return `https://wa.me/${d.startsWith('55') ? d : '55' + d}` }
const fmtDM = (d: string | Date) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })
const fmtDMY = (d: string | Date) => new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
const isoDM = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}` // 'YYYY-MM-DD' sem fuso

const num = { fontFamily: "var(--tg-mono),'JetBrains Mono',monospace", fontVariantNumeric: 'tabular-nums' as const }
const upLabel = { fontSize: 10, fontWeight: 700 as const, color: C.t3, letterSpacing: '0.1em', textTransform: 'uppercase' as const }
const card = { background: 'linear-gradient(180deg,rgba(20,20,16,0.92),rgba(10,11,14,0.92))', border: '1px solid rgba(255,200,61,0.13)', borderRadius: 18, boxShadow: '0 30px 60px -34px rgba(0,0,0,0.9), inset 0 1px 0 rgba(255,231,163,0.05)', backdropFilter: 'blur(6px)' }
const inputSt = { width: '100%', background: 'rgba(255,255,255,0.035)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 12, color: C.t1, padding: '10px 14px', fontSize: 13, outline: 'none', fontFamily: 'inherit', boxSizing: 'border-box' as const, transition: 'border-color .15s' }

const CSS = `
/* fontes: next/font no page.tsx (Archivo, Instrument Sans, JetBrains Mono) */
::selection { background: rgba(255,200,61,0.3); color: #fff; }
.orc-tab[data-on="0"]:hover { border-color: rgba(255,200,61,0.4) !important; color: #F3EEE2 !important; }
@media (max-width: 760px) { .orc-scope .orc-2col { grid-template-columns: minmax(0,1fr) !important } }
.orc-in:focus, .orc-scope input:focus, .orc-scope select:focus, .orc-scope textarea:focus { border-color: rgba(255,200,61,0.6) !important; box-shadow: 0 0 0 3px rgba(255,200,61,0.12); }
.orc-scope ::-webkit-scrollbar { height: 8px; width: 8px } .orc-scope ::-webkit-scrollbar-thumb { background: rgba(255,200,61,0.25); border-radius: 8px }
.orc-row:hover td { background: rgba(255,255,255,0.02); }
.orc-gold:hover:not(:disabled) { filter: brightness(1.07); }
.orc-gold:disabled { opacity: .55; cursor: default; }
.orc-ghost:hover { border-color: rgba(255,255,255,0.16); color: ${C.t1}; }
.orc-wa:hover { background: rgba(52,211,153,0.18) !important; }
.orc-mini:hover { filter: brightness(1.15); }
`

/* ─── Peças de UI ─────────────────────────────────────────────────────────── */
function Logo() {
  return <svg width="44" viewBox="0 0 1000 440" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 10px rgba(255,200,61,0.45))', flexShrink: 0 }}><g fill="none" stroke="#FFC83D" strokeWidth="34" strokeLinejoin="round"><path d="M70 220Q500-90 930 220Q500 530 70 220Z" /><path d="M70 220Q500-20 930 220Q500 460 70 220Z" strokeWidth="26" /><circle cx="500" cy="220" r="105" strokeWidth="26" /></g><circle cx="500" cy="220" r="40" fill="#FFE7A3" /></svg>
}

function PlanBadge({ plan }: { plan: string }) {
  const col = PLAN_COLOR[plan] || C.t3
  return <span style={{ background: `${col}1A`, color: col, border: `1px solid ${col}40`, borderRadius: 6, padding: '2px 8px', fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>{PLAN_LABEL[plan] || plan}</span>
}

function CopyBtn({ value }: { value: string }) {
  const [ok, setOk] = useState(false)
  return (
    <button
      type="button" title="Copiar" className="orc-mini"
      onClick={() => { navigator.clipboard.writeText(value); setOk(true); setTimeout(() => setOk(false), 1400) }}
      style={{ background: 'transparent', border: `1px solid ${ok ? 'rgba(52,211,153,0.4)' : C.line}`, borderRadius: 7, width: 26, height: 26, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', color: ok ? C.green : C.t3, flexShrink: 0, padding: 0 }}
    >
      {ok
        ? <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5" /></svg>
        : <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></svg>}
    </button>
  )
}

function WaBtn({ phone, text }: { phone?: string | null; text?: string }) {
  const base = waLink(phone)
  if (!base) return null
  const href = text ? `${base}?text=${encodeURIComponent(text)}` : base
  return (
    <a href={href} target="_blank" rel="noreferrer" className="orc-wa" style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 10, fontWeight: 700, color: C.green, textDecoration: 'none', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.3)', borderRadius: 6, padding: '3px 9px', whiteSpace: 'nowrap', transition: 'background .15s' }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
      WhatsApp
    </a>
  )
}

function GrowthBadge({ pct }: { pct: number | null | undefined }) {
  if (pct === null || pct === undefined) {
    return <span style={{ ...num, fontSize: 10, fontWeight: 700, color: C.t3, background: 'rgba(255,255,255,0.05)', border: `1px solid ${C.line}`, borderRadius: 6, padding: '2px 7px', whiteSpace: 'nowrap' }}>1º mês</span>
  }
  const up = pct >= 0
  const col = up ? C.green : C.red
  return (
    <span style={{ ...num, fontSize: 10, fontWeight: 700, color: col, background: `${col}14`, border: `1px solid ${col}33`, borderRadius: 6, padding: '2px 7px', whiteSpace: 'nowrap' }}>
      {up ? '▲ +' : '▼ '}{pct.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%
    </span>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return <div style={{ padding: '18px 8px', textAlign: 'center', color: C.t3, fontSize: 12, lineHeight: 1.5 }}>{children}</div>
}

/* ─── Gráfico de faturamento (SVG área + gridlines + tooltip) ─────────────── */
function RevChart({ series, days }: { series: { date: string; amount: number }[]; days: number }) {
  const [hover, setHover] = useState<number | null>(null)

  // Acima de 120 dias, agrega por semana pra não virar serrote ilegível.
  const { pts, weekly } = useMemo(() => {
    if (days <= 120 || series.length === 0) return { pts: series, weekly: false }
    const agg: { date: string; amount: number }[] = []
    for (let i = 0; i < series.length; i += 7) {
      const chunk = series.slice(i, i + 7)
      agg.push({ date: chunk[0].date, amount: chunk.reduce((a, s) => a + s.amount, 0) })
    }
    return { pts: agg, weekly: true }
  }, [series, days])

  const W = 640, H = 170, padX = 8, padT = 14, padB = 8, CHART_PX = 190

  if (!pts.length) {
    return <div style={{ height: CHART_PX + 22, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.t3, fontSize: 12 }}>Sem faturamento no período.</div>
  }

  const max = Math.max(1, ...pts.map(p => p.amount))
  const n = pts.length
  const x = (i: number) => padX + (i / Math.max(1, n - 1)) * (W - padX * 2)
  const y = (v: number) => H - padB - (v / max) * (H - padT - padB)
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${x(i).toFixed(1)} ${y(p.amount).toFixed(1)}`).join(' ')
  const area = `${line} L ${x(n - 1).toFixed(1)} ${H - padB} L ${x(0).toFixed(1)} ${H - padB} Z`
  const total = series.reduce((a, s) => a + s.amount, 0)
  const grid = [1 / 3, 2 / 3, 1] // 3 gridlines com label de valor

  const onMove = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const rx = ((e.clientX - rect.left) / rect.width) * W
    const i = Math.round(((rx - padX) / (W - padX * 2)) * (n - 1))
    setHover(Math.max(0, Math.min(n - 1, i)))
  }

  const hovPt = hover !== null ? pts[hover] : null
  const hovLeft = hover !== null ? (x(hover) / W) * 100 : 0
  const hovTop = hovPt ? (y(hovPt.amount) / H) * 100 : 0
  const axisIdx = n >= 3 ? [0, Math.floor((n - 1) / 2), n - 1] : n === 2 ? [0, 1] : [0]

  return (
    <div>
      <div style={{ position: 'relative' }}>
        <svg
          viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none"
          style={{ width: '100%', height: CHART_PX, display: 'block', cursor: 'crosshair' }}
          onMouseMove={onMove} onMouseLeave={() => setHover(null)}
        >
          <defs><linearGradient id="rg" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="rgba(240,180,41,0.28)" /><stop offset="100%" stopColor="rgba(240,180,41,0)" /></linearGradient></defs>
          {grid.map(f => (
            <line key={f} x1={0} x2={W} y1={y(max * f)} y2={y(max * f)} stroke="rgba(255,255,255,0.06)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          <path d={area} fill="url(#rg)" />
          <path d={line} fill="none" stroke={C.gold} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>

        {/* labels das gridlines (HTML pra não distorcer com o preserveAspectRatio) */}
        {grid.map(f => (
          <div key={f} style={{ ...num, position: 'absolute', left: 2, top: `${(y(max * f) / H) * 100}%`, transform: 'translateY(-115%)', fontSize: 9.5, color: C.t3, pointerEvents: 'none' }}>
            {brlAbbr(max * f)}
          </div>
        ))}

        {/* guia + marcador + tooltip */}
        {hovPt && (
          <>
            <div style={{ position: 'absolute', left: `${hovLeft}%`, top: 0, bottom: 0, width: 1, background: 'rgba(240,180,41,0.22)', pointerEvents: 'none' }} />
            <div style={{ position: 'absolute', left: `${hovLeft}%`, top: `${hovTop}%`, width: 8, height: 8, borderRadius: 99, background: C.gold, border: `2px solid ${C.card}`, transform: 'translate(-50%,-50%)', pointerEvents: 'none', boxShadow: '0 0 0 1px rgba(240,180,41,0.4)' }} />
            <div style={{ position: 'absolute', left: `${Math.min(88, Math.max(12, hovLeft))}%`, top: `${hovTop}%`, transform: 'translate(-50%,-130%)', background: C.cardHov, border: `1px solid ${C.lineG}`, borderRadius: 8, padding: '6px 10px', pointerEvents: 'none', whiteSpace: 'nowrap', zIndex: 2, boxShadow: '0 6px 18px rgba(0,0,0,0.5)' }}>
              <div style={{ ...num, fontSize: 9.5, color: C.t3, marginBottom: 2 }}>{weekly ? 'semana de ' : ''}{isoDM(hovPt.date)}</div>
              <div style={{ ...num, fontSize: 12.5, fontWeight: 700, color: C.gold }}>{brl(hovPt.amount)}</div>
            </div>
          </>
        )}
      </div>

      {/* eixo de datas: primeira / meio / última */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 6 }}>
        {axisIdx.map(i => <span key={i} style={{ ...num, fontSize: 9.5, color: C.t3 }}>{isoDM(pts[i].date)}</span>)}
      </div>

      <div style={{ ...num, marginTop: 10, fontSize: 11, color: C.t3 }}>
        Total no período: <span style={{ color: C.gold }}>{brl(total)}</span>{weekly && <span> · agregado por semana</span>}
      </div>
    </div>
  )
}

/* ─── Componente principal ────────────────────────────────────────────────── */
export default function AdminClient({ role, name, previewData }: { role: string; name: string; previewData?: any }) {
  // Funcionário (staff) só cadastra cliente; admin vê o centro de decisão completo.
  const isAdmin = role === 'admin'
  // 27/09: ?aba=assinaturas (link do push "troca de plano") abre direto a lista "Cancelar na Greenn".
  const [tab, setTab] = useState<'overview' | 'clients' | 'new' | 'team' | 'demo' | 'custo' | 'procura' | 'radar' | 'assinaturas'>(isAdmin ? 'overview' : 'new')
  useEffect(() => {
    const t = setTimeout(() => { try { if (isAdmin && new URLSearchParams(window.location.search).get('aba') === 'assinaturas') setTab('assinaturas') } catch { /* ok */ } }, 0)
    return () => clearTimeout(t)
  }, [isAdmin])
  const [totpOpen, setTotpOpen] = useState(false)   // 23/09: 2FA da própria conta
  const [data, setData] = useState<any>(previewData || null)
  const [days, setDays] = useState(90)
  const [licenses, setLicenses] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [fStatus, setFStatus] = useState<'all' | 'active' | 'overdue' | 'canceled' | 'teste'>('all')
  // Diagnóstico do push por cliente ("não recebo notificação") — ver painel abaixo.
  const [diag, setDiag] = useState<{ email: string; loading: boolean; data: any } | null>(null)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [created, setCreated] = useState<any>(null)
  const [form, setForm] = useState({ email: '', name: '', phone: '', plan: 'monthly' })
  // Equipe
  const [team, setTeam] = useState<any[]>(previewData?.team || [])
  const [teamForm, setTeamForm] = useState({ name: '', email: '', role: 'staff' })
  const [teamCreated, setTeamCreated] = useState<{ name: string; email: string; password?: string; promoted?: boolean; role?: string } | null>(null)
  const [teamLoading, setTeamLoading] = useState(false)
  const [teamMsg, setTeamMsg] = useState<string | null>(null)
  // Conta demo (apresentação)
  const [demoCfg, setDemoCfg] = useState<any>(null)
  const [demoEmail, setDemoEmail] = useState('demo@oraculojf.com.br')
  const [demoPass, setDemoPass] = useState('')
  const [demoResult, setDemoResult] = useState<{ email: string; password: string | null } | null>(null)
  const [demoLoading, setDemoLoading] = useState(false)
  const [demoMsg, setDemoMsg] = useState<{ text: string; ok: boolean } | null>(null)

  const isPreview = !!previewData

  async function load() {
    if (isPreview || !isAdmin) return   // staff não puxa dashboard/lista
    const [d, l, t] = await Promise.all([
      fetch(`/api/admin/dashboard?days=${days}`).then(r => r.ok ? r.json() : null).catch(() => null),
      fetch('/api/admin/licenses').then(r => r.ok ? r.json() : []).catch(() => []),
      fetch('/api/admin/team').then(r => r.ok ? r.json() : null).catch(() => null),
    ])
    if (d) setData(d)
    setLicenses(Array.isArray(l) ? l : Array.isArray(l?.licenses) ? l.licenses : [])
    if (t && Array.isArray(t.team)) setTeam(t.team)
  }
  useEffect(() => { load() /* eslint-disable-next-line */ }, [days])

  // Carrega a config da conta demo (uma vez, só admin)
  useEffect(() => {
    if (isPreview || !isAdmin) return
    fetch('/api/admin/demo').then(r => r.ok ? r.json() : null).then(d => {
      if (d) { setDemoCfg(d.config); if (d.email) setDemoEmail(d.email) }
    }).catch(() => {})
  /* eslint-disable-next-line */ }, [])

  function setCfg(key: string, value: any) { setDemoCfg((c: any) => ({ ...(c || {}), [key]: value })) }
  function setProd(i: number, key: string, value: any) {
    setDemoCfg((c: any) => { const products = [...(c?.products || [])]; products[i] = { ...products[i], [key]: value }; return { ...c, products } })
  }

  async function saveDemo(e: React.FormEvent) {
    e.preventDefault(); setDemoLoading(true); setDemoMsg(null)
    try {
      const r = await fetch('/api/admin/demo', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: demoEmail, password: demoPass || undefined, config: demoCfg }) })
      const d = await r.json()
      setDemoLoading(false)
      if (r.ok) { setDemoResult({ email: d.email, password: d.password }); setDemoPass(''); setDemoCfg(d.config); setDemoMsg({ text: 'Conta demo salva. Faça login com ela para apresentar.', ok: true }) }
      else setDemoMsg({ text: d.error || 'Erro ao salvar', ok: false })
    } catch { setDemoLoading(false); setDemoMsg({ text: 'Falha de conexão.', ok: false }) }
  }

  async function createClient(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setMsg(null); setCreated(null)
    const r = await fetch('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
    const d = await r.json()
    if (r.ok) {
      setCreated({ ...form, password: d.password || '(mantida)', licenseKey: d.licenseKey || null, action: d.action })
      setForm({ email: '', name: '', phone: '', plan: 'monthly' }); await load()
    } else setMsg({ text: d.error || 'Erro ao criar', ok: false })
    setLoading(false)
  }
  async function changePlan(email: string, plan: string) {
    const r = await fetch('/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, plan }) })
    if (r.ok) { setMsg({ text: `Plano de ${email} → ${PLAN_LABEL[plan]}`, ok: true }); await load() }
  }
  async function resend(email: string) {
    setMsg(null); setCreated(null)
    const r = await fetch('/api/admin/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) })
    const d = await r.json()
    if (r.ok) setCreated({ email, action: 'resent', password: d.password, licenseKey: d.licenseKey })
    else setMsg({ text: d.error || 'Erro', ok: false })
  }
  // 11/11: e-mail digitado errado na compra → troca em todo o sistema e manda o acesso (senha nova) pro certo.
  async function trocarEmail(email: string) {
    const novo = (prompt(`E-mail CERTO desta conta:\n(atual: ${email})`) || '').trim().toLowerCase()
    if (!novo) return
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(novo)) { setMsg({ text: 'Esse e-mail não parece válido.', ok: false }); return }
    if (!confirm(`Trocar o e-mail da conta:\n\n${email}\n→ ${novo}\n\nO acesso (com senha nova) vai para o e-mail novo.`)) return
    setMsg(null); setCreated(null)
    const r = await fetch('/api/admin/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, novoEmail: novo }) })
    const d = await r.json().catch(() => ({}))
    if (r.ok && d.juntou) { setMsg({ text: `Contas juntadas: a compra de ${email} foi para ${d.email || novo} (senha de sempre).`, ok: true }); await load() }
    else if (r.ok) { setCreated({ email: d.email || novo, action: 'resent', password: d.password, licenseKey: d.licenseKey }); setMsg({ text: `E-mail trocado: ${email} → ${d.email || novo}`, ok: true }); await load() }
    else setMsg({ text: d.error || 'Erro ao trocar o e-mail', ok: false })
  }
  async function addStaff(e: React.FormEvent) {
    e.preventDefault(); setTeamLoading(true); setTeamMsg(null); setTeamCreated(null)
    const r = await fetch('/api/admin/team', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(teamForm) })
    const d = await r.json()
    if (r.ok) { setTeamCreated({ name: teamForm.name, email: teamForm.email, password: d.password, promoted: d.action === 'promoted', role: d.role }); setTeamForm({ name: '', email: '', role: 'staff' }); await load() }
    else setTeamMsg(d.error || 'Erro ao criar funcionário')
    setTeamLoading(false)
  }
  async function toggleStaff(email: string, active: boolean) {
    const r = await fetch('/api/admin/team', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, active }) })
    if (r.ok) await load()
  }
  async function toggleClient(email: string, active: boolean) {
    if (!active && !confirm(`Desativar ${email}?\n\nBloqueia o painel E a extensão. Dá pra reativar depois.`)) return
    setMsg(null); setCreated(null)
    const r = await fetch('/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, active }) })
    const d = await r.json()
    if (!r.ok) { setMsg({ text: d.error || 'Erro', ok: false }); return }
    // licencaDesativada === false → a conta caiu, mas a chave da extensão não foi
    // achada/derrubada. Avisa em vez de dar "tudo certo" e deixar a extensão viva.
    setMsg({
      text: active
        ? `${email} reativado`
        : d.licencaDesativada === false
          ? `${email} desativado — mas a licença da extensão NÃO caiu, confira na aba Licenças`
          : `${email} desativado (painel + extensão)`,
      ok: active || d.licencaDesativada !== false,
    })
    await load()
  }
  async function diagPush(email: string) {
    setDiag({ email, loading: true, data: null })
    try {
      const r = await fetch(`/api/admin/push-diagnose?email=${encodeURIComponent(email)}`)
      const d = await r.json()
      setDiag({ email, loading: false, data: r.ok ? d : { erro: d?.error || 'falhou' } })
    } catch {
      setDiag({ email, loading: false, data: { erro: 'sem resposta do servidor' } })
    }
  }
  async function markSaleTest(id: string, email: string, amount: number) {
    if (!confirm(`Marcar a venda de ${email} (${brl(amount)}) como TESTE?\n\nSai do faturamento, MRR e ticket médio. A linha continua no histórico.`)) return
    setMsg(null); setCreated(null)
    const r = await fetch('/api/admin/sales', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, status: 'test' }) })
    const d = await r.json()
    if (r.ok) { setMsg({ text: `Venda de ${email} marcada como teste — fora do faturamento`, ok: true }); await load() }
    else setMsg({ text: d.error || 'Erro', ok: false })
  }
  async function logout() { await sairDaConta(); window.location.href = '/login' }

  const k = data?.kpis
  const clients: any[] = data?.clients || []
  const filtered = clients.filter(c =>
    (fStatus === 'all' || c.status === fStatus || (fStatus === 'teste' && c.status === 'teste-encerrado')) &&
    (!search || [c.name, c.email, c.phone].some(v => String(v || '').toLowerCase().includes(search.toLowerCase())))
  )
  const licByEmail = (email: string) => licenses.find(l => l.email?.toLowerCase() === email?.toLowerCase())

  const chip = (on: boolean, _col = C.gold): any => ({ padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: on ? 700 : 600, cursor: 'pointer', border: `1px solid ${on ? 'transparent' : C.line}`, background: on ? GOLD_GRAD : 'rgba(255,255,255,0.03)', color: on ? '#1a1204' : C.t2, fontFamily: 'inherit', boxShadow: on ? '0 8px 22px -10px rgba(255,200,61,0.7)' : 'none', transition: 'border-color .15s,color .15s,background .2s' })
  const fieldLabel = { ...upLabel, display: 'block', marginBottom: 6 }
  const cellB = { borderBottom: '1px solid rgba(255,255,255,0.03)' }

  // Texto pré-preenchido do WhatsApp com os dados de acesso (staff)
  const accessWaText = (cr: any) => {
    const origin = typeof window !== 'undefined' ? window.location.origin : ''
    return [
      'Seu acesso ao ORÁCULO está pronto!',
      '',
      `Painel: ${origin}/login`,
      `E-mail: ${cr.email}`,
      cr.password && cr.password !== '(mantida)' ? `Senha: ${cr.password}` : null,
      cr.licenseKey ? `Chave da extensão: ${cr.licenseKey}` : null,
    ].filter(Boolean).join('\n')
  }

  /* ── Card de credenciais geradas (compartilhado admin/staff) ── */
  const credentialsCard = created && (
    <div style={{ marginBottom: 16, padding: '16px 20px', borderRadius: 12, background: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.3)' }}>
      <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', color: C.green, marginBottom: 12 }}>
        {created.action === 'resent' ? `Nova senha gerada e e-mail reenviado para ${created.email}` : created.action === 'updated' ? 'Acesso atualizado com sucesso' : 'Acesso criado com sucesso'}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
        {[['E-mail', created.email], ['Senha', created.password], ['Chave da extensão', created.licenseKey || '—']].map(([l, v]) => (
          <div key={l} style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 10, padding: '10px 14px' }}>
            <div style={{ ...upLabel, marginBottom: 6 }}>{l}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <code style={{ ...num, fontSize: 12, color: C.gold, flex: 1, wordBreak: 'break-all' }}>{v}</code>
              {v && v !== '—' && v !== '(mantida)' && <CopyBtn value={v as string} />}
            </div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
        {!isAdmin && (
          <a
            href={`${waLink(created.phone) || 'https://wa.me/'}?text=${encodeURIComponent(accessWaText(created))}`}
            target="_blank" rel="noreferrer" className="orc-wa"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700, color: C.green, textDecoration: 'none', background: 'rgba(52,211,153,0.1)', border: '1px solid rgba(52,211,153,0.3)', borderRadius: 8, padding: '7px 14px', transition: 'background .15s' }}
          >
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" /></svg>
            Enviar por WhatsApp
          </a>
        )}
        <button onClick={() => setCreated(null)} className="orc-ghost" style={{ background: 'none', border: `1px solid ${C.line}`, borderRadius: 7, color: C.t3, fontSize: 11, padding: '4px 12px', cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s,border-color .15s' }}>Fechar</button>
      </div>
    </div>
  )

  // Painel do diagnóstico de push. O valor está em TRADUZIR o JSON num veredito
  // — quem atende o cliente precisa da causa, não do dump. O cru fica no rodapé.
  const diagBox = diag && (
    <div onClick={() => setDiag(null)}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(3,4,10,0.72)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '48px 16px', overflowY: 'auto' }}>
      <div onClick={e => e.stopPropagation()} style={{ ...card, padding: '20px 22px', maxWidth: 520, width: '100%' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 }}>
          <span style={{ fontSize: 13.5, fontWeight: 700, color: C.t1, flex: 1, wordBreak: 'break-all' as const }}>Push de {diag.email}</span>
          <button onClick={() => setDiag(null)} style={{ background: 'transparent', border: 'none', color: C.t3, fontSize: 18, cursor: 'pointer', lineHeight: 1, fontFamily: 'inherit' }} aria-label="Fechar">×</button>
        </div>
        {diag.loading && <div style={{ fontSize: 12.5, color: C.t3, padding: '12px 0' }}>Consultando…</div>}
        {!diag.loading && diag.data?.erro && <div style={{ fontSize: 12.5, color: C.red, padding: '10px 0' }}>{diag.data.erro}</div>}
        {!diag.loading && diag.data && !diag.data.erro && (() => {
          const d = diag.data
          const v = d.vigia || {}
          const linha = (ok: boolean, txt: string) => (
            <div key={txt} style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '6px 0', fontSize: 12.5, color: C.t2 }}>
              <span style={{ color: ok ? C.green : C.red, fontWeight: 700, flexShrink: 0 }}>{ok ? '✓' : '✗'}</span>
              <span>{txt}</span>
            </div>
          )
          // Veredito: a primeira coisa que está errada na ordem em que quebra.
          const veredito = !d.subscribed
            ? { cor: C.amber, txt: 'Não está inscrito. O cliente precisa ativar as notificações no painel — e no iPhone o app tem que estar instalado na tela de início (pelo Safari não recebe).' }
            : !d.amazonConectada
              ? { cor: C.amber, txt: 'Conta Amazon não conectada. Sem isso o vigia nem olha os pedidos dele.' }
              : v.lastError
                ? { cor: C.red, txt: `O vigia está com erro: ${v.lastError}` }
                : (d.pedidosNaJanela ?? 0) === 0
                  ? { cor: C.t2, txt: 'Configuração OK. Não houve pedido nas últimas 24h — não havia o que notificar.' }
                  : { cor: C.green, txt: `Configuração OK e houve ${d.pedidosNaJanela} pedido(s) em 24h. Se mesmo assim não chegou, o gargalo é no aparelho: no iPhone o app precisa estar na tela de início, e o modo Foco/silencioso esconde o alerta.` }
          return (
            <>
              <div style={{ fontSize: 12.5, color: veredito.cor, padding: '10px 12px', borderRadius: 9, background: 'rgba(255,255,255,0.03)', border: `1px solid ${C.line}`, margin: '10px 0 14px', lineHeight: 1.5 }}>
                {veredito.txt}
              </div>
              {linha(!!d.subscribed, `Inscrito no servidor${d.subscriptions ? ` · ${d.subscriptions} dispositivo(s)` : ''}`)}
              {linha(!!d.amazonConectada, 'Conta Amazon conectada')}
              {linha(!!d.active, 'Web Push configurado no servidor (VAPID)')}
              {linha(!v.lastError, v.lastError ? `Vigia com erro: ${v.lastError}` : `Vigia rodando · ${v.runs || 0} ciclos · ${v.sellers || 0} sellers · ciclo ${v.cicloMin || '?'}min`)}
              {linha((d.pedidosNaJanela ?? 0) > 0, `${d.pedidosNaJanela ?? 0} pedido(s) nas últimas ${d.janelaHoras || 24}h`)}
              {!!(d.ultimosPedidos || []).length && (
                <div style={{ marginTop: 12, borderTop: `1px solid ${C.line}`, paddingTop: 10 }}>
                  <div style={{ ...upLabel, marginBottom: 6 }}>Últimos pedidos</div>
                  {d.ultimosPedidos.map((o: any, i: number) => (
                    <div key={i} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 11.5, color: C.t3, padding: '3px 0' }}>
                      <span style={{ ...num }}>{fmtDM(o.data)}</span>
                      <span style={{ flex: 1 }}>{o.status}</span>
                      {/* total 0 = a Amazon suprime o valor no pedido Pending */}
                      <span style={{ ...num, color: o.total > 0 ? C.t2 : C.amber }}>{o.total > 0 ? brl(o.total) : 'sem valor'}</span>
                    </div>
                  ))}
                </div>
              )}
              <details style={{ marginTop: 12 }}>
                <summary style={{ ...upLabel, cursor: 'pointer' }}>Resposta crua</summary>
                <pre style={{ ...num, fontSize: 10, color: C.t3, whiteSpace: 'pre-wrap' as const, wordBreak: 'break-all' as const, marginTop: 8 }}>{JSON.stringify(d, null, 2)}</pre>
              </details>
            </>
          )
        })()}
      </div>
    </div>
  )

  const msgBox = msg && (
    <div style={{ marginBottom: 16, padding: '10px 16px', borderRadius: 10, fontSize: 13, background: msg.ok ? 'rgba(52,211,153,0.10)' : 'rgba(248,113,113,0.10)', color: msg.ok ? C.green : C.red, border: `1px solid ${msg.ok ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)'}` }}>{msg.text}</div>
  )

  const clientForm = (
    <form onSubmit={createClient} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {([['email', 'E-mail *', 'cliente@email.com', 'email'], ['name', 'Nome', 'Nome do cliente', 'text'], ['phone', 'Telefone (WhatsApp)', '(11) 99999-9999', 'tel']] as const).map(([f, l, ph, ty]) => (
        <div key={f}>
          <label style={fieldLabel}>{l}</label>
          <input required={f === 'email'} type={ty} value={(form as any)[f]} onChange={e => setForm({ ...form, [f]: e.target.value })} placeholder={ph} className="orc-in" style={inputSt} />
        </div>
      ))}
      <div>
        <label style={fieldLabel}>Plano</label>
        <select value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })} className="orc-in" style={{ ...inputSt, cursor: 'pointer' }}>
          {PLANS.filter(p => isAdmin || p !== 'lifetime').map(p => <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}
        </select>
      </div>
      <button type="submit" disabled={loading} className="orc-gold" style={{ background: GOLD_GRAD, color: '#1a1204', fontWeight: 800, fontSize: 13.5, padding: '13px', borderRadius: 999, border: 'none', cursor: 'pointer', fontFamily: 'inherit', marginTop: 4, transition: 'filter .15s' }}>{loading ? 'Criando…' : 'Criar acesso'}</button>
    </form>
  )

  /* ═══ TELA DO FUNCIONÁRIO (staff): só cadastro, sem dados do negócio ═══ */
  if (!isAdmin) {
    return (
      <div style={{ minHeight: '100vh', background: FUNDO, color: C.t1, fontFamily: "var(--tg-corpo),'Instrument Sans',system-ui,sans-serif", padding: '24px 22px', backgroundAttachment: 'fixed' }} className="orc-scope">
        <style>{CSS}</style>
        <div style={{ maxWidth: 620, margin: '0 auto' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 40 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Logo />
              <div style={{ fontFamily: DISPLAY, fontStretch: '125%', fontSize: 14, fontWeight: 600, letterSpacing: '0.3em' }}>ORÁCULO <span style={{ color: C.gold }}>EQUIPE</span></div>
            </div>
            <button onClick={logout} className="orc-ghost" style={{ background: 'transparent', border: `1px solid ${C.line}`, color: C.t2, fontSize: 12, padding: '8px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s,border-color .15s' }}>Sair</button>
          </div>

          <div style={{ marginBottom: 28 }}>
            <div style={{ fontFamily: DISPLAY, fontStretch: '110%', fontSize: 34, fontWeight: 800, letterSpacing: '-0.03em', lineHeight: 1.05, marginBottom: 6 }}>Olá, <span style={{ background: 'linear-gradient(180deg,#FFE7A3,#FFC83D 50%,#F0A81C)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{name}</span></div>
            <div style={{ fontSize: 13.5, color: C.t2 }}>Cadastre novos clientes do Oráculo</div>
          </div>

          {msgBox}
          {credentialsCard}

          <div style={{ ...card, padding: '24px 26px', maxWidth: 560 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Novo cliente</div>
            <div style={{ fontSize: 12, color: C.t3, marginBottom: 20 }}>Gera senha + chave da extensão automaticamente e envia o e-mail de acesso.</div>
            {clientForm}
          </div>
        </div>
      </div>
    )
  }

  /* ═══ PAINEL DO ADMIN ═══ */
  return (
    <div style={{ minHeight: '100vh', background: FUNDO, color: C.t1, fontFamily: "var(--tg-corpo),'Instrument Sans',system-ui,sans-serif", padding: '24px 22px', backgroundAttachment: 'fixed' }} className="orc-scope">
      <style>{CSS}</style>

      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Logo />
            <div>
              <div style={{ fontFamily: DISPLAY, fontStretch: '125%', fontSize: 15, fontWeight: 600, letterSpacing: '0.3em', color: C.t1 }}>ORÁCULO <span style={{ color: C.gold }}>ADMIN</span></div>
              <div style={{ fontSize: 11, color: C.t3 }}>{name} · <span style={{ color: C.gold, textTransform: 'uppercase', fontWeight: 700 }}>{role}</span>{isPreview && ' · PREVIEW'}</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button onClick={() => setTotpOpen(v => !v)} className="orc-ghost" title="Verificação em duas etapas da sua conta" style={{ background: totpOpen ? 'rgba(240,180,41,0.12)' : 'transparent', border: `1px solid ${C.gold}55`, color: C.gold, fontSize: 12, padding: '8px 14px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit' }}>🔐 2FA</button>
            <a href="/dashboard" className="orc-ghost" style={{ background: 'transparent', border: `1px solid ${C.gold}55`, color: C.gold, fontSize: 12, padding: '8px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none', transition: 'color .15s,border-color .15s' }}>Painel do cliente ↗</a>
            <button onClick={logout} className="orc-ghost" style={{ background: 'transparent', border: `1px solid ${C.line}`, color: C.t2, fontSize: 12, padding: '8px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s,border-color .15s' }}>Sair</button>
          </div>
        </div>

        <div style={{ margin: '6px 0 22px' }}>
          <div style={{ fontFamily: "var(--tg-mono),monospace", fontSize: 11, letterSpacing: '0.2em', textTransform: 'uppercase', color: '#FFE7A3' }}>Painel do negócio</div>
          <div style={{ fontFamily: DISPLAY, fontStretch: '110%', fontSize: 'clamp(28px,3.2vw,40px)', fontWeight: 800, letterSpacing: '-0.035em', lineHeight: 1.02, marginTop: 8 }}>Olá, <span style={{ background: 'linear-gradient(180deg,#FFE7A3,#FFC83D 50%,#F0A81C)', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent' }}>{(name || '').split(' ')[0]}</span>. Aqui está o Oráculo.</div>
        </div>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 20, flexWrap: 'wrap' }}>
          {([['overview', 'Visão geral'], ['clients', 'Clientes'], ['new', 'Novo cliente'], ['team', 'Equipe'], ['demo', 'Conta Demo'], ['custo', 'Custo IA'], ['radar', 'Radar de produtos'], ['procura', 'O que procuram'], ['assinaturas', 'Cancelar na Greenn']] as const).map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} className="orc-tab" data-on={tab === id ? '1' : '0'} style={chip(tab === id)}>{label}</button>
          ))}
        </div>

        {diagBox}
        {msgBox}
        {credentialsCard}
        {totpOpen && <TotpCard onClose={() => setTotpOpen(false)} />}

        {/* ═══ VISÃO GERAL ═══ */}
        {/* 13/12: pedidos de troca de e-mail do suporte esperando o admin — some quando não há nada */}
        {(tab === 'clients' || tab === 'overview') && isAdmin && !isPreview && <PedidosTrocaEmail C={C} />}

        {tab === 'overview' && (
          <>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginBottom: 12, flexWrap: 'wrap' }}>
              {[7, 30, 90, 365].map(d => <button key={d} onClick={() => setDays(d)} style={chip(days === d)}>{d === 365 ? '1 ano' : `${d} dias`}</button>)}
            </div>

            {/* KPIs */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12, marginBottom: 14 }}>
              {[
                { label: 'Assinantes ativos', value: k ? String(k.activeSubs) : '—', col: C.green },
                { label: 'MRR · receita recorrente/mês', value: k ? brl(k.mrr) : '—', col: C.gold, money: true },
                { label: 'Faturamento no mês', value: k ? brl(k.revenueMonth) : '—', col: C.gold, money: true, badge: k ? <GrowthBadge pct={k.growthPct} /> : null },
                { label: 'Faturamento total', value: k ? brl(k.revenueTotal) : '—', col: C.gold, money: true },
                { label: 'Ticket médio', value: k ? (k.avgTicket == null ? '—' : brl(k.avgTicket)) : '—', col: C.blue, money: true },
                { label: 'Atrasados', value: k ? String(k.overdue) : '—', col: C.amber },
                { label: 'Cancelamentos', value: k ? String(k.canceled) : '—', col: C.red },
                { label: 'Vitalícios', value: k ? String(k.lifetime) : '—', col: C.violet },
                // 06/10: teste grátis NÃO é assinante — fica fora do MRR, dos ativos e dos atrasados
                { label: 'Em teste grátis', value: k ? String(k.emTeste ?? 0) : '—', col: C.blue },
                { label: 'Testes encerrados (sem assinar)', value: k ? String(k.testesEncerrados ?? 0) : '—', col: C.t3 },
              ].map((kpi: any) => (
                <div key={kpi.label} style={{ ...card, padding: '14px 16px', position: 'relative', overflow: 'hidden' }}>
                  <div style={{ position: 'absolute', top: 0, left: 0, height: 2, width: '100%', background: `linear-gradient(90deg,${kpi.col},transparent)` }} /><div style={{ position: 'absolute', top: -40, right: -40, width: 110, height: 110, borderRadius: '50%', background: `radial-gradient(circle,${kpi.col}22,transparent 70%)`, pointerEvents: 'none' }} />
                  <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 6, marginBottom: 8, minHeight: 18 }}>
                    <div style={{ ...upLabel, letterSpacing: '0.08em' }}>{kpi.label}</div>
                    {kpi.badge}
                  </div>
                  <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontVariantNumeric: 'tabular-nums', fontSize: kpi.money ? 21 : 28, fontWeight: 800, letterSpacing: '-0.02em', color: C.t1, lineHeight: 1.1 }}>{kpi.value}</div>
                </div>
              ))}
            </div>

            {/* Gráfico + planos */}
            <div className="orc-2col" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', gap: 14, marginBottom: 14 }}>
              <div style={{ ...card, padding: '16px 18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
                  <span style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em' }}>Faturamento por dia</span>
                  <span style={{ ...num, fontSize: 11, color: C.t3 }}>{days === 365 ? '1 ano' : `${days} dias`}</span>
                </div>
                <RevChart series={data?.revenueSeries || []} days={days} />
              </div>

              <div style={{ ...card, padding: '16px 18px' }}>
                <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', marginBottom: 14 }}>Assinantes por plano</div>
                {(data?.byPlan || []).length === 0 && <Empty>Sem assinantes ativos ainda.</Empty>}
                {[...(data?.byPlan || [])].sort((a: any, b: any) => b.count - a.count).map((p: any) => {
                  const max = Math.max(1, ...(data?.byPlan || []).map((x: any) => x.count))
                  const col = PLAN_COLOR[p.plan] || C.t2
                  return (
                    <div key={p.plan} style={{ marginBottom: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8, fontSize: 12, marginBottom: 5 }}>
                        <span style={{ color: col, fontWeight: 700, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {PLAN_LABEL[p.plan] || p.plan} <span style={{ color: C.t2, fontWeight: 500 }}>· {p.count} {p.count === 1 ? 'assinante' : 'assinantes'}</span>
                        </span>
                        <span style={{ ...num, color: C.t1, flexShrink: 0 }}>{brl(p.revenue)}</span>
                      </div>
                      <div style={{ height: 7, background: 'rgba(255,255,255,0.05)', borderRadius: 99 }}>
                        <div style={{ height: '100%', width: `${(p.count / max) * 100}%`, background: col, borderRadius: 99 }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Radar de ação + vendas recentes */}
            <div className="orc-2col" style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1fr)', gap: 14 }}>
              <div style={{ ...card, padding: '16px 18px' }}>
                <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', marginBottom: 14 }}>Radar de ação</div>

                <div style={{ ...upLabel, marginBottom: 8 }}>Renovações em 7 dias</div>
                {(data?.expiringSoon || []).length === 0
                  ? <Empty>Nenhuma renovação nos próximos 7 dias.</Empty>
                  : (data?.expiringSoon || []).map((c: any) => (
                    <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '7px 0', ...cellB }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                        <span style={{ fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name || c.email}</span>
                        <PlanBadge plan={c.plan} />
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        <span style={{ ...num, fontSize: 11, color: C.t2 }}>vence {fmtDM(c.expiresAt)}</span>
                        <WaBtn phone={c.phone} />
                      </div>
                    </div>
                  ))}

                <div style={{ height: 1, background: C.line, margin: '14px 0' }} />

                <div style={{ ...upLabel, color: C.amber, marginBottom: 8 }}>Atrasados</div>
                {(data?.overdueList || []).length === 0
                  ? <Empty>Nenhum cliente em atraso. Tudo em dia.</Empty>
                  : (data?.overdueList || []).map((c: any) => {
                    const dOver = Math.max(1, Math.floor((Date.now() - new Date(c.expiresAt).getTime()) / 86400_000))
                    return (
                      <div key={c.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, padding: '7px 0', ...cellB }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                          <span style={{ fontWeight: 600, fontSize: 12.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{c.name || c.email}</span>
                          <PlanBadge plan={c.plan} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                          <span style={{ ...num, fontSize: 11, color: C.amber }}>vencido há {dOver}d</span>
                          <WaBtn phone={c.phone} />
                        </div>
                      </div>
                    )
                  })}
              </div>

              <div style={{ ...card, padding: '16px 18px' }}>
                <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', marginBottom: 14 }}>Vendas recentes</div>
                {(data?.recentSales || []).length === 0
                  ? <Empty>As vendas da Greenn aparecem aqui em tempo real.</Empty>
                  : (data?.recentSales || []).map((s: any) => {
                    const dead = s.status === 'refunded' || s.status === 'canceled' || s.status === 'test'
                    return (
                      <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 0', ...cellB }}>
                        <span style={{ ...num, fontSize: 11, color: C.t3, flexShrink: 0 }}>{fmtDM(s.paidAt)}</span>
                        <span style={{ fontWeight: 600, fontSize: 12.5, flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: dead ? C.t3 : C.t1 }}>{s.name || s.email}</span>
                        {s.status === 'test' && <span style={{ ...upLabel, fontSize: 9, color: C.t3, flexShrink: 0 }}>teste</span>}
                        <PlanBadge plan={s.plan} />
                        <span style={{ ...num, fontSize: 12.5, fontWeight: 700, flexShrink: 0, color: dead ? C.red : C.t1, textDecoration: dead ? 'line-through' : 'none' }}>{brl(s.amount)}</span>
                        {/* Só na venda ainda contada: marcar como teste é o que tira do faturamento.
                            ⚠️ O rótulo era só "teste" e o João leu como STATUS ("essas vendas
                            estão marcadas como teste?"), justo num painel de dinheiro. Verbo na
                            frente deixa claro que é ação, não etiqueta. */}
                        {!dead && (
                          <button onClick={() => markSaleTest(s.id, s.email, s.amount)} className="orc-mini" title="Esta venda não é real (teste de webhook) — tirar do faturamento"
                            style={{ background: 'transparent', border: `1px solid ${C.line}`, color: C.t3, fontSize: 9.5, padding: '2px 7px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600, flexShrink: 0, whiteSpace: 'nowrap' }}>não é real</button>
                        )}
                      </div>
                    )
                  })}
              </div>
            </div>
          </>
        )}

        {/* ═══ CLIENTES ═══ */}
        {tab === 'clients' && (
          <div style={{ ...card, padding: '16px 18px' }}>
            <div style={{ display: 'flex', gap: 10, marginBottom: 16, flexWrap: 'wrap', alignItems: 'center' }}>
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome, e-mail ou telefone…" className="orc-in" style={{ ...inputSt, flex: '1 1 240px', width: 'auto', padding: '9px 14px' }} />
              {([['all', 'Todos'], ['active', 'Ativos'], ['overdue', 'Atrasados'], ['canceled', 'Cancelados'], ['teste', 'Teste grátis']] as const).map(([id, l]) => (
                <button key={id} onClick={() => setFStatus(id)} style={chip(fStatus === id)}>{l}</button>
              ))}
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead><tr>{['Cliente', 'Contato', 'Plano', 'Status', 'Expira', 'Cliente desde', 'Ações'].map(h => <th key={h} style={{ ...upLabel, letterSpacing: '0.08em', textAlign: 'left', padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
                <tbody>
                  {filtered.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: 40, color: C.t3 }}>Nenhum cliente encontrado.</td></tr>}
                  {filtered.map(c => {
                    const stCol = c.status === 'active' ? C.green : c.status === 'overdue' ? C.amber : c.status === 'canceled' ? C.red : c.status === 'teste' ? C.blue : C.t3
                    const stLbl = c.status === 'active' ? 'Ativo' : c.status === 'overdue' ? 'Atrasado' : c.status === 'canceled' ? 'Cancelado' : c.status === 'teste' ? 'Em teste' : c.status === 'teste-encerrado' ? 'Teste encerrado' : '—'
                    const ehTeste = c.status === 'teste' || c.status === 'teste-encerrado'
                    const lic = licByEmail(c.email)
                    return (
                      <tr key={c.id} className="orc-row">
                        <td style={{ padding: '10px 12px', ...cellB }}>
                          <div style={{ fontWeight: 600, color: C.t1 }}>{c.name}</div>
                        </td>
                        <td style={{ padding: '10px 12px', ...cellB }}>
                          <div style={{ color: C.t2, fontSize: 11.5 }}>{c.email}</div>
                          {c.phone
                            ? <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3 }}>
                                <span style={{ ...num, color: C.t3, fontSize: 11 }}>{c.phone}</span>
                                <WaBtn phone={c.phone} />
                              </div>
                            : <div style={{ color: C.t3, fontSize: 11, marginTop: 3 }}>sem telefone</div>}
                        </td>
                        <td style={{ padding: '10px 12px', ...cellB }}>{ehTeste ? <span style={{ background: `${C.blue}1A`, color: C.blue, border: `1px solid ${C.blue}40`, borderRadius: 6, padding: '2px 8px', fontSize: 10.5, fontWeight: 700, whiteSpace: 'nowrap' }}>Teste grátis</span> : <PlanBadge plan={c.plan} />}</td>
                        <td style={{ padding: '10px 12px', ...cellB }}><span style={{ color: stCol, fontWeight: 700 }}>● {stLbl}</span></td>
                        <td style={{ ...num, padding: '10px 12px', ...cellB, color: C.t3, fontSize: 11 }}>{c.plan === 'lifetime' ? '∞' : c.expiresAt ? new Date(c.expiresAt).toLocaleDateString('pt-BR') : '—'}</td>
                        <td style={{ ...num, padding: '10px 12px', ...cellB, color: C.t3, fontSize: 11 }}>{c.createdAt ? fmtDMY(c.createdAt) : '—'}</td>
                        <td style={{ padding: '10px 12px', ...cellB }}>
                          <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            <button onClick={() => resend(c.email)} className="orc-mini" style={{ background: 'rgba(240,180,41,0.08)', border: '1px solid rgba(240,180,41,0.3)', color: C.gold, fontSize: 10, padding: '3px 9px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Reenviar</button>
                            <button onClick={() => trocarEmail(c.email)} className="orc-mini" title="Cliente digitou o e-mail errado na compra" style={{ background: 'rgba(94,155,224,0.08)', border: '1px solid rgba(94,155,224,0.3)', color: C.blue, fontSize: 10, padding: '3px 9px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>E-mail</button>
                            <select defaultValue="" onChange={e => { if (e.target.value) changePlan(c.email, e.target.value); (e.target as HTMLSelectElement).value = '' }} style={{ background: 'rgba(94,155,224,0.08)', border: '1px solid rgba(94,155,224,0.3)', color: C.blue, fontSize: 10, padding: '3px 8px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>
                              <option value="" disabled>Plano…</option>
                              {PLANS.map(p => <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}
                            </select>
                            <button onClick={() => diagPush(c.email)} className="orc-mini" title="Por que este cliente não recebe notificação de venda?"
                              style={{ background: 'rgba(139,120,255,0.08)', border: '1px solid rgba(139,120,255,0.3)', color: C.violet, fontSize: 10, padding: '3px 9px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Push</button>
                            {c.active === false
                              ? <button onClick={() => toggleClient(c.email, true)} className="orc-mini" style={{ background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.3)', color: C.green, fontSize: 10, padding: '3px 9px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Reativar</button>
                              : <button onClick={() => toggleClient(c.email, false)} className="orc-mini" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: C.red, fontSize: 10, padding: '3px 9px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Desativar</button>}
                            {lic && lic.active && <span style={{ ...num, fontSize: 10, color: C.t3, alignSelf: 'center' }}>{lic.deviceIds?.length || 0}/{lic.maxDevices || 1} disp.</span>}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ═══ NOVO CLIENTE ═══ */}
        {tab === 'new' && (
          <div style={{ ...card, padding: '24px 26px', maxWidth: 560 }}>
            <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Cadastrar cliente</div>
            <div style={{ fontSize: 12, color: C.t3, marginBottom: 20 }}>Gera senha + chave da extensão automaticamente e envia o e-mail de acesso.</div>
            {clientForm}
          </div>
        )}

        {/* ═══ EQUIPE ═══ */}
        {tab === 'team' && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.6fr) minmax(0,1fr)', gap: 14, alignItems: 'start' }}>
            {/* Lista de membros */}
            <div style={{ ...card, padding: '16px 18px' }}>
              <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', marginBottom: 14 }}>Membros da equipe</div>
              {team.length === 0
                ? <Empty>Nenhum membro ainda. Adicione o primeiro funcionário ao lado.</Empty>
                : (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                      <thead><tr>{['Membro', 'Papel', 'Status', 'Desde', 'Ações'].map(h => <th key={h} style={{ ...upLabel, letterSpacing: '0.08em', textAlign: 'left', padding: '8px 12px', borderBottom: `1px solid ${C.line}` }}>{h}</th>)}</tr></thead>
                      <tbody>
                        {team.map((m: any) => {
                          const admin = m.role === 'admin'
                          const roleCol = admin ? C.gold : m.role === 'support' ? C.violet : C.blue
                          const roleLbl = admin ? 'ADMIN' : m.role === 'support' ? 'SUPORTE' : 'STAFF'
                          return (
                            <tr key={m.id} className="orc-row">
                              <td style={{ padding: '10px 12px', ...cellB }}>
                                <div style={{ fontWeight: 600, color: C.t1 }}>{m.name}</div>
                                <div style={{ color: C.t3, fontSize: 11 }}>{m.email}</div>
                              </td>
                              <td style={{ padding: '10px 12px', ...cellB }}>
                                <span style={{ background: `${roleCol}1A`, color: roleCol, border: `1px solid ${roleCol}40`, borderRadius: 6, padding: '2px 8px', fontSize: 10, fontWeight: 700, letterSpacing: '0.08em' }}>{roleLbl}</span>
                              </td>
                              <td style={{ padding: '10px 12px', ...cellB }}>
                                <span style={{ color: m.active ? C.green : C.t3, fontWeight: 700, fontSize: 12 }}>● {m.active ? 'Ativo' : 'Inativo'}</span>
                              </td>
                              <td style={{ ...num, padding: '10px 12px', ...cellB, color: C.t3, fontSize: 11 }}>{m.createdAt ? fmtDMY(m.createdAt) : '—'}</td>
                              <td style={{ padding: '10px 12px', ...cellB }}>
                                {admin
                                  ? <span style={{ color: C.t3, fontSize: 11 }}>—</span>
                                  : m.active
                                    ? <button onClick={() => toggleStaff(m.email, false)} className="orc-mini" style={{ background: 'rgba(248,113,113,0.08)', border: '1px solid rgba(248,113,113,0.3)', color: C.red, fontSize: 10, padding: '3px 10px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Desativar</button>
                                    : <button onClick={() => toggleStaff(m.email, true)} className="orc-mini" style={{ background: 'rgba(52,211,153,0.08)', border: '1px solid rgba(52,211,153,0.3)', color: C.green, fontSize: 10, padding: '3px 10px', borderRadius: 6, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 600 }}>Reativar</button>}
                              </td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
            </div>

            {/* Adicionar funcionário */}
            <div style={{ ...card, padding: '24px 26px' }}>
              <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 4 }}>Adicionar à equipe</div>
              <div style={{ fontSize: 12, color: C.t3, marginBottom: 20 }}>Cria o acesso, gera a senha e envia por e-mail. <strong style={{ color: C.t2 }}>Funcionário</strong> só cadastra clientes; <strong style={{ color: C.violet }}>Suporte</strong> vê a lista de clientes e reenvia senha (sem ver vendas).</div>

              {teamMsg && <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 10, fontSize: 12.5, background: 'rgba(248,113,113,0.10)', color: C.red, border: '1px solid rgba(248,113,113,0.3)' }}>{teamMsg}</div>}

              <form onSubmit={addStaff} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label style={fieldLabel}>Nome</label>
                  <input type="text" value={teamForm.name} onChange={e => setTeamForm({ ...teamForm, name: e.target.value })} placeholder="Nome do membro" className="orc-in" style={inputSt} />
                </div>
                <div>
                  <label style={fieldLabel}>E-mail *</label>
                  <input required type="email" value={teamForm.email} onChange={e => setTeamForm({ ...teamForm, email: e.target.value })} placeholder="pessoa@email.com" className="orc-in" style={inputSt} />
                </div>
                <div>
                  <label style={fieldLabel}>Papel</label>
                  <select value={teamForm.role} onChange={e => setTeamForm({ ...teamForm, role: e.target.value })} className="orc-in" style={inputSt}>
                    <option value="staff">Funcionário — só cadastra clientes</option>
                    <option value="support">Suporte — clientes + reenviar senha</option>
                  </select>
                </div>
                <button type="submit" disabled={teamLoading} className="orc-gold" style={{ background: GOLD_GRAD, color: '#1a1204', fontWeight: 800, fontSize: 13.5, padding: '13px', borderRadius: 999, border: 'none', cursor: 'pointer', fontFamily: 'inherit', marginTop: 4, transition: 'filter .15s' }}>{teamLoading ? 'Criando…' : 'Criar acesso da equipe'}</button>
              </form>

              {teamCreated && (
                <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12, background: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.3)' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: C.green, marginBottom: 10 }}>{teamCreated.promoted ? `Conta promovida a ${teamCreated.role === 'support' ? 'Suporte' : 'Funcionário'}` : 'Acesso da equipe criado'}</div>
                  {teamCreated.promoted ? (
                    <div style={{ fontSize: 12, color: C.t2, lineHeight: 1.6 }}>
                      <strong style={{ color: C.t1 }}>{teamCreated.email}</strong> já tinha conta e foi promovida — <strong style={{ color: C.green }}>mantém o mesmo login e senha</strong> e o acesso ao produto. É só pedir pra ela entrar em <span style={{ color: C.gold }}>/admin</span> (ou usar o botão “Painel Admin” no painel dela).
                    </div>
                  ) : (
                    <>
                      {[['E-mail', teamCreated.email], ['Senha', teamCreated.password || '—']].map(([l, v]) => (
                        <div key={l} style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 10, padding: '10px 14px', marginBottom: 8 }}>
                          <div style={{ ...upLabel, marginBottom: 6 }}>{l}</div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <code style={{ ...num, fontSize: 12, color: C.gold, flex: 1, wordBreak: 'break-all' }}>{v}</code>
                            <CopyBtn value={v} />
                          </div>
                        </div>
                      ))}
                      <div style={{ fontSize: 11, color: C.t2, lineHeight: 1.55, marginTop: 4 }}>
                        Envie estes dados; a pessoa acessa <span style={{ color: C.gold }}>/login</span>. A senha é exibida apenas uma vez.
                      </div>
                    </>
                  )}
                  <button onClick={() => setTeamCreated(null)} className="orc-ghost" style={{ marginTop: 10, background: 'none', border: `1px solid ${C.line}`, borderRadius: 7, color: C.t3, fontSize: 11, padding: '4px 12px', cursor: 'pointer', fontFamily: 'inherit', transition: 'color .15s,border-color .15s' }}>Fechar</button>
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'demo' && (
          <div style={{ maxWidth: 780 }}>
            <div style={{ ...card, padding: '24px 26px' }}>
              <div style={{ fontSize: 15, fontWeight: 700, color: C.t1, marginBottom: 4 }}>Conta de demonstração</div>
              <div style={{ fontSize: 12.5, color: C.t2, lineHeight: 1.6, marginBottom: 18 }}>Uma conta com dados <b style={{ color: C.gold }}>100% fictícios</b> da Gestão para você apresentar a alunos sem expor sua loja real. Faça login com ela e todas as abas (Resumo, Vendas, Curva ABC, Ads, Estoque) mostram os números abaixo — de forma coerente. Sua conta e seus produtos reais nunca aparecem.</div>

              {demoMsg && (
                <div style={{ marginBottom: 14, padding: '10px 14px', borderRadius: 10, fontSize: 12.5, background: demoMsg.ok ? 'rgba(52,211,153,0.08)' : 'rgba(248,113,113,0.08)', border: `1px solid ${demoMsg.ok ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)'}`, color: demoMsg.ok ? C.green : C.red }}>{demoMsg.text}</div>
              )}

              {!demoCfg ? (
                <div style={{ fontSize: 12.5, color: C.t3 }}>Carregando…</div>
              ) : (
                <form onSubmit={saveDemo} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div>
                    <div style={{ ...upLabel, marginBottom: 6 }}>Nome exibido na conta</div>
                    <input value={demoCfg.name ?? ''} onChange={e => setCfg('name', e.target.value)} placeholder="João Florio" className="orc-in" style={inputSt} />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                    <div><div style={{ ...upLabel, marginBottom: 6 }}>E-mail de acesso</div><input value={demoEmail} onChange={e => setDemoEmail(e.target.value)} className="orc-in" style={inputSt} /></div>
                    <div><div style={{ ...upLabel, marginBottom: 6 }}>Senha (branco = manter/gerar)</div><input value={demoPass} onChange={e => setDemoPass(e.target.value)} placeholder="••••••" className="orc-in" style={inputSt} /></div>
                  </div>

                  <div>
                    <div style={{ ...upLabel, marginBottom: 8 }}>Números da operação demo</div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
                      {([
                        // 03/11: a demo simula a operação DIA A DIA (cada dia do calendário tem o seu faturamento) — só a MÉDIA manda
                        ['faturamentoDiaMedio', 'Escala da curva: dia médio (R$) — vazio = curva padrão (out/26 ≈ 66.300/dia)'],
                        ['marginPct', 'Margem final % (MPA)'], ['tacosPct', 'TACOS % (ads)'], ['commissionPct', 'Comissão Amazon %'], ['fbaPct', 'Tarifa FBA %'], ['roas', 'ROAS (vendas/ads)'],
                      ] as const).map(([k, l]) => (
                        <div key={k}><div style={{ fontSize: 9.5, color: C.t3, marginBottom: 5 }}>{l}</div><input type="number" step="0.01" value={demoCfg[k] ?? ''} onChange={e => setCfg(k, Number(e.target.value))} className="orc-in" style={{ ...inputSt, padding: '9px 11px' }} /></div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ ...upLabel, marginBottom: 8 }}>Produtos demo &nbsp;<span style={{ textTransform: 'none', letterSpacing: 0, fontWeight: 400, color: C.t3 }}>(nome · participação 0–1 · preço)</span></div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {(demoCfg.products || []).map((p: any, i: number) => (
                        <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr 92px 92px', gap: 8 }}>
                          <input value={p.name} onChange={e => setProd(i, 'name', e.target.value)} className="orc-in" style={inputSt} />
                          <input type="number" step="0.01" value={p.share} onChange={e => setProd(i, 'share', Number(e.target.value))} className="orc-in" style={inputSt} />
                          <input type="number" step="0.01" value={p.price} onChange={e => setProd(i, 'price', Number(e.target.value))} className="orc-in" style={inputSt} />
                        </div>
                      ))}
                    </div>
                    <div style={{ fontSize: 10.5, color: C.t3, marginTop: 8, lineHeight: 1.5 }}>A margem final ({demoCfg.marginPct}%) é a MÉDIA — o custo dos produtos é fixado por ela (comissão + FBA + ads + margem = 100%), e cada período OSCILA em torno dela (ads, ACoS e TACoS variam, como numa loja real). As participações somam ~1.</div>
                  </div>

                  <button type="submit" disabled={demoLoading} className="orc-gold" style={{ alignSelf: 'flex-start', background: GOLD_GRAD, color: '#1a1204', border: 'none', borderRadius: 999, padding: '11px 24px', fontSize: 13, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', opacity: demoLoading ? 0.6 : 1 }}>{demoLoading ? 'Salvando…' : 'Salvar conta demo'}</button>
                </form>
              )}

              {demoResult && (
                <div style={{ marginTop: 18, padding: '14px 16px', borderRadius: 12, background: 'rgba(52,211,153,0.06)', border: '1px solid rgba(52,211,153,0.3)' }}>
                  <div style={{ fontSize: 12.5, fontWeight: 700, color: C.green, marginBottom: 10 }}>Conta demo pronta</div>
                  {[['E-mail', demoResult.email], ['Senha', demoResult.password || '(mantida)']].map(([l, v]) => (
                    <div key={l} style={{ background: 'rgba(0,0,0,0.3)', borderRadius: 10, padding: '10px 14px', marginBottom: 8 }}>
                      <div style={{ ...upLabel, marginBottom: 6 }}>{l}</div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <code style={{ ...num, fontSize: 12, color: C.gold, flex: 1, wordBreak: 'break-all' }}>{v}</code>
                        <CopyBtn value={String(v)} />
                      </div>
                    </div>
                  ))}
                  <div style={{ fontSize: 11, color: C.t2, lineHeight: 1.55, marginTop: 4 }}>Faça login em <span style={{ color: C.gold }}>/login</span> com essa conta para apresentar. A senha só aparece agora.</div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ═══ CUSTO IA (22/09) — o que a Google cobra, por dia / tipo / seller ═══ */}
        {tab === 'custo' && <CustoTab />}
        {tab === 'procura' && <ProcuraTab />}
        {tab === 'radar' && isAdmin && <RadarProdutos C={C} card={card} />}
        {tab === 'assinaturas' && <CancelarNaGreenn C={C} />}
        {tab === 'overview' && isAdmin && <CancelarNaGreenn C={C} compacto />}
      </div>
    </div>
  )
}

/* ═══ CUSTO IA (22/09/2026) ═══
   Pedido do João: "todo dia R$100 a mais, deixa eu entender". A telemetria do
   backend (neo_usage_events) registra cada chamada à Google — conversa E gerações
   (imagem, A+, vídeo, briefing, catálogo, verificação visual) — com o custo em
   dólar congelado no dia. Aqui é a fatura explicada: por dia, por tipo, por seller.
   Fonte: GET /api/agent/uso (só admin). Câmbio só pra exibir.
   26/09: o câmbio vem do BACKEND = o da FATURA (PTAX do Banco Central × 1,1383, imposto embutido na
   tabela em reais do Google). Antes era 5,50 fixo e o painel mostrava ~7% a menos que a fatura. */
const TIPO_LABEL: Record<string, string> = {
  neo: 'Conversa com o NEO', suporte: 'Conversa (Suporte)', imagem: 'Imagens de anúncio', aplus: 'Conteúdo A+',
  video: 'Vídeo (Omni/Veo)', briefing: 'Briefing de vídeo', catalogo: 'Catálogo de fornecedor (PDF)', visual: 'Verificação visual (catálogo)',
  cache: 'Cache do NEO (guardar o prompt)', insight: 'Cartões de insight', memoria: 'Memória / resumo de conversa', 'catalogo-ab': 'Teste A/B de catálogo',
}
type Falha = { agente: string; status: string; n: number; usd: number; semMedicao: number }
const STATUS_LABEL: Record<string, string> = { erro: 'conversa que quebrou no meio', 'sem-imagem': 'imagem que voltou sem figura', 'sem-video': 'vídeo que voltou sem vídeo', timeout: 'tempo esgotado (custo desconhecido)' }
/* 25/10: O QUE OS ALUNOS PROCURAM — aba Fornecedores + "quem vende X?" do NEO. Buscas sem resultado = fornecedor que vale
   trazer pra lista ou produto que vale aula. Catálogos dos alunos: só agregado (categoria com 2+ contas, nunca por conta). */
function ProcuraTab() {
  const [dias, setDias] = useState(30)
  const [d, setD] = useState<any>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    setD(null); setErro('')
    fetch(`/api/admin/fornecedores?dias=${dias}`).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(setD).catch(e => setErro(`não consegui ler (${e})`))
  }, [dias])
  const chipC = (on: boolean): any => ({ padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: on ? 700 : 600, cursor: 'pointer', border: `1px solid ${on ? 'transparent' : C.line}`, background: on ? GOLD_GRAD : 'rgba(255,255,255,0.03)', color: on ? '#1a1204' : C.t2, fontFamily: 'inherit' })
  const th: any = { ...upLabel, textAlign: 'left', padding: '8px 10px', borderBottom: `1px solid ${C.line}` }
  const td: any = { padding: '8px 10px', fontSize: 13, borderBottom: `1px solid ${C.line}22`, verticalAlign: 'top' }
  const tdN: any = { ...td, ...num, textAlign: 'right', whiteSpace: 'nowrap' }
  const kpi = (label: string, valor: string, sub?: string) => (
    <div style={{ ...card, padding: '16px 18px', minWidth: 170, flex: '1 1 170px' }}>
      <div style={upLabel}>{label}</div>
      <div style={{ ...num, fontSize: 24, fontWeight: 800, marginTop: 6 }}>{valor}</div>
      {sub && <div style={{ fontSize: 11.5, color: C.t3, marginTop: 2 }}>{sub}</div>}
    </div>
  )
  const vazio = (txt: string) => <div style={{ padding: '10px 12px', fontSize: 12.5, color: C.t3 }}>{txt}</div>
  const tabela = (titulo: string, sub: string, cab: string[], linhas: any[][], seVazio: string) => (
    <div style={{ ...card, padding: '14px 6px' }}>
      <div style={{ ...upLabel, padding: '0 10px 2px' }}>{titulo}</div>
      <div style={{ fontSize: 11.5, color: C.t3, padding: '0 10px 8px' }}>{sub}</div>
      {linhas.length ? (
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead><tr>{cab.map((c, i) => <th key={c} style={i ? { ...th, textAlign: 'right' } : th}>{c}</th>)}</tr></thead>
          <tbody>{linhas.map((l, k) => <tr key={k}>{l.map((v, i) => <td key={i} style={i ? tdN : td}>{v}</td>)}</tr>)}</tbody>
        </table>
      ) : vazio(seVazio)}
    </div>
  )
  const r = d?.resumo || {}
  const ca = d?.catalogosAlunos || {}
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12.5, color: C.t2, maxWidth: 720 }}>O que os alunos procuram na aba <b>Fornecedores</b> e no NEO ("quem vende…?"). As buscas <b>sem resultado</b> mostram fornecedor que vale trazer pra lista. Equipe e conta demo não entram na conta.</div>
        <div style={{ display: 'flex', gap: 6 }}>{[7, 30, 90].map(n => <button key={n} onClick={() => setDias(n)} style={chipC(dias === n)}>{n} dias</button>)}</div>
      </div>
      {erro && <div style={{ ...card, padding: 14, color: C.red || '#F87171', marginBottom: 12 }}>{erro}</div>}
      {!d && !erro && <div style={{ color: C.t3, fontSize: 13 }}>Lendo…</div>}
      {d && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            {kpi('Buscas', Number(r.buscas || 0).toLocaleString('pt-BR'), `${r.contas_buscando || 0} aluno(s) buscando`)}
            {kpi('Sem resultado', String((d.semResultado || []).length), 'termos que não acharam fornecedor')}
            {kpi('Cliques em fornecedor', Number(r.cliques || 0).toLocaleString('pt-BR'), `${r.contas_clicando || 0} aluno(s) — WhatsApp, site, produtos`)}
            {kpi('Catálogos dos alunos', Number(ca.catalogos || 0).toLocaleString('pt-BR'), `${ca.contas || 0} contas · ${Number(ca.produtos || 0).toLocaleString('pt-BR')} produtos lidos (desde o início)`)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 12, marginBottom: 12 }}>
            {tabela('Buscas sem resultado', 'Ninguém da lista atende — candidatos a fornecedor novo', ['Termo', 'Buscas', 'Alunos', 'No NEO'],
              (d.semResultado || []).map((t: any) => [t.exemplo || t.termo, t.buscas, t.contas, t.no_neo]), 'Nenhuma busca sem resultado no período.')}
            {tabela('Mais buscados', 'Aba Fornecedores + NEO', ['Termo', 'Buscas', 'Alunos', 'Achou'],
              (d.termos || []).map((t: any) => [t.exemplo || t.termo, t.buscas, t.contas, t.max_resultados ?? '—']), 'Ainda sem buscas no período.')}
            {tabela('Fornecedores mais procurados', 'Cliques por tipo', ['Fornecedor', 'WhatsApp', 'Site', 'Produtos', 'Alunos'],
              (d.fornecedores || []).map((f: any) => [f.nome, f.whats, f.site, f.produtos, f.contas]), 'Ainda sem cliques no período.')}
            {tabela('Filtros usados', 'Categoria e estado escolhidos na aba', ['Filtro', 'Vezes', 'Alunos'],
              (d.filtros || []).map((f: any) => [`${f.tipo === 'estado' ? 'Estado' : 'Categoria'}: ${f.valor}`, f.vezes, f.contas]), 'Ainda sem filtros no período.')}
            {tabela('O que os alunos garimpam (catálogos que sobem)', 'Só agregado: categoria aparece com 2+ alunos; nenhum fornecedor ou custo individual', ['Categoria', 'Produtos', 'Alunos'],
              (ca.categorias || []).map((c: any) => [c.categoria, Number(c.produtos).toLocaleString('pt-BR'), c.contas]), 'Sem catálogos suficientes.')}
          </div>
        </>
      )}
    </>
  )
}

function CustoTab() {
  const [dias, setDias] = useState(7)
  const [d, setD] = useState<any>(null)
  const [erro, setErro] = useState('')
  useEffect(() => {
    setD(null); setErro('')
    fetch(`/api/agent/uso?dias=${dias}&limite=15`).then(r => r.ok ? r.json() : Promise.reject(r.status)).then(setD)
      .catch(e => setErro(`não consegui ler o uso (${e})`))
  }, [dias])
  const chipC = (on: boolean): any => ({ padding: '8px 16px', borderRadius: 999, fontSize: 12.5, fontWeight: on ? 700 : 600, cursor: 'pointer', border: `1px solid ${on ? 'transparent' : C.line}`, background: on ? GOLD_GRAD : 'rgba(255,255,255,0.03)', color: on ? '#1a1204' : C.t2, fontFamily: 'inherit', boxShadow: on ? '0 8px 22px -10px rgba(255,200,61,0.7)' : 'none' })
  const th: any = { ...upLabel, textAlign: 'left', padding: '8px 10px', borderBottom: `1px solid ${C.line}` }
  const td: any = { padding: '8px 10px', fontSize: 13, borderBottom: `1px solid ${C.line}22`, verticalAlign: 'top' }
  const tdN: any = { ...td, ...num, textAlign: 'right', whiteSpace: 'nowrap' }
  const kpi = (label: string, valor: string, sub?: string) => (
    <div style={{ ...card, padding: '16px 18px', minWidth: 170, flex: '1 1 170px' }}>
      <div style={upLabel}>{label}</div>
      <div style={{ ...num, fontSize: 24, fontWeight: 800, marginTop: 6 }}>{valor}</div>
      {sub && <div style={{ fontSize: 11.5, color: C.t3, marginTop: 2 }}>{sub}</div>}
    </div>
  )
  const USD_BRL = Number(d?.taxa?.brl) || 5.9
  const totalUsd = Number(d?.total?.usd || 0)
  const porDia: any[] = Array.isArray(d?.porDia) ? d.porDia : []
  const porAgente: any[] = Array.isArray(d?.porAgente) ? d.porAgente : []
  const porUsuario: any[] = Array.isArray(d?.porUsuario) ? d.porUsuario : []
  const diasComUso = porDia.length || 1
  const diasJanela = dias   // média sobre a JANELA (hoje = 1 dia; 7 dias = 7), não sobre dias com uso
  const maisCaro = porDia.reduce((m: any, x: any) => (!m || x.usd > m.usd ? x : m), null as any)
  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ fontSize: 12.5, color: C.t2 }}>O que a Google cobra pela IA do Oráculo — conversa e gerações (imagem, A+, vídeo, briefing, catálogo). Dólar congelado no dia; câmbio da fatura R$ {USD_BRL.toFixed(2)}{d?.taxa?.fonte ? ` (${d.taxa.fonte})` : ''}.</div>
        <div style={{ display: 'flex', gap: 6 }}>{[1, 7, 30].map(n => <button key={n} onClick={() => setDias(n)} style={chipC(dias === n)}>{n === 1 ? 'Hoje' : `${n} dias`}</button>)}</div>
      </div>
      {erro && <div style={{ ...card, padding: 14, color: C.red || '#F87171', marginBottom: 12 }}>{erro}</div>}
      {!d && !erro && <div style={{ color: C.t3, fontSize: 13 }}>Lendo a telemetria…</div>}
      {d && (
        <>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
            {kpi(dias === 1 ? 'Hoje até agora' : `Total nos últimos ${dias} dias`, brl(totalUsd * USD_BRL), `US$ ${totalUsd.toFixed(2)} · ${Number(d.total?.mensagens || 0).toLocaleString('pt-BR')} chamadas · dias de calendário, Brasília`)}
            {dias > 1 && kpi('Média por dia', brl(totalUsd * USD_BRL / diasJanela), `${diasJanela} dias (${diasComUso} com uso)`)}
            {dias > 1 && kpi('Dia mais caro', maisCaro ? brl(maisCaro.usd * USD_BRL) : '—', maisCaro ? `${isoDM(maisCaro.dia)} · ${maisCaro.mensagens} chamadas` : undefined)}
            {dias === 1 && kpi('Chamadas hoje', Number(d.total?.mensagens || 0).toLocaleString('pt-BR'), `${brl(totalUsd * USD_BRL / Math.max(1, Number(d.total?.mensagens || 0)))} por chamada`)}
            {kpi('Tokens de entrada em cache', `${Math.round(100 * Number(d.total?.cache || 0) / Math.max(1, Number(d.total?.input || 0)))}%`, 'quanto da entrada saiu pelo cache (barato)')}
            {kpi('Cache já economizou', brl(Number(d.economiaCacheUsd || 0) * USD_BRL), 'o Google cobra 10% do token em cache — isto NÃO aparece no campo "Economia" do AI Studio (lá é só crédito)')}
          </div>
          {Array.isArray(d.falhas) && d.falhas.length > 0 && (
            <div style={{ ...card, padding: '12px 16px', marginBottom: 12, fontSize: 12.5, color: C.t2 }}>
              <span style={{ fontWeight: 700, color: C.t1 }}>Chamadas que falharam (podem ter sido cobradas): </span>
              {(d.falhas as Falha[]).map(f => `${f.n}× ${STATUS_LABEL[f.status] || f.status} (${TIPO_LABEL[f.agente] || f.agente}${Number(f.usd) ? `, ${brl(Number(f.usd) * USD_BRL)}` : ''})`).join(' · ')}
              {(d.falhas as Falha[]).some(f => f.semMedicao > 0) && <span style={{ color: C.t3 }}> — tempo esgotado entra sem valor: o Google não devolve o consumo.</span>}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12, marginBottom: 12 }}>
            <div style={{ ...card, padding: '14px 6px' }}>
              <div style={{ ...upLabel, padding: '0 10px 8px' }}>Por tipo</div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Tipo</th><th style={{ ...th, textAlign: 'right' }}>Chamadas</th><th style={{ ...th, textAlign: 'right' }}>Custo</th><th style={{ ...th, textAlign: 'right' }}>%</th></tr></thead>
                <tbody>{porAgente.map((a: any) => (
                  <tr key={a.agente + a.provider}>
                    <td style={td}>{TIPO_LABEL[a.agente] || a.agente}<span style={{ color: C.t3, fontSize: 11 }}> · {a.provider}</span></td>
                    <td style={tdN}>{Number(a.mensagens).toLocaleString('pt-BR')}</td>
                    <td style={tdN}>{brl(Number(a.usd) * USD_BRL)}</td>
                    <td style={tdN}>{totalUsd ? Math.round(100 * Number(a.usd) / totalUsd) : 0}%</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div style={{ ...card, padding: '14px 6px' }}>
              <div style={{ ...upLabel, padding: '0 10px 8px' }}>Por modelo <span style={{ fontWeight: 500, textTransform: 'none', letterSpacing: 0 }}>· o roteador manda o trivial pro Lite e o que pede raciocínio pro 3.8</span></div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Modelo</th><th style={{ ...th, textAlign: 'right' }}>Chamadas</th><th style={{ ...th, textAlign: 'right' }}>Custo</th><th style={{ ...th, textAlign: 'right' }}>R$/chamada</th></tr></thead>
                <tbody>{(Array.isArray(d.porModelo) ? d.porModelo : []).map((m: any) => (
                  <tr key={m.model}>
                    <td style={td}>{m.model}</td>
                    <td style={tdN}>{Number(m.mensagens).toLocaleString('pt-BR')}</td>
                    <td style={tdN}>{brl(Number(m.usd) * USD_BRL)}</td>
                    <td style={tdN}>{brl(Number(m.usd) * USD_BRL / Math.max(1, Number(m.mensagens)))}</td>
                  </tr>))}</tbody>
              </table>
            </div>
            <div style={{ ...card, padding: '14px 6px' }}>
              <div style={{ ...upLabel, padding: '0 10px 8px' }}>Por dia</div>
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead><tr><th style={th}>Dia</th><th style={{ ...th, textAlign: 'right' }}>Chamadas</th><th style={{ ...th, textAlign: 'right' }}>Custo</th></tr></thead>
                <tbody>{porDia.map((x: any) => (
                  <tr key={x.dia}><td style={td}>{isoDM(x.dia)}</td><td style={tdN}>{Number(x.mensagens).toLocaleString('pt-BR')}</td><td style={tdN}>{brl(Number(x.usd) * USD_BRL)}</td></tr>))}</tbody>
              </table>
            </div>
          </div>

          <div style={{ ...card, padding: '14px 6px' }}>
            <div style={{ ...upLabel, padding: '0 10px 8px' }}>Quem mais consome (top 15)</div>
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead><tr><th style={th}>Seller</th><th style={{ ...th, textAlign: 'right' }}>Chamadas</th><th style={{ ...th, textAlign: 'right' }}>Entrada</th><th style={{ ...th, textAlign: 'right' }}>Saída</th><th style={{ ...th, textAlign: 'right' }}>Custo</th></tr></thead>
              <tbody>{porUsuario.map((u: any) => (
                <tr key={u.user_email}>
                  <td style={td}>{u.user_email}</td>
                  <td style={tdN}>{Number(u.mensagens).toLocaleString('pt-BR')}</td>
                  <td style={tdN}>{(Number(u.input) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}k</td>
                  <td style={tdN}>{(Number(u.output) / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}k</td>
                  <td style={tdN}>{brl(Number(u.usd) * USD_BRL)}</td>
                </tr>))}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}

/* ═══ 2FA (TOTP) da própria conta — 23/09/2026, "blindar o admin" ═══
   Fluxo: Gerar QR → escanear no Google Authenticator/Authy/1Password → digitar o
   1º código → ativo. A partir daí o login pede o código. Desativar exige código. */
function TotpCard({ onClose }: { onClose: () => void }) {
  const [st, setSt] = useState<{ enabled: boolean; enabledAt?: string | null } | null>(null)
  const [setup, setSetup] = useState<{ secret: string; uri: string; qr: string } | null>(null)
  const [code, setCode] = useState('')
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const load = () => fetch('/api/auth/totp', { cache: 'no-store' }).then(r => r.json()).then(setSt).catch(() => setSt({ enabled: false }))
  useEffect(() => { load() }, [])
  async function acao(a: 'setup' | 'enable' | 'disable') {
    setBusy(true); setMsg(null)
    try {
      const r = await fetch('/api/auth/totp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acao: a, code }) })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setMsg({ ok: false, text: d.error || 'Falhou' }); return }
      if (a === 'setup') { setSetup(d); setCode('') }
      if (a === 'enable') { setSetup(null); setCode(''); setMsg({ ok: true, text: 'Verificação em duas etapas ATIVADA. O próximo login vai pedir o código.' }); load() }
      if (a === 'disable') { setCode(''); setMsg({ ok: true, text: 'Verificação em duas etapas desativada.' }); load() }
    } catch { setMsg({ ok: false, text: 'Erro de conexão' }) } finally { setBusy(false) }
  }
  const inp: any = { ...num, width: 140, padding: '9px 12px', borderRadius: 9, border: `1px solid ${C.line}`, background: 'transparent', color: C.t1, fontSize: 18, letterSpacing: '0.2em', textAlign: 'center' }
  const btn = (col: string): any => ({ padding: '8px 14px', borderRadius: 9, fontSize: 12.5, fontWeight: 700, cursor: busy ? 'default' : 'pointer', border: `1px solid ${col}66`, background: 'transparent', color: col, fontFamily: 'inherit', opacity: busy ? 0.6 : 1 })
  return (
    <div style={{ ...card, padding: '18px 20px', marginBottom: 16, maxWidth: 640 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <div style={{ fontSize: 14, fontWeight: 800 }}>🔐 Verificação em duas etapas (2FA)</div>
        <button onClick={onClose} style={{ background: 'none', border: 'none', color: C.t3, fontSize: 20, cursor: 'pointer' }} title="Fechar">×</button>
      </div>
      <div style={{ fontSize: 12.5, color: C.t2, lineHeight: 1.5, marginBottom: 12 }}>
        Com o 2FA ligado, entrar na sua conta exige a senha <b>e</b> um código de 6 dígitos do app autenticador (Google Authenticator, Authy, 1Password…). Senha vazada não basta.
      </div>
      {!st ? <div style={{ fontSize: 12, color: C.t3 }}>Carregando…</div> : st.enabled ? (
        <div>
          <div style={{ fontSize: 13, color: C.green, fontWeight: 700, marginBottom: 10 }}>✓ Ativo{st.enabledAt ? ` desde ${new Date(st.enabledAt).toLocaleDateString('pt-BR')}` : ''}</div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <input style={inp} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" />
            <button onClick={() => acao('disable')} disabled={busy || code.length !== 6} style={btn(C.red)}>Desativar</button>
          </div>
        </div>
      ) : !setup ? (
        <button onClick={() => acao('setup')} disabled={busy} style={btn(C.gold)}>Gerar QR e ativar</button>
      ) : (
        <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          <img src={setup.qr} alt="QR do autenticador" width={200} height={200} style={{ borderRadius: 10, background: '#fff', padding: 6 }} />
          <div style={{ flex: 1, minWidth: 220 }}>
            <div style={{ fontSize: 12.5, color: C.t2, lineHeight: 1.5 }}>1. Abra o app autenticador e escaneie o QR (ou digite a chave abaixo).<br />2. Digite o código de 6 dígitos que ele mostrar.</div>
            <div style={{ ...num, fontSize: 11, color: C.t3, margin: '8px 0', wordBreak: 'break-all' }}>{setup.secret}</div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
              <input style={inp} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="000000" inputMode="numeric" autoFocus />
              <button onClick={() => acao('enable')} disabled={busy || code.length !== 6} style={btn(C.green)}>Confirmar e ativar</button>
            </div>
          </div>
        </div>
      )}
      {msg && <div style={{ marginTop: 10, fontSize: 12.5, color: msg.ok ? C.green : C.red }}>{msg.text}</div>}
    </div>
  )
}
