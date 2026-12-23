'use client'
import React, { useState, useEffect, useRef, useCallback } from 'react'
import { useVisualNovo } from './ouro/useVisualNovo'
import { CabecalhoOuro, VazioOuro, RecursosOuro, IcOuro } from './ouro/Ouro'
import o from './CatalogoFornecedor.ouro.module.css'

/* ═══════════════════════════════════════════════════════════════════════════
   ANÁLISE DE CATÁLOGO — o NEO lê o PDF do fornecedor e devolve os produtos que
   valem a pena no formato de card da Mineração (foto · demanda · preço · veredito,
   clicável pro anúncio). Reusa o pipeline /api/agent/fornecedor (liberado pra todos em 24/09; ML admin-only):
   upload → extração (feedback em etapas) → varredura na Amazon → resultados.
   ═══════════════════════════════════════════════════════════════════════════ */

const brl = (n: number) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const tint = (v: string, pct: number) => `color-mix(in srgb, ${v} ${pct}%, transparent)`

type Cat = any
type Resultado = any

/* 08/10: a leitura é cobrada POR PÁGINAS (contadas no upload, antes de cobrar) — mesma regra do backend
   (oraculo-backend src/lib/catalogoCusto.ts precoLeituraPorPaginas). 09/11: 1 crédito a cada 3 páginas, mínimo 10
   (antes: faixas 10/20/30/50/60, que empatavam com o custo do Google). Falhou a leitura → créditos voltam. */
const TABELA_PRECO_LEITURA = '1 crédito a cada 3 páginas, mínimo 10 (ex.: 30 págs = 10 · 100 págs = 34 · 300 págs = 100)'
const NOTA_LIMITES = 'Máximo 600 páginas por PDF (teste grátis: até 60). A 1ª varredura de cada catálogo é grátis; as seguintes custam 5 créditos. Se a leitura falhar, os créditos voltam.'
/** "N páginas · X créditos cobrados" do envio/catálogo atual (ou null). */
function linhaCobranca(cat: Cat | null, envio: { creditos: number; paginas: number; reaproveitado: boolean } | null): string | null {
  const paginas = Number(envio?.paginas ?? cat?.paginas_total) || 0
  // Revisão 08/10: terminada a leitura vale o que FICOU cobrado no registro (parcial cobra menos; erro devolve tudo) —
  // o valor do envio (reservado) só aparece enquanto lê.
  const terminou = cat && cat.status && cat.status !== 'extraindo'
  const creditos = terminou ? (cat!.status === 'erro' ? 0 : Number(cat!.custo_creditos)) : envio ? envio.creditos : Number(cat?.custo_creditos)
  const reap = envio ? envio.reaproveitado : !!cat?.reaproveitado
  if (!paginas || (!envio && !cat)) return null
  const preco = Number.isFinite(creditos) ? (creditos > 0 ? `${creditos} créditos cobrados` : 'sem custo') : null
  return `${paginas} página${paginas === 1 ? '' : 's'}${preco ? ` · ${preco}` : ''}${reap ? ' (esse mesmo PDF já tinha sido lido — reaproveitado na hora)' : ''}`
}

const VEREDITO: Record<string, { rot: string; rotMl?: string; cor: string; ic: string }> = {
  'oportunidade':    { rot: 'Oportunidade', cor: 'var(--g)',    ic: '🎯' },
  // 23/12: a conta fecha, mas falta confirmar algo (quantidade, foto, custo, marca…). Os motivos vão no card.
  'conferir':        { rot: 'Confira antes', cor: 'var(--gold)', ic: '🔎' },
  'no-ranking':      { rot: 'No ranking, sem preço', cor: 'var(--gold)', ic: '🏆' },
  'margem-apertada': { rot: 'Margem apertada', cor: 'var(--gold)', ic: '⚠️' },
  'sem-demanda':     { rot: 'Sem demanda', cor: 'var(--t3)',   ic: '💤' },
  'sem-match':       { rot: 'Não encontrado', rotMl: 'Fora do ranking', cor: 'var(--t3)', ic: '❔' },
  'sem-preco':       { rot: 'Sem preço', rotMl: 'Sem preço ou tarifa', cor: 'var(--t3)',     ic: '❔' },
  'nao-avaliado':    { rot: 'Não avaliado', cor: 'var(--t3)',  ic: '⏳' },
}

/* ── Textos do card (23/12) — medido, estimado e "sem dado" nunca se confundem. Varredura antiga não tem os campos
   novos: tudo aqui aceita a falta deles. ─────────────────────────────────────────────────────────────────── */
const inteiro = (n: number) => Number(n).toLocaleString('pt-BR')
const virgula = (n: number) => String(n).replace('.', ',')
const dataBr = (v: unknown): string | null => { const d = v ? new Date(String(v)) : null; return d && !isNaN(d.getTime()) ? d.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : null }
const diasDesde = (v: unknown): number => { const t = v ? new Date(String(v)).getTime() : NaN; return Number.isFinite(t) ? Math.floor((Date.now() - t) / 86400000) : 0 }

function textoDemanda(r: Resultado, ml: boolean): { val: string; sub: string; tem: boolean } {
  const d = r.demanda
  if (!r.match) return { val: '—', sub: '', tem: false }
  if (ml) {
    const total = d?.vendidosTotal !== undefined ? d.vendidosTotal : d?.vendasMes   // antes o total do ML ia em vendasMes
    const pos = d?.posicaoRanking || d?.bsr
    if (total != null) return { val: `${inteiro(total)} vendidos`, sub: `total do anúncio${pos ? ` · ${pos}º no ranking` : ''}`, tem: true }
    return pos ? { val: `${pos}º lugar`, sub: 'entre os mais vendidos da categoria', tem: true } : { val: 'Sem dado', sub: 'o Mercado Livre não informou', tem: false }
  }
  if (!d || (!d.bsr && d.fonte !== 'medido')) return { val: 'Sem dado', sub: 'a Amazon não informou', tem: false }
  if (d.fonte === 'medido') return { val: `${inteiro(d.vendasMes)}+/mês`, sub: 'medido · selo da Amazon', tem: true }
  return { val: d.vendasMes < 5 ? 'menos de 5/mês' : `~${inteiro(d.vendasMes)}/mês`, sub: `estimado · ranking ${inteiro(d.bsr)}`, tem: true }
}
function textoAvaliacao(r: Resultado): { val: string; sub: string; nota: number | null } {
  const a = r.avaliacao
  if (!r.match) return { val: '—', sub: '', nota: null }
  if (!a || (a.nota == null && a.quantidade == null)) return { val: 'Não lida', sub: 'confira no link', nota: null }
  const lida = dataBr(a.lidoEm)
  return { val: a.nota != null ? `${virgula(Number(Number(a.nota).toFixed(1)))} de 5` : 'Sem nota', sub: `${a.quantidade != null ? `${inteiro(a.quantidade)} avaliações` : 'quantidade não lida'}${lida ? ` · ${lida}` : ''}`, nota: a.nota ?? null }
}
const textoCusto = (r: Resultado) => r.quantidadeAnuncio > 1 && r.custoComparado > 0 ? `custo de ${r.quantidadeAnuncio} un. ${brl(r.custoComparado)}` : `custo ${brl(r.custoUn)}`
const textoMargem = (r: Resultado, ml: boolean) => r.margemPct == null ? '' : [r.impostoPct != null ? `já com ${virgula(r.impostoPct)}% de imposto` : 'antes de imposto', ml ? '' : r.tarifaFonte === 'amazon' ? 'tarifa da Amazon' : 'tarifas estimadas'].filter(Boolean).join(' · ')
const textoFoto = (r: Resultado): { txt: string; ok: boolean } | null => !r.match ? null
  : r.visual?.mesmo === 'sim' ? { txt: 'Foto confere', ok: true } : r.visual?.mesmo === 'incerto' ? { txt: 'Foto incerta', ok: false } : r.visual?.mesmo === 'nao' ? { txt: 'Foto diferente', ok: false } : { txt: 'Foto não conferida', ok: false }
const alertasDe = (r: Resultado): string[] => (Array.isArray(r.alertas) && r.alertas.length ? r.alertas : r.alertaMarca ? [r.alertaMarca] : []).map((x: unknown) => String(x).replace(/^⚠️\s*/, ''))
const rotuloVeredito = (v: string, ml: boolean) => { const b = VEREDITO[v] || VEREDITO['sem-match']; return ml && b.rotMl ? b.rotMl : b.rot }

type Aba = 'oportunidade' | 'conferir' | 'no-ranking' | 'todos'
interface AbaInfo { id: Aba; lbl: string; itens: Resultado[] }
const AVISO_ML = 'Desde 23/11/2026 o Mercado Livre não libera o preço dos concorrentes. Por isso, aqui você vê quais produtos do seu catálogo estão entre os mais vendidos e em que posição. O preço você confere no link.'

export default function CatalogoFornecedor({ marketplace = 'amazon' }: { marketplace?: 'amazon' | 'ml' }) {
  const [cat, setCat] = useState<Cat | null>(null)
  const [resultados, setResultados] = useState<Resultado[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)
  const [cobrado, setCobrado] = useState<{ creditos: number; paginas: number; reaproveitado: boolean } | null>(null)   // último upload (preço real, depois de contar as páginas)
  const [filtroEscolhido, setFiltro] = useState<Aba | null>(null)   // null = abre na primeira aba que tem produto
  const fileRef = useRef<HTMLInputElement>(null)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const lastPartialRef = useRef(0)
  const novo = useVisualNovo()

  const carregarStatus = useCallback(async () => {
    try {
      const r = await fetch(`/api/agent/fornecedor?marketplace=${marketplace}`, { cache: 'no-store' })
      const d = await r.json().catch(() => null)
      if (d && d.status !== 'nenhum') setCat(d); else setCat(null)
      const vs = d?.varredura?.status
      // PRONTA → resultado final. RODANDO → streaming: puxa os parciais já achados,
      // mas throttled (~12s) pra não trazer milhares de itens a cada 3s de poll.
      if (vs === 'pronta' || vs === 'rodando') {
        const agora = Date.now()
        if (vs === 'pronta' || agora - lastPartialRef.current > 12000) {
          lastPartialRef.current = agora
          const q = `/api/agent/fornecedor?resultados=1&marketplace=${marketplace}${vs === 'rodando' ? '&parcial=1' : ''}`
          const dd = await fetch(q, { cache: 'no-store' }).then(x => x.json()).catch(() => null)
          if (Array.isArray(dd?.resultados)) setResultados(dd.resultados)
        }
      }
    } catch {}
  }, [marketplace])

  // Poll enquanto extrai/varre; para quando assenta.
  useEffect(() => {
    void carregarStatus()
    pollRef.current = setInterval(() => {
      const extraindo = cat?.status === 'extraindo' || cat?.status === 'enviando'
      const varrendo = cat?.varredura?.status === 'rodando'
      if (extraindo || varrendo || !cat) void carregarStatus()
    }, 8000)   // 24/09: liberado pra todos — 3 s × N clientes era carga à toa
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cat?.status, cat?.varredura?.status])

  async function subir(f: File) {
    if (!/\.pdf$/i.test(f.name) && f.type !== 'application/pdf') { setErro('Envie o catálogo em PDF.'); return }
    setErro(null); setEnviando(true); setResultados([]); setFiltro(null); setCobrado(null)
    try {
      const r = await fetch(`/api/agent/fornecedor?nome=${encodeURIComponent(f.name)}`, { method: 'POST', body: f })
      const d = await r.json().catch(() => null)
      // Erros novos (08/10) já vêm prontos do backend: páginas demais ("divida o PDF"), sem crédito ("tem N páginas
      // e custa X; você tem Y"), PDF que não abre ("exporte como PDF otimizado"), limite diário.
      if (!r.ok || d?.error) setErro(d?.error || 'falha ao enviar o catálogo')
      else { setCobrado({ creditos: Number(d?.creditos) || 0, paginas: Number(d?.paginas) || 0, reaproveitado: !!d?.reaproveitado }); await carregarStatus() }
    } catch { setErro('falha de rede ao enviar') }
    finally { setEnviando(false); if (fileRef.current) fileRef.current.value = '' }
  }
  async function varrer() {
    setErro(null)
    try {
      const r = await fetch(`/api/agent/fornecedor?op=varrer&marketplace=${marketplace}`, { method: 'POST' })
      const d = await r.json().catch(() => null)
      // 08/10: a 2ª varredura em diante custa 5 créditos — sem saldo (ou no teto diário) o motivo aparece aqui.
      if (!r.ok || d?.ok === false) setErro(d?.erro || d?.error || 'não consegui iniciar a varredura')
      else setResultados([])   // 23/12: não misturar a análise antiga com a nova
      lastPartialRef.current = 0
      await carregarStatus()
    }
    catch { setErro('falha ao iniciar a varredura') }
  }

  const st = cat?.status
  const vr = cat?.varredura
  const extraindo = st === 'extraindo' || st === 'enviando' || enviando
  const pl = Number(cat?.paginas_lidas) || 0, pt = Number(cat?.paginas_total) || 0
  const pctExtra = pt > 0 ? Math.min(100, Math.round((pl / pt) * 100)) : null
  const pctVarr = vr?.total > 0 ? Math.min(100, Math.round((Number(vr.progresso) / Number(vr.total)) * 100)) : null

  const oportunidades = resultados.filter(r => r.veredito === 'oportunidade')
  // 23/12: cada aba mostra só o que promete (antes "Oportunidades" vazia mostrava tudo). A ordem é a do backend.
  const ml = marketplace === 'ml'
  const abas: AbaInfo[] = [
    { id: 'oportunidade', lbl: 'Oportunidades', itens: oportunidades },
    { id: 'conferir', lbl: 'Confira antes', itens: resultados.filter(r => r.veredito === 'conferir') },
    ...(ml ? [{ id: 'no-ranking' as const, lbl: 'No ranking', itens: resultados.filter(r => r.veredito === 'no-ranking') }] : []),
    { id: 'todos', lbl: 'Todos', itens: resultados },
  ]
  const filtro: Aba = filtroEscolhido ?? (abas.find(a => a.itens.length) || abas[0]).id
  const mostrados = (abas.find(a => a.id === filtro) || abas[0]).itens
  const naoAvaliados = resultados.length ? resultados.filter(r => r.veredito === 'nao-avaliado').length : Number(vr?.nao_avaliados) || 0

  const card = { background: 'var(--card)', border: '1px solid var(--line)', borderRadius: 14 }
  const cobranca = linhaCobranca(cat, cobrado)

  if (novo) return (
    <CatalogoOuro marketplace={marketplace} cat={cat} vr={vr} st={st} resultados={resultados} oportunidades={oportunidades}
      abas={abas} naoAvaliados={naoAvaliados} mostrados={mostrados} filtro={filtro} setFiltro={setFiltro} erro={erro} cobranca={cobranca} enviando={enviando}
      extraindo={extraindo} pl={pl} pt={pt} pctExtra={pctExtra} pctVarr={pctVarr} fileRef={fileRef} subir={subir} varrer={varrer} />
  )

  return (
    <div style={{ padding: '4px 0 40px' }}>
      {/* Cabeçalho + upload */}
      <div style={{ ...card, borderColor: tint('var(--gold)', 30), padding: '16px 18px', marginBottom: 16, boxShadow: 'var(--elev1)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }}>
          <i className="ti ti-file-analytics" style={{ fontSize: 20, color: 'var(--gold)' }} aria-hidden="true" />
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--t1)', letterSpacing: '-0.01em' }}>Analisar meu catálogo</div>
            <div style={{ fontSize: 11.5, color: 'var(--t3)', marginTop: 2 }}>
              Suba o PDF do fornecedor — o NEO lê, compara {ml ? 'com os mais vendidos do Mercado Livre' : 'cada produto na Amazon'} e te devolve os que valem a pena: <b style={{ color: 'var(--t2)' }}>demanda, preço e margem</b> já prontos.
            </div>
            <div style={{ fontSize: 11.5, color: 'var(--gold)', marginTop: 6, fontWeight: 700 }}>
              💳 A leitura é cobrada por páginas: <b>{TABELA_PRECO_LEITURA}</b>.{cobranca ? <span style={{ color: 'var(--t2)', fontWeight: 600 }}> ✅ Este catálogo: {cobranca}.</span> : null}
            </div>
            <div style={{ fontSize: 10.5, color: 'var(--t3)', marginTop: 3 }}>{NOTA_LIMITES}</div>
          </div>
          <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={e => e.target.files?.[0] && subir(e.target.files[0])} />
          <button onClick={() => fileRef.current?.click()} disabled={extraindo}
            style={{ fontSize: 12, fontWeight: 800, color: '#02020A', background: 'var(--gold)', border: 'none', borderRadius: 10, padding: '10px 16px', cursor: extraindo ? 'default' : 'pointer', opacity: extraindo ? 0.6 : 1, fontFamily: 'inherit', whiteSpace: 'nowrap' as const }}>
            {cat ? 'Trocar catálogo' : 'Enviar PDF'}
          </button>
        </div>
        {erro && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--r)' }}>{erro}</div>}

        {/* Progresso da EXTRAÇÃO (feedback em etapas) */}
        {cat && extraindo && (
          <div style={{ marginTop: 12, padding: '10px 12px', borderRadius: 10, background: tint('var(--gold)', 6) }}>
            <div style={{ fontSize: 12, color: 'var(--t2)', display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="ora-spin" style={{ display: 'inline-block', width: 12, height: 12, border: '2px solid ' + tint('var(--gold)', 35), borderTopColor: 'var(--gold)', borderRadius: '50%' }} />
              <b>{cat.nome_arquivo}</b>: {cat.etapa === 'subindo' ? 'subindo o PDF para o NEO…' : pt > 0 ? `lendo página ${pl}/${pt}…` : 'lendo o catálogo…'}
            </div>
            {pctExtra != null && <Barra pct={pctExtra} />}
          </div>
        )}
        {cat && st === 'erro' && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--r)' }}>❌ {cat.erro || 'não consegui ler esse catálogo'} <span style={{ color: 'var(--t3)' }}>(os créditos voltaram para você)</span></div>}
        {cat && st === 'pronto' && cat.aviso && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--gold)' }}>⚠️ {cat.aviso}</div>}

        {/* Catálogo pronto → varrer / progresso da varredura */}
        {cat && st === 'pronto' && (
          <div style={{ marginTop: 12, display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' as const }}>
            <span style={{ fontSize: 12, color: 'var(--t2)' }}>✅ <b>{cat.total}</b> produtos lidos.</span>
            {(!vr || vr.status === 'erro') && (
              <button onClick={varrer} style={{ fontSize: 12, fontWeight: 700, color: 'var(--gold)', background: tint('var(--gold)', 10), border: '1px solid ' + tint('var(--gold)', 30), borderRadius: 9, padding: '7px 13px', cursor: 'pointer', fontFamily: 'inherit' }}>
                🔍 Analisar {ml ? 'no ML' : 'na Amazon'}
              </button>
            )}
            {vr?.status === 'rodando' && (
              <div style={{ flex: 1, minWidth: 160 }}>
                <div style={{ fontSize: 11.5, color: 'var(--t3)' }}>Cruzando {ml ? 'no ML' : 'na Amazon'}: <b style={{ color: 'var(--t2)' }}>{vr.progresso}/{vr.total}</b> (pode sair, continua sozinho)</div>
                {pctVarr != null && <Barra pct={pctVarr} />}
              </div>
            )}
            {vr?.status === 'pronta' && <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--g)' }}>🎯 {resultados.length ? oportunidades.length : Number(vr.oportunidades) || 0} oportunidades{dataBr(vr.terminado_em) ? ` · análise de ${dataBr(vr.terminado_em)}` : ''}</span>}
          </div>
        )}
        {ml && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--gold)' }}>{AVISO_ML}</div>}
        {naoAvaliados > 0 && <div style={{ marginTop: 10, fontSize: 12, color: 'var(--gold)' }}>{naoAvaliados} produtos não foram avaliados porque a Amazon não respondeu.</div>}
      </div>

      {/* Aviso do NEO durante a varredura — o seller entende que leva tempo e que
          as oportunidades vão CAINDO aqui conforme cruza (não precisa esperar tudo). */}
      {vr?.status === 'rodando' && (
        <div style={{ ...card, borderColor: tint('var(--gold)', 26), background: tint('var(--gold)', 6), padding: '12px 14px', marginBottom: 14, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
          <span className="ora-spin" style={{ display: 'inline-block', width: 14, height: 14, marginTop: 2, flexShrink: 0, border: '2px solid ' + tint('var(--gold)', 35), borderTopColor: 'var(--gold)', borderRadius: '50%' }} />
          <div style={{ fontSize: 12, color: 'var(--t2)', lineHeight: 1.5 }}>
            <b style={{ color: 'var(--t1)' }}>O NEO está comparando o catálogo {ml ? 'com os mais vendidos do Mercado Livre' : 'com a Amazon'}</b> — isso leva um tempo (catálogo grande passa de uma hora).
            {oportunidades.length > 0
              ? <> Já achei <b style={{ color: 'var(--g)' }}>{oportunidades.length} oportunidade{oportunidades.length > 1 ? 's' : ''}</b> em {Number(vr.progresso) || 0}/{Number(vr.total) || 0} cruzados — e vão aparecendo aqui embaixo conforme saem.</>
              : <> Já cruzei {Number(vr.progresso) || 0}/{Number(vr.total) || 0}; as oportunidades aparecem aqui assim que a primeira sair.</>}
            {' '}Pode fechar a aba, continua sozinho. 👇
          </div>
        </div>
      )}

      {/* Resultados como cards de Mineração — durante a varredura são PARCIAIS
          (streaming); quando 'pronta', o conjunto final ordenado. */}
      {(vr?.status === 'pronta' || vr?.status === 'rodando') && resultados.length > 0 && (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, flexWrap: 'wrap' as const }}>
            {abas.map(f => (
              <button key={f.id} onClick={() => setFiltro(f.id)}
                style={{ fontSize: 11.5, fontWeight: 700, padding: '6px 12px', borderRadius: 99, cursor: 'pointer', fontFamily: 'inherit',
                  color: filtro === f.id ? '#02020A' : 'var(--t2)', background: filtro === f.id ? 'var(--gold)' : 'transparent', border: '1px solid ' + (filtro === f.id ? 'transparent' : 'var(--line)') }}>
                {f.lbl} ({f.itens.length})
              </button>
            ))}
            {vr?.status === 'rodando' && <span style={{ fontSize: 10.5, color: 'var(--t4)' }}>parcial · atualiza sozinho</span>}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 13 }}>
            {mostrados.map((r, i) => <CardResultado key={(r.match?.asin || r.cod || i) + ':' + i} r={r} card={card} marketplace={marketplace} />)}
          </div>
        </>
      )}
    </div>
  )
}

function Barra({ pct }: { pct: number }) {
  return (
    <div style={{ marginTop: 7, height: 5, borderRadius: 99, background: tint('var(--gold)', 15), overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${pct}%`, background: 'var(--gold)', transition: 'width .4s ease' }} />
    </div>
  )
}

function CardResultado({ r, card, marketplace = 'amazon' }: { r: Resultado; card: React.CSSProperties; marketplace?: 'amazon' | 'ml' }) {
  const ml = marketplace === 'ml'
  const base = VEREDITO[r.veredito] || VEREDITO['sem-match']
  const v = { ...base, rot: rotuloVeredito(r.veredito, ml) }
  const m = r.match
  const dem = textoDemanda(r, ml), av = textoAvaliacao(r), alertas = alertasDe(r)
  const corMargem = r.margemPct == null ? 'var(--t3)' : r.margemPct >= 15 ? 'var(--g)' : r.margemPct >= 0 ? 'var(--gold)' : 'var(--r)'
  const conteudo = (
    <>
      <div style={{ display: 'flex', gap: 11 }}>
        <div style={{ width: 62, height: 62, borderRadius: 10, background: 'var(--line2)', flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          {m?.foto ? <img src={m.foto} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <i className="ti ti-package" style={{ fontSize: 22, color: 'var(--t4)' }} />}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--t1)', lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical' as any, overflow: 'hidden' }}>{m?.titulo || r.nome}</div>
          <div style={{ fontSize: 9.5, color: 'var(--t4)', marginTop: 3 }}>catálogo: {r.nome}</div>
        </div>
      </div>
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 5, marginTop: 10, fontSize: 9.5, fontWeight: 700, color: v.cor, background: tint(v.cor, 12), border: '1px solid ' + tint(v.cor, 26), padding: '3px 9px', borderRadius: 99, textTransform: 'uppercase' as const, letterSpacing: '0.03em' }}>
        {v.ic} {v.rot}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 11, fontVariantNumeric: 'tabular-nums' as const }}>
        <Num rot="Demanda" val={dem.val} sub={dem.sub} cor={dem.tem ? 'var(--blue)' : 'var(--t3)'} />
        <Num rot="Preço venda" val={r.precoVenda > 0 ? brl(r.precoVenda) : '—'} sub={textoCusto(r)} cor="var(--t1)" />
        <Num rot="Margem" val={r.margemPct != null ? `${virgula(r.margemPct)}%` : '—'} sub={textoMargem(r, ml)} cor={corMargem} />
        <Num rot="Avaliação" val={av.val} sub={av.sub} cor={av.nota == null ? 'var(--t3)' : av.nota >= 4 ? 'var(--g)' : av.nota >= 3 ? 'var(--gold)' : 'var(--r)'} />
      </div>
      {alertas.length > 0 && <ul style={{ margin: '9px 0 0', paddingLeft: 16, fontSize: 10.5, color: 'var(--gold)', lineHeight: 1.45 }}>{alertas.map(a => <li key={a}>{a}</li>)}</ul>}
      {r.nota && <div style={{ fontSize: 10, color: 'var(--t3)', marginTop: 9, lineHeight: 1.4 }}>{String(r.nota)}</div>}
    </>
  )
  return m?.link
    ? <a href={m.link} target="_blank" rel="noreferrer" style={{ ...card, padding: 13, textDecoration: 'none', display: 'block', transition: 'border-color .15s' }}
        onMouseEnter={e => { (e.currentTarget as HTMLElement).style.borderColor = tint('var(--gold)', 40) }}
        onMouseLeave={e => { (e.currentTarget as HTMLElement).style.borderColor = 'var(--line)' }}>{conteudo}</a>
    : <div style={{ ...card, padding: 13 }}>{conteudo}</div>
}

function Num({ rot, val, sub, cor }: { rot: string; val: string; sub?: string; cor: string }) {
  return (
    <div>
      <div style={{ fontSize: 8.5, color: 'var(--t4)', textTransform: 'uppercase' as const, letterSpacing: '0.04em' }}>{rot}</div>
      <div style={{ fontSize: 13, fontWeight: 800, color: cor, lineHeight: 1.15 }}>{val}</div>
      {sub && <div style={{ fontSize: 9, color: 'var(--t4)', marginTop: 1 }}>{sub}</div>}
    </div>
  )
}

/* ═══════════════════════════════════════════════════════════════════════════
   VISUAL NOVO ("ouro", 05/10/2026 — em validação, só admin). Só apresentação:
   recebe os MESMOS states/handlers do componente acima, não tem lógica própria.
   ═══════════════════════════════════════════════════════════════════════════ */

const COR_VEREDITO_OURO: Record<string, string> = {
  'oportunidade': 'var(--ou-verde)',
  'conferir': 'var(--ou-ouro)',
  'no-ranking': 'var(--ou-ouro)',
  'margem-apertada': 'var(--ou-ouro)',
}

function CatalogoOuro({ marketplace, cat, vr, st, resultados, oportunidades, abas, naoAvaliados, mostrados, filtro, setFiltro, erro, cobranca, enviando,
  extraindo, pl, pt, pctExtra, pctVarr, fileRef, subir, varrer }: {
  marketplace: 'amazon' | 'ml'; cat: Cat | null; vr: any; st: any; resultados: Resultado[]; oportunidades: Resultado[]; mostrados: Resultado[]
  abas: AbaInfo[]; naoAvaliados: number; filtro: Aba; setFiltro: (f: Aba | null) => void; erro: string | null; cobranca: string | null; enviando: boolean
  extraindo: boolean; pl: number; pt: number; pctExtra: number | null; pctVarr: number | null
  fileRef: React.RefObject<HTMLInputElement | null>; subir: (f: File) => void; varrer: () => void
}) {
  const ml = marketplace === 'ml'
  const temGrade = (vr?.status === 'pronta' || vr?.status === 'rodando') && resultados.length > 0
  const abrir = () => fileRef.current?.click()
  const [confirmando, setConfirmando] = useState(false)
  const analisadoEm = vr?.status === 'pronta' ? dataBr(vr.terminado_em) : null
  const analiseVelha = analisadoEm ? diasDesde(vr.terminado_em) > 15 : false
  const pdfEm = dataBr(cat?.criado_em)
  const nDe = (id: Aba) => abas.find(a => a.id === id)?.itens.length || 0

  const recursos = (
    <RecursosOuro itens={[
      { icone: IcOuro.pdf, titulo: 'Leitura do PDF', texto: 'O NEO lê o catálogo página por página e separa cada produto com o seu custo.' },
      ...(ml ? [
        { icone: IcOuro.lupa, titulo: 'Comparação com os mais vendidos', texto: 'O seu catálogo é comparado com os mais vendidos das principais categorias do Mercado Livre.' },
        { icone: IcOuro.grafico, titulo: 'Posição no ranking', texto: 'Quem já está entre os mais vendidos, e em que lugar.' },
        { icone: IcOuro.moeda, titulo: 'Preço no link', texto: 'O Mercado Livre não libera o preço dos concorrentes. Você confere no anúncio.' },
      ] : [
        { icone: IcOuro.lupa, titulo: 'Busca na Amazon', texto: 'Cada produto é buscado na Amazon para achar quem já vende igual.' },
        { icone: IcOuro.grafico, titulo: 'Demanda e avaliação', texto: 'Quanto vende por mês e a nota do anúncio, quando já foi lida.' },
        { icone: IcOuro.moeda, titulo: 'Margem e veredito', texto: 'Margem pelo seu custo. O que falta confirmar aparece no card.' },
      ]),
    ]} />
  )

  return (
    <div className={`ouro-pagina ${o.pagina}`}>
      <CabecalhoOuro grupo={ml ? 'Mercado Livre' : 'Mineração · Amazon'} titulo="Analisar" destaque="catálogo"
        sub={ml
          ? <>Suba o PDF do fornecedor. O NEO lê cada produto e mostra quais já estão <strong>entre os mais vendidos</strong> do Mercado Livre.</>
          : <>Suba o PDF do fornecedor. O NEO lê cada produto, busca na Amazon e mostra os que valem a pena: <strong>demanda, avaliação, preço e margem</strong>.</>} />

      <input ref={fileRef} type="file" accept="application/pdf,.pdf" hidden onChange={e => e.target.files?.[0] && subir(e.target.files[0])} />

      {/* Aviso de custo — mesmo conteúdo/valor da tela antiga */}
      <div className={o.custo}>
        <span className={o.custoIc} aria-hidden="true">{IcOuro.moeda}</span>
        <div>
          A leitura é cobrada por páginas: <b>{TABELA_PRECO_LEITURA}</b>. {NOTA_LIMITES}
          {cobranca ? <span className={o.cobrado}>Este catálogo: {cobranca}.</span> : null}
        </div>
      </div>

      {ml && <div className={o.aviso}>{AVISO_ML}</div>}

      {erro && <div className={o.erro}>{erro}</div>}

      {/* SEM catálogo → upload é o protagonista */}
      {!cat && (
        <div className={`${o.cartao} ${o.upload}`}>
          <VazioOuro icone={IcOuro.pdf} titulo="Suba o catálogo do fornecedor"
            texto={<>Envie o PDF com os produtos e os preços de custo. O NEO lê sozinho e monta a lista para cruzar {ml ? 'no Mercado Livre' : 'na Amazon'}.</>}
            acao={
              <button type="button" className="ouro-botao" onClick={abrir} disabled={extraindo}>
                {enviando ? <><span className="ouro-gira" aria-hidden="true" />Enviando…</> : <>Enviar PDF <span aria-hidden="true">→</span></>}
              </button>
            } />
        </div>
      )}

      {/* COM catálogo → cartão-resumo */}
      {cat && (
        <section className={`${o.cartao} ${o.resumo}`}>
          <div className={o.resumoTopo}>
            <span className={o.resumoIc} aria-hidden="true">{IcOuro.pdf}</span>
            <div className={o.resumoTxt}>
              <div className={o.kicker}>Catálogo do fornecedor</div>
              <div className={o.resumoNome} title={cat.nome_arquivo}>{cat.nome_arquivo || 'catálogo.pdf'}</div>
              <div className={o.resumoStatus}>
                {extraindo ? 'Lendo o catálogo…'
                  : st === 'erro' ? 'Não foi possível ler'
                  : st === 'pronto' && vr?.status === 'pronta' ? <span className={o.ok}>Análise {ml ? 'no ML' : 'na Amazon'} concluída{analisadoEm ? ` em ${analisadoEm}` : ''}</span>
                  : st === 'pronto' && vr?.status === 'rodando' ? `Cruzando ${ml ? 'no ML' : 'na Amazon'}…`
                  : st === 'pronto' ? <><b>{cat.total}</b> produtos lidos — pronto para cruzar</>
                  : null}
              </div>
            </div>
            {/* 23/12: refazer a análise da Amazon. No ML não aparece: sem preço liberado, pagar de novo não traz nada novo. */}
            {!ml && st === 'pronto' && vr?.status === 'pronta' && (confirmando
              ? <>
                  <button type="button" className="ouro-botao" onClick={() => { setConfirmando(false); setFiltro(null); varrer() }}>Confirmar: 5 créditos</button>
                  <button type="button" className={o.secundario} onClick={() => setConfirmando(false)}>Cancelar</button>
                </>
              : <button type="button" className={o.secundario} onClick={() => setConfirmando(true)}>Atualizar análise (5 créditos)</button>)}
            <button type="button" className={o.secundario} onClick={abrir} disabled={extraindo}>Trocar catálogo</button>
          </div>
          {st === 'pronto' && pdfEm && (
            <div className={o.datas}>Custos do PDF enviado em <b>{pdfEm}</b>{diasDesde(cat.criado_em) > 60 ? '. Já faz mais de 60 dias: peça a tabela nova ao fornecedor.' : '.'}
              {analiseVelha && <> Análise com mais de 15 dias: preço e demanda podem ter mudado.</>}</div>
          )}
          {st === 'pronto' && Array.isArray(cat.amostra) && cat.amostra.length > 0 && (
            <div className={o.datas}>Confira a leitura: {cat.amostra.slice(0, 3).map((p: any) => `${p.nome}: ${brl(p.custoUn)} por unidade${p.precoIncerto ? ' (em dúvida)' : ''}`).join(' · ')}</div>
          )}
          {naoAvaliados > 0 && vr?.status === 'pronta' && (
            <div className={o.aviso}>{naoAvaliados === 1 ? '1 produto não foi avaliado' : `${naoAvaliados} produtos não foram avaliados`} porque a Amazon não respondeu. Isso não quer dizer que {naoAvaliados === 1 ? 'ele não venda' : 'eles não vendam'}.</div>
          )}

          {/* Progresso da EXTRAÇÃO */}
          {extraindo && (
            <div className={o.progresso}>
              <div className={o.progressoLinha}>
                <span className={o.gira} aria-hidden="true" />
                <span><b>{cat.nome_arquivo}</b>: {cat.etapa === 'subindo' ? 'subindo o PDF para o NEO…' : pt > 0 ? `lendo página ${pl}/${pt}…` : 'lendo o catálogo…'}</span>
                {pctExtra != null && <span className={o.pct}>{pctExtra}%</span>}
              </div>
              {pctExtra != null && <BarraOuro pct={pctExtra} />}
            </div>
          )}
          {st === 'erro' && <div className={o.erro}>{cat.erro || 'não consegui ler esse catálogo'} (os créditos voltaram para você)</div>}
          {st === 'pronto' && cat.aviso && <div className={o.erro}>{cat.aviso}</div>}

          {/* Contadores */}
          {st === 'pronto' && (
            <div className={o.kpis}>
              <div className={o.kpi}>
                <div className={o.kicker}>Produtos lidos</div>
                <div className={o.kpiVal}>{Number(cat.total) || 0}</div>
              </div>
              {(vr?.status === 'rodando' || vr?.status === 'pronta') && (
                <div className={o.kpi}>
                  <div className={o.kicker}>Cruzados {ml ? 'no ML' : 'na Amazon'}</div>
                  <div className={`${o.kpiVal} ${o.kpiOuro}`}>{Number(vr.progresso) || 0}<small>/{Number(vr.total) || 0}</small></div>
                </div>
              )}
              {(vr?.status === 'rodando' || vr?.status === 'pronta') && (
                <div className={o.kpi}>
                  <div className={o.kicker}>Oportunidades</div>
                  <div className={`${o.kpiVal} ${o.kpiVerde}`}>{resultados.length ? oportunidades.length : Number(vr.oportunidades) || 0}</div>
                </div>
              )}
              {(vr?.status === 'rodando' || vr?.status === 'pronta') && (
                <div className={o.kpi}>
                  <div className={o.kicker}>{ml ? 'No ranking, sem preço' : 'Confira antes'}</div>
                  <div className={`${o.kpiVal} ${o.kpiOuro}`}>{ml ? (resultados.length ? nDe('no-ranking') : Number(vr.no_ranking) || 0) : (resultados.length ? nDe('conferir') : Number(vr.conferir) || 0)}</div>
                </div>
              )}
            </div>
          )}

          {/* Progresso da VARREDURA */}
          {st === 'pronto' && vr?.status === 'rodando' && (
            <div className={o.progresso}>
              <div className={o.progressoLinha}>
                <span>Cruzando {ml ? 'no ML' : 'na Amazon'}: <b>{vr.progresso}/{vr.total}</b> (pode sair, continua sozinho)</span>
                {pctVarr != null && <span className={o.pct}>{pctVarr}%</span>}
              </div>
              {pctVarr != null && <BarraOuro pct={pctVarr} />}
            </div>
          )}
        </section>
      )}

      {/* Aviso do NEO durante a varredura */}
      {vr?.status === 'rodando' && (
        <div className={o.rodando}>
          <span className={o.gira} aria-hidden="true" />
          <div>
            {ml ? <b>O NEO está comparando o seu catálogo com os mais vendidos do Mercado Livre.</b>
              : <><b>O NEO está buscando cada produto na Amazon.</b> Isso leva um tempo (catálogo grande passa de uma hora).</>}
            {ml ? null : oportunidades.length > 0
              ? <> Já achei <b className={o.verde}>{oportunidades.length} oportunidade{oportunidades.length > 1 ? 's' : ''}</b> em {Number(vr.progresso) || 0}/{Number(vr.total) || 0} cruzados — e vão aparecendo aqui embaixo conforme saem.</>
              : <> Já cruzei {Number(vr.progresso) || 0}/{Number(vr.total) || 0}; as oportunidades aparecem aqui assim que a primeira sair.</>}
            {' '}Pode fechar a aba, continua sozinho.
          </div>
        </div>
      )}

      {/* Estados sem grade (catálogo enviado) */}
      {cat && !temGrade && vr?.status !== 'rodando' && (
        <div className={o.cartao}>
          {extraindo ? (
            <VazioOuro icone={IcOuro.pdf} titulo="Lendo o seu catálogo"
              texto={<>Assim que a leitura terminar, os produtos ficam prontos para cruzar {ml ? 'no Mercado Livre' : 'na Amazon'}.</>} />
          ) : st === 'erro' ? (
            <VazioOuro icone={IcOuro.pdf} titulo="Não consegui ler esse catálogo" texto="Envie o PDF de novo ou tente outro arquivo do fornecedor."
              acao={<button type="button" className="ouro-botao" onClick={abrir}>Enviar outro PDF <span aria-hidden="true">→</span></button>} />
          ) : st === 'pronto' && (!vr || vr.status === 'erro') ? (
            <VazioOuro icone={IcOuro.lupa} titulo={`${Number(cat.total) || 0} produtos prontos para cruzar`}
              texto={ml ? <>O NEO compara o catálogo com os mais vendidos do Mercado Livre e mostra a posição de cada um.</> : <>O NEO busca cada produto na Amazon e calcula demanda, preço e margem.</>}
              acao={<button type="button" className="ouro-botao" onClick={varrer}>Analisar {ml ? 'no ML' : 'na Amazon'} <span aria-hidden="true">→</span></button>} />
          ) : st === 'pronto' && vr?.status === 'pronta' ? (
            <VazioOuro icone={IcOuro.alvo} titulo="Nenhum produto para mostrar"
              texto={<>A análise terminou sem produtos cruzados {ml ? 'no Mercado Livre' : 'na Amazon'}. Troque o catálogo para analisar outro fornecedor.</>} />
          ) : (
            <VazioOuro icone={IcOuro.catalogo} titulo="Preparando o catálogo" texto={`O NEO está organizando os dados para cruzar ${ml ? 'no Mercado Livre' : 'na Amazon'}.`} />
          )}
        </div>
      )}

      {!temGrade && recursos}

      {/* Resultados */}
      {temGrade && (
        <>
          <div className={o.abas} role="tablist">
            {abas.map(f => (
              <button key={f.id} type="button" role="tab" aria-selected={filtro === f.id} onClick={() => setFiltro(f.id)}
                className={`${o.aba} ${filtro === f.id ? o.abaAtiva : ''}`}>
                {f.lbl} <span>{f.itens.length}</span>
              </button>
            ))}
            {vr?.status === 'rodando' && <span className={o.parcial}>parcial · atualiza sozinho</span>}
          </div>
          {filtro === 'conferir' && mostrados.length > 0 && <div className={o.datas}>A conta destes produtos fecha, mas falta confirmar um ponto. O motivo está em cada card.</div>}
          {mostrados.length === 0 && (
            <div className={o.cartao}>
              <VazioOuro icone={IcOuro.alvo} titulo={filtro === 'oportunidade' ? 'Nenhuma oportunidade confirmada' : 'Nada nesta lista'}
                texto={nDe('conferir') ? `${nDe('conferir')} ${nDe('conferir') === 1 ? 'produto passa' : 'produtos passam'} na conta e só ${nDe('conferir') === 1 ? 'precisa' : 'precisam'} da sua conferência.`
                  : nDe('no-ranking') ? `${nDe('no-ranking')} ${nDe('no-ranking') === 1 ? 'produto do seu catálogo está' : 'produtos do seu catálogo estão'} entre os mais vendidos.` : 'Veja a lista completa para entender o motivo de cada produto.'}
                acao={<button type="button" className="ouro-botao" onClick={() => setFiltro(nDe('conferir') && filtro !== 'conferir' ? 'conferir' : nDe('no-ranking') && filtro !== 'no-ranking' ? 'no-ranking' : 'todos')}>Ver lista <span aria-hidden="true">→</span></button>} />
            </div>
          )}
          <div className={o.grade}>
            {mostrados.map((r, i) => <CardOuro key={(r.match?.asin || r.cod || i) + ':' + i} r={r} marketplace={marketplace} />)}
          </div>
        </>
      )}
    </div>
  )
}

function BarraOuro({ pct }: { pct: number }) {
  return (
    <div className={o.barra}><div className={o.barraFill} style={{ width: `${pct}%` }} /></div>
  )
}

function CardOuro({ r, marketplace }: { r: Resultado; marketplace: 'amazon' | 'ml' }) {
  const ml = marketplace === 'ml'
  const rot = rotuloVeredito(r.veredito, ml)
  const corV = COR_VEREDITO_OURO[r.veredito] || 'var(--ou-t3b)'
  const m = r.match
  const dem = textoDemanda(r, ml), av = textoAvaliacao(r), foto = textoFoto(r), alertas = alertasDe(r)
  const corMargem = r.margemPct == null ? 'var(--ou-t3)' : r.margemPct >= 15 ? 'var(--ou-verde)' : r.margemPct >= 0 ? 'var(--ou-ouro)' : 'var(--ou-verm)'
  const conteudo = (
    <>
      <div className={o.cardTopo}>
        <div className={`${o.foto} ${m?.foto ? '' : o.fotoVazia}`}>
          {m?.foto ? <img src={m.foto} alt="" /> : IcOuro.caixa}
        </div>
        <div className={o.cardTxt}>
          <span className={o.veredito} style={{ color: corV, borderColor: tint(corV, 30), background: tint(corV, 10) }}>{rot}</span>
          <div className={o.titulo}>{m?.titulo || r.nome}</div>
          <div className={o.origem} title={r.nome}>catálogo: {r.nome}</div>
          {foto && <div className={o.origem} style={{ color: foto.ok ? 'var(--ou-verde)' : 'var(--ou-ouro)' }}>{foto.txt}</div>}
        </div>
      </div>

      <div className={o.margem}>
        <div>
          <div className={o.kicker}>Margem</div>
          <div className={o.margemVal} style={{ color: corMargem }}>{r.margemPct != null ? `${virgula(r.margemPct)}%` : '—'}</div>
          {r.margemPct != null && <div className={o.numSub}>{textoMargem(r, ml)}</div>}
        </div>
        {r.lucroUn != null && <div className={o.margemSub}>lucro por venda<b>{brl(r.lucroUn)}</b></div>}
      </div>

      <div className={o.nums}>
        <div>
          <div className={o.kicker}>Demanda</div>
          <div className={o.numVal} style={{ color: dem.tem ? 'var(--ou-azul)' : 'var(--ou-t3)' }}>{dem.val}</div>
          {dem.sub && <div className={o.numSub}>{dem.sub}</div>}
        </div>
        <div>
          <div className={o.kicker}>Avaliação</div>
          <div className={o.numVal} style={{ color: av.nota == null ? 'var(--ou-t3)' : av.nota >= 4 ? 'var(--ou-verde)' : av.nota >= 3 ? 'var(--ou-ouro)' : 'var(--ou-verm)' }}>{av.val}</div>
          {av.sub && <div className={o.numSub}>{av.sub}</div>}
        </div>
        <div className={o.numLargo}>
          <div className={o.kicker}>Preço de venda</div>
          <div className={o.numVal}>{r.precoVenda > 0 ? brl(r.precoVenda) : m ? (ml ? 'Veja no link' : 'Sem preço') : '—'}</div>
          <div className={o.numSub}>{textoCusto(r)}</div>
        </div>
      </div>

      {alertas.length > 0 && <ul className={o.alertas}>{alertas.map(a => <li key={a}>{a}</li>)}</ul>}
      {r.nota && <div className={o.nota}>{String(r.nota)}</div>}

      <div className={o.rodape}>
        {m?.link && <span className={o.verAnuncio}>{ml ? 'Ver no ML' : 'Ver na Amazon'} →</span>}
      </div>
    </>
  )
  return m?.link
    ? <a href={m.link} target="_blank" rel="noreferrer" className={o.card}>{conteudo}</a>
    : <div className={o.card}>{conteudo}</div>
}
