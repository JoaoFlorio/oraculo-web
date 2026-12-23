'use client'
import { useState, useEffect, useCallback, useRef, useMemo, createContext, useContext } from 'react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer } from 'recharts'
import { useVisualNovo } from './ouro/useVisualNovo'
import { CabecalhoOuro, CartaoOuro, VazioOuro, IcOuro } from './ouro/Ouro'
import { PortalJanela, useJanela, Z_JANELA } from './Janela'
import o from './MLGestao.ouro.module.css'
import { useMapaSalvo, useValorSalvo } from '@/lib/usePreferencia'
import { AvisoErro, AvisoSalvo } from '@/lib/AvisoSalvo'
import { lerNumeroBR } from '@/lib/numeroBR'
const oc = o   // alias: dentro dos .map(o => …) dos pedidos, `o` é o pedido

// Visual novo (ouro, 05/10 — só admin em validação): as peças auxiliares (Kpi, TableH, Chip, Estoque, Repasses,
// Reputação, modal) leem o flag por contexto. Com novo=false o Provider não gera DOM e tudo renderiza como antes.
const NovoCtx = createContext(false)

// Aviso no visual novo: ícone num quadradinho com a cor do tom + texto. `tom` é uma cor CSS (var ou hex).
function AvisoOuro({ ic, tom, children, style }: { ic: string; tom: string; children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div className={o.aviso} style={{ ['--tom' as string]: tom, ...style } as React.CSSProperties}>
      <span className={o.avisoIc} aria-hidden="true"><i className={`ti ${ic}`} /></span>
      <div style={{ minWidth: 0, flex: 1 }}>{children}</div>
    </div>
  )
}

// Título de seção no visual novo (kicker mono + título Archivo + extra à direita).
function SecaoOuro({ kicker, titulo, extra }: { kicker?: string; titulo: React.ReactNode; extra?: React.ReactNode }) {
  return (
    <div className={o.secao}>
      <div>{kicker && <span className={o.secKicker}>{kicker}</span>}<h3 className={o.secTitulo}>{titulo}</h3></div>
      {extra && <div className={o.secExtra}>{extra}</div>}
    </div>
  )
}

// Pílula secundária (filtro/ação) no visual novo — ativa em ouro.
const pilulaOuro = (on: boolean): React.CSSProperties => ({
  display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit',
  fontSize: 12.5, fontWeight: on ? 700 : 600, whiteSpace: 'nowrap',
  color: on ? '#1a1204' : 'var(--ou-t2b)',
  background: on ? 'linear-gradient(180deg,var(--ou-ouro-claro),var(--ou-ouro) 50%,#EBA31A)' : 'var(--ou-sup1)',
  border: `1px solid ${on ? 'transparent' : 'var(--ou-linha2)'}`,
})

// ─────────────────────────────────────────────────────────────────────────────
// Gestão MERCADO LIVRE — PARIDADE com a Gestão Amazon (GestaoHub): o MESMO grid de
// 12 KPIs, o MESMO gráfico "Resumo de Receitas", a MESMA tabela Top produtos (com
// imagem, preço, custo, lucro, margem) e o MESMO modal de detalhamento (lupa).
//
// Os números são REAIS COBRADOS pelo ML: receita = valor do anúncio (preço ×
// unidades, NÃO o frete que o comprador paga) · tarifa = sale_fee real · envio =
// custo real do shipment. Nada recalculado. O frete do comprador aparece como
// linha separada "repasse" no cartão do pedido.
//
// ⚠️ Os campos de ADS (Valor em Ads, TACOS, MPA, Lucro pós ADS, Custo Ads) mostram
// "—" até o Mercado Ads ser integrado — igual a Amazon mostra "—" quando o Ads não
// está conectado. Nunca inventa nem zera "não sei".
// ─────────────────────────────────────────────────────────────────────────────

const T = {
  card: 'var(--card)', cardHov: 'var(--cardHov)', line: 'var(--line)', line2: 'var(--line2)', modal: 'var(--modal)',
  gold: 'var(--gold)', g: 'var(--g)', a: 'var(--a)', r: 'var(--r)', pur: 'var(--pur)', blue: 'var(--blue)',
  t1: 'var(--t1)', t2: 'var(--t2)', t3: 'var(--t3)', t4: 'var(--t4)',
}
const tint = (v: string, pct: number) => `color-mix(in srgb, ${v} ${pct}%, transparent)`
const brl = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const pc = (n: number) => (Number(n) || 0).toFixed(1).replace('.', ',') + '%'
// 14/10: o Mercado Ads mostra a meta como ROAS OBJETIVO (100 ÷ ACOS): ACOS 9% = ROAS 11,1x. Falamos a língua da tela dele.
const roasTxt = (roas?: number | null, acos?: number | null): string => {
  const r = roas != null && roas > 0 ? roas : (acos != null && acos > 0 ? 100 / acos : null)
  return r == null ? '—' : `${(Math.round(r * 10) / 10).toLocaleString('pt-BR')}x`
}

// ── Série diária (gráfico): preenche cada dia do intervalo com 0 onde não houve venda.
const fmtDM = (d: string) => { const [, m, dd] = d.split('-'); return `${dd}/${m}` }
const nextDay = (d: string) => { const dt = new Date(d + 'T12:00:00Z'); dt.setUTCDate(dt.getUTCDate() + 1); return dt.toISOString().slice(0, 10) }
function fillDaily(daily: Array<{ date: string; receita: number }> = [], fromISO?: string, toISO?: string) {
  const map: Record<string, number> = {}; for (const d of daily) map[d.date] = d.receita
  const s = (fromISO || '').slice(0, 10), e = (toISO || '').slice(0, 10)
  if (!s || !e) return daily.map(d => ({ label: fmtDM(d.date), receita: d.receita }))
  const out: { label: string; receita: number }[] = []; let cur = s, guard = 0
  while (cur <= e && guard++ < 400) { out.push({ label: fmtDM(cur), receita: map[cur] || 0 }); cur = nextDay(cur) }
  return out
}

type Produto = { itemId: string; titulo: string; foto: string | null; pedidos: number; qty: number; receita: number; tarifa: number; envio: number | null; envioParcial: boolean; liquido: number | null; imposto: number; cmv: number | null; temCusto: boolean; lucroFinal: number | null; custoAds: number | null; lucroPosAds: number | null; mpa: number | null }
type Pedido = { orderId: string; data: string; status: string; titulo: string; foto: string | null; qty: number; receita: number; freteComprador?: number; tarifa: number; envio: number | null; liquido: number | null; imposto: number; cmv: number | null; lucroFinal: number | null; itens: Array<{ itemId: string; titulo: string; foto: string | null; qty: number; unitPrice: number; tarifa: number }> }
type Dre = {
  connected: boolean
  nickname?: string | null
  vendas: number; unidades: number
  receita: number; tarifaVenda: number; envio: number; enviosPendentes: number
  devolucoes?: { pedidos: number; valor: number; envioPerdido: number }; receitaBruta?: number
  liquidoML: number
  aliquota: number; imposto: number; cmv: number; lucroFinal: number
  adsConnected: boolean; ads: number | null; tacos: number | null; lucroPosAds: number | null; mpa: number | null
  adsSangria: { total: number; itens: Array<{ itemId: string; titulo: string; foto: string | null; gasto: number }> }
  produtosSemCusto: number; unidadesSemCusto: number; receitaSemCusto: number
  vendasBrutas: number
  daily: Array<{ date: string; receita: number }>
  canceladas: { pedidos: number; valor: number }
  produtos: Produto[]
  pedidos: Pedido[]
  motivo?: string
}

// Foto do produto — imagem quando há, senão placeholder colorido estável por id.
function Thumb({ foto, id, size = 34 }: { foto: string | null; id: string; size?: number }) {
  const pal = ['#7C3AED', '#E7B85C', '#2FBE8F', '#4F86C6', '#F2685C', '#9B8CFF', '#0EA5E9', '#F59E0B']
  const c = pal[(parseInt((id || '0').replace(/\D/g, '').slice(-3) || '0')) % pal.length]
  if (foto) return <img src={foto} alt="" width={size} height={size} style={{ borderRadius: 8, objectFit: 'cover' as const, flexShrink: 0, background: '#fff', border: '1px solid rgba(0,0,0,0.06)' }} />
  return <span aria-hidden style={{ width: size, height: size, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: `${c}22` }}><i className="ti ti-photo" style={{ fontSize: size * 0.45, color: c }} /></span>
}

// Pílula de margem (verde/dourado/vermelho), igual a Amazon.
function Pill({ kind, children }: { kind: 'grn' | 'gold' | 'red'; children: React.ReactNode }) {
  const cor = kind === 'grn' ? T.g : kind === 'gold' ? T.gold : T.r
  return <span style={{ fontSize: 11, fontWeight: 600, padding: '3px 9px', borderRadius: 20, background: tint(cor, 15), color: cor, display: 'inline-block' }}>{children}</span>
}
const pillKind = (m: number): 'grn' | 'gold' | 'red' => m > 15 ? 'grn' : m > 0 ? 'gold' : 'red'   // mesmo corte da Amazon

// Mini-KPI do período (chips do Analítico da Amazon). `money` marca .ml-money (borra no "ocultar valores").
function Chip({ label, valor, cor, money }: { label: string; valor: string; cor?: string; money?: boolean }) {
  const novo = useContext(NovoCtx)
  if (novo) return (
    <div className={o.chip}>
      <span>{label}</span>
      <span className={money ? `ml-money ${o.chipValor}` : o.chipValor} style={{ color: cor || 'var(--ou-t1)' }}>{valor}</span>
    </div>
  )
  return (
    <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 2, background: T.card, border: `1px solid ${T.line}`, borderRadius: 11, padding: '9px 13px', minWidth: 118 }}>
      <span style={{ fontSize: 10, color: T.t3, fontWeight: 600, textTransform: 'uppercase' as const, letterSpacing: '0.05em' }}>{label}</span>
      <span className={money ? 'ml-money' : undefined} style={{ fontSize: 15, fontWeight: 700, color: cor || T.t1, fontVariantNumeric: 'tabular-nums' as const }}>{valor}</span>
    </div>
  )
}

// Botão de lupa (abre o modal de detalhamento do produto).
function ZoomBtn({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} title="Ver detalhamento do produto"
      style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${tint(T.gold, 45)}`, background: tint(T.gold, 14), cursor: 'pointer', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: T.gold, flexShrink: 0 }}>
      <i className="ti ti-eye" style={{ fontSize: 16 }} aria-hidden="true" />
    </button>
  )
}

// Tabela com cabeçalho declarativo (mesmo componente estético da Amazon).
function TableH({ head, minWidth, children }: { head: { label: string; right?: boolean; w?: string }[]; minWidth?: number; children: React.ReactNode }) {
  const novo = useContext(NovoCtx)
  // Visual novo: cabeçalho mono maiúsculo, linhas com respiro e hover dourado (as células são as MESMAS — o CSS
  // do módulo só ajusta padding/borda/hover por cima do estilo inline delas).
  if (novo) return (
    <div className={o.tabelaCaixa}>
      <div style={{ overflowX: 'auto' as const }}>
        <table className={o.tabela} style={{ width: '100%', borderCollapse: 'collapse' as const, tableLayout: 'fixed' as const, minWidth }}>
          <thead><tr>
            {head.map((h, i) => <th key={i} style={{ width: h.w, textAlign: h.right ? 'right' : 'left' }}>{h.label}</th>)}
          </tr></thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  )
  return (
    <div style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, overflow: 'hidden', boxShadow: 'var(--elev1)' }}>
      <div style={{ overflowX: 'auto' as const }}>
        <table style={{ width: '100%', borderCollapse: 'collapse' as const, tableLayout: 'fixed' as const, minWidth }}>
          <thead><tr style={{ background: tint(T.t4, 6) }}>
            {head.map((h, i) => <th key={i} style={{ width: h.w, textAlign: h.right ? 'right' : 'left', padding: '10px 8px', fontSize: 10.5, fontWeight: 600, color: T.t3, textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>{h.label}</th>)}
          </tr></thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  )
}
const cellNum: React.CSSProperties = { padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right', fontWeight: 500, fontSize: 13, color: T.t1, fontVariantNumeric: 'tabular-nums' as const }

// KPI no formato da Amazon: borda de acento 1.5px, valor grande, ⓘ que abre popover.
function Kpi({ label, valor, cor, ajuda, legenda }: { label: string; valor: string; cor: string; ajuda: string; legenda?: React.ReactNode }) {
  const novo = useContext(NovoCtx)
  const [aberto, setAberto] = useState(false)
  useEffect(() => {
    if (!aberto) return
    const fechar = () => setAberto(false)
    document.addEventListener('click', fechar)
    return () => document.removeEventListener('click', fechar)
  }, [aberto])
  // Visual novo: faixa de acento no topo, rótulo mono, número grande Archivo tabular, legenda embaixo.
  // `legenda` só aparece no visual novo (o antigo ignora a prop).
  if (novo) return (
    <div className={o.kpi}>
      <i aria-hidden className={o.kpiFaixa} style={{ background: cor, boxShadow: `0 0 14px ${cor}` }} />
      <div className={o.kpiTopo}>
        <span className={o.kpiRotulo}>{label}</span>
        <button aria-label={`O que é ${label}`} className={o.kpiInfo} data-on={aberto ? '1' : undefined} onClick={e => { e.stopPropagation(); setAberto(v => !v) }}>
          <i className="ti ti-info-circle" style={{ fontSize: 15 }} aria-hidden="true" />
        </button>
      </div>
      {aberto && <div className={o.kpiPop} onClick={e => e.stopPropagation()}>{ajuda}</div>}
      <div className={`ml-money ${o.kpiValor}`} data-vazio={valor === '—' ? '1' : undefined}>{valor}</div>
      {legenda && <div className={o.kpiLegenda}>{legenda}</div>}
    </div>
  )
  return (
    <div style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '18px 14px 18px', textAlign: 'center' as const, position: 'relative' as const, minHeight: 96, display: 'flex', flexDirection: 'column' as const, justifyContent: 'center', boxShadow: 'var(--elev1)' }}>
      {/* Faixa de acento no topo — IGUAL à Amazon (GestaoHub). Antes a cor ia na
          borda inteira: o violeta/azul sumiam no escuro e o verde brilhava, dando
          cara de layout quebrado. Só a cor da faixa muda por métrica; o grid fica uniforme. */}
      <div aria-hidden style={{ position: 'absolute' as const, top: 0, left: 0, right: 0, height: 3, background: cor, borderTopLeftRadius: 13, borderTopRightRadius: 13 }} />
      <button aria-label={`O que é ${label}`} onClick={e => { e.stopPropagation(); setAberto(v => !v) }}
        style={{ position: 'absolute' as const, top: 5, right: 6, background: 'transparent', border: 'none', cursor: 'pointer', padding: 4, lineHeight: 1 }}>
        <i className="ti ti-info-circle" style={{ fontSize: 14, color: aberto ? T.gold : T.t3, opacity: aberto ? 1 : 0.7 }} aria-hidden="true" />
      </button>
      {aberto && (
        <div onClick={e => e.stopPropagation()}
          style={{ position: 'absolute' as const, top: 30, right: 6, left: 6, zIndex: 30, background: T.modal, border: `1px solid ${T.line2}`, borderRadius: 10, padding: '10px 12px', fontSize: 11, color: T.t2, lineHeight: 1.55, textAlign: 'left' as const, boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}>
          {ajuda}
        </div>
      )}
      <div style={{ fontSize: 12.5, color: T.t2, fontWeight: 500, marginBottom: 9, lineHeight: 1.25 }}>{label}</div>
      <div className="ml-money" style={{ fontWeight: 700, fontSize: 25, letterSpacing: '-0.01em', color: T.t1, fontVariantNumeric: 'tabular-nums' as const }}>{valor}</div>
    </div>
  )
}

// ── CURVA ABC + CSV (01/10 — paridade com a Amazon) ────────────────────────────
// Mesma régua da Curva ABC da Amazon (GestaoHub.classificarABC): ordena pelo eixo, A até 80% acumulado, B até 95%,
// resto C. Eixo "lucro" só quando há custo cadastrado (lucro desconhecido não entra — não vira zero).
// Diagnóstico cruza a classe com a margem vs a média, igual a Amazon: chefe / armadilha / oportunidade / peso morto.
export function classeAbcMl(produtos: Produto[], eixo: 'receita' | 'lucro'): Map<string, 'A' | 'B' | 'C'> {
  const valor = (p: Produto) => eixo === 'lucro' ? (p.temCusto && p.lucroFinal != null ? p.lucroFinal : null) : p.receita
  const ord = produtos.filter(p => valor(p) != null).sort((a, b) => (valor(b) as number) - (valor(a) as number))
  const tot = ord.reduce((s, p) => s + Math.max(0, valor(p) as number), 0)
  const out = new Map<string, 'A' | 'B' | 'C'>()
  if (tot <= 0) return out   // revisão 02/10: tudo ≤ 0 (só prejuízo) virava "A" — sem soma positiva não existe curva
  let cum = 0, aDone = false, bDone = false
  for (const p of ord) {
    cum += Math.max(0, valor(p) as number)
    const acum = tot > 0 ? cum / tot * 100 : 0
    let cls: 'A' | 'B' | 'C'
    if (!aDone) { cls = 'A'; if (acum >= 80) aDone = true } else if (!bDone) { cls = 'B'; if (acum >= 95) bDone = true } else cls = 'C'
    out.set(p.itemId, cls)
  }
  return out
}
function diagAbc(cls: 'A' | 'B' | 'C', margem: number | null, media: number | null): { rotulo: string; cor: string } | null {
  if (margem == null || media == null) return null
  if (cls === 'A') return margem >= media ? { rotulo: 'Carro-chefe', cor: T.g } : { rotulo: 'Armadilha', cor: T.r }
  return margem >= media ? { rotulo: 'Oportunidade', cor: T.gold } : { rotulo: 'Peso morto', cor: T.a }
}
function csvMl(headers: string[], rows: Array<Array<string | number | null>>): string {
  const esc = (v: string | number | null) => {
    if (v == null) return ''
    if (typeof v === 'number') return String(v).replace('.', ',')
    if (/^[=+@\t\r]|^-[^\d.,\s]/.test(v)) v = "'" + v   // 28/10: anti-fórmula (título de anúncio)
    return /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v
  }
  return [headers.map(esc).join(';'), ...rows.map(r => r.map(esc).join(';'))].join('\n')
}
function baixarCsvMl(nome: string, conteudo: string) {
  const blob = new Blob(['\ufeff' + conteudo], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = nome
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

// ── Navegação (espelha GRUPOS/TABS da Amazon) ──────────────────────────────────
const TABS_ML = [
  { id: 'resumo',   label: 'Resumo',        icon: 'ti-layout-dashboard' },
  { id: 'pedidos',  label: 'Pedidos',       icon: 'ti-cash' },
  { id: 'estoque',  label: 'Estoque Full',  icon: 'ti-truck-delivery' },   // 01/10: paridade com o Estoque FBA
  { id: 'produtos', label: 'Por produto',   icon: 'ti-chart-bar' },
  { id: 'repasse',  label: 'Repasses',      icon: 'ti-building-bank' },   // 01/10: quanto caiu (Mercado Pago)
  { id: 'ads',      label: 'Ads',           icon: 'ti-speakerphone' },
  { id: 'gerenc',   label: 'Gerenciamento', icon: 'ti-adjustments' },
] as const
type TabMl = (typeof TABS_ML)[number]['id']

const GRUPOS_ML: Array<{ id: string; label: string; icon: string; pergunta: string; tabs: TabMl[] }> = [
  { id: 'venda',  label: 'Vendas',    icon: 'ti-shopping-cart',
    pergunta: 'Como está indo: o panorama do período, os pedidos um a um e o estoque.',
    tabs: ['resumo', 'pedidos', 'estoque'] },
  { id: 'result', label: 'Resultado', icon: 'ti-chart-pie',
    pergunta: 'Quais produtos rendem de verdade depois das taxas do ML e do anúncio — e quanto já caiu na conta.',
    tabs: ['produtos', 'repasse'] },
  { id: 'anuncio', label: 'Ads', icon: 'ti-speakerphone',
    pergunta: 'Quanto o Mercado Ads custou e o que ele trouxe de volta.',
    tabs: ['ads'] },
  { id: 'ajuste', label: 'Ajustes', icon: 'ti-settings',
    pergunta: 'Onde você informa o custo de cada produto e o imposto — é o que faz o lucro fechar.',
    tabs: ['gerenc'] },
]

// Os MESMOS 8 presets da Gestão Amazon (GestaoHub PRESETS), na mesma ordem.
const PERIODOS = [
  { id: 'hoje', label: 'Hoje' },
  { id: 'ontem', label: 'Ontem' },
  { id: '7d', label: 'Últimos 7 dias' },
  { id: '15d', label: 'Últimos 15 dias' },
  { id: '30d', label: 'Últimos 30 dias' },
  { id: 'mes', label: 'Esse mês' },
  { id: 'mespass', label: 'Mês passado' },
  { id: 'ano', label: 'Esse ano' },
  { id: 'custom', label: 'Personalizado' },
]

// Janela no fuso do seller (São Paulo, UTC−3 fixo — o Brasil não tem mais horário
// de verão) — regra da casa: nunca no fuso do servidor. Espelha o computeRange da
// Amazon, mas ancorado na meia-noite BR (não na do runtime).
function janela(id: string, custom?: { from: string; to: string }): { from: string; to: string } {
  const agora = new Date()
  const OFF = 3 * 3600_000
  const meiaNoiteBR = new Date(Math.floor((agora.getTime() - OFF) / 86400_000) * 86400_000 + OFF)
  const to = agora.toISOString()
  const brNow = new Date(agora.getTime() - OFF)   // getters UTC = relógio BR
  const y = brNow.getUTCFullYear(), m = brNow.getUTCMonth()
  const inicioMesBR = (yy: number, mm: number) => new Date(Date.UTC(yy, mm, 1, 3, 0, 0))  // 00:00 BR = 03:00 UTC
  const menosDias = (n: number) => new Date(meiaNoiteBR.getTime() - n * 86400_000).toISOString()
  switch (id) {
    case 'hoje':    return { from: meiaNoiteBR.toISOString(), to }
    case 'ontem':   return { from: menosDias(1), to: new Date(meiaNoiteBR.getTime() - 1).toISOString() }
    // 11/11: N dias = hoje + N−1 anteriores (mesma regra da Amazon/Gestão; antes somava N+1 dias).
    case '7d':      return { from: menosDias(6), to }
    case '15d':     return { from: menosDias(14), to }
    case '30d':     return { from: menosDias(29), to }
    case 'mes':     return { from: inicioMesBR(y, m).toISOString(), to }
    case 'mespass': return { from: inicioMesBR(y, m - 1).toISOString(), to: new Date(inicioMesBR(y, m).getTime() - 1).toISOString() }
    case 'ano':     return { from: new Date(Date.UTC(y, 0, 1, 3, 0, 0)).toISOString(), to }
    // Personalizado: datas YYYY-MM-DD do seller, sempre no fuso BR (00:00 → 23:59:59).
    // Sem as duas datas ainda, cai nos últimos 7 dias (não quebra a tela).
    case 'custom':  return (custom?.from && custom?.to)
      ? { from: new Date(`${custom.from}T00:00:00-03:00`).toISOString(), to: new Date(`${custom.to}T23:59:59-03:00`).toISOString() }
      : { from: menosDias(6), to }
    default:        return { from: menosDias(6), to }
  }
}

// ── Modal de detalhamento do produto (a lupa) — o waterfall até o lucro ─────────
function LinhaWF({ label, val, sign, cor, strong, nota }: { label: string; val: string; sign?: '-' | '=' | '+'; cor?: string; strong?: boolean; nota?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, padding: '7px 0', borderTop: sign === '=' ? `1px solid ${T.line}` : 'none' }}>
      <div style={{ minWidth: 0 }}>
        <span style={{ fontSize: 12.5, color: strong ? T.t1 : T.t2, fontWeight: strong ? 700 : 500 }}>{label}</span>
        {nota && <div style={{ fontSize: 10, color: T.t4, marginTop: 1, lineHeight: 1.4 }}>{nota}</div>}
      </div>
      <span style={{ fontSize: 13, fontWeight: strong ? 800 : 600, color: cor || T.t1, whiteSpace: 'nowrap' as const, fontVariantNumeric: 'tabular-nums' as const }}>
        {sign === '-' ? '− ' : sign === '+' ? '+ ' : ''}{val}
      </span>
    </div>
  )
}

function ProdutoDetalhe({ produto, pedidos, aliquota, custoUn, onClose }: { produto: Produto; pedidos: Pedido[]; aliquota: number; custoUn: number | null; onClose: () => void }) {
  const novo = useContext(NovoCtx)
  useJanela(onClose)
  const p = produto
  const meus = pedidos.filter(o => o.itens.some(it => it.itemId === p.itemId))
  const adsCon = p.custoAds != null                       // Ads conectado (0 = sem campanha)
  // Lucro final exibido: pós-ads quando o Ads está conectado; senão antes do ads.
  const lucroExibe = adsCon ? p.lucroPosAds : p.lucroFinal
  const margemExibe = adsCon ? p.mpa : ((p.temCusto && p.lucroFinal != null && p.receita > 0) ? p.lucroFinal / p.receita * 100 : null)

  return (
    <PortalJanela>
    <div onClick={onClose} role="dialog" aria-modal="true" aria-label={`Detalhe de ${p.titulo}`} style={{ position: 'fixed' as const, inset: 0, zIndex: Z_JANELA, background: 'rgba(0,0,0,0.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '5vh 16px', overflowY: 'auto' as const, overscrollBehavior: 'contain' as const }}>
      <div onClick={e => e.stopPropagation()} className={novo ? o.modal : undefined} style={{ width: 'min(760px, 96vw)', background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
        {/* Cabeçalho */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 11, padding: '14px 16px', borderBottom: `1px solid ${T.line}` }}>
          <Thumb foto={p.foto} id={p.itemId} size={42} />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={novo ? { fontFamily: 'var(--tg-display)', fontStretch: '106%', fontSize: 16, fontWeight: 800, letterSpacing: '-0.01em', color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const } : { fontSize: 14, fontWeight: 700, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
            <div style={novo ? { fontFamily: 'var(--tg-mono)', fontSize: 10.5, letterSpacing: '0.08em', color: T.t3, marginTop: 3 } : { fontSize: 10.5, color: T.t4 }}>{p.itemId} · {p.qty} un. · {p.pedidos} pedido{p.pedidos === 1 ? '' : 's'}</div>
          </div>
          <button onClick={onClose} aria-label="Fechar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: T.t3, fontSize: 22, lineHeight: 1, width: 40, height: 40, flexShrink: 0 }}>×</button>
        </div>

        {/* Waterfall */}
        <div style={novo ? { margin: '16px 18px', background: 'var(--ou-sup1)', border: '1px solid rgba(255,200,61,.12)', borderRadius: 16, padding: '8px 16px' } : { margin: '14px 16px', background: T.modal, border: `1px solid ${T.line}`, borderRadius: 12, padding: '6px 14px' }}>
          <LinhaWF label={`Faturado (${p.qty} un.)`} val={brl(p.receita)} strong nota="valor do anúncio (preço × unidades) no período — o frete que o comprador paga é repasse ao transportador e não entra aqui" />
          <LinhaWF label="Tarifa do Mercado Livre" val={brl(p.tarifa)} sign="-" cor={T.r} nota="sale_fee real cobrada em cada pedido" />
          <LinhaWF label="Envio" val={p.envio != null ? brl(p.envio) : 'medindo…'} sign={p.envio != null ? '-' : undefined} cor={p.envio != null ? T.r : T.t4} nota="custo real do frete que ficou com você (só de pedido mono-item; multi-item não rateamos)" />
          <LinhaWF label="Líq. do Marketplace" val={p.liquido != null ? brl(p.liquido) : '—'} sign="=" cor={p.liquido != null ? T.g : T.t4} strong />
          {aliquota > 0 && <LinhaWF label={`Imposto (${aliquota}%)`} val={brl(p.imposto)} sign="-" cor={T.r} />}
          <LinhaWF label={`Custo do produto (CMV, ${p.qty} un.)`} val={p.temCusto && p.cmv != null ? brl(p.cmv) : 'informe o custo'} sign={p.temCusto ? '-' : undefined} cor={p.temCusto ? T.r : T.gold} nota={custoUn != null ? `custo unitário ${brl(custoUn)} × ${p.qty} un.` : 'cadastre o custo na aba Por produto pra fechar o lucro'} />
          <LinhaWF label="Mercado Ads deste produto" val={p.custoAds == null ? '—' : p.custoAds > 0 ? brl(p.custoAds) : brl(0)} sign={p.custoAds ? '-' : undefined} cor={p.custoAds ? T.r : T.t4} nota={p.custoAds == null ? 'Mercado Ads não conectado nesta conta' : p.custoAds > 0 ? 'gasto real de anúncio deste item no período' : 'este item não teve gasto de anúncio no período'} />
          {/* Rodapé: lucro (pós-ads quando o Mercado Ads está conectado) */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '10px 0 7px', borderTop: `1.5px solid ${T.line2}`, marginTop: 3 }}>
            <span style={{ fontSize: 13, fontWeight: 800, color: T.t1 }}>{!p.temCusto ? 'Lucro (falta o custo)' : adsCon ? 'Lucro pós Ads' : 'Lucro do produto'}</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              {margemExibe != null && <Pill kind={pillKind(margemExibe)}>{pc(margemExibe)}</Pill>}
              <strong style={{ fontSize: novo ? 20 : 15, fontWeight: 800, color: (p.temCusto && lucroExibe != null) ? (lucroExibe >= 0 ? T.g : T.r) : T.t4, fontVariantNumeric: 'tabular-nums' as const, ...(novo ? { fontFamily: 'var(--tg-display)', fontStretch: '108%', letterSpacing: '-0.02em' } : {}) }}>
                {p.temCusto && lucroExibe != null ? brl(lucroExibe) : '—'}
              </strong>
            </span>
          </div>
        </div>

        {/* Pedidos deste produto */}
        <div style={{ margin: '0 16px 16px' }}>
          <div style={novo ? { fontFamily: 'var(--tg-mono)', fontSize: 10.5, letterSpacing: '0.16em', textTransform: 'uppercase' as const, color: 'var(--ou-ouro-claro)', margin: '6px 2px 10px' } : { fontSize: 12, fontWeight: 700, color: T.t2, margin: '4px 0 8px' }}>Pedidos deste produto no período</div>
          <TableH head={[{ label: 'Data' }, { label: 'Un.', right: true }, { label: 'Faturado', right: true }, { label: 'Tarifa', right: true }]} minWidth={420}>
            {meus.slice(0, 30).map((o, i) => {
              const it = o.itens.find(x => x.itemId === p.itemId)!
              return (
                <tr key={`${o.orderId}-${i}`}>
                  <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>
                    {new Date(o.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                  </td>
                  <td style={cellNum}>{it.qty}</td>
                  <td style={{ ...cellNum, fontWeight: 600 }}>{brl(it.unitPrice * it.qty)}</td>
                  <td style={{ ...cellNum, color: T.a }}>− {brl(it.tarifa)}</td>
                </tr>
              )
            })}
          </TableH>
          {meus.length === 0 && <div style={{ fontSize: 11.5, color: T.t4, padding: '8px 2px' }}>Sem pedidos deste produto nos 60 mais recentes do período.</div>}
        </div>
      </div>
    </div>
    </PortalJanela>
  )
}

export default function MLGestao({ soAds = false }: { soAds?: boolean } = {}) {
  // soAds: hub de "Ads Mercado Livre" (menu esquerdo) — abre no Mercado Ads e
  // esconde a barra da Gestão ML, reusando toda a tela de Ads que já existe.
  const [status, setStatus] = useState<{ connected: boolean; nickname?: string | null } | null>(null)
  const [periodo, setPeriodo] = useState('7d')
  const [hide, setHide] = useState(false)   // olhinho: borra os valores em R$ (pra gravar vídeo/print)
  const [customRange, setCustomRange] = useState<{ from: string; to: string }>({ from: '', to: '' })  // período "Personalizado" (YYYY-MM-DD)
  const [grupo, setGrupo] = useState(soAds ? 'anuncio' : 'venda')
  const [tab, setTab] = useState<TabMl>(soAds ? 'ads' : 'resumo')
  const [eixoAbc, setEixoAbc] = useState<'receita' | 'lucro'>('receita')
  const [dre, setDre] = useState<Dre | null>(null)
  const [chart30, setChart30] = useState<{ daily: Dre['daily']; from: string; to: string; netRatio: number | null } | null>(null)
  const [pilotoMl, setPilotoMl] = useState<any>(null)   // Piloto NEO do Mercado Ads (admin): recomendações de ROI, sempre 30d
  const [aplicandoMl, setAplicandoMl] = useState<string | null>(null)   // id da campanha aplicando
  const [feedbackMl, setFeedbackMl] = useState<{ id: string; ok: boolean; msg: string } | null>(null)
  const [detail, setDetail] = useState<Produto | null>(null)
  const [loading, setLoading] = useState(true)
  const [conectando, setConectando] = useState(false)
  const novo = useVisualNovo()   // visual novo (ouro) — só muda a apresentação

  // Custo por ANÚNCIO (itemId) e alíquota de imposto — guardados no metadata do User.
  // 23/12: grava anúncio por anúncio e só depois de ler o que já existe (lib/usePreferencia.ts). O texto digitado fica à parte.
  const custosSalvos = useMapaSalvo('ml_gestao_cmv', 1000)
  const impostoSalvo = useValorSalvo<number | null>('ml_gestao_imposto', null, v => { const n = Number(v); return isFinite(n) && n > 0 ? n : undefined }, 1000)
  const [custosTxt, setCustosTxt] = useState<Record<string, string>>({})
  const [impostoTxt, setImpostoTxt] = useState<string | null>(null)
  const numTxt = (n: number) => String(n).replace('.', ',')
  const custos: Record<string, string> = { ...Object.fromEntries(Object.entries(custosSalvos.valor).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, numTxt(Number(v))])), ...custosTxt }
  const imposto = impostoTxt ?? (impostoSalvo.valor != null ? numTxt(impostoSalvo.valor) : '')  // '' = herda o imposto da Amazon
  const [recalculando, setRecalculando] = useState(false)
  const gravando = custosSalvos.salvando || impostoSalvo.salvando
  const salvando = gravando || recalculando
  const [erroStatus, setErroStatus] = useState(false)
  const [erroDre, setErroDre] = useState(false)
  // 23/12: só a resposta do ÚLTIMO pedido vale (trocar de período rápido mostrava os números do anterior).
  const geracao = useRef(0)
  const recarga = useRef(0)

  const carregar = useCallback(async (per: string) => {
    const g = ++geracao.current
    setLoading(true); setErroDre(false)
    try {
      const { from, to } = janela(per, customRange)
      const r = await fetch(`/api/ml/gestao/dre?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      const d = await r.json()
      if (g !== geracao.current) return
      // 23/12: erro do servidor não é "desconectado" — só vale quando a resposta diz isso.
      if (!r.ok || typeof d?.connected !== 'boolean') throw new Error('dre')
      setDre(d)
      setStatus({ connected: d.connected, nickname: d.nickname })
    } catch { if (g === geracao.current) { setDre(null); setErroDre(true) } }
    finally { if (g === geracao.current) setLoading(false) }
  }, [customRange])

  // Gráfico "Resumo de Receitas": janela FIXA de 30 dias (independente do filtro),
  // igual a Amazon. netRatio = líquido/receita do período (líquido proporcional).
  const carregarChart = useCallback(async () => {
    const { from, to } = janela('30d')
    try {
      const r = await fetch(`/api/ml/gestao/dre?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      const d = await r.json()
      if (r.ok && d?.connected) setChart30({ daily: d.daily || [], from, to, netRatio: d.receita > 0 ? d.liquidoML / d.receita : null })
    } catch {}
  }, [])

  // Piloto NEO do Mercado Ads (admin): recomendações de ROI por campanha, janela FIXA
  // de 30d (recomendação é diagnóstico, precisa de janela longa — igual a Amazon). O
  // proxy é admin-only (403 → fica null → bloco não renderiza pro cliente comum).
  const carregarPiloto = useCallback(async () => {
    const { from, to } = janela('30d')
    try {
      const r = await fetch(`/api/ml/gestao/ads-piloto?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      if (!r.ok) { setPilotoMl(null); return }
      const d = await r.json()
      setPilotoMl(d?.connected ? d : null)
    } catch { setPilotoMl(null) }
  }, [])

  // Aplica UMA recomendação (admin). Confirma nomeando de/para, chama o backend
  // (que tem os caps + relê-e-confere), e recarrega o piloto pra refletir o real.
  const aplicarMl = useCallback(async (c: any) => {
    const acao = c.acao as string
    const valor = acao === 'baixar-meta' ? c.sugestao?.acosAlvoNovo : acao === 'subir-orcamento' ? c.sugestao?.orcamentoNovo : undefined
    const desc = acao === 'pausar' ? `PAUSAR a campanha "${c.nome}"`
      : acao === 'baixar-meta' ? `subir o ROAS objetivo de "${c.nome}" de ${roasTxt(c.roasAlvo, c.acosAlvo)} para ${roasTxt(c.sugestao?.roasAlvoNovo, valor)} (meta de ACOS ${pc(c.acosAlvo)} → ${pc(valor)})`
      : acao === 'subir-orcamento' ? `subir o orçamento de "${c.nome}" de ${brl(c.orcamentoDiario)} para ${brl(valor)}/dia`
      : ''
    if (!desc || !confirm(`Confirmar: ${desc}?`)) return
    setAplicandoMl(c.id); setFeedbackMl(null)
    try {
      const r = await fetch('/api/ml/gestao/ads-aplicar', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ campaignId: c.id, acao, valor }) })
      const d = await r.json().catch(() => ({}))
      setFeedbackMl({ id: c.id, ok: !!d?.ok, msg: d?.ok ? 'aplicado ✓' : (d?.erro || 'falhou') })
      if (d?.ok) carregarPiloto()
    } catch { setFeedbackMl({ id: c.id, ok: false, msg: 'falha de rede' }) }
    finally { setAplicandoMl(null) }
  }, [carregarPiloto])

  const recarregarDre = useCallback(async () => {
    const g = geracao.current, vez = ++recarga.current
    setRecalculando(true)
    const { from, to } = janela(periodo, customRange)
    try {
      const r = await fetch(`/api/ml/gestao/dre?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`)
      const d = await r.json()
      // ⚠️ NÃO derrubar a tela num soluço transitório do reload: se o recarregamento
      // (que roda 1s depois de cada tecla no custo) voltar sem `connected` — token
      // pestou, rede — manter a DRE atual. Antes, um `{connected:false}` momentâneo
      // sumia com a tabela de Ajustes no meio da digitação (a "não consigo trocar").
      if (r.ok && d?.connected && g === geracao.current && vez === recarga.current) setDre(d)
    } catch {} finally { if (vez === recarga.current) setRecalculando(false) }
  }, [periodo, customRange])

  const salvarCusto = (itemId: string, valor: string) => {
    if (!custosSalvos.pronto) return
    setCustosTxt(prev => ({ ...prev, [itemId]: valor }))
    custosSalvos.definir(itemId, lerNumeroBR(valor))   // vazio ou 0 = "não sei": tira o custo deste anúncio
  }
  const salvarImposto = (valor: string) => {
    if (!impostoSalvo.pronto) return
    setImpostoTxt(valor)
    const v = lerNumeroBR(valor)
    impostoSalvo.definir(v !== null && v > 0 ? v : null)   // vazio/0 → volta a herdar da Amazon
  }
  // Gravou → recalcula o lucro no servidor. Se a gravação falhou, o aviso fica na tela e nada é recalculado.
  const gravavaAntes = useRef(false)
  useEffect(() => {
    if (gravavaAntes.current && !gravando && !custosSalvos.erroSalvar && !impostoSalvo.erroSalvar) void recarregarDre()
    gravavaAntes.current = gravando
  }, [gravando]) // eslint-disable-line react-hooks/exhaustive-deps

  const lerStatus = async () => {
    setErroStatus(false); setLoading(true)
    try {
      const r = await fetch('/api/ml/gestao/status')
      const st = await r.json()
      if (!r.ok || typeof st?.connected !== 'boolean') throw new Error('status')
      setStatus(st)
      if (st.connected) { carregar(periodo); carregarChart(); carregarPiloto() }
      else setLoading(false)
    } catch { setErroStatus(true); setLoading(false) }
  }
  useEffect(() => { void lerStatus() }, []) // eslint-disable-line
  // Recarrega ao trocar o período OU o range personalizado (só quando as 2 datas existem).
  useEffect(() => {
    if (!status?.connected) return
    if (periodo === 'custom' && !(customRange.from && customRange.to)) return  // espera as 2 datas
    carregar(periodo)
  }, [periodo, customRange]) // eslint-disable-line

  const conectar = async () => {
    setConectando(true)
    try {
      const r = await fetch('/api/ml/gestao/connect')
      const d = await r.json()
      if (d.url) { window.location.href = d.url; return }
    } catch {}
    setConectando(false)
  }

  const irGrupo = (id: string) => {
    setGrupo(id)
    const gr = GRUPOS_ML.find(x => x.id === id)!
    if (!gr.tabs.includes(tab)) setTab(gr.tabs[0])
  }

  // ── Não deu para saber se está conectado: diz isso, sem convite para reconectar (23/12) ──
  if (!loading && !status && erroStatus) return (
    <div className={novo ? 'ouro-pagina' : undefined}>
      {novo && <CabecalhoOuro grupo={soAds ? 'Ads' : 'Mercado Livre'} titulo={soAds ? 'Mercado' : 'Gestão'} destaque={soAds ? 'Ads' : 'ML'} sub={<>Visão financeira da sua operação no Mercado Livre.</>} />}
      <AvisoErro onAcao={() => void lerStatus()}><strong style={{ color: T.t1 }}>Não consegui falar com o Mercado Livre agora.</strong> Sua conexão não mudou. Não precisa conectar de novo.</AvisoErro>
    </div>
  )

  // ── Não conectado: o convite ────────────────────────────────────────────────
  if (!loading && !status?.connected) {
    if (novo) return (
      <div className="ouro-pagina">
        <CabecalhoOuro grupo={soAds ? 'Ads' : 'Mercado Livre'} titulo={soAds ? 'Mercado' : 'Gestão'} destaque={soAds ? 'Ads' : 'ML'}
          sub={<>Conecte sua conta do Mercado Livre e veja <strong>quanto você recebe de verdade</strong> em cada venda.</>} />
        <div className="ouro-cartao">
          <VazioOuro icone={soAds ? IcOuro.alvo : IcOuro.grafico} titulo="Conecte sua conta do Mercado Livre"
            texto={<>Veja a tarifa que o ML cobrou, o custo real de cada envio e o líquido — os mesmos números do painel do ML, sem planilha.</>}
            acao={<>
              <button className="ouro-botao" onClick={conectar} disabled={conectando}>
                {conectando ? <><span className="ouro-gira" aria-hidden="true" />Abrindo o Mercado Livre…</> : <>Conectar minha conta do Mercado Livre <span aria-hidden="true">→</span></>}
              </button>
              <p className="ouro-nota" style={{ marginTop: 14 }}>Acesso somente-leitura de vendas e envios. Você pode desconectar quando quiser.</p>
            </>} />
        </div>
      </div>
    )
    return (
      <div style={{ maxWidth: 560, margin: '0 auto', paddingTop: 60, textAlign: 'center' as const }}>
        <span style={{ fontSize: 10, fontWeight: 800, color: '#fff159', background: '#2d3277', borderRadius: 6, padding: '3px 8px' }}>Mercado Livre</span>
        <h2 style={{ fontSize: 24, fontWeight: 800, color: T.t1, letterSpacing: '-0.03em', margin: '14px 0 10px' }}>Gestão ML</h2>
        <p style={{ fontSize: 13.5, color: T.t3, lineHeight: 1.7, marginBottom: 24 }}>
          Conecte sua conta do Mercado Livre e veja <strong style={{ color: T.t2 }}>quanto você recebe de verdade</strong> em cada venda:
          a tarifa que o ML cobrou, o custo real de cada envio e o líquido — os mesmos números do painel do ML, sem planilha.
        </p>
        <button onClick={conectar} disabled={conectando}
          style={{ background: 'linear-gradient(135deg, #ffe600, #f0b429)', color: '#2d3277', fontWeight: 800, fontSize: 14, border: 'none', borderRadius: 12, padding: '13px 26px', cursor: 'pointer', opacity: conectando ? 0.7 : 1 }}>
          {conectando ? 'Abrindo o Mercado Livre…' : 'Conectar minha conta do Mercado Livre'}
        </button>
        <p style={{ fontSize: 10.5, color: T.t4, marginTop: 14 }}>Acesso somente-leitura de vendas e envios. Você pode desconectar quando quiser.</p>
      </div>
    )
  }

  const g = GRUPOS_ML.find(x => x.id === grupo)!
  const perLabel = PERIODOS.find(p => p.id === periodo)?.label || ''

  // ── Dados derivados dos KPIs (mesmas fórmulas do GestaoHub) ──────────────────
  const fat = dre?.receita || 0
  const liq = dre?.liquidoML || 0
  const cmvTot = dre?.cmv || 0
  const lucroBruto = dre?.lucroFinal || 0
  const cm = cmvTot > 0                                  // sem custo nenhum → lucro/margem/ROI = —
  const vendas = dre?.vendas || 0
  const ticket = vendas > 0 ? fat / vendas : 0
  const margem = fat > 0 ? lucroBruto / fat * 100 : 0
  // Média do diagnóstico ABC só sobre quem TEM custo (revisão 02/10: a margem geral conta CMV 0 dos sem custo e ficava
  // inflada — produto A com 15% virava "Armadilha" sem ser).
  const comCusto = (dre?.produtos || []).filter(p => p.temCusto && p.lucroFinal != null)
  const recCusto = comCusto.reduce((s, p) => s + p.receita, 0)
  const margemComCusto = recCusto > 0 ? comCusto.reduce((s, p) => s + (p.lucroFinal as number), 0) / recCusto * 100 : null
  const roi = cmvTot > 0 ? lucroBruto / cmvTot * 100 : 0
  const fatTot = (dre?.produtos || []).reduce((s, p) => s + p.receita, 0)
  const chartData = chart30 ? fillDaily(chart30.daily, chart30.from, chart30.to).map(x => ({ ...x, liq: chart30.netRatio == null ? null : Math.round(x.receita * chart30.netRatio * 100) / 100 })) : []

  const ADS_TIP = 'Vem do Mercado Ads da sua conta. Como não há gasto de anúncio medido no período, aparece como "—" — nunca é inventado nem zerado.'

  // Visual novo: ações do cabeçalho (MESMOS handlers do antigo: olhinho, período, datas do personalizado).
  const acoesOuro = novo ? (
    <>
      <button onClick={() => setHide(v => !v)} aria-label={hide ? 'Mostrar valores' : 'Ocultar valores'} title={hide ? 'Mostrar valores' : 'Ocultar valores'}
        className={o.olho} data-on={hide ? '1' : undefined}>
        <i className={`ti ${hide ? 'ti-eye-off' : 'ti-eye'}`} style={{ fontSize: 18 }} aria-hidden="true" />
      </button>
      <select value={periodo} onChange={e => setPeriodo(e.target.value)} className={`ouro-entrada ${o.periodo}`} aria-label="Período">
        {PERIODOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
      </select>
      {periodo === 'custom' && (
        <span className={o.datas}>
          <input type="date" value={customRange.from} max={customRange.to || undefined}
            onChange={e => setCustomRange(r => ({ ...r, from: e.target.value }))} aria-label="Data inicial" />
          <span>até</span>
          <input type="date" value={customRange.to} min={customRange.from || undefined}
            onChange={e => setCustomRange(r => ({ ...r, to: e.target.value }))} aria-label="Data final" />
        </span>
      )}
    </>
  ) : null

  return (
    <NovoCtx.Provider value={novo}>
    <div className={novo ? `${o.raiz}${hide ? ' ml-oculto' : ''}` : (hide ? 'ml-oculto' : undefined)} style={novo ? undefined : { width: '100%', paddingTop: 4 }}>
      {novo ? (
        <>
          <CabecalhoOuro grupo={soAds ? 'Ads' : 'Mercado Livre'} titulo={soAds ? 'Mercado' : 'Gestão'} destaque={soAds ? 'Ads' : 'ML'}
            sub={soAds
              ? <>O gasto real do Mercado Ads no seu resultado — <strong>dados reais do ML</strong>, nunca estimados.</>
              : <>Visão financeira da sua operação no Mercado Livre — <strong>dados reais do ML</strong>.</>}
            acoes={acoesOuro} />
          <div className={o.conexao} style={status?.connected ? undefined : { visibility: 'hidden' }}>
            <span className={o.conexaoSelo}><i aria-hidden="true" />Conta Mercado Livre conectada</span>
            {status?.nickname && <span className={o.conexaoConta}>conta {status.nickname}</span>}
            <button className={o.linkSutil} onClick={async () => { if (confirm('Desconectar a conta do Mercado Livre? Os pedidos guardados serão apagados.')) { await fetch('/api/ml/gestao/disconnect', { method: 'POST' }); location.reload() } }}>
              desconectar
            </button>
          </div>
        </>
      ) : (<>
      {/* Cabeçalho + seletor de período */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap', marginBottom: 14 }}>
        <div>
          <h1 style={{ fontSize: 27, fontWeight: 800, color: T.t1, letterSpacing: '-0.03em', lineHeight: 1.1 }}>{soAds ? 'Ads · Mercado Livre' : 'Gestão'}</h1>
          <div style={{ fontSize: 12.5, color: T.t3, marginTop: 5 }}>
            {soAds ? 'O gasto real do Mercado Ads no seu resultado' : 'Visão financeira da sua operação no Mercado Livre'} · <span style={{ color: T.g }}>dados reais do ML</span>
            {status?.nickname && <span style={{ color: T.t4 }}> · conta {status.nickname}</span>}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0, flexWrap: 'wrap' as const, justifyContent: 'flex-end' }}>
          {/* Olhinho: oculta os valores em R$ (pra gravar vídeo/print sem expor números) */}
          <button onClick={() => setHide(v => !v)} aria-label={hide ? 'Mostrar valores' : 'Ocultar valores'}
            title={hide ? 'Mostrar valores' : 'Ocultar valores'}
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: 40, height: 40, borderRadius: 11, cursor: 'pointer', background: hide ? tint(T.gold, 16) : T.card, border: `1px solid ${hide ? tint(T.gold, 45) : T.line}`, color: hide ? T.gold : T.t2 }}>
            <i className={`ti ${hide ? 'ti-eye-off' : 'ti-eye'}`} style={{ fontSize: 17 }} aria-hidden="true" />
          </button>
          <select value={periodo} onChange={e => setPeriodo(e.target.value)}
            style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 11, padding: '10px 14px', fontSize: 13, color: T.t1, outline: 'none', cursor: 'pointer', fontWeight: 600 }}>
            {PERIODOS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
          {/* Período "Personalizado": intervalo de datas (fuso BR) */}
          {periodo === 'custom' && (
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: T.card, border: `1px solid ${T.line}`, borderRadius: 11, padding: '5px 10px' }}>
              <input type="date" value={customRange.from} max={customRange.to || undefined}
                onChange={e => setCustomRange(r => ({ ...r, from: e.target.value }))} aria-label="Data inicial"
                style={{ background: 'transparent', border: 'none', outline: 'none', color: T.t1, fontSize: 12.5, fontFamily: 'inherit' }} />
              <span style={{ color: T.t4, fontSize: 12 }}>até</span>
              <input type="date" value={customRange.to} min={customRange.from || undefined}
                onChange={e => setCustomRange(r => ({ ...r, to: e.target.value }))} aria-label="Data final"
                style={{ background: 'transparent', border: 'none', outline: 'none', color: T.t1, fontSize: 12.5, fontFamily: 'inherit' }} />
            </span>
          )}
        </div>
      </div>

      {/* Conexão */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: T.g, background: tint(T.g, 10), border: `1px solid ${tint(T.g, 30)}`, borderRadius: 20, padding: '5px 12px' }}>
          <i className="ti ti-circle-check" style={{ fontSize: 14 }} aria-hidden="true" /> Conta Mercado Livre conectada
        </span>
        <button onClick={async () => { if (confirm('Desconectar a conta do Mercado Livre? Os pedidos guardados serão apagados.')) { await fetch('/api/ml/gestao/disconnect', { method: 'POST' }); location.reload() } }}
          style={{ background: 'none', border: 'none', color: T.t3, fontSize: 12, cursor: 'pointer', textDecoration: 'underline', fontFamily: 'inherit' }}>
          desconectar
        </button>
      </div>
      </>)}

      {/* Visual novo: grupos e telas em pílulas (mesmos handlers irGrupo/setTab) */}
      {novo && !soAds && (
        <nav className={o.nav}>
          <div className={o.grupos}>
            {GRUPOS_ML.map(gr => {
              const on = grupo === gr.id
              return (
                <button key={gr.id} onClick={() => irGrupo(gr.id)} aria-current={on ? 'page' : undefined} title={gr.pergunta}
                  className={o.grupo} data-on={on ? '1' : undefined}>
                  <i className={`ti ${gr.icon}`} style={{ fontSize: 16 }} aria-hidden="true" />{gr.label}
                  {gr.id === 'ajuste' && (dre?.produtosSemCusto || 0) > 0 && (
                    <span className={o.badge} title={`${dre?.produtosSemCusto} produto(s) sem custo cadastrado`}>{dre?.produtosSemCusto}</span>
                  )}
                </button>
              )
            })}
          </div>
          <p className={o.pergunta}>{g.pergunta}</p>
          {g.tabs.length > 1 && (
            <div className={o.abas}>
              {g.tabs.map(id => {
                const tb = TABS_ML.find(x => x.id === id)!
                const on = tab === id
                return (
                  <button key={id} onClick={() => setTab(id)} aria-current={on ? 'page' : undefined} className={o.aba} data-on={on ? '1' : undefined}>
                    <i className={`ti ${tb.icon}`} style={{ fontSize: 15 }} aria-hidden="true" />{tb.label}
                  </button>
                )
              })}
            </div>
          )}
        </nav>
      )}

      {/* Barra de grupos + telas — escondida no modo Ads (hub próprio) */}
      {!novo && !soAds && <>
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' as const, marginBottom: 11 }}>
        {GRUPOS_ML.map(gr => {
          const on = grupo === gr.id
          return (
            <button key={gr.id} onClick={() => irGrupo(gr.id)} aria-current={on ? 'page' : undefined} title={gr.pergunta}
              style={{
                display: 'flex', alignItems: 'center', gap: 7, padding: '9px 15px', borderRadius: 11, cursor: 'pointer',
                fontFamily: 'inherit', flexShrink: 0, fontSize: 13, fontWeight: on ? 700 : 600, whiteSpace: 'nowrap' as const,
                border: `1px solid ${on ? T.gold : T.line}`, background: on ? T.gold : T.card,
                color: on ? '#1c1606' : T.t2,
              }}>
              <i className={`ti ${gr.icon}`} style={{ fontSize: 15 }} aria-hidden="true" />{gr.label}
              {/* Badge: quantos produtos estão sem custo cadastrado (igual à Amazon) */}
              {gr.id === 'ajuste' && (dre?.produtosSemCusto || 0) > 0 && (
                <span title={`${dre?.produtosSemCusto} produto(s) sem custo cadastrado`}
                  style={{ marginLeft: 3, fontSize: 10, fontWeight: 800, minWidth: 16, height: 16, padding: '0 4px', borderRadius: 9, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', background: on ? '#1c1606' : T.a, color: on ? T.gold : '#1c1606' }}>{dre?.produtosSemCusto}</span>
              )}
            </button>
          )
        })}
      </div>
      <div style={{ fontSize: 11.5, color: T.t3, marginBottom: g.tabs.length > 1 ? 9 : 0, lineHeight: 1.5 }}>{g.pergunta}</div>
      {g.tabs.length > 1 && (
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' as const, marginBottom: 2 }}>
          {g.tabs.map(id => {
            const tb = TABS_ML.find(x => x.id === id)!
            const on = tab === id
            return (
              <button key={id} onClick={() => setTab(id)} aria-current={on ? 'page' : undefined}
                style={{
                  display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5, whiteSpace: 'nowrap' as const,
                  padding: '7px 11px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit', border: '1px solid transparent',
                  background: on ? tint(T.gold, 13) : 'transparent', color: on ? T.gold : T.t2, fontWeight: on ? 700 : 500,
                }}>
                <i className={`ti ${tb.icon}`} style={{ fontSize: 14 }} aria-hidden="true" />{tb.label}
              </button>
            )
          })}
        </div>
      )}
      <div style={{ borderBottom: `1px solid ${T.line}`, marginBottom: 18, paddingTop: 9 }} />
      </>}

      {loading && (novo
        ? <div className="ouro-cartao"><VazioOuro icone={soAds ? IcOuro.alvo : IcOuro.grafico} titulo="Carregando suas vendas do ML…" texto="Lendo pedidos, tarifas e envios direto do Mercado Livre." /></div>
        : <div style={{ padding: 40, textAlign: 'center' as const, color: T.t3, fontSize: 13 }}>Carregando suas vendas do ML…</div>)}

      {!loading && erroDre && (
        <AvisoErro onAcao={() => void carregar(periodo)}><strong style={{ color: T.t1 }}>Não consegui ler suas vendas do Mercado Livre agora.</strong> Sua conta continua conectada. Nenhum número foi mostrado para não te mostrar algo errado.</AvisoErro>
      )}
      <AvisoSalvo dados={[custosSalvos, impostoSalvo]} oQue="seus custos e imposto do Mercado Livre" consequencia="Para proteger o que já está salvo, a edição fica travada até carregar." />
      {!loading && dre?.connected && (
        <>
          {/* Aviso GLOBAL (todas as abas menos Gerenciamento, igual à Amazon): de
              quanto é o buraco quando há produto sem custo cadastrado. */}
          {dre.produtosSemCusto > 0 && tab !== 'gerenc' && novo && (
            <AvisoOuro ic="ti-alert-triangle" tom="var(--a)">
              <strong>{dre.produtosSemCusto} produto{dre.produtosSemCusto === 1 ? '' : 's'} sem custo cadastrado</strong> — <span className="ml-money">{brl(dre.receitaSemCusto)}</span> de faturamento entram no lucro como se o custo fosse zero.
              Cadastre o custo desses anúncios na aba <button onClick={() => irGrupo('ajuste')} className={o.linkOuro}>Gerenciamento</button>.
            </AvisoOuro>
          )}
          {dre.produtosSemCusto > 0 && tab !== 'gerenc' && !novo && (
            <div style={{ fontSize: 12, color: T.t2, background: tint(T.a, 7), border: `1px solid ${tint(T.a, 30)}`, borderRadius: 12, padding: '11px 14px', marginBottom: 16, display: 'flex', gap: 9, alignItems: 'flex-start' }}>
              <i className="ti ti-alert-triangle" style={{ fontSize: 16, color: T.a, marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
              <div>
                <strong style={{ color: T.t1 }}>{dre.produtosSemCusto} produto{dre.produtosSemCusto === 1 ? '' : 's'} sem custo cadastrado</strong> — {brl(dre.receitaSemCusto)} de faturamento entram no lucro como se o custo fosse zero.
                Cadastre o custo desses anúncios na aba <button onClick={() => irGrupo('ajuste')} style={{ background: 'none', border: 'none', padding: 0, color: T.gold, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, textDecoration: 'underline' }}>Gerenciamento</button>.
              </div>
            </div>
          )}

          {/* 01/10: frete de venda ainda não medido pelo ML → o líquido está otimista; dizer isso em vez de somar 0 calado. */}
          {dre.enviosPendentes > 0 && tab !== 'gerenc' && novo && (
            <AvisoOuro ic="ti-truck" tom="var(--a)">
              <strong>{dre.enviosPendentes} venda{dre.enviosPendentes === 1 ? '' : 's'} ainda sem o custo de envio medido</strong> — o Mercado Livre ainda não fechou o frete {dre.enviosPendentes === 1 ? 'dela' : 'delas'}, então o Líquido e o Lucro aparecem um pouco <b>maiores</b> do que vão ficar. Atualiza sozinho em minutos.
            </AvisoOuro>
          )}
          {dre.enviosPendentes > 0 && tab !== 'gerenc' && !novo && (
            <div style={{ fontSize: 12, color: T.t2, background: tint(T.a, 7), border: `1px solid ${tint(T.a, 30)}`, borderRadius: 12, padding: '11px 14px', marginBottom: 16, display: 'flex', gap: 9, alignItems: 'flex-start' }}>
              <i className="ti ti-truck" style={{ fontSize: 16, color: T.a, marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
              <div>
                <strong style={{ color: T.t1 }}>{dre.enviosPendentes} venda{dre.enviosPendentes === 1 ? '' : 's'} ainda sem o custo de envio medido</strong> — o Mercado Livre ainda não fechou o frete {dre.enviosPendentes === 1 ? 'dela' : 'delas'}, então o Líquido e o Lucro aparecem um pouco <b>maiores</b> do que vão ficar. Atualiza sozinho em minutos.
              </div>
            </div>
          )}

          {/* ── RESUMO (paridade com a Amazon: 12 KPIs + gráfico + Top produtos) ── */}
          {tab === 'resumo' && (
            <>
              <ReputacaoMl />
              {novo && <SecaoOuro kicker={perLabel} titulo="Resultado do período" />}
              <div className={novo ? o.kpis : undefined} style={novo ? undefined : { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 13, marginBottom: 16 }}>
                <Kpi label="Faturamento" valor={brl(fat)} cor={T.blue} legenda="valor dos anúncios, sem frete"
                  ajuda="O valor dos anúncios (preço × unidades) nos pedidos válidos do período. O frete pago pelo comprador é repasse ao transportador — não entra. Pedido cancelado também não (o painel do ML soma cancelado em 'vendas brutas')." />
                <Kpi label="Líq. do Marketplace" valor={brl(liq)} cor={T.blue} legenda="depois da tarifa e do envio"
                  ajuda="O que sobra DA VENDA depois da parte do ML: tarifa de venda real e custo real de cada envio. Antes de imposto, CMV e Ads." />
                <Kpi label="Lucro Bruto" valor={cm ? brl(lucroBruto) : '—'} cor={T.g} legenda={cm ? 'antes do Mercado Ads' : 'cadastre o custo pra ver'}
                  ajuda="Líq. do Marketplace − imposto − CMV (custo dos produtos). É o lucro da VENDA, antes do anúncio. Fica '—' até você cadastrar algum custo." />
                <Kpi label="Margem" valor={cm ? pc(margem) : '—'} cor={T.g} legenda="lucro bruto ÷ faturamento"
                  ajuda="Lucro Bruto ÷ faturamento. A mesma régua do card de cada produto." />
                <Kpi label="Número de Vendas" valor={String(vendas)} cor={T.blue} legenda="cancelados fora"
                  ajuda="Pedidos que caíram no período (cancelados fora)." />
                <Kpi label="Número de Unidades Vendidas" valor={String(dre.unidades)} cor={T.blue} legenda="a mesma contagem do CMV"
                  ajuda="Total de unidades vendidas no período — a mesma contagem que o CMV usa." />
                <Kpi label="Ticket Médio" valor={brl(ticket)} cor={T.g} legenda="faturamento ÷ vendas"
                  ajuda="Faturamento ÷ número de vendas." />
                <Kpi label="Retorno Sobre Investimento" valor={cm ? pc(roi) : '—'} cor={T.g} legenda="lucro bruto ÷ CMV"
                  ajuda="Lucro Bruto ÷ CMV. Quanto cada real investido em mercadoria devolveu." />
                <Kpi label="Valor em Ads" valor={dre.ads == null ? '—' : brl(dre.ads)} cor={T.g} legenda={dre.adsConnected ? 'gasto real medido' : 'Mercado Ads sem gasto medido'}
                  ajuda={dre.adsConnected ? 'Gasto REAL de Mercado Ads no período (não estimativa) — somado dos anúncios da sua conta.' : ADS_TIP} />
                <Kpi label="TACOS" valor={dre.tacos == null ? '—' : pc(dre.tacos)} cor={T.g} legenda="Ads ÷ faturamento"
                  ajuda={dre.adsConnected ? 'Ads ÷ faturamento. Quanto do que você vendeu foi pro anúncio.' : ADS_TIP} />
                <Kpi label="Lucro bruto pós ADS" valor={(dre.lucroPosAds == null || !cm) ? '—' : brl(dre.lucroPosAds)} cor={dre.lucroPosAds != null && dre.lucroPosAds < 0 ? T.r : T.g} legenda="lucro bruto − Ads"
                  ajuda={dre.adsConnected ? 'Lucro Bruto − gasto de Mercado Ads. É o que de fato sobrou depois do anúncio.' : ADS_TIP} />
                <Kpi label="MPA" valor={(dre.mpa == null || !cm) ? '—' : pc(dre.mpa)} cor={T.g} legenda="margem pós-anúncio"
                  ajuda={dre.adsConnected ? 'Margem Pós-Anúncio: lucro pós ads ÷ faturamento. A margem final da operação.' : ADS_TIP} />
              </div>
              {/* 01/10: devoluções (paridade com a Amazon) — entregue e depois reembolsado; o frete pago não volta. */}
              {(dre.devolucoes?.pedidos ?? 0) > 0 && novo && (
                <AvisoOuro ic="ti-arrow-back-up" tom="var(--r)">
                  <strong>Devoluções:</strong> {dre.devolucoes!.pedidos} pedido{dre.devolucoes!.pedidos === 1 ? '' : 's'} · <strong className="ml-money" style={{ color: T.r }}>{brl(dre.devolucoes!.valor)}</strong> devolvido{dre.devolucoes!.envioPerdido > 0 ? <> · frete perdido <strong className="ml-money" style={{ color: T.r }}>{brl(dre.devolucoes!.envioPerdido)}</strong></> : null}
                  <div style={{ fontSize: 12, color: 'var(--ou-t3)', marginTop: 3 }}>Venda entregue e depois reembolsada. Já fora do faturamento; o frete que você pagou nelas já saiu do Líquido.</div>
                </AvisoOuro>
              )}
              {(dre.devolucoes?.pedidos ?? 0) > 0 && !novo && (
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '11px 14px', marginBottom: 16, fontSize: 12.5, color: T.t2 }}>
                  <i className="ti ti-arrow-back-up" style={{ fontSize: 16, color: T.r }} aria-hidden="true" />
                  <span><strong style={{ color: T.t1 }}>Devoluções:</strong> {dre.devolucoes!.pedidos} pedido{dre.devolucoes!.pedidos === 1 ? '' : 's'} · <strong style={{ color: T.r }}>{brl(dre.devolucoes!.valor)}</strong> devolvido{dre.devolucoes!.envioPerdido > 0 ? <> · frete perdido <strong style={{ color: T.r }}>{brl(dre.devolucoes!.envioPerdido)}</strong></> : null}</span>
                  <span style={{ fontSize: 11.5, color: T.t3 }}>Venda entregue e depois reembolsada. Já fora do faturamento; o frete que você pagou nelas já saiu do Líquido.</span>
                </div>
              )}

              {/* Gráfico "Resumo de Receitas" */}
              <div className={novo ? 'ouro-cartao' : undefined} style={novo ? { marginBottom: 22, paddingBottom: 14 } : { background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, padding: '16px 16px 10px', marginBottom: 16, boxShadow: 'var(--elev1)' }}>
                {novo ? (
                  <SecaoOuro kicker="últimos 30 dias" titulo="Resumo de receitas" extra={chart30?.netRatio != null ? 'líquido proporcional ao período' : undefined} />
                ) : (
                <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                  <span style={{ fontSize: 15, fontWeight: 700, color: T.t1 }}>Resumo de Receitas</span>
                  <span style={{ fontSize: 11, color: T.t3 }}>últimos 30 dias{chart30?.netRatio != null ? ' · líquido proporcional ao período' : ''}</span>
                </div>
                )}
                <div className="ml-money" style={{ height: 300 }}>
                  {chart30 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartData} margin={{ top: 6, right: 10, left: 0, bottom: 0 }}>
                        <defs>
                          <linearGradient id="mlgReceita" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={novo ? 'var(--ou-ouro)' : T.pur} stopOpacity={0.34} />
                            <stop offset="100%" stopColor={novo ? 'var(--ou-ouro)' : T.pur} stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="mlgLiq" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor={T.g} stopOpacity={0.3} />
                            <stop offset="100%" stopColor={T.g} stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid stroke={tint(T.t4, 22)} vertical={false} />
                        <XAxis dataKey="label" tick={{ fill: T.t3, fontSize: 11 }} interval="preserveStartEnd" minTickGap={28} tickMargin={8} />
                        <YAxis tick={{ fill: T.t3, fontSize: 10.5 }} width={82} tickFormatter={(v: number) => 'R$ ' + Math.round(v).toLocaleString('pt-BR')} />
                        <RTooltip contentStyle={{ background: T.modal, border: `1px solid ${T.line}`, borderRadius: 10, fontSize: 12 }} formatter={(v, n) => [brl(Number(v)), n === 'liq' ? 'Líq. do Marketplace' : 'Receita']} labelStyle={{ color: T.t2 }} />
                        <Area type="monotone" dataKey="receita" name="Receita" stroke={novo ? 'var(--ou-ouro)' : T.pur} strokeWidth={2.4} fill="url(#mlgReceita)" dot={false} activeDot={{ r: 4 }} />
                        {chart30.netRatio != null && <Area type="monotone" dataKey="liq" name="Líq. do Marketplace" stroke={T.g} strokeWidth={2.4} fill="url(#mlgLiq)" dot={false} activeDot={{ r: 4 }} />}
                      </AreaChart>
                    </ResponsiveContainer>
                  ) : (
                    <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: novo ? T.t3 : T.t4, fontSize: 12.5 }}>Carregando o gráfico…</div>
                  )}
                </div>
              </div>

              {/* Top 15 produtos vendidos */}
              {novo
                ? <SecaoOuro kicker="por faturamento" titulo="Top 15 produtos vendidos" />
                : <div style={{ fontSize: 15, fontWeight: 700, color: T.t1, margin: '2px 0 10px' }}>Top 15 produtos vendidos</div>}
              {dre.produtos.length > 0 ? (
                <TableH minWidth={1000} head={[
                  { label: 'Produto', w: '22%' }, { label: 'Preço méd.', right: true }, { label: 'Custo un.', right: true },
                  { label: 'Unid.', right: true }, { label: 'Faturado', right: true }, { label: 'Repres.', right: true },
                  { label: 'Lucro', right: true }, { label: 'Margem', right: true }, { label: 'Custo Ads', right: true },
                  { label: 'Lucro pós ADS', right: true }, { label: 'MPA', right: true }, { label: '', right: true, w: '48px' },
                ]}>
                  {dre.produtos.slice(0, 15).map(p => {
                    const preco = p.qty > 0 ? p.receita / p.qty : 0
                    const custoU = custos[p.itemId] ? lerNumeroBR(custos[p.itemId]) : null
                    const repres = fatTot > 0 ? p.receita / fatTot * 100 : 0
                    const temLucro = p.temCusto && p.lucroFinal != null
                    const mrg = temLucro && p.receita > 0 ? (p.lucroFinal as number) / p.receita * 100 : null
                    return (
                      <tr key={p.itemId}>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}` }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Thumb foto={p.foto} id={p.itemId} size={34} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 500, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
                              <div style={{ fontSize: 10, color: T.t3, marginTop: 1 }}>{p.itemId}</div>
                            </div>
                          </div>
                        </td>
                        <td style={cellNum}>{brl(preco)}</td>
                        <td style={{ ...cellNum, color: custoU != null ? T.t1 : T.t3 }}>{custoU != null ? brl(custoU) : '—'}</td>
                        <td style={cellNum}>{p.qty}</td>
                        <td className="ml-money" style={{ ...cellNum, fontWeight: 600 }}>{brl(p.receita)}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' as const }}>
                          <div style={{ fontSize: 13, fontWeight: 500, color: T.t2, fontVariantNumeric: 'tabular-nums' as const }}>{repres.toFixed(1)}%</div>
                          <div style={{ height: 3, borderRadius: 2, background: tint(T.t4, 12), marginTop: 4 }}>
                            <div style={{ height: '100%', width: `${Math.min(100, repres)}%`, background: T.blue, borderRadius: 2 }} />
                          </div>
                        </td>
                        <td className="ml-money" style={{ ...cellNum, color: temLucro ? ((p.lucroFinal as number) >= 0 ? T.g : T.r) : T.t3 }}>{temLucro ? brl(p.lucroFinal as number) : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{mrg != null ? <Pill kind={pillKind(mrg)}>{pc(mrg)}</Pill> : '—'}</td>
                        <td style={{ ...cellNum, color: p.custoAds == null ? T.t3 : p.custoAds > 0 ? T.a : T.t3 }}>{p.custoAds == null ? '—' : p.custoAds > 0 ? `− ${brl(p.custoAds)}` : brl(0)}</td>
                        <td style={{ ...cellNum, color: (p.temCusto && p.lucroPosAds != null) ? ((p.lucroPosAds as number) >= 0 ? T.g : T.r) : T.t3 }}>{(p.temCusto && p.lucroPosAds != null) ? brl(p.lucroPosAds as number) : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{(p.temCusto && p.mpa != null) ? <Pill kind={pillKind(p.mpa as number)}>{pc(p.mpa as number)}</Pill> : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}><ZoomBtn onClick={() => setDetail(p)} /></td>
                      </tr>
                    )
                  })}
                </TableH>
              ) : novo ? (
                <div className="ouro-cartao"><VazioOuro icone={IcOuro.caixa} titulo={`Nenhuma venda em ${perLabel.toLowerCase()}`} texto="Troque o período no canto superior direito." /></div>
              ) : (
                <div style={{ padding: '40px 24px', textAlign: 'center' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, color: T.t3, fontSize: 13 }}>
                  Nenhuma venda em {perLabel.toLowerCase()}. Troque o período no canto superior direito.
                </div>
              )}
              <div className={novo ? o.nota : undefined} style={novo ? undefined : { fontSize: 10.5, color: T.t4, marginTop: 9, lineHeight: 1.6 }}>
                Lucro e Margem aparecem só nos produtos com custo cadastrado. As colunas de <strong>Ads</strong> (Custo Ads, Lucro pós ADS, MPA) vêm do <strong>Mercado Ads</strong> real da sua conta — item sem anúncio no período aparece como <strong>R$ 0,00</strong> medido (não como valor desconhecido). Clique no <i className="ti ti-eye" style={{ fontSize: 13, color: T.gold }} /> pra ver a conta completa do produto.
              </div>
              {/* Sangria de Ads também no Resumo (igual à Amazon): gasto em item que não vendeu. */}
              {(dre.adsSangria?.total || 0) > 0 && novo && (
                <AvisoOuro ic="ti-droplet-off" tom="var(--a)" style={{ marginTop: 16 }}>
                  <strong className="ml-money" style={{ color: T.a }}>{brl(dre.adsSangria?.total || 0)}</strong> em Mercado Ads foram para produtos que <strong>não venderam</strong> no período — gasto que não virou receita.
                  Veja quais na aba <button onClick={() => irGrupo('anuncio')} className={o.linkOuro}>Ads</button>.
                </AvisoOuro>
              )}
              {(dre.adsSangria?.total || 0) > 0 && !novo && (
                <div style={{ marginTop: 14, fontSize: 12, color: T.t2, background: tint(T.a, 7), border: `1px solid ${tint(T.a, 30)}`, borderRadius: 12, padding: '11px 14px', display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                  <i className="ti ti-droplet-off" style={{ fontSize: 16, color: T.a, marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
                  <div>
                    <strong className="ml-money" style={{ color: T.a }}>{brl(dre.adsSangria?.total || 0)}</strong> em Mercado Ads foram para produtos que <strong>não venderam</strong> no período — gasto que não virou receita.
                    Veja quais na aba <button onClick={() => irGrupo('anuncio')} style={{ background: 'none', border: 'none', padding: 0, color: T.gold, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 12, textDecoration: 'underline' }}>Ads</button>.
                  </div>
                </div>
              )}
            </>
          )}

          {/* ── PEDIDOS ── cada pedido é um CARTÃO, cada item uma linha com foto ── */}
          {tab === 'estoque' && <EstoqueMl />}
          {tab === 'repasse' && <RepassesMl periodo={periodo} customRange={customRange} perLabel={perLabel} />}

          {tab === 'pedidos' && (
            dre.pedidos.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column' as const, gap: novo ? 12 : 10 }}>
                {novo && <SecaoOuro kicker={perLabel} titulo="Pedidos, um a um" extra={`${dre.pedidos.length} pedido${dre.pedidos.length === 1 ? '' : 's'}`} />}
                {dre.vendas > dre.pedidos.length && (
                  <div className={novo ? o.nota : undefined} style={novo ? { marginTop: -6 } : { fontSize: 11.5, color: T.t3 }}>Mostrando os {dre.pedidos.length} pedidos mais recentes de {dre.vendas} no período — os números do Resumo somam todos.</div>
                )}
                {dre.pedidos.map(o => (
                  <div key={o.orderId} className={novo ? oc.pedido : undefined} style={novo ? undefined : { background: T.card, border: `1px solid ${T.line}`, borderRadius: 14, boxShadow: 'var(--elev1)', overflow: 'hidden' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: novo ? '13px 18px' : '10px 14px', borderBottom: `1px solid ${tint(T.line, 70)}`, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 9.5, fontWeight: 700, color: T.g, background: tint(T.g, 12), border: `1px solid ${tint(T.g, 30)}`, borderRadius: 5, padding: '2px 7px' }}>
                        {o.status === 'delivered' ? 'entregue' : o.status === 'shipped' ? 'enviado' : 'pago'}
                      </span>
                      <span style={{ fontSize: 12, color: T.t2, fontWeight: 600 }}>
                        {new Date(o.data).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })}
                        <span style={{ color: T.t4, fontWeight: 400 }}> · {new Date(o.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>
                      </span>
                      <span style={novo ? { fontFamily: 'var(--tg-mono)', fontSize: 10.5, letterSpacing: '0.06em', color: T.t3 } : { fontSize: 10, color: T.t4 }}>#{o.orderId}</span>
                      <span className="ml-money" style={novo ? { marginLeft: 'auto', fontFamily: 'var(--tg-display)', fontStretch: '106%', fontSize: 15, fontWeight: 800, letterSpacing: '-0.01em', fontVariantNumeric: 'tabular-nums' as const, color: (o.liquido ?? 0) >= 0 ? T.g : T.r } : { marginLeft: 'auto', fontSize: 12.5, fontWeight: 800, color: (o.liquido ?? 0) >= 0 ? T.g : T.r }}>
                        {o.liquido != null ? `você recebe ${brl(o.liquido)}` : brl(o.receita)}
                      </span>
                    </div>
                    {o.itens.map((it, i) => {
                      const prod = dre.produtos.find(p => p.itemId === it.itemId)   // clicar abre a conta completa do produto (igual à Amazon)
                      return (
                      <div key={`${it.itemId}-${i}`} onClick={prod ? () => setDetail(prod) : undefined}
                        title={prod ? 'Ver a conta completa deste produto' : undefined} className={novo ? oc.pedidoItem : undefined}
                        style={{ display: 'flex', alignItems: 'center', gap: 11, padding: novo ? '12px 18px' : '10px 14px', borderTop: i > 0 ? `1px solid ${tint(T.line, 50)}` : 'none', cursor: prod ? 'pointer' : 'default' }}>
                        <Thumb foto={it.foto} id={it.itemId} size={44} />
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ fontSize: 12.5, color: T.t1, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{it.titulo}</div>
                          <div style={{ fontSize: 10, color: T.t4, marginTop: 1 }}>{it.itemId}{it.qty > 1 ? ` · ${it.qty} un.` : ''}</div>
                        </div>
                        <div style={{ textAlign: 'right' as const, flexShrink: 0 }}>
                          <div className="ml-money" style={{ fontSize: 13, fontWeight: 700, color: T.t1, fontVariantNumeric: 'tabular-nums' as const }}>{brl(it.unitPrice * it.qty)}</div>
                          <div style={{ fontSize: 10, color: T.a }}>tarifa − {brl(it.tarifa)}</div>
                        </div>
                        {prod && <i className="ti ti-eye" style={{ fontSize: 15, color: T.gold, opacity: 0.7, flexShrink: 0 }} aria-hidden="true" />}
                      </div>
                    )})}
                    <div style={{ display: 'flex', gap: 16, justifyContent: 'flex-end', flexWrap: 'wrap', padding: novo ? '10px 18px' : '8px 14px', borderTop: `1px solid ${tint(T.line, 70)}`, background: novo ? 'rgba(255,200,61,.03)' : T.modal, fontSize: novo ? 12 : 11.5 }}>
                      <span style={{ color: T.t3 }}>Valor do anúncio <strong style={{ color: T.t1 }}>{brl(o.receita)}</strong></span>
                      {(o.freteComprador ?? 0) > 0 && (
                        <span style={{ color: T.t4 }} title="O comprador pagou este frete direto ao transportador. Não é sua receita — por isso não soma no faturamento nem no imposto.">Frete do comprador <strong style={{ color: T.t4 }}>{brl(o.freteComprador as number)}</strong> · repasse</span>
                      )}
                      <span style={{ color: T.t3 }}>Tarifa <strong style={{ color: T.a }}>− {brl(o.tarifa)}</strong></span>
                      <span style={{ color: T.t3 }}>Envio <strong style={{ color: o.envio != null ? T.a : T.t4 }}>{o.envio != null ? `− ${brl(o.envio)}` : 'medindo…'}</strong></span>
                    </div>
                  </div>
                ))}
              </div>
            ) : novo ? (
              <div className="ouro-cartao"><VazioOuro icone={IcOuro.caixa} titulo={`Nenhum pedido em ${perLabel.toLowerCase()}`} texto="Troque o período no canto superior direito." /></div>
            ) : (
              <div style={{ padding: '40px 24px', textAlign: 'center' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, color: T.t3, fontSize: 13 }}>
                Nenhum pedido em {perLabel.toLowerCase()}.
              </div>
            )
          )}

          {/* ── GERENCIAMENTO (Ajustes) ── onde se INFORMA o custo/imposto → lucro ── */}
          {tab === 'gerenc' && (
            dre.produtos.length > 0 ? (
              <>
                {novo ? (<>
                <AvisoOuro ic="ti-adjustments" tom="var(--gold)">
                  É aqui que o lucro fecha: informe o <strong>custo unitário</strong> de cada anúncio e a <strong>alíquota de imposto</strong>. O Oráculo já mede tarifa, envio e Ads — o custo do produto só você tem. Cada valor salva sozinho e recalcula o lucro na hora.
                </AvisoOuro>
                <CartaoOuro titulo="Imposto sobre a venda" style={{ marginBottom: 22 }}
                  extra={salvando ? <span style={{ fontFamily: 'var(--tg-mono)', fontSize: 10.5, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: T.t3, display: 'inline-flex', alignItems: 'center', gap: 6 }}><span className="ouro-gira" style={{ borderColor: 'rgba(255,200,61,.25)', borderTopColor: 'var(--ou-ouro)', width: 12, height: 12 }} aria-hidden="true" />salvando…</span> : undefined}>
                  <div className={oc.imposto}>
                    <label htmlFor="ml-imposto" className={oc.impostoCampo}>
                      <input id="ml-imposto" className="ouro-entrada" value={imposto} disabled={!impostoSalvo.pronto} onChange={e => salvarImposto(e.target.value)}
                        onFocus={e => e.currentTarget.select()}
                        inputMode="decimal" placeholder={String(dre.aliquota || 0)} />
                      <span style={{ fontFamily: 'var(--tg-display)', fontSize: 18, fontWeight: 800, color: T.t2 }}>%</span>
                    </label>
                    <span style={{ fontSize: 13, color: T.t3, lineHeight: 1.5, flex: '1 1 260px' }}>
                      {imposto.trim() === '' && dre.aliquota > 0
                        ? `herdado da Amazon (${dre.aliquota}%) — mude aqui pra usar outra alíquota só no ML`
                        : 'aplicado no lucro de todos os produtos. Vazio = herda o imposto da Amazon.'}
                    </span>
                  </div>
                </CartaoOuro>
                <SecaoOuro kicker={perLabel} titulo="Custo de cada anúncio" extra={`${dre.produtos.length} produto${dre.produtos.length === 1 ? '' : 's'}`} />
                </>) : (<>
                <div style={{ fontSize: 12, color: T.t2, background: tint(T.gold, 7), border: `1px solid ${tint(T.gold, 30)}`, borderRadius: 12, padding: '11px 14px', marginBottom: 12, display: 'flex', gap: 9, alignItems: 'flex-start' }}>
                  <i className="ti ti-adjustments" style={{ fontSize: 16, color: T.gold, marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
                  <div>É aqui que o lucro fecha: informe o <strong>custo unitário</strong> de cada anúncio e a <strong>alíquota de imposto</strong>. O Oráculo já mede tarifa, envio e Ads — o custo do produto só você tem. Cada valor salva sozinho e recalcula o lucro na hora.</div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap', background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '10px 14px', boxShadow: 'var(--elev1)' }}>
                  <i className="ti ti-receipt-tax" style={{ fontSize: 16, color: T.a }} aria-hidden="true" />
                  <label htmlFor="ml-imposto" style={{ fontSize: 12.5, color: T.t2, fontWeight: 600 }}>Imposto sobre a venda</label>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                    <input id="ml-imposto" value={imposto} disabled={!impostoSalvo.pronto} onChange={e => salvarImposto(e.target.value)}
                      onFocus={e => e.currentTarget.select()}
                      inputMode="decimal" placeholder={String(dre.aliquota || 0)}
                      style={{ width: 64, textAlign: 'right' as const, background: T.modal, border: `1px solid ${T.line}`, borderRadius: 8, padding: '6px 8px', fontSize: 13, color: T.t1, outline: 'none', fontVariantNumeric: 'tabular-nums' as const }} />
                    <span style={{ fontSize: 13, color: T.t3, fontWeight: 600 }}>%</span>
                  </div>
                  <span style={{ fontSize: 10.5, color: T.t4, lineHeight: 1.4 }}>
                    {imposto.trim() === '' && dre.aliquota > 0
                      ? `herdado da Amazon (${dre.aliquota}%) — mude aqui pra usar outra alíquota só no ML`
                      : 'aplicado no lucro de todos os produtos. Vazio = herda o imposto da Amazon.'}
                  </span>
                  {salvando && <span style={{ marginLeft: 'auto', fontSize: 11, color: T.t4, display: 'flex', alignItems: 'center', gap: 5 }}><i className="ti ti-loader-2" style={{ fontSize: 13 }} aria-hidden="true" /> salvando…</span>}
                </div>
                </>)}

                <TableH minWidth={920} head={[
                  { label: 'Produto', w: '26%' }, { label: 'Un.', right: true }, { label: 'Receita', right: true },
                  { label: 'Tarifa ML', right: true }, { label: 'Envio', right: true }, { label: 'Líquido', right: true },
                  { label: 'Custo un.', right: true }, { label: 'CMV', right: true }, { label: 'Lucro', right: true },
                ]}>
                  {dre.produtos.map(p => (
                    <tr key={p.itemId}>
                      <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                          <Thumb foto={p.foto} id={p.itemId} size={34} />
                          <div style={{ minWidth: 0 }}>
                            <div style={{ fontSize: 12.5, fontWeight: 500, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
                            <div style={{ fontSize: 10, color: T.t3 }}>{p.itemId} · {p.pedidos} pedido{p.pedidos === 1 ? '' : 's'}</div>
                          </div>
                        </div>
                      </td>
                      <td style={cellNum}>{p.qty}</td>
                      <td className="ml-money" style={{ ...cellNum, fontWeight: 600 }}>{brl(p.receita)}</td>
                      <td style={{ ...cellNum, color: T.a }}>− {brl(p.tarifa)}</td>
                      <td style={{ ...cellNum, color: p.envio != null ? T.a : T.t3 }}>{p.envio != null ? `− ${brl(p.envio)}` : '—'}{p.envioParcial && p.envio != null ? ' *' : ''}</td>
                      <td style={{ ...cellNum, fontWeight: 700, color: p.liquido != null ? (p.liquido >= 0 ? T.g : T.r) : T.t3 }}>{p.liquido != null ? brl(p.liquido) : '—'}</td>
                      <td style={{ padding: '6px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, border: `1px solid ${p.temCusto ? (novo ? 'rgba(255,200,61,.22)' : T.line) : tint(T.a, 40)}`, borderRadius: novo ? 10 : 8, padding: novo ? '6px 9px' : '3px 6px', background: novo ? 'var(--ou-sup1)' : T.modal }}>
                          <span style={{ fontSize: 10.5, color: T.t4 }}>R$</span>
                          <input value={custos[p.itemId] ?? ''} disabled={!custosSalvos.pronto} onChange={e => salvarCusto(p.itemId, e.target.value)}
                            onFocus={e => e.currentTarget.select()}
                            inputMode="decimal" placeholder="0,00" aria-label={`Custo unitário de ${p.titulo}`}
                            style={{ width: 60, textAlign: 'right' as const, background: 'transparent', border: 'none', outline: 'none', fontSize: 12.5, color: T.t1, fontVariantNumeric: 'tabular-nums' as const, fontFamily: 'inherit', cursor: 'text' }} />
                        </span>
                      </td>
                      <td style={{ ...cellNum, color: p.cmv != null ? T.a : T.t3 }}>{p.cmv != null ? `− ${brl(p.cmv)}` : '—'}</td>
                      <td style={{ ...cellNum, fontWeight: 700, color: p.lucroFinal == null ? T.t3 : !p.temCusto ? T.a : (p.lucroFinal >= 0 ? T.g : T.r) }}>
                        {p.lucroFinal == null ? '—' : `${!p.temCusto ? '≈ ' : ''}${brl(p.lucroFinal)}`}
                      </td>
                    </tr>
                  ))}
                </TableH>
                <div className={novo ? o.nota : undefined} style={novo ? undefined : { fontSize: 10.5, color: T.t4, marginTop: 9, lineHeight: 1.6 }}>
                  {dre.produtos.some(p => p.envioParcial) && (
                    <div>* produto com pedido de vários itens ou envio ainda sem custo — o líquido só aparece quando TODO o custo foi medido. Não rateamos envio entre produtos.</div>
                  )}
                  {dre.produtos.some(p => !p.temCusto) && (
                    <div><strong style={{ color: T.a }}>≈</strong> lucro <strong>otimista</strong>: falta cadastrar o custo do produto (entra na conta como zero). Preencha o custo unitário pra fechar o lucro.</div>
                  )}
                </div>
              </>
            ) : novo ? (
              <div className="ouro-cartao"><VazioOuro icone={IcOuro.calc} titulo={`Nenhum produto vendido em ${perLabel.toLowerCase()}`} texto="Os produtos aparecem aqui assim que venderem no período — aí é só informar o custo." /></div>
            ) : (
              <div style={{ padding: '40px 24px', textAlign: 'center' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, color: T.t3, fontSize: 13 }}>
                Nenhum produto vendido em {perLabel.toLowerCase()}.
              </div>
            )
          )}

          {/* ── POR PRODUTO (Resultado) ── o lucro de cada produto, leitura ── */}
          {tab === 'produtos' && (
            dre.produtos.length > 0 ? (
              <>
                {/* Mini-KPIs do período (chips do Analítico da Amazon) */}
                <div className={novo ? oc.chips : undefined} style={novo ? undefined : { display: 'flex', gap: 11, flexWrap: 'wrap' as const, marginBottom: 16 }}>
                  <Chip label="Faturamento do período" valor={brl(fat)} money />
                  <Chip label="Unidades" valor={String(dre.unidades)} />
                  <Chip label="Produtos vendidos" valor={String(dre.produtos.length)} />
                  <Chip label="Ticket médio" valor={brl(ticket)} money />
                  <Chip label="Margem média" valor={cm ? pc(margem) : '—'} cor={cm ? (margem >= 0 ? T.g : T.r) : T.t3} money />
                </div>
                {!cm && <div className={novo ? o.nota : undefined} style={novo ? { margin: '-4px 0 16px' } : { fontSize: 10.5, color: T.t3, marginBottom: 14 }}>A margem média aparece quando você informa os custos (CMV) em Gerenciamento.</div>}
                {(() => {
                  const eixo = cm ? eixoAbc : 'receita'
                  const btn = (on: boolean): React.CSSProperties => novo ? pilulaOuro(on) : ({ fontSize: 11.5, fontWeight: on ? 700 : 500, padding: '5px 12px', borderRadius: 20, cursor: 'pointer', fontFamily: 'inherit', background: on ? tint(T.gold, 15) : T.card, color: on ? T.gold : T.t2, border: `1px solid ${on ? tint(T.gold, 45) : T.line}` })
                  const pr = (n: number | null | undefined) => n == null ? null : Math.round(n * 100) / 100
                  const abc = classeAbcMl(dre.produtos, eixo)
                  const sufixo = perLabel.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\W+/g, '-').toLowerCase()
                  const csvProdutos = () => baixarCsvMl(`oraculo-ml-produtos-${sufixo}.csv`, csvMl(
                    ['Produto', 'Anúncio (MLB)', 'Curva ABC', 'Pedidos', 'Unidades', 'Faturado', 'Tarifa ML', 'Envio', 'Líquido ML', 'Imposto', 'CMV', 'Lucro', 'Margem %', 'Custo Ads', 'Lucro pós Ads'],
                    dre.produtos.map(p => [p.titulo, p.itemId, abc.get(p.itemId) || '', p.pedidos, p.qty, pr(p.receita), pr(p.tarifa), pr(p.envio), pr(p.liquido), pr(p.imposto), pr(p.cmv), p.temCusto ? pr(p.lucroFinal) : null,
                      p.temCusto && p.lucroFinal != null && p.receita > 0 ? pr(p.lucroFinal / p.receita * 100) : null, pr(p.custoAds), p.temCusto ? pr(p.lucroPosAds) : null])))
                  const csvPedidos = () => baixarCsvMl(`oraculo-ml-pedidos-${sufixo}.csv`, csvMl(
                    ['Data', 'Pedido', 'Status', 'Produto', 'Unidades', 'Valor', 'Tarifa ML', 'Envio', 'Líquido ML', 'Imposto', 'CMV', 'Lucro'],
                    [
                      // revisão 02/10: data em horário de Brasília (vinha "Thu Oct 01… GMT" em UTC) e nº do pedido como texto
                      // (16 dígitos — o Excel arredondava pra 15 e zerava o último).
                      ...dre.pedidos.map(o => [o.data ? new Date(o.data).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '', `="${o.orderId}"`, o.status, o.titulo, o.qty, pr(o.receita), pr(o.tarifa), pr(o.envio), pr(o.liquido), pr(o.imposto), pr(o.cmv), pr(o.lucroFinal)] as Array<string | number | null>),
                      ...(dre.vendas > dre.pedidos.length ? [[`⚠️ lista com os ${dre.pedidos.length} pedidos mais recentes de ${dre.vendas} — use um período menor pra exportar todos`] as Array<string | number | null>] : []),
                    ]))
                  const csvDre = () => baixarCsvMl(`oraculo-ml-dre-${sufixo}.csv`, csvMl(['Linha', 'Valor (R$)'], [
                    // revisão 02/10: "Faturado" (dre.receita) já vem SEM as devoluções — a 1ª linha é o bruto, pra fechar a conta.
                    ['Vendas (pedidos)', dre.vendas], ['Unidades', dre.unidades], ['Faturado bruto', pr(dre.receitaBruta ?? dre.receita)],
                    ['Devoluções', dre.devolucoes && dre.receitaBruta != null ? pr(-dre.devolucoes.valor) : null], ['Tarifa de venda', pr(-dre.tarifaVenda)], ['Envio (custo do vendedor)', pr(-dre.envio)],
                    ['Frete perdido em devoluções', dre.devolucoes ? pr(-dre.devolucoes.envioPerdido) : null],
                    ['Líquido Mercado Livre', pr(dre.liquidoML)], [`Imposto (${String(dre.aliquota).replace('.', ',')}%)`, pr(-dre.imposto)], ['CMV', cm ? pr(-dre.cmv) : null],
                    // sem custo cadastrado o lucro é "não sei" (a tela mostra —), não um número otimista
                    ['Lucro antes do Ads', cm ? pr(dre.lucroFinal) : null], ['Mercado Ads', dre.ads == null ? null : pr(-dre.ads)], ['Lucro pós Ads', cm ? pr(dre.lucroPosAds) : null],
                  ]))
                  return (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' as const, marginBottom: novo ? 16 : 12 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: novo ? 8 : 6, flexWrap: 'wrap' as const }}>
                        <span className={novo ? oc.pilulasRot : undefined} style={novo ? undefined : { fontSize: 11.5, color: T.t3, marginRight: 2 }}>Curva ABC por</span>
                        <button style={btn(eixo === 'receita')} onClick={() => setEixoAbc('receita')}>Faturamento</button>
                        <button style={{ ...btn(eixo === 'lucro'), opacity: cm ? 1 : 0.45, cursor: cm ? 'pointer' : 'not-allowed' }} disabled={!cm} title={cm ? '' : 'Cadastre o custo em Gerenciamento'} onClick={() => setEixoAbc('lucro')}>Lucro</button>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: novo ? 8 : 6, flexWrap: 'wrap' as const }}>
                        <span className={novo ? oc.pilulasRot : undefined} style={novo ? undefined : { fontSize: 11.5, color: T.t3, marginRight: 2 }}><i className="ti ti-download" /> Exportar CSV</span>
                        <button style={btn(false)} onClick={csvProdutos}>Produtos</button>
                        <button style={btn(false)} onClick={csvPedidos}>Pedidos</button>
                        <button style={btn(false)} onClick={csvDre}>DRE</button>
                      </div>
                    </div>
                  )
                })()}
                <TableH minWidth={1100} head={[
                  { label: 'Produto', w: '24%' }, { label: 'ABC' }, { label: 'Un.', right: true }, { label: 'Faturado', right: true },
                  { label: 'Líquido ML', right: true }, { label: 'Imposto', right: true }, { label: 'CMV', right: true },
                  { label: 'Lucro', right: true }, { label: 'Margem', right: true }, { label: 'Custo Ads', right: true },
                  { label: 'Lucro pós ADS', right: true }, { label: 'MPA', right: true }, { label: '', right: true, w: '48px' },
                ]}>
                  {(() => { const abcMap = classeAbcMl(dre.produtos, cm ? eixoAbc : 'receita'); return dre.produtos.map(p => {
                    const temLucro = p.temCusto && p.lucroFinal != null
                    const mrg = temLucro && p.receita > 0 ? (p.lucroFinal as number) / p.receita * 100 : null
                    const cls = abcMap.get(p.itemId) || null
                    const dg = cls ? diagAbc(cls, mrg, margemComCusto) : null
                    return (
                      <tr key={p.itemId}>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}` }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                            <Thumb foto={p.foto} id={p.itemId} size={34} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontSize: 12.5, fontWeight: 500, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
                              <div style={{ fontSize: 10, color: T.t3 }}>{p.itemId} · {p.pedidos} pedido{p.pedidos === 1 ? '' : 's'}</div>
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, whiteSpace: 'nowrap' as const }}>
                          {cls ? <span style={{ fontSize: 11, fontWeight: 800, padding: '2px 8px', borderRadius: 6, background: tint(cls === 'A' ? T.g : cls === 'B' ? T.gold : T.t3, 16), color: cls === 'A' ? T.g : cls === 'B' ? T.gold : T.t3 }}>{cls}</span> : <span style={{ color: T.t3 }}>—</span>}
                          {dg && <div style={{ fontSize: 9.5, fontWeight: 600, color: dg.cor, marginTop: 3 }}>{dg.rotulo}</div>}
                        </td>
                        <td style={cellNum}>{p.qty}</td>
                        <td className="ml-money" style={{ ...cellNum, fontWeight: 600 }}>{brl(p.receita)}</td>
                        <td style={{ ...cellNum, color: p.liquido != null ? T.g : T.t3 }}>{p.liquido != null ? brl(p.liquido) : '—'}</td>
                        <td style={{ ...cellNum, color: T.a }}>− {brl(p.imposto)}</td>
                        <td style={{ ...cellNum, color: p.cmv != null ? T.a : T.t3 }}>{p.cmv != null ? `− ${brl(p.cmv)}` : '—'}</td>
                        <td className="ml-money" style={{ ...cellNum, color: temLucro ? ((p.lucroFinal as number) >= 0 ? T.g : T.r) : T.t3 }}>{temLucro ? brl(p.lucroFinal as number) : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{mrg != null ? <Pill kind={pillKind(mrg)}>{pc(mrg)}</Pill> : '—'}</td>
                        <td style={{ ...cellNum, color: p.custoAds == null ? T.t3 : p.custoAds > 0 ? T.a : T.t3 }}>{p.custoAds == null ? '—' : p.custoAds > 0 ? `− ${brl(p.custoAds)}` : brl(0)}</td>
                        <td style={{ ...cellNum, color: (p.temCusto && p.lucroPosAds != null) ? ((p.lucroPosAds as number) >= 0 ? T.g : T.r) : T.t3 }}>{(p.temCusto && p.lucroPosAds != null) ? brl(p.lucroPosAds as number) : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{(p.temCusto && p.mpa != null) ? <Pill kind={pillKind(p.mpa as number)}>{pc(p.mpa as number)}</Pill> : '—'}</td>
                        <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}><ZoomBtn onClick={() => setDetail(p)} /></td>
                      </tr>
                    )
                  }) })()}
                </TableH>
                <div className={novo ? o.nota : undefined} style={novo ? undefined : { fontSize: 10.5, color: T.t4, marginTop: 9, lineHeight: 1.6 }}>
                  <strong>ABC</strong>: A = os produtos que somam 80% do {cm && eixoAbc === 'lucro' ? 'lucro' : 'faturamento'}, B = até 95%, C = o resto. O diagnóstico cruza a classe com a margem média dos produtos com custo ({margemComCusto != null ? pc(margemComCusto) : 'precisa de custo'}): <strong>Armadilha</strong> = vende muito e ganha pouco. Lucro, Margem e MPA aparecem nos produtos com custo cadastrado (informe em <button onClick={() => irGrupo('ajuste')} style={{ background: 'none', border: 'none', padding: 0, color: T.gold, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', fontSize: 10.5, textDecoration: 'underline' }}>Gerenciamento</button>). Clique no <i className="ti ti-eye" style={{ fontSize: 13, color: T.gold }} /> pra ver a conta completa.
                </div>
              </>
            ) : novo ? (
              <div className="ouro-cartao"><VazioOuro icone={IcOuro.grafico} titulo={`Nenhum produto vendido em ${perLabel.toLowerCase()}`} texto="Troque o período no canto superior direito." /></div>
            ) : (
              <div style={{ padding: '40px 24px', textAlign: 'center' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, color: T.t3, fontSize: 13 }}>
                Nenhum produto vendido em {perLabel.toLowerCase()}.
              </div>
            )
          )}

          {/* ── ADS no VISUAL NOVO ── mesmos dados/handlers do bloco antigo abaixo, só a apresentação muda ── */}
          {tab === 'ads' && novo && (
            dre.adsConnected ? (
              <>
                <SecaoOuro kicker={perLabel} titulo="Seus anúncios no período" />
                <div className={oc.kpisAds}>
                  <Kpi label="Valor em Ads" valor={dre.ads == null ? '—' : brl(dre.ads)} cor="var(--ou-ouro)" legenda="gasto real, não estimativa"
                    ajuda="Gasto REAL de Mercado Ads no período, somado dos seus anúncios. Não é estimativa." />
                  <Kpi label="Faturamento" valor={brl(fat)} cor="var(--ou-azul)" legenda="total do período, com e sem anúncio"
                    ajuda="O valor dos anúncios (preço × unidades) nos pedidos válidos do período. O frete pago pelo comprador é repasse ao transportador — não entra. Pedido cancelado também não (o painel do ML soma cancelado em 'vendas brutas')." />
                  <Kpi label="TACOS" valor={dre.tacos == null ? '—' : pc(dre.tacos)} cor="var(--ou-vio)" legenda="Ads ÷ faturamento"
                    ajuda="Ads ÷ faturamento. Quanto do que você vendeu foi pro anúncio." />
                  <Kpi label="Lucro bruto pós ADS" valor={(dre.lucroPosAds == null || !cm) ? '—' : brl(dre.lucroPosAds)} cor={dre.lucroPosAds != null && dre.lucroPosAds < 0 ? T.r : T.g}
                    legenda={cm ? 'lucro bruto − Ads' : 'cadastre o custo pra ver'}
                    ajuda="Lucro Bruto − gasto de Mercado Ads. O que de fato sobrou depois do anúncio." />
                  <Kpi label="MPA" valor={(dre.mpa == null || !cm) ? '—' : pc(dre.mpa)} cor={T.g} legenda={cm ? 'margem pós-anúncio' : 'cadastre o custo pra ver'}
                    ajuda="Margem Pós-Anúncio: lucro pós ads ÷ faturamento." />
                </div>

                {/* Piloto NEO — mesmas campanhas, mesma ação (aplicarMl), mesmos textos */}
                {pilotoMl?.campanhas?.length > 0 && (() => {
                  const ACAO: Record<string, { lbl: string; cor: string; ic: string }> = {
                    'pausar': { lbl: 'pausar', cor: T.r, ic: 'ti-player-pause' },
                    'baixar-meta': { lbl: 'baixar meta', cor: T.a, ic: 'ti-arrow-down-right' },
                    'subir-orcamento': { lbl: 'escalar', cor: T.g, ic: 'ti-trending-up' },
                    'cadastrar-custo': { lbl: 'cadastrar custo', cor: T.gold, ic: 'ti-alert-triangle' },
                    'manter': { lbl: 'saudável', cor: T.t3, ic: 'ti-check' },
                  }
                  const corMpa = (m: number | null) => m == null ? T.t3 : m < 0 ? T.r : T.g
                  return (
                    <section className={oc.neo}>
                      <div className={oc.neoTopo}>
                        <span className={oc.neoIc} aria-hidden="true"><i className="ti ti-wand" /></span>
                        <div style={{ minWidth: 0 }}>
                          <span className={oc.secKicker} style={{ marginBottom: 0 }}>Piloto NEO · Mercado Ads</span>
                          <h3 className={oc.neoTitulo}>O NEO de olho nas suas <em>campanhas</em></h3>
                        </div>
                        <span className={oc.neoSelo}>recomenda · nada aplicado</span>
                      </div>
                      <p className={oc.neoTexto}>
                        No ML o NEO mira <b>ROI</b>, não faixa de ACOS. A régua é a sua margem: <b>MPA = margem − ACOS</b>. Acima da margem = prejuízo (baixa a meta ou pausa); com folga = escala. Janela: últimos 30 dias.
                        {pilotoMl.totais?.precisamAcao > 0 && <> <b style={{ color: T.r }}>{pilotoMl.totais.precisamAcao} precisam de ação.</b></>}
                      </p>
                      <div className={oc.camps}>
                        {pilotoMl.campanhas.map((c: any) => {
                          const a = ACAO[c.acao] || ACAO['manter']
                          const aplicavel = ['pausar', 'baixar-meta', 'subir-orcamento'].includes(c.acao)
                          return (
                            <div key={c.id} className={oc.camp}>
                              <div className={oc.campNome}>
                                <b>{c.nome}</b>
                                <span>{c.status === 'active' ? 'ativa' : c.status} · gasto <span className="ml-money" style={{ display: 'inline', margin: 0 }}>{brl(c.gasto)}</span> · vendas <span className="ml-money" style={{ display: 'inline', margin: 0 }}>{brl(c.vendas)}</span></span>
                              </div>
                              <div className={oc.campMetr}>
                                <div>
                                  <div className={oc.campRot}>ACOS real</div>
                                  <div className={oc.campVal} style={{ color: T.t2 }}>{c.acos == null ? (c.gasto > 0 ? 's/ venda' : '—') : pc(c.acos)}</div>
                                </div>
                                <div>
                                  <div className={oc.campRot}>Margem</div>
                                  <div className={oc.campVal} style={{ color: c.margem == null ? T.gold : T.t2 }}>{c.margem == null ? 's/ custo' : pc(c.margem)}</div>
                                </div>
                                <div>
                                  <div className={oc.campRot}>MPA</div>
                                  <div className={oc.campVal} style={{ color: corMpa(c.mpa) }}>{c.mpa == null ? '—' : (c.mpa > 0 ? '+' : '') + pc(c.mpa)}</div>
                                </div>
                              </div>
                              <div className={oc.acao} style={{ ['--tom' as string]: a.cor } as React.CSSProperties}>
                                <i className={`ti ${a.ic}`} aria-hidden="true" />
                                <div>
                                  <b>{a.lbl}</b>
                                  {(c.sugestao?.acosAlvoNovo != null || c.sugestao?.orcamentoNovo != null) && (
                                    <small>
                                      {c.sugestao.acosAlvoNovo != null && <>ROAS objetivo {roasTxt(c.roasAlvo, c.acosAlvo)} → <b>{roasTxt(c.sugestao.roasAlvoNovo, c.sugestao.acosAlvoNovo)}</b> <span style={{ opacity: .75 }}>(ACOS {c.acosAlvo != null ? pc(c.acosAlvo) : '—'} → {pc(c.sugestao.acosAlvoNovo)})</span></>}
                                      {c.sugestao.orcamentoNovo != null && <>orç {c.orcamentoDiario != null ? brl(c.orcamentoDiario) : '—'} → <b>{brl(c.sugestao.orcamentoNovo)}</b></>}
                                    </small>
                                  )}
                                </div>
                              </div>
                              <div className={oc.campLado}>
                                {!pilotoMl.podeAplicar && aplicavel && (
                                  <span style={{ fontSize: 11.5, color: T.t3, textAlign: 'right' as const }}>{c.acao === 'baixar-meta' ? <>no Mercado Ads: lápis do <b>ROAS Objetivo</b> → {roasTxt(c.sugestao?.roasAlvoNovo, c.sugestao?.acosAlvoNovo)}</> : 'ajuste no painel do Mercado Ads'}</span>
                                )}
                                {pilotoMl.podeAplicar && aplicavel && (
                                  <>
                                    <button onClick={() => aplicarMl(c)} disabled={aplicandoMl === c.id} className={oc.aplicar} style={{ ['--tom' as string]: a.cor } as React.CSSProperties}>
                                      {aplicandoMl === c.id ? 'aplicando…' : 'aplicar'}
                                    </button>
                                    {feedbackMl && feedbackMl.id === c.id && (
                                      <span style={{ fontSize: 11.5, fontWeight: 600, color: feedbackMl.ok ? T.g : T.r, maxWidth: 150 }}>{feedbackMl.msg}</span>
                                    )}
                                  </>
                                )}
                              </div>
                            </div>
                          )
                        })}
                      </div>
                      <div className={oc.neoRodape}>
                        <b>Admin</b> · o NEO recomenda e você aplica em 1 clique — cada ação confirma o de/para, respeita os limites de segurança, relê a campanha pra conferir e vai pra auditoria. Só na sua conta enquanto o ML está em teste.
                      </div>
                    </section>
                  )
                })()}

                {/* Sangria: gasto em item que NÃO vendeu no período */}
                {(dre.adsSangria?.total || 0) > 0 && (
                  <AvisoOuro ic="ti-droplet-off" tom="var(--a)" style={{ marginBottom: 22 }}>
                    <strong className="ml-money" style={{ color: T.a }}>{brl(dre.adsSangria?.total || 0)}</strong> em anúncios foram para produtos que <strong>não venderam</strong> no período. É gasto real que não virou receita nenhuma — vale revisar ou pausar essas campanhas.
                    {(dre.adsSangria?.itens || []).length > 0 && (
                      <div className={oc.sangriaLista}>
                        {(dre.adsSangria?.itens || []).map(it => (
                          <div key={it.itemId} className={oc.sangriaItem}>
                            <Thumb foto={it.foto} id={it.itemId} size={34} />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 13, color: T.t1, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{it.titulo}</div>
                              <div style={{ fontFamily: 'var(--tg-mono)', fontSize: 10, letterSpacing: '0.06em', color: T.t3 }}>{it.itemId}</div>
                            </div>
                            <span className="ml-money" style={{ fontFamily: 'var(--tg-display)', fontStretch: '106%', fontSize: 15, fontWeight: 800, color: T.a, fontVariantNumeric: 'tabular-nums' as const }}>− {brl(it.gasto)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </AvisoOuro>
                )}

                {/* Gasto por produto anunciado (o que vendeu, com retorno) */}
                {dre.produtos.some(p => (p.custoAds || 0) > 0) ? (
                  <>
                    <SecaoOuro kicker="gasto × retorno" titulo="Produtos anunciados que venderam" />
                    <TableH minWidth={720} head={[
                      { label: 'Produto', w: '34%' }, { label: 'Faturado', right: true }, { label: 'Gasto Ads', right: true },
                      { label: 'Lucro pós ADS', right: true }, { label: 'MPA', right: true },
                    ]}>
                      {dre.produtos.filter(p => (p.custoAds || 0) > 0).sort((a, b) => (b.custoAds || 0) - (a.custoAds || 0)).map(p => (
                        <tr key={p.itemId}>
                          <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}` }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                              <Thumb foto={p.foto} id={p.itemId} size={34} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 500, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
                                <div style={{ fontSize: 10, color: T.t3 }}>{p.itemId}</div>
                              </div>
                            </div>
                          </td>
                          <td className="ml-money" style={{ ...cellNum, fontWeight: 600 }}>{brl(p.receita)}</td>
                          <td className="ml-money" style={{ ...cellNum, color: T.a }}>− {brl(p.custoAds as number)}</td>
                          <td className="ml-money" style={{ ...cellNum, color: (p.temCusto && p.lucroPosAds != null) ? ((p.lucroPosAds as number) >= 0 ? T.g : T.r) : T.t3 }}>{(p.temCusto && p.lucroPosAds != null) ? brl(p.lucroPosAds as number) : '—'}</td>
                          <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{(p.temCusto && p.mpa != null) ? <Pill kind={pillKind(p.mpa as number)}>{pc(p.mpa as number)}</Pill> : '—'}</td>
                        </tr>
                      ))}
                    </TableH>
                    <div className={oc.nota}>Lucro pós ADS e MPA aparecem nos produtos com custo cadastrado.</div>
                  </>
                ) : (
                  (dre.adsSangria?.total || 0) === 0 && (
                    <div className="ouro-cartao"><VazioOuro icone={IcOuro.alvo} titulo={`Nenhum gasto de Mercado Ads medido em ${perLabel.toLowerCase()}`} texto="Quando houver gasto de anúncio no período, ele aparece aqui por produto — com dado real, nunca estimado." /></div>
                  )
                )}
              </>
            ) : (
              <div className="ouro-cartao">
                <VazioOuro icone={IcOuro.alvo} titulo="Sem Mercado Ads no período"
                  texto={<>Sua conta não tem <strong>Mercado Ads</strong> ativo (ou sem gasto no período). Quando houver anúncio, o gasto por produto, o TACOS e o lucro pós-anúncio aparecem aqui — com dado real, nunca estimado.</>} />
              </div>
            )
          )}

          {/* ── ADS (Mercado Ads) ── quanto o anúncio custou e o que trouxe ── */}
          {tab === 'ads' && !novo && (
            dre.adsConnected ? (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 13, marginBottom: 16 }}>
                  <Kpi label="Valor em Ads" valor={dre.ads == null ? '—' : brl(dre.ads)} cor={T.a}
                    ajuda="Gasto REAL de Mercado Ads no período, somado dos seus anúncios. Não é estimativa." />
                  <Kpi label="TACOS" valor={dre.tacos == null ? '—' : pc(dre.tacos)} cor={T.a}
                    ajuda="Ads ÷ faturamento. Quanto do que você vendeu foi pro anúncio." />
                  <Kpi label="Lucro bruto pós ADS" valor={(dre.lucroPosAds == null || !cm) ? '—' : brl(dre.lucroPosAds)} cor={dre.lucroPosAds != null && dre.lucroPosAds < 0 ? T.r : T.g}
                    ajuda="Lucro Bruto − gasto de Mercado Ads. O que de fato sobrou depois do anúncio." />
                  <Kpi label="MPA" valor={(dre.mpa == null || !cm) ? '—' : pc(dre.mpa)} cor={T.g}
                    ajuda="Margem Pós-Anúncio: lucro pós ads ÷ faturamento." />
                </div>

                {/* 🔮 PILOTO NEO (ver: todos desde 01/10 · aplicar: admin) — recomendação de ROI por campanha (MPA = margem − ACOS) */}
                {pilotoMl?.campanhas?.length > 0 && (() => {
                  const ACAO: Record<string, { lbl: string; cor: string; ic: string }> = {
                    'pausar': { lbl: 'pausar', cor: T.r, ic: 'ti-player-pause' },
                    'baixar-meta': { lbl: 'baixar meta', cor: T.a, ic: 'ti-arrow-down-right' },
                    'subir-orcamento': { lbl: 'escalar', cor: T.g, ic: 'ti-trending-up' },
                    'cadastrar-custo': { lbl: 'cadastrar custo', cor: T.gold, ic: 'ti-alert-triangle' },
                    'manter': { lbl: 'saudável', cor: T.t3, ic: 'ti-check' },
                  }
                  const corMpa = (m: number | null) => m == null ? T.t3 : m < 0 ? T.r : T.g
                  return (
                    <div style={{ background: T.card, border: `1.5px solid ${tint(T.gold, 26)}`, borderRadius: 16, padding: '15px 16px', marginBottom: 16, boxShadow: 'var(--elev1)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' as const, marginBottom: 4 }}>
                        <i className="ti ti-wand" style={{ fontSize: 18, color: T.gold }} aria-hidden="true" />
                        <span style={{ fontSize: 15, fontWeight: 800, color: T.t1, letterSpacing: '-0.01em' }}>Piloto NEO · Mercado Ads</span>
                        <span style={{ fontSize: 9.5, fontWeight: 700, color: T.t3, background: tint(T.t3, 12), padding: '3px 9px', borderRadius: 99, textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>recomenda · nada aplicado</span>
                      </div>
                      <div style={{ fontSize: 11.5, color: T.t3, marginBottom: 12, lineHeight: 1.5 }}>
                        No ML o NEO mira <b style={{ color: T.t2 }}>ROI</b>, não faixa de ACOS. A régua é a sua margem: <b style={{ color: T.t2 }}>MPA = margem − ACOS</b>. Acima da margem = prejuízo (baixa a meta ou pausa); com folga = escala. Janela: últimos 30 dias.
                        {pilotoMl.totais?.precisamAcao > 0 && <> <b style={{ color: T.r }}>{pilotoMl.totais.precisamAcao} precisam de ação.</b></>}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 8 }}>
                        {pilotoMl.campanhas.map((c: any) => {
                          const a = ACAO[c.acao] || ACAO['manter']
                          return (
                            <div key={c.id} style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' as const, background: T.line2, border: `1px solid ${T.line}`, borderRadius: 11, padding: '10px 13px' }}>
                              <div style={{ minWidth: 150, flex: 1 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 600, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{c.nome}</div>
                                <div style={{ fontSize: 10, color: T.t4, marginTop: 1 }}>{c.status === 'active' ? 'ativa' : c.status} · gasto {brl(c.gasto)} · vendas {brl(c.vendas)}</div>
                              </div>
                              <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' as const, fontVariantNumeric: 'tabular-nums' as const }}>
                                <div style={{ textAlign: 'center' as const }}>
                                  <div style={{ fontSize: 9, color: T.t4, textTransform: 'uppercase' as const, letterSpacing: '0.03em' }}>ACOS real</div>
                                  <div style={{ fontSize: 12.5, fontWeight: 700, color: T.t2 }}>{c.acos == null ? (c.gasto > 0 ? 's/ venda' : '—') : pc(c.acos)}</div>
                                </div>
                                <div style={{ textAlign: 'center' as const }}>
                                  <div style={{ fontSize: 9, color: T.t4, textTransform: 'uppercase' as const, letterSpacing: '0.03em' }}>Margem</div>
                                  <div style={{ fontSize: 12.5, fontWeight: 700, color: c.margem == null ? T.gold : T.t2 }}>{c.margem == null ? 's/ custo' : pc(c.margem)}</div>
                                </div>
                                <div style={{ textAlign: 'center' as const }}>
                                  <div style={{ fontSize: 9, color: T.t4, textTransform: 'uppercase' as const, letterSpacing: '0.03em' }}>MPA</div>
                                  <div style={{ fontSize: 13, fontWeight: 800, color: corMpa(c.mpa) }}>{c.mpa == null ? '—' : (c.mpa > 0 ? '+' : '') + pc(c.mpa)}</div>
                                </div>
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 7, background: tint(a.cor, 10), border: `1px solid ${tint(a.cor, 26)}`, borderRadius: 9, padding: '6px 11px', minWidth: 132 }}>
                                <i className={`ti ${a.ic}`} style={{ fontSize: 15, color: a.cor }} aria-hidden="true" />
                                <div>
                                  <div style={{ fontSize: 12, fontWeight: 800, color: a.cor, textTransform: 'capitalize' as const }}>{a.lbl}</div>
                                  {(c.sugestao?.acosAlvoNovo != null || c.sugestao?.orcamentoNovo != null) && (
                                    <div style={{ fontSize: 10, color: T.t3 }}>
                                      {c.sugestao.acosAlvoNovo != null && <>ROAS objetivo {roasTxt(c.roasAlvo, c.acosAlvo)} → <b style={{ color: T.t2 }}>{roasTxt(c.sugestao.roasAlvoNovo, c.sugestao.acosAlvoNovo)}</b> (ACOS {c.acosAlvo != null ? pc(c.acosAlvo) : '—'} → {pc(c.sugestao.acosAlvoNovo)})</>}
                                      {c.sugestao.orcamentoNovo != null && <>orç {c.orcamentoDiario != null ? brl(c.orcamentoDiario) : '—'} → <b style={{ color: T.t2 }}>{brl(c.sugestao.orcamentoNovo)}</b></>}
                                    </div>
                                  )}
                                </div>
                              </div>
                              {!pilotoMl.podeAplicar && ['pausar', 'baixar-meta', 'subir-orcamento'].includes(c.acao) && (
                                <span style={{ fontSize: 10.5, color: T.t3, maxWidth: 160, textAlign: 'right' as const }}>{c.acao === 'baixar-meta' ? <>no Mercado Ads: lápis do <b>ROAS Objetivo</b> → {roasTxt(c.sugestao?.roasAlvoNovo, c.sugestao?.acosAlvoNovo)}</> : 'ajuste no painel do Mercado Ads'}</span>
                              )}
                              {pilotoMl.podeAplicar && ['pausar', 'baixar-meta', 'subir-orcamento'].includes(c.acao) && (
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                  <button onClick={() => aplicarMl(c)} disabled={aplicandoMl === c.id}
                                    style={{ fontSize: 11.5, fontWeight: 700, color: '#fff', background: a.cor, border: 'none', borderRadius: 8, padding: '7px 13px', cursor: aplicandoMl === c.id ? 'default' : 'pointer', fontFamily: 'inherit', opacity: aplicandoMl === c.id ? 0.6 : 1, whiteSpace: 'nowrap' as const }}>
                                    {aplicandoMl === c.id ? 'aplicando…' : 'aplicar'}
                                  </button>
                                  {feedbackMl && feedbackMl.id === c.id && (
                                    <span style={{ fontSize: 10.5, fontWeight: 600, color: feedbackMl.ok ? T.g : T.r, maxWidth: 150 }}>{feedbackMl.msg}</span>
                                  )}
                                </div>
                              )}
                            </div>
                          )
                        })}
                      </div>
                      <div style={{ fontSize: 10.5, color: T.t4, marginTop: 11, lineHeight: 1.5 }}>
                        <b style={{ color: T.t3 }}>Admin</b> · o NEO recomenda e você aplica em 1 clique — cada ação confirma o de/para, respeita os limites de segurança, relê a campanha pra conferir e vai pra auditoria. Só na sua conta enquanto o ML está em teste.
                      </div>
                    </div>
                  )
                })()}

                {/* Sangria: gasto em item que NÃO vendeu no período */}
                {(dre.adsSangria?.total || 0) > 0 && (
                  <div style={{ background: tint(T.a, 7), border: `1px solid ${tint(T.a, 30)}`, borderRadius: 14, padding: '13px 16px', marginBottom: 16 }}>
                    <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', marginBottom: dre.adsSangria?.itens?.length ? 10 : 0 }}>
                      <i className="ti ti-droplet-off" style={{ fontSize: 17, color: T.a, marginTop: 1, flexShrink: 0 }} aria-hidden="true" />
                      <div style={{ fontSize: 12.5, color: T.t2 }}>
                        <strong style={{ color: T.a }}>{brl(dre.adsSangria?.total || 0)}</strong> em anúncios foram para produtos que <strong>não venderam</strong> no período. É gasto real que não virou receita nenhuma — vale revisar ou pausar essas campanhas.
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 6 }}>
                      {(dre.adsSangria?.itens || []).map(it => (
                        <div key={it.itemId} style={{ display: 'flex', alignItems: 'center', gap: 10, background: T.card, border: `1px solid ${T.line}`, borderRadius: 10, padding: '7px 11px' }}>
                          <Thumb foto={it.foto} id={it.itemId} size={30} />
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div style={{ fontSize: 12, color: T.t1, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{it.titulo}</div>
                            <div style={{ fontSize: 9.5, color: T.t4 }}>{it.itemId}</div>
                          </div>
                          <span style={{ fontSize: 12.5, fontWeight: 700, color: T.a, fontVariantNumeric: 'tabular-nums' as const }}>− {brl(it.gasto)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Gasto por produto anunciado (o que vendeu, com retorno) */}
                {dre.produtos.some(p => (p.custoAds || 0) > 0) ? (
                  <>
                    <div style={{ fontSize: 14, fontWeight: 700, color: T.t1, margin: '2px 0 10px' }}>Produtos anunciados que venderam</div>
                    <TableH minWidth={720} head={[
                      { label: 'Produto', w: '34%' }, { label: 'Faturado', right: true }, { label: 'Gasto Ads', right: true },
                      { label: 'Lucro pós ADS', right: true }, { label: 'MPA', right: true },
                    ]}>
                      {dre.produtos.filter(p => (p.custoAds || 0) > 0).sort((a, b) => (b.custoAds || 0) - (a.custoAds || 0)).map(p => (
                        <tr key={p.itemId}>
                          <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}` }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                              <Thumb foto={p.foto} id={p.itemId} size={34} />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontSize: 12.5, fontWeight: 500, color: T.t1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' as const }}>{p.titulo}</div>
                                <div style={{ fontSize: 10, color: T.t3 }}>{p.itemId}</div>
                              </div>
                            </div>
                          </td>
                          <td className="ml-money" style={{ ...cellNum, fontWeight: 600 }}>{brl(p.receita)}</td>
                          <td style={{ ...cellNum, color: T.a }}>− {brl(p.custoAds as number)}</td>
                          <td style={{ ...cellNum, color: (p.temCusto && p.lucroPosAds != null) ? ((p.lucroPosAds as number) >= 0 ? T.g : T.r) : T.t3 }}>{(p.temCusto && p.lucroPosAds != null) ? brl(p.lucroPosAds as number) : '—'}</td>
                          <td style={{ padding: '9px 8px', borderTop: `1px solid ${T.line}`, textAlign: 'right' }}>{(p.temCusto && p.mpa != null) ? <Pill kind={pillKind(p.mpa as number)}>{pc(p.mpa as number)}</Pill> : '—'}</td>
                        </tr>
                      ))}
                    </TableH>
                  </>
                ) : (
                  (dre.adsSangria?.total || 0) === 0 && (
                    <div style={{ padding: '30px 24px', textAlign: 'center' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 16, color: T.t3, fontSize: 13 }}>
                      Nenhum gasto de Mercado Ads medido em {perLabel.toLowerCase()}.
                    </div>
                  )
                )}
              </>
            ) : (
              <div style={{ maxWidth: 520, margin: '10px auto', textAlign: 'center' as const, padding: '30px 20px', background: T.card, border: `1px solid ${T.line}`, borderRadius: 16 }}>
                <i className="ti ti-speakerphone" style={{ fontSize: 26, color: T.gold, display: 'block', marginBottom: 10 }} aria-hidden="true" />
                <div style={{ fontSize: 13.5, color: T.t2, lineHeight: 1.7 }}>
                  Sua conta não tem <strong>Mercado Ads</strong> ativo (ou sem gasto no período). Quando houver anúncio, o gasto por produto, o TACOS e o lucro pós-anúncio aparecem aqui — com dado real, nunca estimado.
                </div>
              </div>
            )
          )}
        </>
      )}

      {detail && dre && (
        <ProdutoDetalhe produto={detail} pedidos={dre.pedidos} aliquota={dre.aliquota}
          custoUn={custos[detail.itemId] ? lerNumeroBR(custos[detail.itemId]) : null}
          onClose={() => setDetail(null)} />
      )}
    </div>
    </NovoCtx.Provider>
  )
}


// ── 01/10 — ESTOQUE FULL do ML (paridade com o Estoque FBA da Amazon) ─────────────────────────────────────────
type ItemEst = { itemId: string; titulo: string; foto: string | null; status: string; full: boolean; logistica: string | null
  disponivel: number | null; naoDisponivel: number | null; motivosNaoDisponivel: Array<{ status: string; quantidade: number }>
  vendidos30: number; vendaDia: number; coberturaDias: number | null; alerta: 'ruptura' | 'acabando' | 'parado' | null }
// ── REPASSES (01/10) — o que o Mercado Pago já liberou + a agenda do que vai cair ─────────────────
function RepassesMl({ periodo, customRange, perLabel }: { periodo: string; customRange: { from: string; to: string }; perLabel: string }) {
  const novo = useContext(NovoCtx)
  const [d, setD] = useState<any>(null)
  const [erro, setErro] = useState<string | null>(null)
  // A janela é calculada NA HORA da busca (revisão 02/10: memorizada no pai, o "até agora" congelava na hora em que o
  // período foi escolhido). Deps são strings → não entra em loop. Personalizado incompleto não busca.
  const customIncompleto = periodo === 'custom' && !(customRange.from && customRange.to)
  useEffect(() => {
    if (customIncompleto) return
    let vivo = true
    setD(null); setErro(null)
    const jn = janela(periodo, customRange)
    fetch(`/api/ml/gestao/repasses?from=${encodeURIComponent(jn.from)}&to=${encodeURIComponent(jn.to)}`, { cache: 'no-store' })
      .then(async r => ({ ok: r.ok, j: await r.json().catch(() => null) }))
      .then(({ ok, j }) => { if (!vivo) return; if (ok && j?.recebido) setD(j); else if (j?.conectado === false) setErro('Conecte sua conta do Mercado Livre pra ver os repasses.'); else setErro('Não consegui ler os repasses no Mercado Pago agora.') })
      .catch(() => { if (vivo) setErro('Não consegui ler os repasses no Mercado Pago agora.') })
    return () => { vivo = false }
  }, [periodo, customRange.from, customRange.to]) // eslint-disable-line
  if (novo && customIncompleto) return <div className="ouro-cartao"><VazioOuro icone={IcOuro.moeda} titulo="Escolha as duas datas" texto="Escolha as duas datas do período personalizado." /></div>
  if (novo && erro) return <div className="ouro-cartao"><VazioOuro icone={IcOuro.moeda} titulo="Repasses indisponíveis agora" texto={erro} /></div>
  if (novo && !d) return <div className="ouro-cartao"><VazioOuro icone={IcOuro.moeda} titulo="Lendo seus repasses…" texto="Lendo seus repasses no Mercado Pago…" /></div>
  if (customIncompleto) return <div style={{ fontSize: 13, color: T.t3, padding: 16 }}>Escolha as duas datas do período personalizado.</div>
  if (erro) return <div style={{ fontSize: 13, color: T.t2, padding: 16 }}>{erro}</div>
  if (!d) return <div style={{ fontSize: 13, color: T.t3, padding: 16 }}>Lendo seus repasses no Mercado Pago…</div>
  const dia = (iso: string | null) => iso ? new Date(iso).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit' }) : '—'
  const cards: Array<[string, number, number, string, string]> = [
    [`Caiu na conta · ${perLabel.toLowerCase()}`, d.recebido.valor, d.recebido.pagamentos, T.g, 'liberado no Mercado Pago no período'],
    ['A liberar', d.aLiberar.valor, d.aLiberar.pagamentos, T.gold, 'vendas aprovadas esperando a data de liberação'],
    ...(d.atrasado?.pagamentos ? [['Passou da data e não liberou', d.atrasado.valor, d.atrasado.pagamentos, T.r, 'entrega não confirmada ou retenção do ML — vale abrir no Mercado Pago'] as [string, number, number, string, string]] : []),
    ['Retido em mediação', d.mediacao.valor, d.mediacao.pagamentos, T.a, 'reclamação aberta — o ML segura até resolver'],
    ['Estornado', d.estornado.valor, d.estornado.pagamentos, T.r, 'devolvido ao comprador (vendas do período)'],
  ]
  const proximos = (d.agenda || []).filter((a: any) => a.dia !== 'sem data').slice(0, 14)
  const maxAg = Math.max(1, ...proximos.map((a: any) => a.valor))
  if (novo) return (
    <div>
      <SecaoOuro kicker="Mercado Pago" titulo="Quanto já caiu e quanto vai cair" />
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(210px,1fr))', gap: 14, marginBottom: 22 }}>
        {cards.map(([l, v, n, c, h]) => (
          <div key={l} className={oc.kpi}>
            <i aria-hidden className={oc.kpiFaixa} style={{ background: c, boxShadow: `0 0 14px ${c}` }} />
            <span className={oc.kpiRotulo}>{l}</span>
            <div className={`ml-money ${oc.kpiValor}`} style={{ color: c }}>{brl(v)}</div>
            <div className={oc.kpiLegenda}>{n} pagamento{n === 1 ? '' : 's'} · {h}</div>
          </div>
        ))}
      </div>
      {proximos.length > 0 && (
        <CartaoOuro titulo="Agenda — quando cai" style={{ marginBottom: 22 }}>
          {proximos.map((a: any) => (
            <div key={a.dia} className={oc.agendaLinha}>
              <span className={oc.agendaDia}>{a.dia.slice(8, 10)}/{a.dia.slice(5, 7)}</span>
              <div className={oc.agendaBarra}><i style={{ width: `${Math.max(3, a.valor / maxAg * 100)}%` }} /></div>
              <span className={`ml-money ${oc.agendaValor}`}>{brl(a.valor)}</span>
              <span className={oc.agendaN}>{a.pagamentos}×</span>
            </div>
          ))}
        </CartaoOuro>
      )}
      {d.itens?.length > 0 && (
        <TableH minWidth={720} head={[{ label: 'Pedido' }, { label: 'Aprovado' }, { label: 'Libera em' }, { label: 'Situação' }, { label: 'Venda', right: true }, { label: 'Líquido', right: true }]}>
          {d.itens.slice(0, 150).map((r: any) => (
            <tr key={r.pagamentoId}>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2, fontFamily: 'var(--tg-mono)' }}>{r.pedidoId}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>{dia(r.aprovadoEm)}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>{dia(r.liberaEm)}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}` }}>{r.situacao === 'recebido' ? <Pill kind="grn">caiu</Pill> : r.situacao === 'mediacao' ? <Pill kind="red">mediação</Pill> : r.situacao === 'atrasado' ? <Pill kind="red">atrasado</Pill> : <Pill kind="gold">a liberar</Pill>}</td>
              <td className="ml-money" style={{ ...cellNum }}>{brl(r.bruto)}</td>
              <td className="ml-money" style={{ ...cellNum, fontWeight: 600, color: r.liquido != null ? T.t1 : T.t3 }}>{r.liquido != null ? brl(r.liquido) : '—'}</td>
            </tr>
          ))}
        </TableH>
      )}
      <div className={oc.nota}>
        Lido direto do <strong>Mercado Pago</strong>: o líquido já vem sem tarifa e frete do ML. Só entram pagamentos ligados a pedidos do Mercado Livre (Pix, transferências e assinaturas ficam de fora). “Caiu na conta” = liberado no saldo do Mercado Pago (o saque pro banco é com você).
        {d.parcial && <> <strong style={{ color: T.a }}>Período muito grande: mostrando os primeiros 1.000 pagamentos.</strong></>}
        {d.semLiquido > 0 && <> {d.semLiquido} pagamento(s) sem líquido informado pelo Mercado Pago (aparecem com “—” e não somam).</>}
      </div>
    </div>
  )
  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))', gap: 12, marginBottom: 16 }}>
        {cards.map(([l, v, n, c, h]) => (
          <div key={l} style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, color: T.t3 }}>{l}</div>
            <div className="ml-money" style={{ fontSize: 22, fontWeight: 800, color: c, marginTop: 4 }}>{brl(v)}</div>
            <div style={{ fontSize: 10.5, color: T.t4, marginTop: 2 }}>{n} pagamento{n === 1 ? '' : 's'} · {h}</div>
          </div>
        ))}
      </div>
      {proximos.length > 0 && (
        <div style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '12px 14px', marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: T.t1, marginBottom: 10 }}>Agenda — quando cai</div>
          {proximos.map((a: any) => (
            <div key={a.dia} style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
              <span style={{ width: 46, fontSize: 11.5, color: T.t2, fontVariantNumeric: 'tabular-nums' as const }}>{a.dia.slice(8, 10)}/{a.dia.slice(5, 7)}</span>
              <div style={{ flex: 1, height: 8, borderRadius: 4, background: tint(T.gold, 12) }}><div style={{ width: `${Math.max(3, a.valor / maxAg * 100)}%`, height: 8, borderRadius: 4, background: T.gold }} /></div>
              <span className="ml-money" style={{ width: 110, textAlign: 'right' as const, fontSize: 12, fontWeight: 600, color: T.t1 }}>{brl(a.valor)}</span>
              <span style={{ width: 30, fontSize: 10.5, color: T.t3 }}>{a.pagamentos}×</span>
            </div>
          ))}
        </div>
      )}
      {d.itens?.length > 0 && (
        <TableH minWidth={720} head={[{ label: 'Pedido' }, { label: 'Aprovado' }, { label: 'Libera em' }, { label: 'Situação' }, { label: 'Venda', right: true }, { label: 'Líquido', right: true }]}>
          {d.itens.slice(0, 150).map((r: any) => (
            <tr key={r.pagamentoId}>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>{r.pedidoId}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>{dia(r.aprovadoEm)}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}`, fontSize: 12, color: T.t2 }}>{dia(r.liberaEm)}</td>
              <td style={{ padding: '8px', borderTop: `1px solid ${T.line}` }}>{r.situacao === 'recebido' ? <Pill kind="grn">caiu</Pill> : r.situacao === 'mediacao' ? <Pill kind="red">mediação</Pill> : r.situacao === 'atrasado' ? <Pill kind="red">atrasado</Pill> : <Pill kind="gold">a liberar</Pill>}</td>
              <td className="ml-money" style={{ ...cellNum }}>{brl(r.bruto)}</td>
              <td className="ml-money" style={{ ...cellNum, fontWeight: 600, color: r.liquido != null ? T.t1 : T.t3 }}>{r.liquido != null ? brl(r.liquido) : '—'}</td>
            </tr>
          ))}
        </TableH>
      )}
      <div style={{ fontSize: 10.5, color: T.t4, marginTop: 9, lineHeight: 1.6 }}>
        Lido direto do <strong>Mercado Pago</strong>: o líquido já vem sem tarifa e frete do ML. Só entram pagamentos ligados a pedidos do Mercado Livre (Pix, transferências e assinaturas ficam de fora). “Caiu na conta” = liberado no saldo do Mercado Pago (o saque pro banco é com você).
        {d.parcial && <> <strong style={{ color: T.a }}>Período muito grande: mostrando os primeiros 1.000 pagamentos.</strong></>}
        {d.semLiquido > 0 && <> {d.semLiquido} pagamento(s) sem líquido informado pelo Mercado Pago (aparecem com “—” e não somam).</>}
      </div>
    </div>
  )
}

function EstoqueMl() {
  const novo = useContext(NovoCtx)
  const [d, setD] = useState<{ itens: ItemEst[]; resumo: any; atualizadoEm?: string; demo?: boolean; parcial?: boolean } | null>(null)
  const [erro, setErro] = useState<string | null>(null)
  const [filtro, setFiltro] = useState<'todos' | 'full' | 'alerta'>('todos')
  useEffect(() => {
    let vivo = true
    fetch('/api/ml/gestao/estoque', { cache: 'no-store' })
      .then(async r => ({ ok: r.ok, j: await r.json().catch(() => null) }))
      .then(({ ok, j }) => { if (!vivo) return; if (ok && j?.itens) setD(j); else setErro('Não consegui ler o estoque no Mercado Livre agora.') })
      .catch(() => { if (vivo) setErro('Não consegui ler o estoque no Mercado Livre agora.') })
    return () => { vivo = false }
  }, [])
  if (novo && erro) return <div className="ouro-cartao"><VazioOuro icone={IcOuro.caixa} titulo="Estoque indisponível agora" texto={erro} /></div>
  if (novo && !d) return <div className="ouro-cartao"><VazioOuro icone={IcOuro.caixa} titulo="Lendo seu estoque…" texto="Lendo seu estoque no Mercado Livre…" /></div>
  if (erro) return <div style={{ fontSize: 13, color: T.t2, padding: 16 }}>{erro}</div>
  if (!d) return <div style={{ fontSize: 13, color: T.t3, padding: 16 }}>Lendo seu estoque no Mercado Livre…</div>
  const r = d.resumo || {}
  const lista = d.itens.filter(i => filtro === 'todos' ? true : filtro === 'full' ? i.full : !!i.alerta)
  const selo = (a: ItemEst['alerta']) => a === 'ruptura' ? { t: 'SEM ESTOQUE', c: T.r } : a === 'acabando' ? { t: 'ACABANDO', c: T.a } : a === 'parado' ? { t: 'PARADO', c: T.t3 } : null
  const motivo: Record<string, string> = { transfer: 'em transferência', damaged: 'danificado', lost: 'perdido', withdrawal: 'em retirada', internal_process: 'processo interno', not_supported: 'não suportado' }
  if (novo) {
    const corResumo = ['var(--ou-azul)', 'var(--ou-ouro)', 'var(--ou-verde)', T.r, T.a, T.t3]
    return (
      <div>
        {d.parcial && <AvisoOuro ic="ti-alert-triangle" tom="var(--a)">
          Lista <strong>PARCIAL</strong>: o Mercado Livre não devolveu todos os anúncios agora (ou você tem mais de 500 por status). Os números abaixo não incluem os que faltaram.
        </AvisoOuro>}
        <SecaoOuro kicker="Mercado Livre Full" titulo="Seu estoque agora" extra={d.atualizadoEm ? `lido às ${new Date(d.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}` : undefined} />
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(160px,1fr))', gap: 14, marginBottom: 18 }}>
          {[['Anúncios', r.anuncios], ['No Full', r.noFull], ['Unidades no Full', r.unidadesFull], ['Sem estoque (vendendo)', r.ruptura], ['Acabando (< 15 dias)', r.acabando], ['Parados (sem venda 30d)', r.parados]].map(([l, v], idx) => (
            <div key={String(l)} className={oc.kpi} style={{ minHeight: 104 }}>
              <i aria-hidden className={oc.kpiFaixa} style={{ background: corResumo[idx] }} />
              <span className={oc.kpiRotulo}>{l}</span>
              <div className={oc.kpiValor}>{Number(v || 0).toLocaleString('pt-BR')}</div>
            </div>
          ))}
        </div>
        <div className={oc.pilulas} style={{ marginBottom: 14 }}>
          {(['todos', 'full', 'alerta'] as const).map(f => (
            <button key={f} onClick={() => setFiltro(f)} style={pilulaOuro(filtro === f)}>
              {f === 'todos' ? 'Todos' : f === 'full' ? 'Só Full' : 'Com alerta'}
            </button>
          ))}
        </div>
        {lista.length === 0 && <div className="ouro-cartao"><VazioOuro icone={IcOuro.caixa} titulo={d.demo ? 'Conta de demonstração' : 'Nada neste filtro'} texto={d.demo ? 'Conta de demonstração — sem estoque real.' : 'Nenhum anúncio neste filtro.'} /></div>}
        <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 10 }}>
          {lista.map(i => { const sl = selo(i.alerta); return (
            <div key={i.itemId} className={oc.linha}>
              {i.foto ? <img src={i.foto} alt="" width={48} height={48} style={{ borderRadius: 12, objectFit: 'cover' as const, background: '#fff', flexShrink: 0 }} /> : <div style={{ width: 48, height: 48, flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 13.5, color: T.t1, fontWeight: 600, whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.titulo}</div>
                <div style={{ fontSize: 12, color: T.t3, marginTop: 3 }}>
                  {i.full ? 'Full' : i.logistica === 'self_service' ? 'Flex' : 'Envio próprio/Coleta'} · {i.vendidos30} vendido{i.vendidos30 === 1 ? '' : 's'} em 30 dias{i.status === 'paused' ? ' · anúncio pausado' : ''}
                  {(i.naoDisponivel || 0) > 0 && <> · {i.motivosNaoDisponivel.map(m => `${m.quantidade} ${motivo[m.status] || m.status}`).join(', ')}</>}
                </div>
              </div>
              <div style={{ textAlign: 'right' as const, minWidth: 120 }}>
                <div style={{ fontFamily: 'var(--tg-display)', fontStretch: '108%', fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em', color: T.t1, fontVariantNumeric: 'tabular-nums' as const }}>{i.disponivel == null ? '—' : `${i.disponivel} un.`}</div>
                <div style={{ fontSize: 11.5, color: T.t3 }}>{i.coberturaDias != null ? `dura ~${i.coberturaDias} dias` : i.vendaDia > 0 ? '' : 'sem venda no período'}</div>
                {sl && <span className={oc.selo} style={{ color: sl.c }}>{sl.t}</span>}
              </div>
            </div>
          ) })}
        </div>
      </div>
    )
  }
  return (
    <div>
      {d.parcial && <div style={{ fontSize: 12, color: T.a, background: tint(T.a, 10), border: `1px solid ${tint(T.a, 30)}`, borderRadius: 10, padding: '8px 12px', marginBottom: 12 }}>
        ⚠️ Lista PARCIAL: o Mercado Livre não devolveu todos os anúncios agora (ou você tem mais de 500 por status). Os números abaixo não incluem os que faltaram.
      </div>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12, marginBottom: 14 }}>
        {[['Anúncios', r.anuncios], ['No Full', r.noFull], ['Unidades no Full', r.unidadesFull], ['Sem estoque (vendendo)', r.ruptura], ['Acabando (< 15 dias)', r.acabando], ['Parados (sem venda 30d)', r.parados]].map(([l, v]) => (
          <div key={String(l)} style={{ background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '12px 14px' }}>
            <div style={{ fontSize: 11.5, color: T.t3 }}>{l}</div>
            <div style={{ fontSize: 22, fontWeight: 800, color: T.t1, marginTop: 4 }}>{Number(v || 0).toLocaleString('pt-BR')}</div>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 6, marginBottom: 12 }}>
        {(['todos', 'full', 'alerta'] as const).map(f => (
          <button key={f} onClick={() => setFiltro(f)} style={{ fontSize: 11.5, fontWeight: 700, padding: '6px 12px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit',
            background: filtro === f ? tint(T.gold, 15) : T.card, border: `1px solid ${filtro === f ? tint(T.gold, 45) : T.line}`, color: filtro === f ? T.gold : T.t3 }}>
            {f === 'todos' ? 'Todos' : f === 'full' ? 'Só Full' : 'Com alerta'}
          </button>
        ))}
        {d.atualizadoEm && <span style={{ marginLeft: 'auto', fontSize: 11, color: T.t4 }}>lido do Mercado Livre às {new Date(d.atualizadoEm).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>}
      </div>
      {lista.length === 0 && <div style={{ fontSize: 13, color: T.t3, padding: 16 }}>{d.demo ? 'Conta de demonstração — sem estoque real.' : 'Nenhum anúncio neste filtro.'}</div>}
      <div style={{ display: 'flex', flexDirection: 'column' as const, gap: 8 }}>
        {lista.map(i => { const sl = selo(i.alerta); return (
          <div key={i.itemId} style={{ display: 'flex', gap: 12, alignItems: 'center', background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '10px 12px' }}>
            {i.foto ? <img src={i.foto} alt="" width={44} height={44} style={{ borderRadius: 8, objectFit: 'cover' as const, background: '#fff' }} /> : <div style={{ width: 44, height: 44 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12.5, color: T.t1, fontWeight: 600, whiteSpace: 'nowrap' as const, overflow: 'hidden', textOverflow: 'ellipsis' }}>{i.titulo}</div>
              <div style={{ fontSize: 11, color: T.t3, marginTop: 2 }}>
                {i.full ? 'Full' : i.logistica === 'self_service' ? 'Flex' : 'Envio próprio/Coleta'} · {i.vendidos30} vendido{i.vendidos30 === 1 ? '' : 's'} em 30 dias{i.status === 'paused' ? ' · anúncio pausado' : ''}
                {(i.naoDisponivel || 0) > 0 && <> · {i.motivosNaoDisponivel.map(m => `${m.quantidade} ${motivo[m.status] || m.status}`).join(', ')}</>}
              </div>
            </div>
            <div style={{ textAlign: 'right' as const, minWidth: 110 }}>
              <div style={{ fontSize: 15, fontWeight: 800, color: T.t1 }}>{i.disponivel == null ? '—' : `${i.disponivel} un.`}</div>
              <div style={{ fontSize: 11, color: T.t3 }}>{i.coberturaDias != null ? `dura ~${i.coberturaDias} dias` : i.vendaDia > 0 ? '' : 'sem venda no período'}</div>
              {sl && <span style={{ fontSize: 9.5, fontWeight: 800, color: sl.c, border: `1px solid ${sl.c}`, borderRadius: 5, padding: '1px 6px' }}>{sl.t}</span>}
            </div>
          </div>
        ) })}
      </div>
    </div>
  )
}

// ── 01/10 — REPUTAÇÃO do vendedor no ML (nível, MercadoLíder e as 3 métricas que derrubam a cor) ─────────────────
function ReputacaoMl() {
  const novo = useContext(NovoCtx)
  const [r, setR] = useState<any>(null)
  useEffect(() => {
    let vivo = true
    fetch('/api/ml/gestao/reputacao', { cache: 'no-store' }).then(x => x.ok ? x.json() : null).then(j => { if (vivo && j && !j.error) setR(j) }).catch(() => {})
    return () => { vivo = false }
  }, [])
  if (!r) return null
  const cor: Record<string, string> = { verde: '#00A650', 'verde-claro': '#7BC74D', amarela: '#FFE600', laranja: '#FF7733', vermelha: '#F23D4F' }
  const met = (nome: string, m: { pct: number; qtd: number } | null, limite: number) => m && (
    <span style={{ fontSize: 11.5, color: m.pct > limite ? T.r : T.t2 }}>{nome} <strong style={{ color: m.pct > limite ? T.r : T.t1 }}>{m.pct.toLocaleString('pt-BR')}%</strong></span>
  )
  if (novo) {
    const metN = (nome: string, m: { pct: number; qtd: number } | null, limite: number) => m && (
      <span className={oc.reputMetr}><span>{nome}</span><strong style={{ color: m.pct > limite ? T.r : T.t1 }}>{m.pct.toLocaleString('pt-BR')}%</strong></span>
    )
    return (
      <div className={oc.reput}>
        <span className={oc.reputNome}>
          <span style={{ width: 12, height: 12, borderRadius: 4, background: cor[r.cor] || T.t4, boxShadow: `0 0 12px ${cor[r.cor] || 'transparent'}` }} />
          Reputação {r.nome}{r.mercadoLider ? ` · MercadoLíder ${r.mercadoLider}` : ''}
        </span>
        <span className={oc.reputMetr}><strong style={{ color: T.t1 }}>{Number(r.vendas365 || 0).toLocaleString('pt-BR')}</strong><span>vendas no ano</span></span>
        {metN('Reclamações', r.reclamacoes, 1)}
        {metN('Atrasos no envio', r.atrasos, 6)}
        {metN('Cancelamentos', r.cancelamentos, 0.5)}
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' as const, background: T.card, border: `1px solid ${T.line}`, borderRadius: 12, padding: '10px 14px', marginBottom: 14 }}>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 7, fontSize: 12.5, fontWeight: 700, color: T.t1 }}>
        <span style={{ width: 12, height: 12, borderRadius: 3, background: cor[r.cor] || T.t4 }} />
        Reputação {r.nome}{r.mercadoLider ? ` · MercadoLíder ${r.mercadoLider}` : ''}
      </span>
      <span style={{ fontSize: 11.5, color: T.t3 }}>{Number(r.vendas365 || 0).toLocaleString('pt-BR')} vendas no ano</span>
      {met('Reclamações', r.reclamacoes, 1)}
      {met('Atrasos no envio', r.atrasos, 6)}
      {met('Cancelamentos', r.cancelamentos, 0.5)}
    </div>
  )
}
