'use client'
import React, { useState, useMemo, useEffect, useRef, useContext, createContext } from 'react'
import { CabecalhoOuro } from './ouro/Ouro'
import { PortalJanela, useTravaRolagem, Z_JANELA } from './Janela'
import dynamic from 'next/dynamic'
import {
  AreaChart, Area, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip as RTooltip, ResponsiveContainer,
} from 'recharts'
import { getFinanceData, summary, productMetrics, abcCurve, type ProductMetrics } from './financeiroMock'
import { adsDoProduto, temAdsPorSku, adsSemVenda } from '@/lib/adsProduto'
import { relatorioDaConta, planilhaDaConta } from '@/lib/relatorioConta'
import { margemDoProduto, custosFixosDoPeriodo, totaisDoPeriodo, lucroDoPeriodo, ajustesDoPedido, ajustesDoProduto, type AjustePedido } from '@/lib/margemProduto'
import { maturidadeDoPeriodo, type SeloMaturidade } from '@/lib/maturidadePeriodo'
import { snapshotDoPeriodo, narrarMudancas, reconciliar, normalizarMarcos, chaveDoPeriodo, type SnapshotPeriodo, type MarcosPeriodo, type Diario, type Reconciliacao } from '@/lib/diarioPeriodo'
import CarregandoDados, { OrigemDasTaxas, AvisoIsencao } from './CarregandoDados'
import Avaliacoes from './Avaliacoes'
import { useListaSalva, useMapaSalvo, useValorSalvo } from '@/lib/usePreferencia'
import { lerPreferencia, salvarPreferencia } from '@/lib/preferencias'
import { AvisoErro, AvisoSalvo } from '@/lib/AvisoSalvo'
import { GRUPOS, TELA_INICIAL, grupoDaTab, grupoPorId, telaAoEntrarNoGrupo, tabPorId } from '@/lib/navegacaoGestao'
import { totaisDoEstoque, valorDeVenda, valorDeMercadoria } from '@/lib/estoqueFba'
import { linhasPorCampanha, linhasPorProduto, tacos, periodosCasam, type ProdutoDre as AdsProdutoDre } from '@/lib/adsMetricas'

const FinanceiroPanel = dynamic(()=>import('./FinanceiroPanel'),{ssr:false,loading:()=><div style={{padding:40,textAlign:'center',color:'#888'}}>Carregando DRE…</div>})

/* ════════════════════════════════════════════════════════════════════════
   Temas — o seller escolhe a paleta (salvo no navegador). Fácil adicionar
   novas paletas: basta inserir outra entrada em THEMES.
   ════════════════════════════════════════════════════════════════════════ */
export interface Theme {
  key:string; name:string; dark:boolean
  pageBg:string; card:string; card2:string; line:string; line2:string
  t1:string; t2:string; t3:string
  gold:string; goldText:string; grn:string; red:string; vio:string; blue:string
  grid:string; tipBg:string
  pillGrn:[string,string]; pillGold:[string,string]; pillRed:[string,string]
}
const THEMES:Record<string,Theme> = {
  dark: {
    key:'dark', name:'Escuro', dark:true,
    pageBg:'#0A0A14', card:'#16162A', card2:'#1D1D34', line:'rgba(255,255,255,0.12)', line2:'rgba(255,255,255,0.18)',
    t1:'#F5F5FC', t2:'#C4C4DE', t3:'#8B8BAC',
    gold:'#F0C262', goldText:'#FAD98E', grn:'#3FD79B', red:'#FF7A6E', vio:'#A99BFF', blue:'#5E9BE0',
    grid:'rgba(255,255,255,0.07)', tipBg:'#1D1D34',
    pillGrn:['rgba(63,215,155,0.18)','#3FD79B'], pillGold:['rgba(240,194,98,0.18)','#FAD98E'], pillRed:['rgba(255,122,110,0.18)','#FF9A90'],
  },
  light: {
    key:'light', name:'Claro', dark:false,
    pageBg:'#F6F7F9', card:'#FFFFFF', card2:'#FFFFFF', line:'#E5E7EB', line2:'#D1D5DB',
    t1:'#111827', t2:'#4B5563', t3:'#6B7280',
    gold:'#E7B85C', goldText:'#B5840F', grn:'#15803D', red:'#DC2626', vio:'#7C3AED', blue:'#2563EB',
    grid:'#EFF1F4', tipBg:'#FFFFFF',
    pillGrn:['#DCFCE7','#15803D'], pillGold:['#FEF3D7','#B5840F'], pillRed:['#FEE2E2','#DC2626'],
  },
  // 05/10/2026: VISUAL NOVO em validação (só admin, <html data-visual="ouro"> — ver dashboard/VisualNovo.tsx).
  // Mesma linguagem do site oraculojf.com: obsidiana + ouro #FFC83D. Só entra no lugar do 'dark'.
  ouro: {
    key:'ouro', name:'Ouro', dark:true,
    pageBg:'#05060A', card:'#0E0F0E', card2:'#15160F', line:'rgba(243,238,226,0.10)', line2:'rgba(243,238,226,0.18)',
    t1:'#F3EEE2', t2:'#CFC8B8', t3:'#8E887B',
    gold:'#FFC83D', goldText:'#FFE7A3', grn:'#3FD79B', red:'#FF7A6E', vio:'#B9A5FF', blue:'#6EA8E8',
    grid:'rgba(255,255,255,0.06)', tipBg:'#15160F',
    pillGrn:['rgba(63,215,155,0.16)','#3FD79B'], pillGold:['rgba(255,200,61,0.16)','#FFE7A3'], pillRed:['rgba(255,122,110,0.16)','#FF9A90'],
  },  // 06/10/2026: o mesmo visual novo no tema claro (papel creme + ouro firme) — entra no lugar do 'light'.
  ouroClaro: {
    key:'ouroClaro', name:'Ouro claro', dark:false,
    pageBg:'#F6F2EA', card:'#FFFFFF', card2:'#FFFCF5', line:'rgba(40,32,15,0.10)', line2:'rgba(40,32,15,0.17)',
    t1:'#1C1912', t2:'#4A4438', t3:'#766E60',
    gold:'#C98A00', goldText:'#9E6B00', grn:'#13895F', red:'#CF3F2E', vio:'#6B4ED2', blue:'#2C69B3',
    grid:'rgba(40,32,15,0.07)', tipBg:'#FFFFFF',
    pillGrn:['rgba(19,137,95,0.12)','#13895F'], pillGold:['rgba(201,138,0,0.13)','#9E6B00'], pillRed:['rgba(207,63,46,0.12)','#B93526'],
  },
}
const ehOuro=(t:Theme)=>t.key==='ouro'||t.key==='ouroClaro'
const FH = "var(--gh-fh,'Space Grotesk'),'Inter',sans-serif"   // --gh-fh só existe no visual novo (globals.css)
const FG = "var(--gh-fg,'Montserrat'),'Inter',sans-serif"   // fonte do Gestor Seller (Montserrat nos títulos/valores)
const ThemeCtx = createContext<Theme>(THEMES.dark)
const useT = ()=>useContext(ThemeCtx)

/* ── Format ──────────────────────────────────────────────────────────────── */
const brl  = (n:number)=>'R$ '+Math.round(n).toLocaleString('pt-BR')
const brl2 = (n:number)=>'R$ '+n.toLocaleString('pt-BR',{minimumFractionDigits:2,maximumFractionDigits:2})
const pc   = (n:number)=>n.toFixed(1).replace('.',',')+'%'
// Presets de período (estilo Gestor Seller).
const PRESETS:[string,string][] = [
  ['hoje','Hoje'],['ontem','Ontem'],['7d','Últimos 7 dias'],['15d','Últimos 15 dias'],
  ['30d','Últimos 30 dias'],['mes','Esse mês'],['mespass','Mês passado'],['ano','Esse ano'],
]
function computeRange(key:string, custom:{from:Date;to:Date}|null):{from:string;to:string}{
  const now=new Date(); const to=now.toISOString()
  const startOf=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()).toISOString()
  const endOf=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate(),23,59,59).toISOString()
  switch(key){
    case 'hoje':    return {from:startOf(now),to}
    case 'ontem':   {const y=new Date(now);y.setDate(y.getDate()-1);return {from:startOf(y),to:endOf(y)}}
    // 30/09: DIAS INTEIROS (meia-noite de N dias atrás até agora), igual à aba "Tudo". Janela rolante
    // (agora − 168h) tirava venda do começo da janela hora a hora: o 7d/30d mudava sem venda nova.
    // 11/11: "N dias" = HOJE + os N−1 anteriores (igual ao console da Amazon Ads). Antes era hoje−N … hoje = N+1 dias
    // (7d somava 8 dias: o cliente viu R$ 762 aqui contra R$ 608 na Amazon). Mesma regra em ads.ts/resolveWindow.
    case '7d':      return {from:startOf(new Date(now.getTime()-6*86400000)),to}
    case '15d':     return {from:startOf(new Date(now.getTime()-14*86400000)),to}
    case '30d':     return {from:startOf(new Date(now.getTime()-29*86400000)),to}
    case 'mes':     return {from:new Date(now.getFullYear(),now.getMonth(),1).toISOString(),to}
    case 'mespass': return {from:new Date(now.getFullYear(),now.getMonth()-1,1).toISOString(),to:new Date(now.getFullYear(),now.getMonth(),0,23,59,59).toISOString()}
    case 'ano':     return {from:new Date(now.getFullYear(),0,1).toISOString(),to}
    case 'custom':  return custom?{from:startOf(custom.from),to:endOf(custom.to)}:{from:startOf(now),to}
    default:        return {from:startOf(now),to}
  }
}
// Períodos cujo fim é AGORA — os únicos que ganham dado novo com o tempo e
// portanto os únicos que se auto-atualizam. 'ontem'/'mespass' estão fechados.
const PERIODOS_ABERTOS=new Set(['hoje','7d','15d','30d','mes','ano'])
function periodLabel(key:string, custom:{from:Date;to:Date}|null):string{
  const p=PRESETS.find(x=>x[0]===key); if(p) return p[1]
  if(key==='custom'&&custom) return `${custom.from.toLocaleDateString('pt-BR')} a ${custom.to.toLocaleDateString('pt-BR')}`
  return 'Selecione um período'
}
// Mapeia o período para a janela de ads cacheada no backend.
// 'ontem' agora bate com o dia anterior (antes caía em 'today' → mostrava o gasto
// parcial de hoje em vez do gasto real de ontem).
function adsWindow(key:string):string{
  const m:Record<string,string>={hoje:'today',ontem:'yesterday','7d':'7d','15d':'15d','30d':'30d',mes:'month',mespass:'lastmonth',ano:'year'}
  return m[key]||'30d'
}
/* ── Seletor de período (presets + calendário "Personalizado", estilo Gestor) ── */
const sameDay=(a:Date,b:Date)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate()
function menuItem(t:Theme,active:boolean):React.CSSProperties{
  return {display:'flex',alignItems:'center',gap:6,width:'100%',textAlign:'left' as const,background:active?t.pillGrn[0]:'transparent',border:'none',borderRadius:8,padding:'8px 10px',fontSize:12.5,fontFamily:FG,color:t.t1,cursor:'pointer',fontWeight:active?600:400}
}
function MiniCalendar({t,onPick}:{t:Theme;onPick:(from:Date,to:Date)=>void}){
  const today=new Date()
  const [view,setView]=useState({y:today.getFullYear(),m:today.getMonth()})
  const [start,setStart]=useState<Date|null>(null)
  const [end,setEnd]=useState<Date|null>(null)
  const monthName=new Date(view.y,view.m,1).toLocaleDateString('pt-BR',{month:'long',year:'numeric'})
  const firstDow=(new Date(view.y,view.m,1).getDay()+6)%7
  const daysInMonth=new Date(view.y,view.m+1,0).getDate()
  const cells:(Date|null)[]=[]
  for(let i=0;i<firstDow;i++) cells.push(null)
  for(let d=1;d<=daysInMonth;d++) cells.push(new Date(view.y,view.m,d))
  const click=(d:Date)=>{
    if(!start||end){ setStart(d); setEnd(null) }
    else if(d<start){ setEnd(start); setStart(d); onPick(d,start) }
    else { setEnd(d); onPick(start,d) }
  }
  const inRange=(d:Date)=> !!(start&&end&&d>=start&&d<=end)
  const isEdge=(d:Date)=> !!((start&&sameDay(d,start))||(end&&sameDay(d,end)))
  const nav=(delta:number)=>setView(v=>{let m=v.m+delta,y=v.y; if(m<0){m=11;y--} if(m>11){m=0;y++} return {y,m}})
  const navBtn:React.CSSProperties={background:'none',border:'none',color:t.t2,fontSize:18,cursor:'pointer',padding:'0 6px',lineHeight:1}
  return (<div style={{width:252}}>
    <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',marginBottom:8}}>
      <button onClick={()=>nav(-1)} style={navBtn}>‹</button>
      <span style={{fontFamily:FG,fontSize:13,fontWeight:600,color:t.t1,textTransform:'capitalize' as const}}>{monthName}</span>
      <button onClick={()=>nav(1)} style={navBtn}>›</button>
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:2,marginBottom:4}}>
      {['S','T','Q','Q','S','S','D'].map((w,i)=><div key={i} style={{textAlign:'center' as const,fontSize:10,color:t.t3,fontWeight:600}}>{w}</div>)}
    </div>
    <div style={{display:'grid',gridTemplateColumns:'repeat(7,1fr)',gap:2}}>
      {cells.map((d,i)=> d? (
        <button key={i} onClick={()=>click(d)} style={{fontFamily:FG,fontSize:12,border:'none',borderRadius:6,padding:'6px 0',cursor:'pointer',
          background:isEdge(d)?t.grn:inRange(d)?t.pillGrn[0]:'transparent',
          color:isEdge(d)?(t.dark?'#0A0A14':'#fff'):t.t1,fontWeight:isEdge(d)?700:400}}>{d.getDate()}</button>
      ) : <div key={i}/>)}
    </div>
    <div style={{fontSize:10.5,color:t.t3,marginTop:6,fontFamily:FG}}>{!start?'Escolha a data inicial':!end?'Agora a data final':''}</div>
  </div>)
}
function PeriodPicker({value,custom,onChange}:{value:string;custom:{from:Date;to:Date}|null;onChange:(key:string,range:{from:Date;to:Date}|null)=>void}){
  const t=useT()
  const [open,setOpen]=useState(false)
  const [showCal,setShowCal]=useState(false)
  return (<div style={{position:'relative' as const}}>
    <button onClick={()=>{setOpen(o=>!o);setShowCal(false)}} style={{display:'flex',alignItems:'center',gap:8,justifyContent:'space-between',background:t.card,color:t.t1,border:`1px solid ${t.line}`,borderRadius:9,padding:'8px 12px',fontSize:12.5,fontFamily:FG,cursor:'pointer',minWidth:172}}>
      <span style={{display:'flex',alignItems:'center',gap:7}}><i className="ti ti-calendar" style={{fontSize:14,color:t.t3}} aria-hidden="true"/>{periodLabel(value,custom)}</span>
      <i className="ti ti-chevron-down" style={{fontSize:14,color:t.grn}} aria-hidden="true"/>
    </button>
    {open && <>
      <div onClick={()=>setOpen(false)} style={{position:'fixed' as const,inset:0,zIndex:40}}/>
      <div className={showCal?'ora-cal':undefined} style={{position:'absolute' as const,top:'calc(100% + 6px)',right:0,zIndex:41,background:t.card,border:`1px solid ${t.line}`,borderRadius:12,boxShadow:'0 12px 32px rgba(0,0,0,0.35)',padding:6,minWidth:showCal?276:188}}>
        {!showCal ? <>
          {PRESETS.map(([k,lbl])=>(
            <button key={k} onClick={()=>{onChange(k,null);setOpen(false)}} style={menuItem(t,value===k)}>
              <span style={{width:16,display:'inline-flex'}}>{value===k&&<i className="ti ti-check" style={{fontSize:13,color:t.grn}} aria-hidden="true"/>}</span>{lbl}
            </button>
          ))}
          <button onClick={()=>setShowCal(true)} style={menuItem(t,value==='custom')}>
            <span style={{width:16,display:'inline-flex'}}>{value==='custom'&&<i className="ti ti-check" style={{fontSize:13,color:t.grn}} aria-hidden="true"/>}</span>Personalizado
          </button>
        </> : (
          <div style={{padding:4}}>
            <MiniCalendar t={t} onPick={(from,to)=>{onChange('custom',{from,to});setOpen(false);setShowCal(false)}}/>
            <button onClick={()=>setShowCal(false)} style={{...menuItem(t,false),color:t.t3,marginTop:4}}>‹ atalhos</button>
          </div>
        )}
      </div>
    </>}
  </div>)
}

// Converte os produtos reais (com nome/foto) em ProductMetrics p/ as abas Vendas/Curva ABC.
// ⚠️ Espalhava o "líquido do marketplace" da conta por receita (liqRatio) e ainda
// devolvia refundUnits/refundValue CHUMBADOS em zero — então a aba Vendas mostrava
// coluna de reembolso ao lado de um lucro que ignorava esse mesmo reembolso, na
// MESMA linha. Agora usa a fonte única (margemDoProduto), com taxa medida por
// produto e devolução real por SKU.
function realProductMetrics(realDre:any, costs:Record<string,number>, aliquota=0, adsReal?:any):ProductMetrics[]{
  const prods=realDre?.produtos||[]
  return prods.map((p:any)=>{
    const M=margemDoProduto({linhas:realDre?.linhas||{},produto:p,reembolsos:realDre?.reembolsos,
      custoUnit:costs[p.sku]||0,imposto:aliquota,ads:adsDoProduto(adsReal,p.sku,p.asin).valor})
    const base=M.lucro??M.lucroAntesAds??0
    return {id:p.sku,name:p.name||p.sku,sku:p.sku,asin:p.asin||'',image:p.image||'',
      // ⭐ price/revenue = VALOR DA VENDA (preço do anúncio) quando o payload traz
      // `principal` — a régua de 01/09; payload antigo cai na base de sempre. O
      // lucro/margem continuam saindo de margemDoProduto (base recebida) — só a
      // EXIBIÇÃO de venda muda.
      units:p.units,price:p.units>0?((M.principal ?? M.receitaBruta))/p.units:0,unitCost:costs[p.sku]||0,
      adsSpend:M.ads||0,adsSales:0,refundUnits:M.devolucaoUnits,stockFBA:0,bsr:0,
      revenue:(M.principal ?? M.receitaLiquida),commission:M.comissao||0,fbaFee:M.fba||0,cmv:M.cmv,tax:M.imposto,
      refundValue:M.devolucaoValor,grossProfit:base,acos:0,roas:0,
      margin:M.margem??0,roi:M.cmv>0?base/M.cmv*100:0,coverageDays:0} as ProductMetrics
  })
}
function realAbc(metrics:ProductMetrics[]){
  const m=[...metrics].sort((a,b)=>b.revenue-a.revenue)
  const total=m.reduce((s,p)=>s+p.revenue,0)||1
  let cum=0
  return m.map(p=>{cum+=p.revenue;const sh=cum/total*100;return {...p,shareTotal:p.revenue/total*100,cls:(sh<=80?'A':sh<=95?'B':'C') as 'A'|'B'|'C'}})
}

/* ── SELO DE MATURIDADE + DIÁRIO DO PERÍODO ──────────────────────────────────
   Responde as duas perguntas que o número que se mexe levanta: "dá pra confiar
   nisto agora?" e "por que mudou desde ontem?". Sem elas, exatidão sobre um
   período inacabado é lida como imprecisão. */
/* Cor e ponto do selo — UMA vez, com nome. Se um dia a maturidade aparecer em
   outra tela, ela sai daqui: duas expressões pra pintar o mesmo estado divergem
   na primeira mudança. */
function visualDoSelo(t:Theme,selo:SeloMaturidade){
  return selo.nivel==='fechado'    ? {cor:t.grn, ponto:'🟢'}
       : selo.nivel==='liquidando' ? {cor:t.gold,ponto:'🟠'}
       :                             {cor:t.blue,ponto:'🟡'}
}
function SeloEDiario({selo,diario,hide}:{selo:SeloMaturidade;diario:Diario|null;hide:boolean}){
  const t=useT()
  const [aberto,setAberto]=useState(false)
  const {cor,ponto}=visualDoSelo(t,selo)
  const quando=(iso:string)=>{
    const d=new Date(iso); if(isNaN(d.getTime())) return 'a última vez'
    const h=Math.floor((Date.now()-d.getTime())/3600000)
    if(h<1) return 'há pouco'
    if(h<24) return `há ${h}h`
    const dias=Math.floor(h/24)
    return dias===1?'ontem':`há ${dias} dias`
  }
  return(
    <div style={{marginBottom:14}}>
      <div style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap' as const}}>
        <button onClick={()=>setAberto(v=>!v)}
          style={{display:'flex',alignItems:'center',gap:7,padding:'6px 12px',borderRadius:20,cursor:'pointer',fontFamily:'inherit',
            border:`1px solid ${cor}${t.dark?'55':'44'}`,background:cor+(t.dark?'18':'12'),color:cor,fontSize:11.5,fontWeight:700}}>
          <span aria-hidden="true">{ponto}</span>{selo.rotulo}
          <i className={`ti ti-chevron-${aberto?'up':'down'}`} style={{fontSize:13}} aria-hidden="true"/>
        </button>
        {diario && (
          <span style={{fontSize:11.5,color:t.t2}}>
            mudou desde {quando(diario.desde)}
            {diario.diferenca!==null && Math.abs(diario.diferenca)>0.5 && (
              <b style={{color:diario.diferenca>0?t.grn:t.red,marginLeft:5}}>
                {diario.diferenca>0?'+':'−'}{hide?'•••':brl2(Math.abs(diario.diferenca))} de lucro
              </b>
            )}
          </span>
        )}
      </div>
      {aberto && (
        <div style={{marginTop:9,padding:'11px 13px',borderRadius:10,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.02)':'#FAFAFA'}}>
          <div style={{fontSize:11.5,color:t.t2,lineHeight:1.6}}>{selo.motivo}</div>
          <div style={{fontSize:11.5,color:t.t1,lineHeight:1.6,marginTop:6}}><b>{selo.acao}</b></div>
        </div>
      )}
      {diario && (
        <div style={{marginTop:9,padding:'11px 13px',borderRadius:10,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.02)':'#FAFAFA'}}>
          <div style={{fontSize:11,fontWeight:700,color:t.t3,letterSpacing:.3,textTransform:'uppercase' as const,marginBottom:7}}>
            O que mudou desde {quando(diario.desde)}
          </div>
          {diario.causas.map((c,i)=>(
            <div key={i} style={{display:'flex',alignItems:'flex-start',gap:7,fontSize:11.5,color:t.t2,lineHeight:1.6,marginTop:i?4:0}}>
              <i className={`ti ti-arrow-${c.valor>0?'up':'down'}`}
                style={{fontSize:14,marginTop:1,flexShrink:0,color:c.valor>0?t.grn:t.red}} aria-hidden="true"/>
              <span>{hide?'•••':c.frase}</span>
            </div>
          ))}
          {/* ⚠️ O resíduo aparece AQUI também. A primeira versão deste bloco
              anunciava a variação do lucro inteira e listava só 4 das 12 parcelas:
              o seller lia "−R$1.089" ao lado de causas que somavam −165. */}
          {!diario.fecha && (
            <div style={{display:'flex',alignItems:'flex-start',gap:7,fontSize:11.5,color:t.gold,lineHeight:1.6,marginTop:4}}>
              <i className="ti ti-help-circle" style={{fontSize:14,marginTop:1,flexShrink:0}} aria-hidden="true"/>
              <span>ainda não explicado: {hide?'•••':brl2(diario.residuo)}</span>
            </div>
          )}
          <div style={{fontSize:10.5,color:t.t3,marginTop:8,lineHeight:1.55}}>
            O Oráculo não congela o número velho pra parecer estável — ele mostra o valor certo de agora e conta o que mudou.
          </div>
        </div>
      )}
    </div>
  )
}

/* ── RECONCILIAÇÃO ───────────────────────────────────────────────────────────
   "Você estimou R$5.800 em junho. Fechou R$5.611. A diferença tem nome."

   ⭐ A peça que ninguém tem. E ela só vale se FECHAR: se as causas não somam a
   diferença, quem confere descobre dinheiro sem explicação e conclui que a
   ferramenta esconde coisa — pior do que não ter mostrado nada. Por isso o resíduo
   aparece DECLARADO quando existe, em vez de ser diluído numa das linhas. */
/* ⭐ LIVRO FECHADO (30/09): cada dia de venda FECHA 30 dias depois da compra e não muda mais. O que a
   Amazon lança depois disso (devolução tardia, taxa que chegou atrasada) aparece AQUI, com pedido, data
   e motivo — em vez de mexer calado num número que o seller já conferiu. */
function PosFechamentoCard({pf,hide}:{pf:{total:number;qtd:number;itens:{orderId:string;data:string;valor:number;motivo:string}[]};hide:boolean}){
  const t=useT()
  const [aberto,setAberto]=useState(false)
  const v=(n:number)=>hide?'•••':`${n<0?'−':'+'}${brl2(Math.abs(n))}`
  const dia=(iso:string)=>{ const d=new Date(iso); return isNaN(d.getTime())?'':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'2-digit',year:'2-digit'}) }
  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:13,padding:'12px 15px',marginBottom:16}}>
      <button onClick={()=>setAberto(a=>!a)} style={{display:'flex',width:'100%',alignItems:'center',justifyContent:'space-between',gap:10,background:'none',border:'none',padding:0,cursor:'pointer',fontFamily:FG,textAlign:'left' as const}}>
        <span style={{display:'flex',alignItems:'center',gap:8,minWidth:0}}>
          <i className="ti ti-lock" style={{fontSize:15,color:t.t3}} aria-hidden="true"/>
          <span style={{fontSize:12.5,color:t.t1,fontWeight:600}}>Ajustes depois do fechamento</span>
          <span style={{fontSize:11,color:t.t3}}>· {pf.qtd} lançamento{pf.qtd>1?'s':''}</span>
        </span>
        <span style={{display:'flex',alignItems:'center',gap:8}}>
          <span style={{fontSize:13,fontWeight:700,color:pf.total<0?t.red:t.grn,fontVariantNumeric:'tabular-nums'}}>{v(pf.total)}</span>
          <i className={`ti ti-chevron-${aberto?'up':'down'}`} style={{fontSize:14,color:t.t3}} aria-hidden="true"/>
        </span>
      </button>
      <div style={{fontSize:11,color:t.t3,lineHeight:1.5,marginTop:6}}>
        Cada dia de venda <b style={{color:t.t2}}>fecha 30 dias depois da compra</b> e o número dele não muda mais. O que a Amazon lançou depois disso pros pedidos deste período fica aqui, separado — <b style={{color:t.t2}}>não está somado</b> nos números acima.
      </div>
      {aberto && (
        <div style={{marginTop:10,borderTop:`1px solid ${t.line}`}}>
          {pf.itens.map((it,i)=>(
            <div key={i} style={{display:'flex',justifyContent:'space-between',gap:12,padding:'8px 0',borderBottom:`1px solid ${t.line}`}}>
              <div style={{minWidth:0}}>
                <div style={{fontSize:12,color:t.t1}}>{it.motivo}</div>
                <div style={{fontSize:10.5,color:t.t3,marginTop:2}}>Pedido {it.orderId} · lançado em {dia(it.data)}</div>
              </div>
              <span style={{fontSize:12,fontWeight:600,color:it.valor<0?t.red:t.grn,whiteSpace:'nowrap' as const,fontVariantNumeric:'tabular-nums'}}>{v(it.valor)}</span>
            </div>
          ))}
          {pf.qtd>pf.itens.length && <div style={{fontSize:10.5,color:t.t3,paddingTop:8}}>Mostrando os {pf.itens.length} mais recentes de {pf.qtd}.</div>}
        </div>
      )}
    </div>
  )
}

function ReconciliacaoCard({rec,hide}:{rec:Reconciliacao;hide:boolean}){
  const t=useT()
  const [aberto,setAberto]=useState(false)
  const piorou=rec.diferenca<0
  const data=(iso:string)=>{ const d=new Date(iso); return isNaN(d.getTime())?'antes':d.toLocaleDateString('pt-BR',{day:'2-digit',month:'short'}) }
  const daAmazon=rec.causas.filter(c=>c.autor==='amazon')
  const suas=rec.causas.filter(c=>c.autor==='voce')
  const soma=(l:typeof rec.causas)=>l.reduce((s,c)=>s+c.valor,0)
  const v=(n:number)=>hide?'•••':`${n<0?'−':'+'}${brl2(Math.abs(n))}`
  const Grupo=({titulo,itens,nota}:{titulo:string;itens:typeof rec.causas;nota:string})=>itens.length?(
    <div style={{marginTop:12}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10,marginBottom:2}}>
        <span style={{fontSize:11,fontWeight:700,color:t.t3,letterSpacing:.3,textTransform:'uppercase' as const}}>{titulo}</span>
        <b style={{fontFamily:FG,fontSize:12.5,color:soma(itens)<0?t.red:t.grn}}>{v(soma(itens))}</b>
      </div>
      <div style={{fontSize:10.5,color:t.t3,marginBottom:7,lineHeight:1.5}}>{nota}</div>
      {itens.map((c,i)=>(
        <div key={i} style={{padding:'7px 0',borderTop:i?`1px solid ${t.line}`:'none'}}>
          <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10}}>
            <span style={{fontSize:12,color:t.t1}}>{c.rotulo}</span>
            <b style={{fontFamily:FG,fontSize:12.5,color:c.valor<0?t.red:t.grn,whiteSpace:'nowrap' as const}}>{v(c.valor)}</b>
          </div>
          <div style={{fontSize:10.5,color:t.t3,lineHeight:1.5,marginTop:2}}>{c.explicacao}</div>
        </div>
      ))}
    </div>
  ):null
  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'14px 16px',marginBottom:16}}>
      <div style={{display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap' as const}}>
        <i className="ti ti-scale" style={{fontSize:18,color:t.gold,marginTop:1,flexShrink:0}} aria-hidden="true"/>
        <div style={{flex:1,minWidth:220}}>
          <div style={{fontSize:12.5,fontWeight:600,color:t.t1,marginBottom:4}}>Fechamento do período</div>
          <div style={{fontSize:11.5,color:t.t2,lineHeight:1.6}}>
            Em {data(rec.estimadoEm)} este período mostrava <b>{hide?'•••':brl2(rec.lucroEstimado)}</b> de lucro.
            {' '}Fechou em <b style={{color:piorou?t.red:t.grn}}>{hide?'•••':brl2(rec.lucroAtual)}</b>
            {Math.abs(rec.diferenca)<=0.5
              ? <> — <b style={{color:t.grn}}>a estimativa se confirmou.</b></>
              : <> — {piorou?'menos':'mais'} <b style={{color:piorou?t.red:t.grn}}>{hide?'•••':brl2(Math.abs(rec.diferenca))}</b>.
                  {/* ⚠️ Sem causa nenhuma, "a diferença tem nome" é promessa falsa —
                      e era o que a tela dizia, com o resíduo escondido atrás de um
                      botão que nem era renderizado. */}
                  {rec.causas.length>0
                    ? ' E a diferença tem nome:'
                    : ' E essa diferença o Oráculo ainda não consegue explicar — me mostre este período.'}</>}
          </div>
        </div>
        {(rec.causas.length>0 || !rec.fecha) && (
          <button onClick={()=>setAberto(a=>!a)}
            style={{flexShrink:0,background:'transparent',color:t.t2,border:`1px solid ${t.line2}`,borderRadius:9,padding:'8px 13px',fontSize:12,fontWeight:600,cursor:'pointer',fontFamily:'inherit'}}>
            {aberto?'Fechar':'Ver a conta'}
          </button>
        )}
      </div>
      {aberto && (
        <div style={{marginTop:4}}>
          <Grupo titulo="O que a Amazon mudou" itens={daAmazon}
            nota="Devolução que chegou depois, e tarifa estimada dando lugar à que ela cobrou de fato quando o repasse fechou."/>
          {/* Separado de propósito: se o lucro caiu porque o SELLER informou o custo
              que faltava, chamar isso de "o repasse fechou menor" seria mentira. */}
          <Grupo titulo="O que você mudou" itens={suas}
            nota="Não é a Amazon: é a sua informação de custo, alíquota ou lançamento avulso ficando mais exata."/>
          {/* O resíduo não some. Diluí-lo numa das linhas faria a conta "fechar" por
              omissão — exatamente o que este card existe pra tornar impossível. */}
          {!rec.fecha && (
            <div style={{marginTop:12,paddingTop:10,borderTop:`1px solid ${t.line}`}}>
              <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10}}>
                <span style={{fontSize:12,color:t.gold,fontWeight:600}}>Ainda não explicado</span>
                <b style={{fontFamily:FG,fontSize:12.5,color:t.gold}}>{v(rec.residuo)}</b>
              </div>
              <div style={{fontSize:10.5,color:t.t3,lineHeight:1.55,marginTop:3}}>
                Esta parte da diferença o Oráculo não conseguiu atribuir a uma causa. Fica declarada aqui em vez de ser diluída nas linhas acima —
                a conta tem que fechar de verdade, não por omissão. Se aparecer com valor alto, me mostre: é sinal de linha de repasse que ainda não estamos lendo.
              </div>
            </div>
          )}
          {/* ⚠️ Isto mostrava `rec.diferenca` com o rótulo "Soma das causas" — na tela
              do João saiu R$ 45,58 ao lado de linhas que somavam R$ 45,12. Quem
              confere na calculadora acha os 46 centavos, e a partir dali desconfia
              de tudo. O rótulo agora diz a verdade: é a soma, e o arredondamento
              que sobra aparece em linha própria. */}
          {rec.causas.length>0 && (()=>{
            const soma=Math.round(rec.causas.reduce((s2,c)=>s2+c.valor,0)*100)/100
            const sobra=Math.round((rec.diferenca-soma)*100)/100
            return(<>
              <div style={{marginTop:11,paddingTop:9,borderTop:`1px solid ${t.line}`,display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10}}>
                <span style={{fontSize:11.5,color:t.t2}}>Soma das causas</span>
                <b style={{fontFamily:FG,fontSize:13,color:soma<0?t.red:t.grn}}>{v(soma)}</b>
              </div>
              {Math.abs(sobra)>=0.01 && (
                <div style={{marginTop:5,display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10}}>
                  <span style={{fontSize:11,color:t.t3}}>{Math.abs(sobra)<0.5?'Arredondamento':'Ainda não explicado'}</span>
                  <b style={{fontFamily:FG,fontSize:12,color:Math.abs(sobra)<0.5?t.t3:t.gold}}>{v(sobra)}</b>
                </div>
              )}
            </>)
          })()}
        </div>
      )}
    </div>
  )
}

/* ── OVERLAY DE MODAL ────────────────────────────────────────────────────────
   ⭐ PORTAL NO BODY, e não é preciosismo: o `<main>` do dashboard tem `animation`
   com transform e é o container que ROLA. Qualquer ancestral com transform,
   filter, animation ou backdrop-filter vira containing block e faz o
   `position:fixed` do filho se ancorar NELE em vez do viewport — o modal abria no
   topo do documento e o cliente tinha que rolar pra cima pra ver o que acabou de
   clicar. Caçar qual ancestral é resolve hoje e volta amanhã, porque qualquer
   animação nova recria o problema. O portal escapa da árvore inteira, pra sempre.

   ⚠️ `alignItems:flex-start` + `margin:auto` no card: centraliza quando cabe na
   tela e permite ROLAR quando não cabe. Com `alignItems:center` puro, um modal
   mais alto que a tela tem o topo cortado e sem como alcançá-lo. */
function ModalOverlay({onClose,zIndex=60,children}:{onClose:()=>void;zIndex?:number;children:React.ReactNode}){
  // Trava a rolagem do fundo enquanto o modal está aberto — sem isso o gesto de
  // rolar no celular move a página atrás e o modal "foge" da mão.
  useTravaRolagem()
  return (
    <PortalJanela>
    <div onClick={onClose} role="dialog" aria-modal="true"
      style={{position:'fixed',inset:0,zIndex:Z_JANELA+zIndex,background:'rgba(0,0,0,0.55)',display:'flex',
        alignItems:'flex-start',justifyContent:'center',padding:'clamp(10px,4vh,40px) clamp(8px,3vw,16px)',
        overflowY:'auto',backdropFilter:'blur(2px)',overscrollBehavior:'contain' as const}}>
      {children}
    </div>
    </PortalJanela>
  )
}

/* ── Building blocks ─────────────────────────────────────────────────────── */
function Pill({kind,children}:{kind:'grn'|'gold'|'red';children:React.ReactNode}){
  const t=useT(); const [bg,fg] = kind==='grn'?t.pillGrn:kind==='gold'?t.pillGold:t.pillRed
  return <span style={{fontSize:11,fontWeight:600,padding:'3px 9px',borderRadius:20,background:bg,color:fg,display:'inline-block'}}>{children}</span>
}
function Thumb({p}:{p:{id:string;image?:string;name:string}}){
  const pal=['#7C3AED','#E7B85C','#2FBE8F','#4F86C6','#F2685C','#9B8CFF','#0EA5E9','#F59E0B']
  const c=pal[parseInt(p.id||'0')%pal.length]
  if(p.image) return <img src={p.image} alt="" width={34} height={34} style={{borderRadius:8,objectFit:'cover',flexShrink:0,border:'1px solid rgba(0,0,0,0.06)'}}/>
  return <span aria-hidden style={{width:34,height:34,borderRadius:8,flexShrink:0,display:'flex',alignItems:'center',justifyContent:'center',background:c+'22'}}><i className="ti ti-photo" style={{fontSize:16,color:c}}/></span>
}
function ProdCell({p,blur}:{p:{id:string;image?:string;name:string;sku?:string};blur?:boolean}){
  const t=useT()
  // Demo: borra IDENTIDADE (imagem/nome/SKU) dos produtos que não são a estrela,
  // pra plateia focar no produto-estrela e não escrutinar os demais.
  const bl=blur?{filter:'blur(5px)',userSelect:'none' as const,pointerEvents:'none' as const}:undefined
  return(
    <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`}}>
      <div style={{display:'flex',alignItems:'center',gap:10,minWidth:0,...bl}}>
        <Thumb p={p}/>
        <div style={{minWidth:0}}>
          <div style={{fontSize:12.5,fontWeight:500,color:t.t1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name}</div>
          {p.sku&&<div style={{fontSize:10,color:t.t3,marginTop:1}}>{p.sku}</div>}
        </div>
      </div>
    </td>
  )
}
function NumTd({children,color,strong,hide}:{children:React.ReactNode;color?:string;strong?:boolean;hide?:boolean}){
  const t=useT()
  return <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,textAlign:'right',fontFamily:FG,fontWeight:strong?600:500,fontSize:13,color:color||t.t1,filter:hide?'blur(6px)':'none'}}>{children}</td>
}
function PillTd({children}:{children:React.ReactNode}){
  const t=useT(); return <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,textAlign:'right'}}>{children}</td>
}
function Table({head,children,minWidth}:{head:{label:string;right?:boolean;w?:string}[];children:React.ReactNode;minWidth?:number}){
  const t=useT()
  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,overflow:'hidden'}}>
      {/* ora-tscroll: no mobile a tabela ganha min-width e rola horizontal (tableLayout
          fixed + width 100% esmagaria as colunas em telas estreitas).
          ⚠️ `minWidth` existe pra tabela de muitas colunas (a Curva ABC tem 9): sem
          ele, `tableLayout:fixed` espremia tudo e a lupa subia por cima da pílula
          de diagnóstico em telas médias. Com min-width ela ROLA em vez de esmagar. */}
      <div className="ora-tscroll" style={{overflowX:'auto' as const,
        scrollbarWidth:'thin' as const,
        scrollbarColor:t.dark?'rgba(255,255,255,0.18) transparent':'rgba(0,0,0,0.18) transparent'}}>
        <table style={{width:'100%',borderCollapse:'collapse' as const,tableLayout:'fixed' as const,minWidth}}>
          <thead><tr style={{background:t.dark?'rgba(255,255,255,0.02)':'#FAFBFC'}}>
            {head.map((h,i)=><th key={i} style={{width:h.w,textAlign:h.right?'right':'left',padding:'10px 8px',fontSize:10.5,fontWeight:600,color:t.t3,textTransform:'uppercase' as const,letterSpacing:'0.04em'}}>{h.label}</th>)}
          </tr></thead>
          <tbody>{children}</tbody>
        </table>
      </div>
    </div>
  )
}
function Hint({children}:{children:React.ReactNode}){
  const t=useT()
  return <div style={{fontSize:12,color:t.t2,marginBottom:14,display:'flex',alignItems:'flex-start',gap:7,lineHeight:1.5}}>
    {/* 23/12: o texto vai num <span> — solto no flex, cada <b> virava uma coluna e a dica saía picotada e mais larga que o celular */}
    <i className="ti ti-bulb" style={{fontSize:15,color:t.gold,flexShrink:0,marginTop:1}} aria-hidden="true"/><span style={{minWidth:0}}>{children}</span>
  </div>
}
// Estado vazio quando o cliente ainda NÃO conectou a conta (evita mostrar mock como se fosse dele).
function ConnectEmpty({texto}:{texto?:string}){
  const t=useT()
  return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'30px 20px',textAlign:'center' as const,color:t.t3,fontSize:13,fontFamily:FG}}>
    <i className="ti ti-plug" style={{fontSize:26,color:t.gold,display:'block',marginBottom:10}} aria-hidden="true"/>
    {texto||'Conecte sua conta Amazon (no topo da Gestão) para ver seus dados reais aqui.'}
  </div>
}
/** Está conectado? null = não deu para saber (erro). Tenta 2 vezes. */
async function lerConexao(url:string):Promise<boolean|null>{
  for(let i=0;i<2;i++){
    try{ const r=await fetch(url,{cache:'no-store'}); const d=await r.json(); if(r.ok&&typeof d?.connected==='boolean') return d.connected; if(r.status===401) return null }catch{}
    if(!i) await new Promise(ok=>setTimeout(ok,1500))
  }
  return null
}
function LoadingBox(){
  const t=useT()
  return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Carregando dados da Amazon…</div>
}

/* ── KPI ─────────────────────────────────────────────────────────────────── */
// Card de KPI no estilo Gestor Seller: centralizado, valor grande (Poppins),
// borda de acento colorida, ícone de info no canto. (delta/icon ignorados — layout limpo.)
function KPI({label,value,color,hide,tip}:{label:string;value:string;delta?:string;up?:boolean;icon?:string;color:string;hide:boolean;tip?:string}){
  const t=useT()
  /* ⚠️ O ⓘ era um ENFEITE — aria-hidden, sem handler. A primeira cliente clicou
     esperando a explicação ("vi que o i ainda não está funcionando") e comparou
     com o concorrente, onde ele abre o detalhamento. Ícone que parece botão e não
     faz nada é pior que ícone nenhum: vira promessa quebrada na cara do cliente.
     Clique (não hover) de propósito: no celular hover não existe. */
  const [aberto,setAberto]=useState(false)
  useEffect(()=>{
    if(!aberto) return
    const fechar=()=>setAberto(false)
    document.addEventListener('click',fechar)
    return ()=>document.removeEventListener('click',fechar)
  },[aberto])
  return(
    <div style={ehOuro(t)
      ? {background:`radial-gradient(90% 90% at 100% 0%, color-mix(in srgb, ${color} 13%, transparent), transparent 60%), var(--ou-card)`,border:'1px solid rgba(255,200,61,.13)',borderRadius:18,padding:'18px 18px 20px',textAlign:'left' as const,position:'relative' as const,minHeight:108,display:'flex',flexDirection:'column' as const,justifyContent:'flex-end',boxShadow:'0 26px 50px -34px rgba(0,0,0,.9)',overflow:'visible'}
      : {background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'18px 14px 18px',textAlign:'center' as const,position:'relative' as const,minHeight:96,display:'flex',flexDirection:'column' as const,justifyContent:'center',boxShadow:'var(--elev1)'}}>
      {/* Faixa de acento no topo — a MESMA em todo card (só a cor muda por métrica);
          antes a cor ia na borda inteira e o azul/violeta sumiam no escuro enquanto
          o verde brilhava, dando cara de layout quebrado. Agora o grid fica uniforme. */}
      <div aria-hidden style={{position:'absolute' as const,top:0,left:ehOuro(t)?18:0,right:ehOuro(t)?18:0,height:ehOuro(t)?2:3,background:ehOuro(t)?`linear-gradient(90deg,${color},transparent)`:color,borderTopLeftRadius:13,borderTopRightRadius:13}}/>
      {tip
        ? <button aria-label={`O que é ${label}`} onClick={e=>{e.stopPropagation();setAberto(v=>!v)}}
            style={{position:'absolute' as const,top:5,right:6,background:'transparent',border:'none',cursor:'pointer',padding:4,lineHeight:1}}>
            <i className="ti ti-info-circle" style={{fontSize:14,color:aberto?t.gold:t.t3,opacity:aberto?1:0.7}} aria-hidden="true"/>
          </button>
        : null /* 23/12: sem explicação, sem ícone — ⓘ que não abre parece clique quebrado */}
      {aberto&&tip&&(
        <div onClick={e=>e.stopPropagation()}
          style={{position:'absolute' as const,top:30,right:6,left:6,zIndex:30,background:t.dark?'#1c1e26':'#fff',border:`1px solid ${t.line2}`,borderRadius:10,padding:'10px 12px',fontSize:11,color:t.t2,lineHeight:1.55,textAlign:'left' as const,boxShadow:'0 8px 24px rgba(0,0,0,0.35)',whiteSpace:'pre-line' as const}}>
          {tip}
        </div>
      )}
      <div style={ehOuro(t)
        ? {fontFamily:'var(--tg-mono),monospace',fontSize:10.5,letterSpacing:'.14em',textTransform:'uppercase' as const,color:t.t3,fontWeight:600,marginBottom:10,lineHeight:1.3,paddingRight:18}
        : {fontFamily:FG,fontSize:12.5,color:t.t2,fontWeight:500,marginBottom:9,lineHeight:1.25}}>{label}</div>
      <div style={ehOuro(t)
        ? {fontFamily:'var(--tg-display),Archivo,sans-serif',fontStretch:'106%',fontWeight:800,fontSize:value.length>13?'clamp(13px, 3.7vw, 30px)':'clamp(15px, 4.5vw, 30px)',lineHeight:1,letterSpacing:'-0.03em',color:t.t1,fontVariantNumeric:'tabular-nums',filter:hide?'blur(7px)':'none'}
        : {fontFamily:FG,fontWeight:700,fontSize:25,letterSpacing:'-0.01em',color:t.t1,fontVariantNumeric:'tabular-nums',filter:hide?'blur(7px)':'none'}}>{value}</div>
    </div>
  )
}

/* ── DRE Real (dados ao vivo da conta Amazon) ────────────────────────────── */
// De onde veio o número de Comissão/FBA: valor REAL que a Amazon debitou (só existe
// pra pedido já faturado) ou estimativa por ASIN. Sem isso o seller não sabe se o
// líquido é o que a Amazon cobrou ou uma aproximação — e nós não conseguimos validar
// o híbrido, porque "flag desligada" e "período sem pedido faturado" davam a mesma tela.
function FeesOrigem({fees}:{fees?:any}){
  const t=useT()
  if(!fees)return null
  const {pedidosReais:reais=0,pedidosEstimados:est=0,flagLigada}=fees
  const txt=reais>0
    ?`Comissão/FBA: valores reais do repasse em ${reais} pedido${reais>1?'s':''}${est>0?` · estimados em ${est} (ainda não faturados)`:''}`
    :flagLigada
      ?'Comissão/FBA: estimados — nenhum pedido deste período foi faturado pela Amazon ainda'
      :'Comissão/FBA: estimados por ASIN'
  return <div style={{fontSize:10.5,color:reais>0?t.grn:t.t3,marginTop:8}}>{txt}</div>
}

function RealDRECard({data,hide,adsReal}:{data:any;hide:boolean;adsReal?:any}){
  const t=useT()
  const L=data.linhas||{}
  const Row=({label,val,sign,strong,color}:{label:string;val:number;sign?:'-'|'=';strong?:boolean;color?:string})=>(
    <div style={{display:'flex',justifyContent:'space-between',padding:'8px 2px',borderBottom:`1px solid ${t.line}`,fontSize:strong?14:13}}>
      <span style={{color:strong?t.t1:t.t2,fontWeight:strong?600:400}}>{sign==='='?'= ':sign==='-'?'(–) ':''}{label}</span>
      <span style={{color:color||t.t1,fontWeight:strong?700:500,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>{brl(val||0)}</span>
    </div>
  )
  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderLeft:`3px solid ${t.grn}`,borderRadius:14,padding:'16px 18px',marginBottom:18}}>
      <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:12,flexWrap:'wrap' as const}}>
        <span style={{width:8,height:8,borderRadius:'50%',background:t.grn}}/>
        <span style={{fontSize:13.5,fontWeight:600,color:t.t1}}>DRE Real — sua conta Amazon</span>
        <span style={{fontSize:10.5,color:t.t3}}>· ao vivo da Finances API</span>
      </div>
      {/* ⚠️ NÃO acrescentar linha aqui: `RealDRECard` NÃO É RENDERIZADO em lugar
          nenhum (nenhum `<RealDRECard`, nos dois repos). Eu cheguei a escrever a
          decomposição do cupom aqui e o revisor pegou — código morto novo é pior
          que código morto velho: dá a impressão de que a tela mudou. A
          decomposição vive no modal do produto e na aba Pedidos, que é onde o
          cliente olha. */}
      <Row label="Receita bruta" val={L.receitaBruta}/>
      {(L.promocoes||0)>0.005 && <Row label="Desconto que você deu" val={L.promocoes} color={t.gold}/>}
      <Row label="Devoluções" val={L.devolucoes} sign="-" color={t.red}/>
      <Row label="Receita líquida" val={L.receitaLiquida} sign="=" strong/>
      <Row label="Comissão Amazon" val={L.comissao} sign="-" color={t.red}/>
      <Row label="Parcelamento sem juros (Amazon pra Todos)" val={L.taxaPrograma} sign="-" color={t.red}/>
      <Row label="Tarifa FBA" val={L.fba} sign="-" color={t.red}/>
      {L.armazenagem>0 && <Row label="Armazenagem" val={L.armazenagem} sign="-" color={t.red}/>}
      <Row label="Assinatura" val={L.assinatura} sign="-" color={t.red}/>
      <Row label="Líq. do Marketplace" val={data.liqMarketplace} sign="=" strong color={t.grn}/>
      <Row label={adsReal?.ready?'Ads (Advertising API)':'Ads (parcial)'} val={adsReal?.ready?(Number(adsReal.spend)||0):L.ads} sign="-" color={t.red}/>
      <FeesOrigem fees={data.fees}/>
      {/* ⚠️ O backend corta a paginação da Finances em 12s no caminho da tela e
          marca `extrasParciais`. Ninguém lia esse campo — devoluções, armazenagem
          e taxas reais saíam SUBCONTADAS com cara de número final. */}
      {data.extrasParciais && (
        <div style={{display:'flex',gap:8,alignItems:'flex-start',background:t.dark?'rgba(255,183,3,0.07)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(255,183,3,0.25)':'#FDE68A'}`,borderRadius:10,padding:'9px 12px',marginTop:11}}>
          <i className="ti ti-clock-exclamation" style={{fontSize:14,color:t.gold,marginTop:1}} aria-hidden="true"/>
          <span style={{fontSize:11,color:t.t2,lineHeight:1.45}}>
            <b style={{color:t.t1}}>Ainda somando o extrato deste período.</b> Devoluções, armazenagem e taxas podem estar <b>incompletas</b> — o cálculo completo está rodando no fundo e a tela se atualiza sozinha. Período longo demora mais.
          </span>
        </div>
      )}
      {/* ⚠️ FORA da margem, de propósito. Reembolso de estoque do FBA é resultado de
          OUTRO período e de outra natureza — não é venda. Somei dentro do Líq. do
          Marketplace em 28/07 e a margem de um dia foi pra 62,5% com o líquido
          MAIOR que o faturamento. É informação real, mas em bloco separado. */}
      {Math.abs(L.ajustes||0)>0.005 && (
        <div style={{marginTop:12,paddingTop:11,borderTop:`1px dashed ${t.line2||t.line}`}}>
          <div style={{fontSize:11,color:t.t3,fontWeight:600,textTransform:'uppercase' as const,letterSpacing:'0.05em',marginBottom:6}}>Fora da operação de venda</div>
          <Row label={(L.ajustes||0)>0?'Reembolsos e ajustes da Amazon':'Ajustes e dívida cobrada'} val={Math.abs(L.ajustes)} sign={(L.ajustes||0)>0?undefined:'-'} color={(L.ajustes||0)>0?t.grn:t.red}/>
          <div style={{fontSize:10.5,color:t.t3,marginTop:7}}>Estoque que a Amazon perdeu ou danificou, e correções do repasse. É dinheiro real, mas <b>não é venda deste período</b> — por isso fica fora da margem e do lucro acima, que medem a sua operação.</div>
        </div>
      )}
      <div style={{fontSize:10.5,color:t.t3,marginTop:10}}>{adsReal?.ready?'Ads real da Advertising API · CMV e despesas você informa em Gerenciamento.':'Ads completo virá da Advertising API · CMV e despesas você informa em Gerenciamento.'}</div>
    </div>
  )
}

/* ── Resumo ──────────────────────────────────────────────────────────────── */
// Preenche a série diária dia-a-dia no período (hoje como último), zero onde não houve venda.
const MES_ABR=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez']
function fmtDM(ds:string){const p=ds.split('-');return `${p[2]} ${MES_ABR[(+p[1]||1)-1]}`}
function nextDay(ds:string){const dt=new Date(ds+'T00:00:00Z');dt.setUTCDate(dt.getUTCDate()+1);return dt.toISOString().slice(0,10)}
function fillDaily(daily:any[]=[],fromISO?:string,toISO?:string){
  // `principal` (valor da venda por dia) viaja junto quando o payload traz — é a
  // série que o gráfico prefere; `receita` (com frete) fica pro ratio do líquido.
  const map:Record<string,number>={}; const mapP:Record<string,number|undefined>={}
  for(const d of daily){ map[d.date]=d.receita; mapP[d.date]=d.principal }
  const s=(fromISO||'').slice(0,10), e=(toISO||'').slice(0,10)
  if(!s||!e) return (daily||[]).map((d:any)=>({label:fmtDM(d.date),date:d.date,receita:d.receita,principal:d.principal}))
  const out:{label:string;date:string;receita:number;principal?:number}[]=[]; let cur=s, guard=0
  while(cur<=e && guard++<400){ out.push({label:fmtDM(cur),date:cur,receita:map[cur]||0,principal:mapP[cur]}); cur=nextDay(cur) }
  return out
}
function Resumo({hide,realDre,cmv=0,impostoTotal=0,credito=0,custoEventual=0,armazenagemMedida=0,semCusto=0,receitaSemCusto=0,adsReal,costs={},chart30,connected,adsConnected,imposto=0,onDetail,selo,diario,recon}:{hide:boolean;realDre?:any;cmv?:number;impostoTotal?:number;credito?:number;custoEventual?:number;armazenagemMedida?:number;semCusto?:number;receitaSemCusto?:number;adsReal?:any;costs?:Record<string,number>;chart30?:any;connected?:boolean|null;adsConnected?:boolean|null;imposto?:number;onDetail?:(p:any)=>void;selo?:SeloMaturidade;diario?:Diario|null;recon?:Reconciliacao|null}){
  const t=useT()
  // (Removidos os KPIs/composição MOCK com deltas fabricados "+12,4%" etc. — eram
  // código morto: o render usa só RK.kpis (real), loadingKpis ou emptyKpis.)
  // ── KPIs e rosca REAIS quando conectado ──
  const RK = realDre ? (()=>{
    const L=realDre.linhas||{}
    // ⚠️ Ads SEM dado é `null`, não zero. `linhas.ads` vem CHUMBADO em 0 do backend,
    // então o fallback antigo afirmava "R$ 0,00 em ads · TACOS 0,0%" pra quem só
    // não tinha o relatório pronto — a doutrina oposta à de lib/adsProduto.ts, que
    // devolve null justamente pra tela poder dizer "não sei".
    const ads: number|null = adsReal?.ready ? (Number(adsReal.spend)||0) : null
    // Espelho parado (token inválido etc.): NÃO é "gerando" nem R$ 0,00 — é "não sei" (—) + aviso de reconectar.
    const adsPending = adsConnected && !(adsReal?.ready) && !adsReal?.desatualizado   // ads conectado mas ainda gerando relatório
    /* ⭐⭐ FATURAMENTO = VALOR DA VENDA (preço do anúncio, linhas.principal) — a
       régua do Gestor, decidida pelo João em 01/09. O bruto-com-frete (receitaBruta)
       fazia o KPI mostrar R$20,89 numa venda de R$11,99 (frete do comprador FBA).
       O frete/embrulho/cupom seguem visíveis na decomposição (lupinha). Payload
       antigo sem `principal` cai no bruto de sempre — nada some.
       ⚠️ `fatBruto` continua alimentando margem/TACOS/denominadores (métricas de
       rentabilidade NÃO mudaram de base — só o número de VENDA exibido). */
    const fatBruto=L.receitaBruta||0
    const fat=(L.principal ?? fatBruto)||0, liq=realDre.liqMarketplace||0
    // ⚠️ Denominador = receita LÍQUIDA, igual margemDoProduto. Dividir por bruto aqui
    // e por líquido no produto fazia a margem da capa nascer maior que a de todos os
    // produtos somados em qualquer período com devolução.
    const base=(L.receitaLiquida ?? fatBruto) || 0
    const vendas=realDre.vendas||0, unidades=realDre.unidades||0
    /* ⭐ UNIDADES LÍQUIDAS NO CARD. A primeira cliente pegou na primeira semana: o
       card dizia 23 com 1 reembolso, e o concorrente dizia 22. E a nossa própria
       conta já era líquida por dentro — o CMV cobra unitsLiquidas desde 28/07 —
       então o card mostrava um número que o resto da tela não usava. O detalhe
       (brutas/reembolsadas) vai no ⓘ, que agora abre de verdade. */
    const unidadesReemb=(realDre.reembolsos||[]).reduce((s2:number,r2:any)=>s2+Math.abs(Number(r2.units)||0),0)
    const unidadesLiq=Math.max(0,unidades-unidadesReemb)
    const devolucoesVal=L.devolucoes||0
    const ticket=vendas>0?fat/vendas:0
    const tacos=(ads!==null&&base>0)?ads/base*100:null
    // ⚠️ O IMPOSTO ENTRA AQUI. Ficava de fora e o "Lucro Bruto" da capa saía maior
    // que a soma do que cada produto mostra — a Gestão dizia margem 27,8% onde a
    // ferramenta de referência do seller dizia 23,8%, exatamente os 4% de alíquota.
    // E a aba Gerenciamento promete por escrito: "entra como dedução no lucro e na
    // margem de todas as abas". Vem somado produto a produto (mesma base do modal:
    // receita LÍQUIDA de devolução), não recalculado por fora.
    // ⚠️ CRÉDITO EXTRA E CUSTO EVENTUAL ENTRAM AQUI. O card de cada produto já os
    // conta desde que a aba Vendas passou a aceitar lançamento por pedido — a capa
    // não, então a soma dos produtos não fechava com o KPI logo acima deles. É o
    // mesmo defeito que o imposto tinha, com outro nome.
    // ⚠️ armazenagem MEDIDA entra aqui: o `liq` agora é só a parte da VENDA (sem
    // armazenagem/assinatura crua), então a estocagem medida por SKU desce no
    // Lucro Bruto — igual ao card de cada produto. Sem isto, a capa ignoraria a
    // estocagem que os produtos descontam e discordaria da soma deles.
    const lucroBruto=lucroDoPeriodo(liq,{cmv,imposto:impostoTotal,credito,custoEventual,armazenagem:armazenagemMedida})
    const lucroPosAds=ads===null?null:lucroBruto-ads
    const margem=base>0?lucroBruto/base*100:0, roi=cmv>0?lucroBruto/cmv*100:0
    const mpa=(lucroPosAds!==null&&base>0)?lucroPosAds/base*100:null
    const cm=cmv>0, dash='—'
    return {
      // ⓘ de cada card: rótulo, o PORQUÊ e o detalhe dinâmico — a regra 6 do vault
      // (rótulo + porquê + ação) aplicada aos KPIs.
      kpis:[
        {label:'Faturamento',value:brl2(fat),icon:'ti-cash',color:t.vio,
          /* ⭐ O texto acompanha a régua (01/09): com `principal` no payload o KPI
             é o VALOR DA VENDA (preço do anúncio); no payload antigo continua o
             bruto — cada caso com a descrição verdadeira. */
          tip: L.principal!=null
            ? `Valor da VENDA: o preço do anúncio × unidades — o número que você reconhece.\nFrete pago pelo comprador, embrulho e cupom/desconto NÃO entram aqui: aparecem como linhas na lupinha de cada produto e pedido (valor da venda − desconto + frete + embrulho = recebido).${devolucoesVal>0.005?`\nDevoluções do período: −${brl2(devolucoesVal)} (linha própria, já descontam do Lucro).`:''}`
            : `Tudo que você vendeu no período, já líquido de todo desconto que o Oráculo enxergou (cupom, oferta, frete grátis).\n⚠️ Cupom em venda ANTIGA pode não estar aqui: a Amazon só informa o desconto pela API de pedidos, e o histórico só ganha esse dado quando é reprocessado.${devolucoesVal>0.005?`\nDevoluções: −${brl2(devolucoesVal)} → líquido de devolução: ${brl2(Math.max(0,fat-devolucoesVal))}.`:''}\nA devolução aparece como linha própria e já desconta do Lucro — aqui fica o bruto pra você ver o volume real de venda.`},
        {label:'Líq. do Marketplace',value:brl2(liq),icon:'ti-building-bank',color:t.blue,
          tip:'O que sobra DA VENDA depois da parte da Amazon sobre o pedido: comissão, tarifa FBA, parcelamento sem juros (Amazon pra Todos) e devoluções.\nArmazenagem e assinatura NÃO entram aqui — são custos MENSAIS da conta (estocagem por volume, mensalidade), aparecem no Repasse. Ainda não desconta seu custo de produto, imposto nem ads.'},
        {label:'Lucro Bruto',value:cm?brl2(lucroBruto):dash,icon:'ti-trending-up',color:t.grn,
          tip:'Líq. do Marketplace − custo dos produtos (CMV das unidades líquidas) − imposto − armazenagem MEDIDA por SKU + lançamentos avulsos. É o lucro da VENDA, antes do anúncio.\nA cobrança MENSAL de estocagem e a assinatura são custo da conta e aparecem no Repasse (o caixa), não aqui — assim uma cobrança do mês não vira "prejuízo" num dia de venda boa.'},
        {label:'Margem',value:cm?pc(margem):dash,icon:'ti-percentage',color:t.grn,
          tip:'Lucro Bruto ÷ receita líquida de devolução. Mesma régua usada no card de cada produto — capa e detalhe não têm como discordar.'},
        {label:'Número de Vendas',value:String(vendas),icon:'ti-shopping-cart',color:t.blue,
          tip:'Pedidos que caíram no período (cancelados ficam de fora). Pedido devolvido depois CONTA como venda — a devolução desconta no Faturamento e no Lucro, não aqui.'},
        {label:'Número de Unidades Vendidas',value:String(unidadesLiq),icon:'ti-package',color:t.blue,
          tip:`Unidades LÍQUIDAS — as que ficaram vendidas de verdade.${unidadesReemb>0?`\n${unidades} vendidas − ${unidadesReemb} reembolsada${unidadesReemb>1?'s':''} = ${unidadesLiq}.`:`\n${unidades} vendidas, nenhuma reembolsada no período.`}\nÉ a mesma contagem que o CMV usa: unidade devolvida não cobra custo.`},
        {label:'Ticket Médio',value:brl2(ticket),icon:'ti-receipt',color:t.grn,
          tip:'Faturamento ÷ número de vendas.'},
        {label:'Retorno Sobre Investimento',value:cm?pc(roi):dash,icon:'ti-rotate-clockwise',color:t.grn,
          tip:'Lucro Bruto ÷ custo dos produtos vendidos (CMV). Quanto cada real investido em mercadoria devolveu no período.'},
        {label:'Valor em Ads',value:adsPending?'…':(ads===null?dash:brl2(ads)),icon:'ti-speakerphone',color:t.grn,
          tip:'Gasto REAL de anúncio no período (relatório da Advertising API), não estimativa.'},
        {label:'TACOS',value:adsPending?'…':(tacos===null?dash:pc(tacos)),icon:'ti-target',color:t.grn,
          tip:'Ads ÷ receita líquida do período (a receita recebida, com frete/embrulho — a mesma base da Margem e do MPA). Quanto da sua venda o anúncio consome — TACOS subindo com venda parada é sinal de dependência.'},
        {label:'Lucro bruto pós ADS',value:adsPending?'…':((cm&&lucroPosAds!==null)?brl2(lucroPosAds):dash),icon:'ti-coin',color:t.grn,
          tip:'Lucro Bruto − gasto de anúncio. É o que de fato sobrou no período.'},
        {label:'MPA',value:adsPending?'…':((cm&&mpa!==null)?pc(mpa):dash),icon:'ti-chart-pie',color:t.grn,
          tip:'Margem Pós-Anúncio: lucro pós ads ÷ receita líquida. A margem final da operação.'},
      ],
      comp:[
        {name:'Lucro líquido',value:Math.max(0,Math.round(lucroPosAds??lucroBruto)),color:t.grn},
        {name:'CMV',value:Math.round(cmv),color:t.vio},
        {name:'Comissão',value:Math.round(L.comissao||0),color:t.gold},
        {name:'Ads',value:Math.round(ads||0),color:t.red},   // sem dado, some da rosca (filter x.value>0)
        {name:'FBA',value:Math.round(L.fba||0),color:t.blue},
        {name:'Outros',value:Math.round((L.taxaPrograma||0)+(L.armazenagem||0)+(L.assinatura||0)+(L.devolucoes||0)),color:t.t3},
      ].filter(x=>x.value>0),
    }
  })() : null
  // Cards-base (labels + cor de acento). Viram esqueleto "…" (carregando) ou "—" (não conectado).
  const KPI_BASE = [
    {label:'Faturamento',color:t.vio},{label:'Líq. do Marketplace',color:t.blue},{label:'Lucro Bruto',color:t.grn},{label:'Margem',color:t.grn},
    {label:'Número de Vendas',color:t.blue},{label:'Número de Unidades Vendidas',color:t.blue},{label:'Ticket Médio',color:t.grn},{label:'Retorno Sobre Investimento',color:t.grn},
    {label:'Valor em Ads',color:t.grn},{label:'TACOS',color:t.grn},{label:'Lucro bruto pós ADS',color:t.grn},{label:'MPA',color:t.grn},
  ]
  const loadingKpis = KPI_BASE.map(k=>({...k,value:'…'}))
  // NÃO conectado → tudo zerado ("—"), NUNCA o mock (evita o cliente achar que é a conta dele).
  const emptyKpis = KPI_BASE.map(k=>({...k,value:'—'}))
  const shownKpis:any[] = RK ? RK.kpis : (connected ? loadingKpis : emptyKpis)
  // Gráfico: SEMPRE 30 dias por data (não muda com o filtro de período) — igual ao Gestor.
  const cSrc = chart30 || realDre
  const realChart = !!cSrc?.daily
  // ⚠️ DOIS defeitos nesta série, os dois corrigidos aqui.
  // (1) O payload de `?daily=1` NÃO traz `linhas` nem `liqMarketplace` (o backend
  //     devolve só {daily,faturamento,vendas}), então `netRatio` dava 0 e a área
  //     verde ficava CHAPADA em R$ 0,00 nos 30 dias, ao lado de um card dizendo
  //     "Lucro Bruto R$ X". Agora cai no `realDre`, que tem as linhas.
  // (2) O nome mentia: mesmo funcionando, `receita × (liq/receita)` é o LÍQUIDO DO
  //     MARKETPLACE — não passa perto de lucro, porque ignora CMV e imposto.
  //     Chamar isso de "Lucro líquido" é a mesma doença de sempre.
  const rSrc = (cSrc?.linhas?.receitaBruta||0)>0 ? cSrc : realDre
  const netRatio = (rSrc?.linhas?.receitaBruta||0)>0 ? (rSrc.liqMarketplace||0)/rSrc.linhas.receitaBruta : null
  // ⭐ A série "Receita" desenha o VALOR DA VENDA por dia (daily[].principal, sem o
  // frete do comprador) — mesma régua do KPI (01/09). Payload antigo sem o campo
  // cai na receita de sempre. O líquido proporcional aplica o ratio sobre a MESMA
  // base bruta em que ele foi medido (senão a área verde encolheria sem motivo).
  const chartData:any[] = realChart
    ? fillDaily(cSrc.daily,cSrc.period?.from,cSrc.period?.to).map((x:any)=>({...x,
        receita:(x.principal ?? x.receita),
        liq:netRatio===null?null:Math.round(x.receita*netRatio*100)/100}))
    : []   // não conectado / carregando → gráfico vazio (sem mock)
  const chartXKey = 'label'
  // Top 15 produtos vendidos no período (real) com métricas por produto (estilo Gestor).
  const L = realDre?.linhas||{}
  const fatTot = realDre ? (L.receitaBruta||0) : 0
  const feesTot = (L.comissao||0)+(L.fba||0)+(L.taxaPrograma||0)+(L.armazenagem||0)+(L.assinatura||0)+(L.outrasTaxas||0)
  const top15 = realDre?.produtos ? (realDre.produtos as any[]).slice(0,15).map(p=>{
    // Mesma função do modal e da Curva ABC — as três não têm como discordar.
    const M=margemDoProduto({linhas:L,produto:p,reembolsos:realDre?.reembolsos,
      custoUnit:costs[p.sku]||0,imposto,ads:adsDoProduto(adsReal,p.sku,p.asin).valor})
    const units=p.units||0
    return {p,units,
      // ⭐ Coluna "Faturado" = VALOR DA VENDA (preço do anúncio) — Σ das linhas
      // fecha com o KPI por construção (ambos = principal). Payload antigo cai na
      // régua líquida de sempre. Devolução/lucro seguem nas colunas próprias.
      receita:(M.principal ?? M.receitaLiquida),
      // "Preço méd." = preço do ANÚNCIO médio — era recebido/un e num FBA com
      // frete mostrava R$14,96 num anúncio de R$11,99 (a queixa do cliente).
      preco:units>0?((M.principal ?? M.receitaBruta))/units:0,
      custoU:costs[p.sku]||0,
      repres:(L.principal??0)>0&&M.principal!==null ? (M.principal/L.principal*100)
            : (fatTot>0?M.receitaBruta/fatTot*100:0),
      devolucao:M.devolucaoValor,
      // ⚠️ A coluna "Margem" é ANTES do ads (pareia com "Lucro"); o pós-ads é a
      // coluna MPA. M.margem colapsava pro pós-ads quando havia ads medido, então
      // Margem e MPA saíam IDÊNTICAS num produto que gastou em anúncio — ilógico.
      lucro:M.lucroAntesAds, margem:(M.lucroAntesAds!=null&&M.receitaLiquida>0)?M.lucroAntesAds/M.receitaLiquida*100:null,
      custoAds:M.ads, lucroPos:M.lucro,
      mpa:(M.lucro!==null&&M.receitaLiquida>0)?M.lucro/M.receitaLiquida*100:null}
  }) : []
  const adsReal_=temAdsPorSku(adsReal)
  const sangria=adsSemVenda(adsReal,realDre?.produtos||[])
  return(<>
    {/* 0) Qual relógio está na tela, e o que mudou desde a última visita. Vem
        ANTES dos KPIs de propósito: é a legenda deles. */}
    {realDre && selo && <SeloEDiario selo={selo} diario={diario||null} hide={hide}/>}
    {/* A reconciliação só existe quando há uma estimativa antiga pra comparar —
        e é ela que responde "por que o número que eu vi não é o que fechou". */}
    {realDre && recon && <ReconciliacaoCard rec={recon} hide={hide}/>}
    {/* 1) KPIs — cards estilo Gestor, 4 por linha */}
    <div className="ora-kpis" style={{display:'grid',gridTemplateColumns:'repeat(4,minmax(0,1fr))',gap:13,marginBottom:16}}>
      {shownKpis.map((k:any,i:number)=><KPI key={i} {...k} hide={hide}/>)}
    </div>
    {realDre && <OrigemDasTaxas fees={realDre.fees} cores={{gold:t.gold,t1:t.t1,t2:t.t2,t3:t.t3,card:t.card,line:t.line}}/>}
    {realDre && <AvisoIsencao isencao={realDre.isencaoTarifas} cores={{gold:t.gold,t1:t.t1,t2:t.t2,t3:t.t3,card:t.card,line:t.line}}/>}
    {/* ⚠️ Produto sem custo cadastrado entra no lucro com CMV ZERO: a receita conta
        inteira e o custo não. O agregado fica otimista e nada avisava. */}
    {realDre && semCusto>0 && (
      <div style={{display:'flex',gap:9,alignItems:'flex-start',background:t.dark?'rgba(255,183,3,0.06)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(255,183,3,0.22)':'#FDE68A'}`,borderRadius:11,padding:'10px 13px',marginBottom:16}}>
        <i className="ti ti-alert-triangle" style={{fontSize:14,color:t.gold,marginTop:1}} aria-hidden="true"/>
        <span style={{fontSize:11.5,color:t.t2,lineHeight:1.45}}>
          <b style={{color:t.t1}}>{semCusto} produto{semCusto>1?'s':''} sem custo cadastrado</b> — {brl2(receitaSemCusto)} de receita entra no lucro e na margem acima <b>sem nenhum custo descontado</b>, então os dois estão otimistas. Informe o CMV em <b>Gerenciamento</b>.
        </span>
      </div>
    )}
    {realDre?.posFechamento?.qtd>0 && <PosFechamentoCard pf={realDre.posFechamento} hide={hide}/>}
    {/* 2) Gráfico de receitas — sempre 30 dias por data, largura cheia */}
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'16px 18px',marginBottom:16}}>
      <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:12}}>
        <span style={{fontFamily:FG,fontSize:15,fontWeight:600,color:t.t1}}>Resumo de Receitas</span>
        <span style={{fontFamily:FG,fontSize:11,color:t.t3}}>{realChart?'últimos 30 dias':'período selecionado'}{netRatio!==null?' · líquido proporcional ao período':''}</span>
      </div>
      <div style={{height:300}}>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={chartData} margin={{top:6,right:10,left:0,bottom:0}}>
            <defs>
              <linearGradient id="gReceita" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={t.vio} stopOpacity={0.34}/><stop offset="100%" stopColor={t.vio} stopOpacity={0.02}/></linearGradient>
              <linearGradient id="gLucro" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={t.grn} stopOpacity={0.3}/><stop offset="100%" stopColor={t.grn} stopOpacity={0.02}/></linearGradient>
            </defs>
            <CartesianGrid stroke={t.grid} vertical={false}/>
            <XAxis dataKey={chartXKey} tick={{fill:t.t3,fontSize:11,fontFamily:FG}} tickLine={false} axisLine={{stroke:t.line}} interval="preserveStartEnd" minTickGap={28} tickMargin={8}/>
            <YAxis tick={{fill:t.t3,fontSize:10.5,fontFamily:FG}} tickLine={false} axisLine={false} width={82} tickFormatter={(v:number)=>'R$ '+Math.round(v).toLocaleString('pt-BR')}/>
            <RTooltip contentStyle={{background:t.tipBg,border:`1px solid ${t.line2}`,borderRadius:10,fontSize:12,color:t.t1,fontFamily:FG}} labelStyle={{color:t.t3,fontWeight:600,marginBottom:4}} formatter={(v:any,n:any)=>[brl2(Number(v)),n]}/>
            <Area type="monotone" dataKey="receita" name="Receita" stroke={t.vio} strokeWidth={2.4} fill="url(#gReceita)" dot={false} activeDot={{r:4}}/>
            {realChart && netRatio!==null && <Area type="monotone" dataKey="liq" name="Líq. do Marketplace" stroke={t.grn} strokeWidth={2.4} fill="url(#gLucro)" dot={false} activeDot={{r:4}}/>}
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
    {/* 3) Top 15 produtos vendidos */}
    {(realDre || connected) && (
      <div>
        <div style={{fontFamily:FG,fontSize:15,fontWeight:600,color:t.t1,marginBottom:10}}>Top 15 produtos vendidos</div>
        {!realDre ? (
          <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Carregando produtos da Amazon…</div>
        ) : top15.length===0 ? (
          <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5}}>Nenhuma venda no período selecionado.</div>
        ) : (
          <Table head={[
            {label:'Produto',w:'24%'},{label:'Preço méd.',right:true},{label:'Custo un.',right:true},{label:'Unid.',right:true},
            {label:'Faturado',right:true},{label:'Repres.',right:true},{label:'Lucro',right:true},{label:'Margem',right:true},
            {label:'Custo Ads',right:true},{label:'Lucro pós ADS',right:true},{label:'MPA',right:true},{label:'',right:true},
          ]}>
            {top15.map((r,i)=>(
              <tr key={i}>
                <ProdCell p={{id:r.p.sku,image:r.p.image,name:r.p.name||r.p.sku,sku:r.p.sku}} blur={r.p.demoBlur ?? hide}/>
                <NumTd hide={hide}>{brl2(r.preco)}</NumTd>
                <NumTd color={r.custoU>0?t.t1:t.t3} hide={hide}>{r.custoU>0?brl2(r.custoU):'—'}</NumTd>
                <NumTd>{r.units}</NumTd>
                {/* ⭐ "POR QUE A VENDA SAIU MAIS BARATA QUE O ANÚNCIO?" na LINHA, não
                    só na lupa (05/08). O cliente batia o olho no líquido (R$26,48)
                    sem ver o anúncio (R$34,97) e achava a venda/o Oráculo errado.
                    Mostra o preço de tabela riscado quando houve desconto; a
                    decomposição completa (cupom/frete) segue no modal. */}
                <NumTd strong hide={hide}>{brl2(r.receita)}
                  {/* ⭐ Régua nova: o número JÁ é o valor da venda (preço do anúncio,
                      antes do cupom) — o riscado com frete saiu. Se houve cupom, a
                      dedução aparece como sub-linha nomeada (a conta completa na lupa). */}
                  {((r.p?.descontoProduto||0)+(r.p?.descontoIndiviso||0)) > 0.005 && (
                    <span style={{display:'block',fontSize:9.5,fontWeight:400,color:t.gold}} title="Cupom/desconto concedido no período — deduzido no 'Recebido da venda' (veja a lupa)">cupom −{brl2((r.p.descontoProduto||0)+(r.p.descontoIndiviso||0))}</span>
                  )}
                  {r.p?.principal===undefined && (r.p?.precoTabela||0) > r.receita + 0.005 && (
                    <span style={{display:'block',fontSize:9.5,fontWeight:400,color:t.t3,textDecoration:'line-through'}} title="Preço do anúncio antes do cupom/promoção — veja a decomposição na lupa">de {brl2(r.p.precoTabela)}</span>
                  )}
                </NumTd>
                <NumTd color={t.t2}>{r.repres.toFixed(1).replace('.',',')}%</NumTd>
                <NumTd color={r.custoU>0&&r.lucro!==null?(r.lucro>=0?t.grn:t.red):t.t3} hide={hide}>{r.custoU>0&&r.lucro!==null?brl2(r.lucro):'—'}</NumTd>
                <PillTd>{r.custoU>0&&r.margem!==null?<Pill kind={r.margem>20?'grn':r.margem>0?'gold':'red'}>{pc(r.margem)}</Pill>:<span style={{fontSize:10.5,color:t.t3}}>—</span>}</PillTd>
                {/* com dado real, R$0 é resposta (não anunciou) — não vira travessão.
                    `null` = sem dado por produto: "—", nunca um rateio. */}
                <NumTd color={(r.custoAds||0)>0?t.t1:t.t3} hide={hide}>{r.custoAds===null?'—':brl2(r.custoAds)}</NumTd>
                <NumTd color={r.custoU>0&&r.lucroPos!==null?(r.lucroPos>=0?t.grn:t.red):t.t3} hide={hide}>{r.custoU>0&&r.lucroPos!==null?brl2(r.lucroPos):'—'}</NumTd>
                <PillTd>{r.custoU>0&&r.mpa!==null?<Pill kind={r.mpa>15?'grn':r.mpa>0?'gold':'red'}>{pc(r.mpa)}</Pill>:<span style={{fontSize:10.5,color:t.t3}}>—</span>}</PillTd>
                <PillTd><ZoomBtn onClick={()=>onDetail?.(r.p)}/></PillTd>
              </tr>
            ))}
          </Table>
        )}
        {/* ⭐ A sangria que o rateio escondia: ads em produto que não vendeu. Antes
            esse custo era empurrado pra cima de quem vendeu, e o produto que
            queimava aparecia com custo de ads ZERO (não tem receita → share 0). */}
        {sangria.total>0 && (
          <div style={{display:'flex',gap:10,alignItems:'flex-start',background:t.dark?'rgba(255,183,3,0.06)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(255,183,3,0.22)':'#FDE68A'}`,borderRadius:12,padding:'11px 14px',marginTop:12}}>
            <i className="ti ti-alert-triangle" style={{fontSize:15,color:t.gold,marginTop:1}} aria-hidden="true"/>
            <div style={{minWidth:0}}>
              <div style={{fontSize:12,color:t.t1,fontWeight:600}}>{brl2(sangria.total)} em ads foram para produtos que não venderam no período</div>
              <div style={{fontSize:11,color:t.t2,marginTop:3,fontFamily:FG}}>
                {sangria.itens.slice(0,4).map(x=>`${x.sku} ${brl2(x.spend)}`).join(' · ')}{sangria.itens.length>4?` · +${sangria.itens.length-4}`:''}
              </div>
              <div style={{fontSize:10.5,color:t.t3,marginTop:4}}>Esse custo não entra na margem de nenhum produto acima — ele é real e sai do seu lucro do período.</div>
            </div>
          </div>
        )}
        <div style={{fontFamily:FG,fontSize:10.5,color:t.t3,marginTop:8}}>Informe o custo (CMV) em Ajustes → Gerenciamento para ver lucro, margem e MPA. Comissão e FBA rateados por faturamento. {adsReal_?'Ads = gasto REAL de cada produto (relatório da Amazon).':'O gasto de ads por produto ainda está sincronizando — as colunas de Ads ficam vazias até chegar. Não rateamos o total da conta: isso faria a margem de um produto depender do que os outros gastaram.'}</div>
      </div>
    )}
  </>)
}

/* ── Abas tabulares ─────────────────────────────────────────────────────── */
/* VENDAS — PEDIDO A PEDIDO, no formato do Gestor Seller.
   Antes esta aba era um ranking com TUDO do dia somado por produto: o seller via
   "3 unidades, R$239,70" e não conseguia responder "quanto a Amazon me cobrou
   NAQUELE pedido das 19h?". Agora cada pedido é um cartão, cada item uma linha
   com a conta completa até a margem, e a setinha abre o detalhe do pedido.
   ⚠️ As taxas por unidade saem do `produtos[]` da DRE (comissão e FBA MEDIDOS por
   SKU) divididas pelas unidades do período — assim a soma dos pedidos fecha com o
   card do produto e com a DRE por construção, e não por coincidência. */
function Vendas({realDre,costs,extras,imposto,hide,connected,adsReal,onDetail,ajustes,onAddAjuste,onRemoverAjuste}:{realDre?:any;costs:Record<string,number>;extras:Record<string,number>;imposto:number;hide:boolean;connected?:boolean|null;adsReal?:any;onDetail?:(p:any)=>void;ajustes:AjustePedido[];onAddAjuste:(a:Omit<AjustePedido,'id'>)=>void;onRemoverAjuste:(id:string)=>void}){
  const t=useT()
  const [dados,setDados]=useState<any|null>(null)
  const [aberto,setAberto]=useState<string|null>(null)
  const from=realDre?.period?.from, to=realDre?.period?.to
  useEffect(()=>{
    if(!from||!to){ return }
    let vivo=true; setDados(null)
    const qs=new URLSearchParams(); qs.set('from',from); qs.set('to',to)
    fetch(`/api/amazon/orders?${qs}`).then(r=>r.json())
      .then(d=>{ if(vivo) setDados(d) }).catch(()=>{ if(vivo) setDados({available:false}) })
    return ()=>{ vivo=false }
  },[from,to])

  if(connected===false) return <ConnectEmpty/>
  if(!realDre) return <LoadingBox/>

  // Índice por SKU: nome, foto e as taxas MEDIDAS por unidade.
  const porSku=new Map<string,any>()
  for(const p of (realDre.produtos||[])){
    const un=p.units||0
    porSku.set(p.sku,{
      nome:p.name||p.sku, image:p.image||'', asin:p.asin||'',
      comissaoUn:(un>0&&p.feeMedido)?(p.comissao||0)/un:null,
      fbaUn:(un>0&&p.feeMedido)?(p.fba||0)/un:null,
      feeMedido:!!p.feeMedido,
      // Preço médio do período — o MESMO que a DRE usou pro pedido Pendente,
      // cujo valor a Amazon suprime. Sem isto o pedido vinha com receita 0 e
      // comissão/FBA/CMV cheios em cima = prejuízo fantasma.
      precoUn:un>0?(p.receita||0)/un:0,
      // ⭐ A estimativa EXATA por unidade que a DRE aplicou no pedido Pendente
      // (`base = est.unit × qtd`). O `precoUn` acima é a média do período —
      // MISTURA venda faturada com pendente e não fecha exato quando o SKU teve
      // os dois no período. Usar `estimativaUn` faz a linha somar exatamente com
      // o card (regra 29/48: linha tem que fechar com ela mesma).
      estimativaUn:(p.estimativa?.unit||0)>0?p.estimativa.unit:null,
    })
  }
  const custoDe=(sku:string)=>costs[sku]||0
  const extraDe=(sku:string)=>extras[sku]||0

  // Conta de UM item do pedido — a mesma ordem de dedução do card do produto.
  const contaItem=(it:any)=>{
    const ref=porSku.get(it.sku)
    const qty=it.qty||0
    // PEDIDO PENDENTE: a Amazon suprime o valor e o espelho guarda 0. A DRE cai
    // no preco do anuncio; ler o espelho cru aqui fazia a MESMA venda valer
    // R$79,90 no card do produto e R$0,00 nesta aba - com o custo cheio em cima,
    // virava prejuizo. Usa o mesmo preco medio que a DRE ja aplicou.
    const bruto=it.receita||0
    // Estimativa exata da DRE quando existe; média do período como reserva (dado
    // antigo sem `estimativa`). Assim a linha do pendente fecha com o card.
    const estUn=ref?.estimativaUn||ref?.precoUn||0
    const estimado=bruto<=0&&qty>0&&estUn>0
    const receita=estimado?(estUn*qty):bruto
    // Nem o anuncio tinha preco -> nao inventa nada e nao cobra custo de nada.
    const semPreco=receita<=0&&qty>0
    const comissao=(semPreco||ref?.comissaoUn==null)?null:ref.comissaoUn*qty
    const fba=(semPreco||ref?.fbaUn==null)?null:ref.fbaUn*qty
    const liq=(comissao===null||fba===null)?null:receita-comissao-fba
    const imp=receita*(imposto/100)
    const cmv=semPreco?0:custoDe(it.sku)*qty, custoExtra=semPreco?0:extraDe(it.sku)*qty
    const temCusto=!semPreco&&(custoDe(it.sku)>0||extraDe(it.sku)>0)
    // 🚨 FBA: o frete que entrou (dentro de receita/liq) é da Amazon — ela estorna
    // (ShippingChargeback). Neta SÓ no lucro, mantendo receita/líquido brutos (que
    // batem com a conciliação e o card agregado). Sem isto o lucro do pedido FBA
    // com frete saía inflado (o estorno vivia em "outras" e a lupa não o subtraía).
    const freteFbaItem=(it._fba&&!estimado)?(Number(it.frete)||0):0
    const lucro=(liq===null||!temCusto)?null:liq-imp-cmv-custoExtra-freteFbaItem
    return {ref,receita,qty,comissao,fba,liq,imp,cmv,custoExtra,temCusto,lucro,estimado,semPreco,
      margem:(lucro!==null&&receita>0)?lucro/receita*100:null}
  }

  const pedidos:any[]=dados?.pedidos||[]
  return(<>
    <Hint>Cada venda do período, pedido a pedido — com o que a Amazon cobrou em cada um. Clique na seta pra abrir o detalhe do pedido. O gasto de anúncio não entra aqui: ele é do período, não de um pedido.</Hint>
    {dados===null ? <LoadingBox/>
      : !dados.available ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>
          Detalhe por pedido {dados.reason==='demo'?'não disponível na conta demo':'sincronizando — disponível em instantes'}.
        </div>
      ) : pedidos.length===0 ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Nenhuma venda no período selecionado.</div>
      ) : pedidos.map((o:any)=>(
        <PedidoCard key={o.orderId} pedido={o} conta={contaItem} hide={hide}
          expandido={aberto===o.orderId} onToggle={()=>setAberto(aberto===o.orderId?null:o.orderId)}
          ajustes={ajustes} onAddAjuste={onAddAjuste} onRemoverAjuste={onRemoverAjuste}
          nomeDe={(sku:string)=>porSku.get(sku)?.nome||sku}
          onProduto={(sku:string)=>{ const r=porSku.get(sku); onDetail?.({sku,name:r?.nome||sku,image:r?.image,asin:r?.asin}) }}/>
      ))}
  </>)
}

/* Cartão de UM pedido. Estrutura do Gestor: cabeçalho com selo/data/hora/canal,
   uma linha por item com a conta até a margem, e a setinha que abre o resumo. */
function PedidoCard({pedido,conta,hide,expandido,onToggle,onProduto,ajustes,onAddAjuste,onRemoverAjuste,nomeDe}:{pedido:any;conta:(it:any)=>any;hide:boolean;expandido:boolean;onToggle:()=>void;onProduto:(sku:string)=>void;ajustes:AjustePedido[];onAddAjuste:(a:Omit<AjustePedido,'id'>)=>void;onRemoverAjuste:(id:string)=>void;nomeDe:(sku:string)=>string}){
  const t=useT()
  const [lancar,setLancar]=useState<'credito'|'custo'|null>(null)
  const meusAjustes=ajustesDoPedido(ajustes,pedido.orderId)
  const pend=/pending/i.test(pedido.status||'')
  const itens=(pedido.itens||[])
  // FBA (AFN): o frete do comprador é da Amazon (ela credita e estorna). Passa pro
  // `conta` netar no lucro por-item — assim item e pedido batem (ver comentário abaixo).
  const isFba=/AFN/i.test(String(pedido?.channel||''))
  const c=itens.map((it:any)=>conta({...it,_fba:isFba}))
  const som=(f:(x:any)=>number|null)=>c.reduce((s:number,x:any)=>s+(f(x)??0),0)
  const algumSemFee=c.some((x:any)=>x.liq===null)
  const algumSemCusto=c.some((x:any)=>!x.temCusto)
  const algumEstimado=c.some((x:any)=>x.estimado)
  const todosSemPreco=c.length>0&&c.every((x:any)=>x.semPreco)
  const tot={receita:som(x=>x.receita),comissao:som(x=>x.comissao),fba:som(x=>x.fba),
    imp:som(x=>x.imp),cmv:som(x=>x.cmv),extra:som(x=>x.custoExtra)}
  // ⭐ VALOR DA VENDA = preço do ANÚNCIO (item puro), separado do frete que o
  // comprador pagou. Era a raiz da confusão: um item de R$29,99 aparecia como R$38
  // (o frete somado) e um de R$399 com cupom aparecia como R$365 (o cupom embutido).
  // Agora o anúncio vem NOMEADO e frete/cupom viram LINHAS — a identidade fecha:
  // valorVenda + frete + embrulho − desconto = Recebido (= tot.receita = receitaDoItem).
  const valorVenda=itens.reduce((s:number,it:any)=>s+(Number(it.precoItem)||0),0)
  const freteReceita=itens.reduce((s:number,it:any)=>s+(Number(it.frete)||0),0)
  const embrulhoReceita=itens.reduce((s:number,it:any)=>s+(Number(it.embrulho)||0),0)
  // 🚨 MODALIDADE: no FBA (AFN) o frete que o comprador paga é da AMAZON (cobre a
  // logística) — ela credita o frete e ESTORNA na mesma hora (ShippingChargeback).
  // O comprador não-Prime num item barato paga frete, e ele NÃO é receita do seller.
  // Só no FBM (envio próprio) o frete fica com o seller. Aqui o frete do FBA é
  // "lavado": entra no Recebido bruto (= receitaDoItem, o que a conciliação usa) e
  // sai numa linha logo abaixo, netando — assim o lucro do pedido fecha certo (antes
  // o estorno vivia em "outras taxas" e a lupa do pedido não o subtraía → lucro FBA inflado).
  const freteFbaLavado=isFba?freteReceita:0
  // Só decompõe quando fecha (item real, não estimado) e há algo pra separar.
  const temDecomp=!todosSemPreco&&!algumEstimado&&valorVenda>0.005&&(freteReceita>0.005||embrulhoReceita>0.005||(pedido?.desconto?.total||0)>0.005)
  // Lançamentos avulsos entram no lucro DO PEDIDO (e no do período, via
  // totaisDoPeriodo) — mas nunca no custo unitário do produto.
  const ajCred=meusAjustes.filter(a=>a.tipo==='credito').reduce((s,a)=>s+(Number(a.valor)||0),0)
  const ajCusto=meusAjustes.filter(a=>a.tipo==='custo').reduce((s,a)=>s+(Number(a.valor)||0),0)
  // O frete-lavado do FBA já é netado no lucro por-item (contaItem), então aqui só soma.
  const lucroTot=(algumSemFee||algumSemCusto)?null:som(x=>x.lucro)+ajCred-ajCusto
  const d=new Date(pedido.date)
  const data=d.toLocaleDateString('pt-BR'), hora=d.toLocaleTimeString('pt-BR',{hour12:false})

  const th:React.CSSProperties={fontSize:9.5,fontWeight:700,color:t.t3,textTransform:'uppercase',letterSpacing:'0.045em',padding:'0 10px 8px',fontFamily:FG,whiteSpace:'nowrap'}
  const td:React.CSSProperties={fontSize:12.5,color:t.t1,fontFamily:FG,fontVariantNumeric:'tabular-nums',padding:'0 10px',textAlign:'right',whiteSpace:'nowrap'}
  const meta:React.CSSProperties={display:'inline-flex',alignItems:'center',gap:5,fontSize:12,color:t.t2,fontFamily:FG}
  const dash=<span style={{color:t.t3}}>—</span>
  const money=(v:number|null)=>v===null?dash:<span style={{filter:hide?'blur(6px)':'none'}}>{brl2(v)}</span>

  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,marginBottom:14,overflow:'hidden',boxShadow:t.dark?'none':'0 1px 2px rgba(16,24,40,0.05)'}}>
      {/* Cabeçalho do pedido */}
      {/* ⚠️ Duas faixas com `minWidth:0`, não um flex-wrap solto: com o selo
          "Pendente" presente, o `marginLeft:auto` do "Amazon BR" empurrava ele pra
          uma segunda linha e o cabeçalho ficava torto. Agora a esquerda encolhe e
          a direita fica ancorada. */}
      <div style={{display:'flex',alignItems:'center',gap:12,padding:'13px 18px',borderBottom:`1px solid ${t.line}`}}>
        <div style={{display:'flex',alignItems:'center',gap:14,flexWrap:'wrap' as const,minWidth:0,flex:1}}>
          <span title={pend?'Aguardando a Amazon confirmar':'Confirmado'} style={{width:11,height:11,borderRadius:'50%',background:pend?t.gold:t.grn,flexShrink:0}}/>
          <span style={meta}><i className="ti ti-calendar" style={{fontSize:14}} aria-hidden="true"/>{data}</span>
          <span style={meta}><i className="ti ti-clock" style={{fontSize:14}} aria-hidden="true"/>{hora}</span>
          <span style={meta}><i className="ti ti-truck-delivery" style={{fontSize:14}} aria-hidden="true"/>{pedido.channel==='AFN'?'FBA — Logística da Amazon':'FBM — Envio próprio'}</span>
          {pend && <Pill kind="gold">Pendente</Pill>}
        </div>
        <span style={{display:'inline-flex',alignItems:'center',gap:7,fontSize:12,color:t.t3,fontFamily:FG,flexShrink:0,whiteSpace:'nowrap'}}>
          <i className="ti ti-brand-amazon" style={{fontSize:15,color:t.gold}} aria-hidden="true"/>Amazon BR
        </span>
      </div>

      {/* Itens do pedido */}
      {/* scrollbarColor: no tema escuro a barra nativa saía BRANCA cortando o card. */}
      <div style={{padding:'14px 18px 4px',overflowX:'auto',scrollbarWidth:'thin' as const,
                   scrollbarColor:t.dark?'rgba(255,255,255,0.18) transparent':'rgba(0,0,0,0.18) transparent'}}>
        <table style={{width:'100%',borderCollapse:'collapse',minWidth:820}}>
          <thead><tr>
            <th style={{...th,textAlign:'left',width:'32%'}}>Item</th>
            <th style={{...th,textAlign:'right'}}>Qtd</th>
            <th style={{...th,textAlign:'right'}}>Recebido</th>
            <th style={{...th,textAlign:'right'}}>Preço do anúncio</th>
            <th style={{...th,textAlign:'right'}}>Líquido do marketplace</th>
            <th style={{...th,textAlign:'right'}}>Imposto</th>
            <th style={{...th,textAlign:'right'}}>Custo do produto</th>
            <th style={{...th,textAlign:'right'}}>Custo extra</th>
            <th style={{...th,textAlign:'right'}}>Lucro</th>
            <th style={{...th,textAlign:'right'}}>Margem</th>
          </tr></thead>
          <tbody>
            {itens.map((it:any,i:number)=>{
              const x=c[i]
              return(
                <tr key={i}>
                  <td style={{padding:'8px 10px'}}>
                    <button onClick={()=>onProduto(it.sku)} title="Ver detalhamento do produto"
                      style={{display:'flex',alignItems:'center',gap:11,background:'none',border:'none',padding:0,cursor:'pointer',textAlign:'left',width:'100%'}}>
                      <span style={{width:46,height:46,borderRadius:9,overflow:'hidden',flexShrink:0,background:t.dark?'#0F0F1E':'#F3F4F6',border:`1px solid ${t.line}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                        {x.ref?.image
                          ? <img src={x.ref.image} alt="" style={{width:'100%',height:'100%',objectFit:'cover'}}/>
                          : <i className="ti ti-package" style={{fontSize:19,color:t.t3}} aria-hidden="true"/>}
                      </span>
                      <span style={{minWidth:0}}>
                        <span style={{display:'block',fontSize:12.5,fontWeight:600,color:t.t1,lineHeight:1.35,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap',maxWidth:280}}>{x.ref?.nome||it.sku}</span>
                        <span style={{display:'block',fontSize:10.5,color:t.t3,marginTop:2,fontFamily:FG}}>SKU {it.sku}</span>
                      </span>
                    </button>
                  </td>
                  <td style={{...td,fontWeight:600}}>{it.qty}</td>
                  {/* "≈" quando o valor veio do preço do anúncio (Pendente, que a
                      Amazon manda sem preço) — afirmar exatidão que não temos foi
                      o que fez o cha-ching anunciar R$37 numa venda de R$32. */}
                  <td style={{...td,fontWeight:700}}>{x.semPreco?dash:<>{x.estimado&&<span style={{color:t.t3,fontWeight:500}}>≈ </span>}{money(x.receita)}</>}</td>
                  {/* ⭐ Preço do ANÚNCIO por unidade (o que o seller reconhece), não a
                      receita/qtd que inclui o frete. Fallback pra receita/qtd em dado
                      antigo sem precoItem. */}
                  <td style={td}>{x.semPreco?dash:money((Number(it.precoItem)>0?Number(it.precoItem):x.receita)/(x.qty>0?x.qty:1))}</td>
                  <td style={{...td,color:t.grn}}>{money(x.liq)}</td>
                  <td style={{...td,color:x.imp>0?t.red:t.t3}}>{x.semPreco?dash:money(x.imp)}</td>
                  <td style={{...td,color:x.cmv>0?t.red:t.t3}}>{x.temCusto?money(x.cmv):dash}</td>
                  <td style={{...td,color:x.custoExtra>0?t.red:t.t3}}>{x.temCusto?money(x.custoExtra):dash}</td>
                  <td style={{...td,fontWeight:700,color:x.lucro===null?t.t3:(x.lucro>=0?t.grn:t.red)}}>{money(x.lucro)}</td>
                  <td style={{...td,paddingRight:0}}>
                    {x.margem===null?dash:<Pill kind={x.margem>20?'grn':x.margem>0?'gold':'red'}>{pc(x.margem)}</Pill>}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {/* Detalhe do pedido (a setinha) */}
      {expandido && (
        <div style={{display:'grid',gridTemplateColumns:'minmax(0,1.35fr) minmax(260px,0.65fr)',gap:22,padding:'6px 18px 18px',alignItems:'start'}} className="ora-pedido-det">
          <div style={{display:'flex',flexDirection:'column' as const,gap:11}}>
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:11}}>
              <CaixaInfo t={t} rotulo="Data de criação" valor={`${data}, ${hora}`}/>
              <CaixaInfo t={t} rotulo="Situação" valor={pend?'Aguardando confirmação':'Confirmado pela Amazon'}/>
            </div>
            <CaixaInfo t={t} rotulo="" valor="" custom={
              <div style={{fontSize:12,color:t.t2,fontFamily:FG,lineHeight:1.8,textAlign:'center' as const}}>
                <div><b style={{color:t.t1}}>ID do pedido:</b>{' '}
                  <span style={{whiteSpace:'nowrap',fontVariantNumeric:'tabular-nums'}}>{pedido.orderId}</span></div>
                {itens.some((i:any)=>i.asin) && <div><b style={{color:t.t1}}>ASIN:</b>{' '}
                  {itens.map((i:any)=>i.asin).filter(Boolean).map((a:string,k:number)=>(
                    <span key={k} style={{whiteSpace:'nowrap'}}>{k>0?' · ':''}{a}</span>))}</div>}
              </div>}/>
          </div>
          <div style={{display:'flex',flexDirection:'column' as const,gap:2}}>
            {/* ⚠️ Num pedido com VÁRIOS itens, se um deles não tem tarifa medida a
                linha inteira ia pra "—" e escondia o que a gente sabe do outro.
                Mostra o que foi medido e marca como parcial — some o número
                incompleto, não o número inteiro. */}
            {/* ⭐ "POR QUE MEU ANÚNCIO SAIU MAIS BARATO?", no pedido.
                O preço que o anúncio pedia vem PRIMEIRO e o desconto aparece
                nomeado — o cliente liga um cupom de 5%, esquece, e hoje vê só o
                número final. `tabela − desconto = Total dos itens`, por construção.
                Só aparece quando houve desconto: linha sempre igual é ruído. */}
            {/* ⚠️ `algumEstimado` fora: `pedido.precoTabela` vem do espelho (só
                preço REAL) e `tot.receita` é calculado no front, que ESTIMA o item
                pendente. Com fontes diferentes dos dois lados a subtração não
                fecha — e uma decomposição que não fecha é pior que nenhuma. */}
            {/* ⭐ O PREÇO DO ANÚNCIO vem PRIMEIRO e NOMEADO — o "valor da venda" que
                o seller reconhece (399/29,99). SEM sinal: é o ponto de partida, não
                uma parcela (com "+" aqui e "+" no Recebido a coluna deixaria de somar). */}
            {temDecomp && (
              <LinhaPedido t={t} icone="ti-tag" cor={t.t2} rotulo="Valor da venda (preço do anúncio)" valor={valorVenda} hide={hide}/>
            )}
            {/* ⭐ FRETE que o comprador pagou — entra como RECEITA (a Amazon deposita).
                É a resposta do "29,99 virou 38": o frete é uma linha, não parte do preço. */}
            {temDecomp && freteReceita>0.005 && (
              <LinhaPedido t={t} icone="ti-truck-delivery" cor={t.t3} rotulo="Frete pago pelo comprador" valor={freteReceita} sinal="+" hide={hide}/>
            )}
            {temDecomp && embrulhoReceita>0.005 && (
              <LinhaPedido t={t} icone="ti-gift" cor={t.t3} rotulo="Embrulho pra presente" valor={embrulhoReceita} sinal="+" hide={hide}/>
            )}
            {/* ⚠️ CUPOM e FRETE GRÁTIS separados: no frete grátis a Amazon cobra o
                frete do comprador e devolve por aqui — os dois se anulam, líquido ZERO. */}
            {temDecomp && (pedido?.desconto?.produto||0)>0.005 && (
              <LinhaPedido t={t} icone="ti-discount-2" cor={t.gold}
                rotulo={`Cupom / oferta${pedido.desconto.pctProduto?` (${String(pedido.desconto.pctProduto).replace('.',',')}%)`:''}`}
                valor={pedido.desconto.produto} sinal="-" hide={hide}/>
            )}
            {temDecomp && (pedido?.desconto?.frete||0)>0.005 && (
              <LinhaPedido t={t} icone="ti-truck" cor={t.t3} rotulo="Desconto de frete" valor={pedido.desconto.frete} sinal="-" hide={hide}/>
            )}
            {temDecomp && pedido?.desconto?.produto==null && (pedido?.desconto?.total||0)>0.005 && (
              <LinhaPedido t={t} icone="ti-discount-2" cor={t.gold} rotulo="Desconto que você deu" valor={pedido.desconto.total} sinal="-" hide={hide}/>
            )}
            {/* Recebido da venda = o que de fato entrou (preço + frete + embrulho − desconto).
                É este número que fecha com a conciliação/repasse — não o preço do anúncio. */}
            <LinhaPedido t={t} icone="ti-shopping-cart" cor={t.grn} rotulo={temDecomp?"Recebido da venda":"Total dos itens"} valor={todosSemPreco?null:tot.receita}
              sinal={temDecomp ? "=" : "+"} hide={hide}/>
            {/* ⭐ FBA: o frete que entrou é da Amazon — ela credita e estorna na hora.
                Mostra ele SAINDO (repassado), pra o seller ver que no FBA o frete não é
                dele e o lucro fechar certo. No FBM esta linha não existe (o frete fica). */}
            {freteFbaLavado>0.005 && (
              <LinhaPedido t={t} icone="ti-truck-return" cor={t.t3} rotulo="Frete repassado à Amazon (FBA)" valor={freteFbaLavado} sinal="-" hide={hide}/>
            )}
            <LinhaPedido t={t} icone="ti-percentage" cor={t.red} rotulo="Comissão" valor={tot.comissao} sinal="-" hide={hide} parcial={algumSemFee}/>
            <LinhaPedido t={t} icone="ti-package" cor={t.red} rotulo="Taxa FBA" valor={tot.fba} sinal="-" hide={hide} parcial={algumSemFee}/>
            {tot.imp>0.005 && <LinhaPedido t={t} icone="ti-receipt-tax" cor={t.red} rotulo="Imposto" valor={tot.imp} sinal="-" hide={hide}/>}
            <LinhaPedido t={t} icone="ti-basket" cor={t.red} rotulo="Custo dos produtos" valor={tot.cmv} sinal="-" hide={hide} parcial={algumSemCusto}/>
            {tot.extra>0.005 && <LinhaPedido t={t} icone="ti-tools" cor={t.red} rotulo="Custo extra" valor={tot.extra} sinal="-" hide={hide}/>}
            {/* Lançamentos avulsos DESTE pedido — cada um com o nome que o seller
                deu e um ✕ pra desfazer. Sem a lista, dá pra lançar e não dá pra
                ver nem corrigir. */}
            {meusAjustes.map((a:AjustePedido)=>(
              <div key={a.id} style={{display:'flex',alignItems:'center',gap:10,padding:'7px 0'}}>
                <span style={{width:27,height:27,borderRadius:8,background:(a.tipo==='credito'?t.grn:t.red)+(t.dark?'22':'1A'),display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
                  <i className={`ti ${a.tipo==='credito'?'ti-plus':'ti-minus'}`} style={{fontSize:14,color:a.tipo==='credito'?t.grn:t.red}} aria-hidden="true"/>
                </span>
                <span style={{fontSize:12.5,color:t.t2,fontWeight:500,fontFamily:FG,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{a.nome}</span>
                <span style={{marginLeft:'auto',display:'flex',alignItems:'center',gap:8}}>
                  <span style={{fontSize:12.5,fontWeight:600,fontFamily:FG,fontVariantNumeric:'tabular-nums',color:a.tipo==='credito'?t.grn:t.red,filter:hide?'blur(6px)':'none',whiteSpace:'nowrap'}}>
                    {a.tipo==='credito'?'+':'−'}{brl2(a.valor)}
                  </span>
                  <button onClick={()=>onRemoverAjuste(a.id)} title="Remover lançamento"
                    style={{background:'none',border:'none',color:t.t3,cursor:'pointer',padding:2,lineHeight:1,fontSize:15}}>×</button>
                </span>
              </div>
            ))}
            <div style={{display:'flex',gap:9,marginTop:9,flexWrap:'wrap' as const}}>
              <button onClick={()=>setLancar('credito')} style={btnLanc(t,'credito')}>Adicionar crédito extra</button>
              <button onClick={()=>setLancar('custo')} style={btnLanc(t,'custo')}>Adicionar custo eventual</button>
            </div>
            <div style={{height:1,background:t.line,margin:'12px 0 6px'}}/>
            <LinhaPedido t={t} icone="ti-coin" cor={lucroTot===null?t.t3:(lucroTot>=0?t.grn:t.red)} rotulo="Lucro do pedido" valor={lucroTot} forte hide={hide}/>
            {algumSemCusto && <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.45}}>Informe o custo deste produto em <b>Gerenciamento</b> pra fechar o lucro do pedido.</div>}
            {algumSemFee && !todosSemPreco && <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.45}}>A tarifa deste produto ainda não voltou da Amazon.</div>}
            {algumEstimado && <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.45}}>Valor marcado com <b>≈</b> vem do preço do anúncio: a Amazon só libera o valor do pedido ao confirmar.</div>}
            {todosSemPreco && <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.45}}>A Amazon ainda não liberou o valor deste pedido e o preço do anúncio não respondeu. Nada é cobrado dele até o valor chegar — em vez de mostrar prejuízo que não existe.</div>}
          </div>
        </div>
      )}

      {/* Setinha — no lugar da lupinha */}
      <button onClick={onToggle} aria-expanded={expandido} title={expandido?'Fechar detalhe':'Ver detalhe do pedido'}
        style={{width:'100%',height:38,background:t.dark?'rgba(255,255,255,0.02)':'#FAFBFC',border:'none',borderTop:`1px solid ${t.line}`,color:t.t3,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}>
        <i className={`ti ti-chevron-${expandido?'up':'down'}`} style={{fontSize:19}} aria-hidden="true"/>
      </button>

      {lancar && <ModalLancamento t={t} tipo={lancar} itens={itens} nomeDe={nomeDe}
        onCancel={()=>setLancar(null)}
        onSalvar={(sku,nome,valor)=>{ onAddAjuste({orderId:pedido.orderId,sku,tipo:lancar,nome,valor,data:pedido.date}); setLancar(null) }}/>}
    </div>
  )
}
function btnLanc(t:Theme,tipo:'credito'|'custo'):React.CSSProperties{
  const c=tipo==='credito'?t.grn:t.red
  return {flex:'1 1 auto',padding:'8px 12px',borderRadius:9,border:`1px solid ${c}55`,background:c+(t.dark?'1F':'14'),
    color:c,fontSize:11.5,fontWeight:600,fontFamily:FG,cursor:'pointer',whiteSpace:'nowrap'}
}
/* Modal de lançamento — mesmo formulário do Gestor: item, nome e valor. */
function ModalLancamento({t,tipo,itens,nomeDe,onCancel,onSalvar}:{t:Theme;tipo:'credito'|'custo';itens:any[];nomeDe:(sku:string)=>string;onCancel:()=>void;onSalvar:(sku:string,nome:string,valor:number)=>void}){
  const [sku,setSku]=useState(itens[0]?.sku||'')
  const [nome,setNome]=useState('')
  const [valor,setValor]=useState('')
  const num=parseFloat(valor.replace(/\./g,'').replace(',','.'))
  const valido=!!sku&&nome.trim().length>0&&isFinite(num)&&num>0
  const cor=tipo==='credito'?t.grn:t.red
  const campo:React.CSSProperties={width:'100%',padding:'10px 13px',borderRadius:9,border:`1px solid ${t.line2}`,
    background:t.dark?'rgba(255,255,255,0.04)':'#FFFFFF',color:t.t1,fontSize:13,fontFamily:FG,outline:'none'}
  const rot:React.CSSProperties={display:'block',fontSize:11.5,color:t.t2,marginBottom:6,fontWeight:600,fontFamily:FG}
  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{ if(e.key==='Escape') onCancel() }
    document.addEventListener('keydown',esc); return ()=>document.removeEventListener('keydown',esc)
  },[onCancel])
  return(
    <ModalOverlay onClose={onCancel} zIndex={70}>
      <div onClick={e=>e.stopPropagation()} style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:16,width:'min(560px,96vw)',margin:'auto',boxShadow:'0 24px 70px rgba(0,0,0,0.35)'}}>
        <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',padding:'16px 20px',borderBottom:`1px solid ${t.line}`}}>
          <span style={{fontSize:15,fontWeight:700,color:t.t1}}>{tipo==='credito'?'Adicionar crédito extra':'Adicionar custo eventual'}</span>
          <button onClick={onCancel} aria-label="Fechar" style={{background:'none',border:'none',color:t.t3,fontSize:22,cursor:'pointer',lineHeight:1,width:40,height:40,margin:'-8px -8px -8px 0',flexShrink:0}}>×</button>
        </div>
        <div style={{padding:'18px 20px',display:'flex',flexDirection:'column' as const,gap:14}}>
          <div>
            <label style={rot}>Item</label>
            <select value={sku} onChange={e=>setSku(e.target.value)} style={{...campo,cursor:'pointer'}}>
              {itens.map((it:any,i:number)=><option key={i} value={it.sku}>{nomeDe(it.sku)}</option>)}
            </select>
          </div>
          <div>
            <label style={rot}>{tipo==='credito'?'Nome do crédito':'Nome do custo'}</label>
            <input value={nome} onChange={e=>setNome(e.target.value)} maxLength={60}
              placeholder={tipo==='credito'?'Ex: Reembolso de avaria':'Ex: Frete de devolução'} style={campo}/>
          </div>
          <div>
            <label style={rot}>Valor</label>
            <input value={valor} onChange={e=>setValor(e.target.value)} inputMode="decimal"
              placeholder="Ex: 10,00" style={campo}/>
          </div>
          <div style={{fontSize:10.5,color:t.t3,lineHeight:1.5}}>
            Entra <b>só neste pedido</b> e no lucro do período. Não altera o custo unitário do produto, então não afeta as outras vendas dele.
          </div>
        </div>
        <div style={{display:'flex',gap:10,justifyContent:'flex-end',padding:'14px 20px',borderTop:`1px solid ${t.line}`}}>
          <button onClick={onCancel} style={{padding:'9px 16px',borderRadius:9,border:`1px solid ${t.line2}`,background:'transparent',color:t.t2,fontSize:12.5,fontWeight:600,cursor:'pointer',fontFamily:FG}}>Cancelar</button>
          <button disabled={!valido} onClick={()=>onSalvar(sku,nome.trim(),num)}
            style={{padding:'9px 18px',borderRadius:9,border:'none',background:valido?cor:t.line2,color:valido?(t.dark?'#0A0A14':'#FFFFFF'):t.t3,
              fontSize:12.5,fontWeight:700,cursor:valido?'pointer':'not-allowed',fontFamily:FG}}>
            {tipo==='credito'?'Adicionar crédito':'Adicionar custo'}
          </button>
        </div>
      </div>
    </ModalOverlay>
  )
}
function CaixaInfo({t,rotulo,valor,custom}:{t:Theme;rotulo:string;valor:string;custom?:React.ReactNode}){
  return(
    <div style={{border:`1px solid ${t.line}`,borderRadius:11,padding:'13px 15px',background:t.dark?'rgba(255,255,255,0.02)':'#FFFFFF',textAlign:'center' as const}}>
      {custom || (<>
        <div style={{fontSize:12.5,fontWeight:600,color:t.t1,fontFamily:FG}}>{rotulo}</div>
        <div style={{fontSize:12,color:t.t2,marginTop:5,fontFamily:FG}}>{valor}</div>
      </>)}
    </div>
  )
}
/* ⚠️ `sinal` aceita '=' desde 03/08: com a decomposição do desconto, "Antes do
   desconto" e "Total dos itens" ficavam os DOIS com '+' e a coluna deixava de
   somar até o lucro — o olho lia duas entradas de receita onde há uma só. */
function LinhaPedido({t,icone,cor,rotulo,valor,sinal,forte,hide,parcial}:{t:Theme;icone:string;cor:string;rotulo:string;valor:number|null;sinal?:'+'|'-'|'=';forte?:boolean;hide:boolean;parcial?:boolean}){
  return(
    <div style={{display:'flex',alignItems:'center',gap:10,padding:'7px 0'}}>
      <span style={{width:27,height:27,borderRadius:8,background:cor+(t.dark?'22':'1A'),display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
        <i className={`ti ${icone}`} style={{fontSize:14,color:cor}} aria-hidden="true"/>
      </span>
      <span style={{fontSize:12.5,color:forte?t.t1:t.t2,fontWeight:forte?700:500,fontFamily:FG,minWidth:0}}>{rotulo}
        {parcial&&<span style={{display:'block',fontSize:10,color:t.t3,fontWeight:400,marginTop:1}}>parcial — falta um item</span>}</span>
      <span style={{marginLeft:'auto',fontSize:forte?14:12.5,fontWeight:forte?700:600,fontFamily:FG,fontVariantNumeric:'tabular-nums',color:valor===null?t.t3:cor,filter:hide&&valor!==null?'blur(6px)':'none',whiteSpace:'nowrap'}}>
        {valor===null?'—':`${sinal==='+'?'+':sinal==='-'?'−':''}${brl2(valor)}`}
      </span>
    </div>
  )
}
// Botão lupinha (abre o detalhamento do produto).
function ZoomBtn({onClick}:{onClick:()=>void}){
  const t=useT()
  return(
    <button onClick={onClick} title="Ver detalhamento" style={{width:30,height:30,borderRadius:8,border:`1px solid ${t.line2}`,background:t.dark?'rgba(255,255,255,0.04)':'#FFFFFF',color:t.t2,cursor:'pointer',display:'inline-flex',alignItems:'center',justifyContent:'center',flexShrink:0}}>
      <i className="ti ti-zoom-money" style={{fontSize:15}}/>
    </button>
  )
}

/* ── Modal de detalhamento do produto (lupinha estilo Gestor) ─────────────── */
// Mostra TUDO que é descontado (comissão, FBA, ads, imposto, custo) → margem final,
// no agregado do período + a lista dos pedidos daquele produto (do Espelho Local).
// Todos os rateios usam share de faturamento — reconcilia com o Top 15 e a DRE.
function ProdutoDetalhe({produto,realDre,adsReal,costs,imposto,hide,onClose,ajustes}:{produto:{sku:string;name:string;image?:string;asin?:string};realDre:any;adsReal?:any;costs:Record<string,number>;imposto:number;hide:boolean;onClose:()=>void;ajustes?:AjustePedido[]}){
  // As campanhas classificadas no CONJUNTO — o rótulo de cada uma vem daqui.
  const campanhas=realDre?.linhas?.descontoPorCampanha||[]
  const t=useT()
  const [orders,setOrders]=useState<any|null>(null)
  const p=(realDre?.produtos||[]).find((x:any)=>x.sku===produto.sku)
  const from=realDre?.period?.from, to=realDre?.period?.to

  useEffect(()=>{
    const esc=(e:KeyboardEvent)=>{ if(e.key==='Escape') onClose() }
    document.addEventListener('keydown',esc)
    return ()=>document.removeEventListener('keydown',esc)
  },[onClose])
  useEffect(()=>{
    let alive=true; setOrders(null)
    const qs=new URLSearchParams({sku:produto.sku}); if(from) qs.set('from',from); if(to) qs.set('to',to)
    fetch(`/api/amazon/orders?${qs}`).then(r=>r.json()).then(d=>{ if(alive) setOrders(d) }).catch(()=>{ if(alive) setOrders({available:false}) })
    return ()=>{ alive=false }
  },[produto.sku,from,to])

  const L=realDre?.linhas||{}
  const custoU=costs[produto.sku]||0
  // ⭐ FONTE ÚNICA: a mesma função que alimenta Top 15, Curva ABC e Analítico.
  // Antes cada tela repetia a conta com variações — por isso discordavam.
  const M=margemDoProduto({
    linhas:L, produto:p||{sku:produto.sku,units:0,receita:0}, reembolsos:realDre?.reembolsos,
    custoUnit:custoU, imposto, ads:adsDoProduto(adsReal,produto.sku,produto.asin).valor,
    ajustes:ajustesDoProduto(ajustes,produto.sku,from,to),
  })
  const units=p?.units||0
  const unEst=Math.min(Number(p?.unTaxaEstimada)||0, units)   // 26/11: un. com tarifa estimada (Amazon ainda não cobrou)
  const semPreco=p?.unitsSemPreco||0
  const semAds=M.ads===null
  const temCusto=M.temCusto
  const lucroExib=M.lucro??M.lucroAntesAds     // sem ads mostra o de antes; sem taxa medida, "—"
  const custosFixos=custosFixosDoPeriodo(L)
  const armFonte=realDre?.armazenagemFonte
  // Base pra distribuir os custos do produto entre os pedidos dele.
  const precoMedio=units>0?M.receitaBruta/units:0
  // ⭐ Estimativa EXATA por unidade que a DRE aplicou no pedido Pendente. O
  // `precoMedio` acima é a média do período (mistura faturado com pendente) e não
  // fecha exato quando o SKU teve os dois; a estimativa da DRE fecha por construção.
  const estPendUn=(p?.estimativa?.unit||0)>0?p.estimativa.unit:precoMedio
  const feesProduto=M.feeMedido?(M.comissao as number)+(M.fba as number)+M.taxaPrograma+M.outrasTaxas:null

  const Row=({label,val,sign,strong,color,nota}:{label:string;val:number|null;sign?:'-'|'='|'+';strong?:boolean;color?:string;hide?:boolean;nota?:string})=>(
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,padding:'8px 2px',borderBottom:`1px solid ${t.line}`,fontSize:strong?14:13}}>
      <span style={{color:strong?t.t1:t.t2,fontWeight:strong?600:400}}>{sign==='='?'= ':sign==='-'?'(–) ':sign==='+'?'(+) ':''}{label}
        {nota&&<span style={{display:'block',fontSize:10,color:t.t3,fontWeight:400,marginTop:1}}>{nota}</span>}</span>
      <span style={{color:val===null?t.t3:(color||t.t1),fontWeight:strong?700:500,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide&&val!==null?'blur(6px)':'none',whiteSpace:'nowrap'}}>{val===null?'—':brl2(val||0)}</span>
    </div>
  )
  // `margin:auto` centraliza quando cabe e deixa rolar quando não cabe (ver
  // ModalOverlay). Padding menor no celular — 22px de cada lado num aparelho de
  // 360px come 12% da largura útil da tabela de pedidos.
  const card:React.CSSProperties={background:t.card,border:`1px solid ${t.line}`,borderRadius:16,width:'min(760px,96vw)',margin:'auto',padding:'clamp(14px,3.5vw,22px)',boxShadow:'0 24px 70px rgba(0,0,0,0.35)'}
  return(
    <ModalOverlay onClose={onClose} zIndex={60}>
      <div onClick={e=>e.stopPropagation()} style={card}>
        {/* Header */}
        <div style={{display:'flex',alignItems:'flex-start',gap:12,marginBottom:16}}>
          <div style={hide?{filter:'blur(5px)',userSelect:'none' as const,pointerEvents:'none' as const}:undefined}><Thumb p={{id:produto.sku,name:produto.name,image:produto.image}}/></div>
          <div style={{minWidth:0,flex:1}}>
            <div style={{fontSize:14.5,fontWeight:600,color:t.t1,lineHeight:1.3,filter:hide?'blur(5px)':'none',userSelect:hide?'none' as const:undefined}}>{produto.name}</div>
            <div style={{fontSize:12,color:t.t2,marginTop:3,fontWeight:600,filter:hide?'blur(4px)':'none',userSelect:hide?'none' as const:undefined}}>SKU {produto.sku}{produto.asin?` · ASIN ${produto.asin}`:''}{from&&to?` · ${from.slice(0,10).split('-').reverse().join('/')} a ${to.slice(0,10).split('-').reverse().join('/')}`:''}</div>
          </div>
          <button onClick={onClose} aria-label="Fechar" style={{background:'none',border:'none',color:t.t3,fontSize:22,cursor:'pointer',lineHeight:1,width:40,height:40,margin:'-8px -8px -8px 0',flexShrink:0}} title="Fechar">×</button>
        </div>

        {/* Waterfall — tudo que é descontado até a margem final */}
        <div style={{background:t.dark?'rgba(255,255,255,0.02)':'#FAFBFC',border:`1px solid ${t.line}`,borderRadius:12,padding:'14px 16px',marginBottom:16}}>
          {/* ⭐ "POR QUE MEU ANÚNCIO SAIU MAIS BARATO?" — a resposta, aberta.
              O cliente liga um cupom de 5%, esquece, vê a venda por menos e
              conclui que a ferramenta errou. Agora o preço que o anúncio pedia
              vem PRIMEIRO e o desconto aparece como dedução nomeada, com a %.
              A identidade fecha por construção: tabela − desconto = Faturado. */}
          {/* ⭐⭐ A RÉGUA DO GESTOR (decidida pelo João, 01/09): o waterfall ABRE com o
              VALOR DA VENDA = preço do ANÚNCIO — o número que o seller reconhece
              ("vendo a R$11,99"). Cupom/campanha deduzem DELE; frete do comprador e
              embrulho SOMAM como linhas próprias; "(=) Recebido da venda" fecha a
              identidade com o antigo Faturado. Caso real que motivou (theethereashop,
              01/09): anúncio R$11,99 + frete R$8,90 → a tela abria com "Faturado
              R$20,89" e o seller concluía que o Oráculo inventa venda. Payload antigo
              (sem `principal`) cai no formato anterior — nada some. */}
          {M.principal!==null && (
            <Row label={`Valor da venda (${units} un.)`} val={M.principal} strong hide={hide}
                 nota={`preço do anúncio × unidades — sem frete, embrulho ou desconto${units>0&&M.principal>0?` · ${brl2(M.principal/units)} por unidade`:''}`}/>
          )}
          {/* 23/09: unidade de pedido PENDENTE é estimada (a Amazon ainda não precificou) — dizer isso
              na cara evita o "o sistema traz outro valor" (caso aandre_guerreiro). */}
          {((produto as any)?.unitsEstimadas||0)>0 && (
            <div style={{fontSize:10.5,color:t.gold,margin:'-4px 0 8px',lineHeight:1.4}}>≈ inclui {(produto as any).unitsEstimadas} un. de pedido pendente, estimada{(produto as any).unitsEstimadas>1?'s':''} em {brl2(Number((produto as any)?.estimativa?.unit)||0)}{(produto as any)?.estimativa?.fonte==='ultima-venda'?' (última venda real do SKU)':(produto as any)?.estimativa?.fonte==='anuncio'?' (preço do anúncio)':''} — o valor real substitui quando a Amazon faturar.</div>
          )}
          {M.principal===null && (p?.precoTabela||0) > (M.receitaBruta||0) + 0.005 && (
            /* ⚠️ A NOTA DIZIA "o que o anúncio pedia" e ISSO ERA FALSO: o valor
               inclui frete e embrulho (é `price + frete + embrulho`), então num
               pedido com R$8,90 de frete o anúncio pedia 79,90 e a linha mostrava
               88,80. Tem que somar assim — é o par exato do Faturado, senão a
               identidade não fecha —, mas o texto precisa dizer o que o número É. */
            <Row label={`Antes do desconto (${units} un.)`} val={p.precoTabela} hide={hide}
                 nota="preço do anúncio + frete + embrulho, antes de qualquer desconto"/>
          )}
          {/* ⚠️ CUPOM e FRETE GRÁTIS em linhas SEPARADAS, e isso não é preciosismo:
              no frete grátis a Amazon COBRA o frete do comprador e devolve pelo
              desconto — os dois se anulam e o líquido é ZERO. Somá-lo ao cupom
              mostraria um custo que não existe. Medido em 59 pedidos. */}
          {/* ⭐ AS CAMPANHAS, com o que CADA UMA é — medido, não configurado.
              O rótulo ("Desconto de 5%", "Desconto de R$ 10,00", ou só
              "Desconto") sai da medição do conjunto de pedidos daquela campanha;
              o VALOR é o pedaço que caiu neste produto.
              ⚠️ Nada de % escrita no código: cada seller configura o que quer, em
              percentual ou valor fixo, com quantos SKUs quiser. Medido na base:
              taxas de 5%, 6%, 7%, 8%, 10% e 15%, campanhas de 1 a 32 produtos.
              ⚠️ E quando o dado não permite dizer (produto vendido sempre pelo
              mesmo preço, onde "5%" e "R$5,00" descrevem o MESMO número), o
              rótulo é só "Desconto" — 64 das 103 campanhas reais estão aí. */}
          {(p?.campanhas||[]).map((c:any)=>{
            const info=(campanhas||[]).find((x:any)=>x.id===c.id)
            return (c.valor>0.005)?(
              <Row key={c.id} label={info?.rotulo||'Desconto'} val={c.valor} sign="-" color={t.gold} hide={hide}
                   nota={info?.produtos>1?`campanha em ${info.produtos} produtos — este dinheiro não entrou`
                                          :'desconto que você concedeu — este dinheiro não entrou'}/>
            ):null
          })}
          {(()=>{
            const emCampanha=(p?.campanhas||[]).reduce((a:number,c:any)=>a+(Number(c.valor)||0),0)
            const resto=Math.round(((p?.descontoProduto||0)-emCampanha)*100)/100
            if(!(resto>0.005)) return null
            return <Row label="Cupom / oferta" val={resto} sign="-" color={t.gold} hide={hide}
                     nota={emCampanha>0.005
                       ? 'desconto sem campanha identificada pela Amazon'
                       : 'desconto que você concedeu — este dinheiro não entrou'}/>
          })()}
          {M.principal===null && (p?.descontoFrete||0)>0.005 && (
            /* ⚠️ Só no formato ANTIGO: na cadeia nova o desconto de frete já está
               dentro do "Frete pago pelo comprador" (líquido) — mostrá-lo de novo
               deduziria duas vezes. */
            <Row label="Desconto de frete" val={p.descontoFrete} sign="-" color={t.t3} hide={hide}
                 nota="abatido do frete que a Amazon cobrou do comprador — no frete grátis os dois se anulam"/>
          )}
          {/* ⭐ FRETE DO COMPRADOR como linha PRÓPRIA (não escondido no faturado).
              LÍQUIDO do desconto de frete: no frete grátis a Amazon cobra e devolve,
              então aqui fica ~0 — como deve. No FBA o frete é da AMAZON (ela estorna
              do seller depois, via chargeback em Outras taxas) — a nota avisa. */}
          {M.principal!==null && (M.freteComprador||0)>0.005 && (
            <Row label="Frete pago pelo comprador" val={M.freteComprador as number} sign="+" color={t.t3} hide={hide}
                 nota={(p?.afn||0)>0
                   ? 'no FBA este frete é da Amazon — entra aqui e sai em "Outras taxas" (não é sua receita)'
                   : ((p?.descontoFrete||0)>0.005 ? `frete cobrado ${brl2(M.freteBruto||0)} − desconto de frete ${brl2(p.descontoFrete)}` : 'cobrado do comprador junto com o produto')}/>
          )}
          {M.principal!==null && M.embrulhoReceita>0.005 && (
            <Row label="Embrulho pra presente" val={M.embrulhoReceita} sign="+" color={t.t3} hide={hide}
                 nota="o comprador pagou pelo embrulho"/>
          )}
          {/* Desconto de pedido antigo, sem a divisão gravada. Uma linha só —
              dividir sem o dado seria chute, e chute aqui inventa um custo. */}
          {(p?.descontoIndiviso||0)>0.005 && (
            <Row label="Desconto que você deu" val={p.descontoIndiviso} sign="-" color={t.gold} hide={hide}
                 nota="cupom, promoção ou frete grátis — pedido antigo, sem a separação gravada"/>
          )}
          {/* ⚠️ COMPAT: snapshot gravado ANTES desta versão não tem a quebra. Sem
              este fallback o desconto simplesmente SUMIA da tela até o payload
              revalidar — some a linha, some a explicação, e o cliente volta a
              perguntar por que o número não bate. */}
          {/* ⚠️ Payload antigo (servido de cache enquanto revalida) não tem a
              decomposição. SEM âncora acima, a dedução ficava órfã — subtração no
              meio de uma lista sem a linha de onde ela sai. Aqui ela vira
              INFORMATIVA (sem sinal), porque neste payload o desconto já está
              dentro do Faturado abaixo. */}
          {p?.precoTabela===undefined && (p?.promo||0)>0.005 && (
            <Row label="Desconto que você deu" val={p.promo} color={t.gold} hide={hide}
                 nota="cupom, promoção ou frete grátis — já dentro do Faturado abaixo"/>
          )}
          <Row label={M.principal!==null ? `Recebido da venda (${units} un.)` : `Faturado (${units} un.)`}
               val={M.receitaBruta} strong hide={hide}
               sign={M.principal!==null ? '=' : ((p?.precoTabela||0) > (M.receitaBruta||0) + 0.005 ? '=' : undefined)}
               nota={semPreco>0?`+${semPreco} un. que a Amazon ainda não precificou — fora da conta, não zeradas`
                     :(M.principal!==null?'valor da venda − descontos + frete + embrulho — é daqui que as taxas saem':undefined)}/>
          {M.devolucaoValor>0.005 && <Row label={`Devoluções (${M.devolucaoUnits} un.)`} val={M.devolucaoValor} sign="-" color={t.red} hide={hide}
               nota="estorno real do repasse — o custo dessas unidades também sai do CMV"/>}
          {/* ⭐ COMISSÃO ISENTA (conta em promoção de boas-vindas da Amazon — caso
              vitraelgroup 03/09: margem 62% REAL e nada na tela explicava). Zero
              MEDIDO + tarifa padrão conhecida → o selo diz quanto o benefício vale
              e prepara o seller pro dia em que a promoção acabar. Mesmo padrão da
              armazenagem isenta: mostrar R$0,00 e calar seria jogar fora a única
              informação que este caso tem. */}
          {M.comissao===0&&M.feeMedido&&(p?.tarifaPadrao?.comissao||0)>0.005 ? (
            <Row label="Comissão Amazon" val={0} color={t.grn} hide={hide}
                 nota={`ISENTA pela promoção da sua conta — a tarifa padrão seria ${brl2(p.tarifaPadrao.comissao)} (${brl2(p.tarifaPadrao.comissaoUn)}/un). Quando a promoção acabar, ela entra na sua margem.`}/>
          ) : (
            <Row label="Comissão Amazon" val={M.comissao} sign="-" color={t.red} hide={hide}
                 nota={!M.feeMedido?'a Amazon não devolveu a tarifa deste produto agora'
                   /* 26/11 (caso da bolsa pet: desconto na taxa de referência, 12% → 7%): pedido que a Amazon ainda não
                      cobrou entra pela tarifa PADRÃO — desconto/promoção de comissão só vem na cobrança real. Dizer isso
                      aqui evita o "o Oráculo não considera o desconto". */
                   :unEst>0?`${unEst>=units?'':`${unEst} de ${units} un. `}pela tarifa padrão da Amazon — ${unEst===1?'ela ainda não cobrou esta venda':'ela ainda não cobrou essas vendas'} (pagamento a liberar). Desconto de comissão, se houver, entra sozinho quando ela cobrar.`
                   :undefined}/>
          )}
          {M.fba===0&&M.feeMedido&&(p?.tarifaPadrao?.fba||0)>0.005 ? (
            <Row label="Taxa FBA" val={0} color={t.grn} hide={hide}
                 nota={`ISENTA pela promoção da sua conta — a tarifa padrão seria ${brl2(p.tarifaPadrao.fba)} (${brl2(p.tarifaPadrao.fbaUn)}/un)`}/>
          ) : (
            <Row label="Taxa FBA" val={M.fba} sign="-" color={t.red} hide={hide}/>
          )}
          {M.taxaPrograma>0.005 && <Row label="Parcelamento sem juros (Amazon pra Todos)" val={M.taxaPrograma} sign="-" color={t.red} hide={hide}
               nota={M.taxasMedidas?'cobrada por item no seu repasse':'rateada por faturamento'}/>}
          {M.outrasTaxas>0.005 && <Row label="Outras taxas" val={M.outrasTaxas} sign="-" color={t.red} hide={hide}
               nota={M.taxasMedidas?'chargeback de frete/embrulho e taxas novas, do seu repasse':'rateadas por faturamento'}/>}
          <Row label="Líq. do Marketplace" val={M.liqMarketplace} sign="=" strong color={t.grn} hide={hide}/>
          <Row label="Ads deste produto" val={M.ads} sign="-" color={t.red} hide={hide}
               nota={semAds?'gasto por produto ainda sincronizando — não rateamos o total da conta':undefined}/>
          {/* ⭐ Armazenagem MEDIDA deste produto (relatório mensal da Amazon). Só
              aparece quando existe medição — não medida fica no custo fixo, e a
              nota abaixo diz isso. ⚠️ É custo de ESTOQUE: não escala com venda,
              então produto parado paga sem ter vendido. É o ponto todo. */}
          {M.armazenagem!==null && <Row label="Armazenagem deste produto" val={M.armazenagem} sign="-" color={t.red} hide={hide}
               nota={armFonte?.parcial?'medida por SKU no relatório mensal — proporcional aos dias do período':'medida por SKU no relatório mensal da Amazon'}/>}
          {/* ⭐ ISENTA. O relatório mede o que ele PAGARIA; o repasse não cobra nada
              porque a campanha isenta. Mostrar R$0,00 e calar seria jogar fora a
              única informação que este caso tem: quanto o benefício vale por
              produto — e é esse o número que vira prejuízo no dia em que ele cair. */}
          {M.armazenagem===null && armFonte?.isenta && (armFonte?.estimadaPorSku?.[produto.sku]||0)>0.005 && (
            <Row label="Armazenagem deste produto" val={0} color={t.grn} hide={hide}
                 nota={`ISENTA pela campanha — sem ela seriam ${brl2(armFonte.estimadaPorSku[produto.sku])} neste produto`}/>
          )}
          {imposto>0 && <Row label={`Imposto (${pc(imposto)})`} val={M.imposto} sign="-" color={t.red} hide={hide}/>}
          <Row label={`Custo do produto (CMV${M.devolucaoUnits>0?`, ${M.unitsLiquidas} un.`:''})`} val={M.cmv} sign="-" color={temCusto?t.red:t.t3} hide={hide}/>
          {M.credito>0.005 && <Row label="Créditos extras lançados" val={M.credito} color={t.grn} hide={hide} nota="lançados em pedidos deste produto, em Vendas → Pedidos"/>}
          {M.custoEventual>0.005 && <Row label="Custos eventuais lançados" val={M.custoEventual} sign="-" color={t.red} hide={hide} nota="lançados em pedidos deste produto, em Vendas → Pedidos"/>}
          <div style={{height:1,background:t.line,margin:'8px 0'}}/>
          <div style={{display:'flex',alignItems:'center',justifyContent:'space-between'}}>
            <span style={{fontSize:13.5,fontWeight:700,color:t.t1}}>{!M.feeMedido?'Lucro do período':semAds?'Lucro antes do Ads':'Lucro do período'}</span>
            <div style={{display:'flex',alignItems:'center',gap:10}}>
              {temCusto&&M.margem!==null&&<Pill kind={M.margem>20?'grn':M.margem>0?'gold':'red'}>{pc(M.margem)}</Pill>}
              <span style={{fontSize:15,fontWeight:700,fontFamily:FG,color:t.t3,filter:'none'}}>
                {!temCusto?'informe o custo':(lucroExib===null?'—':<span style={{color:lucroExib>=0?t.grn:t.red,filter:hide?'blur(6px)':'none'}}>{brl2(lucroExib)}</span>)}
              </span>
            </div>
          </div>
        </div>
        {custosFixos>0.005 && <div style={{fontSize:10.5,color:t.t3,marginBottom:14,display:'flex',gap:6}}>
          <i className="ti ti-info-circle" style={{fontSize:12,marginTop:1}} aria-hidden="true"/>
          <span>{M.armazenagem!==null
            ? <>A armazenagem <b>deste</b> produto já está descontada acima, medida por SKU. O que sobra em custo fixo ({brl2(custosFixos)}) é a assinatura e a armazenagem que <b>não</b> tem dono — de produto que não vendeu no período, ou de ASIN com SKU duplicado, que não dá pra atribuir sem virar rateio.</>
            : <>Assinatura e armazenagem do período ({brl2(custosFixos)}) são custo fixo da conta e <b>não entram na margem de produto nenhum</b> — se entrassem, a margem deste produto mudaria conforme o dia que você escolhesse no filtro.</>}</span>
        </div>}
        {!temCusto && <div style={{fontSize:10.5,color:t.t3,marginBottom:14}}>Informe o custo (CMV) deste produto em <b>Ajustes → Gerenciamento</b> pra ver o lucro e a margem finais.</div>}

        {/* Lista de pedidos do produto (Espelho Local) */}
        <div style={{fontSize:12.5,fontWeight:600,color:t.t1,marginBottom:8}}>Pedidos deste produto</div>
        {orders===null ? (
          <div style={{color:t.t3,fontSize:12,fontFamily:FG,padding:'12px 0'}}>Carregando pedidos…</div>
        ) : !orders.available ? (
          <div style={{color:t.t3,fontSize:11.5,fontFamily:FG,padding:'10px 0'}}>Detalhe por pedido {orders.reason==='demo'?'não disponível na conta demo':'sincronizando — disponível em instantes'}.</div>
        ) : (orders.orders||[]).length===0 ? (
          <div style={{color:t.t3,fontSize:11.5,fontFamily:FG,padding:'10px 0'}}>Nenhum pedido deste produto no período.</div>
        ) : (
          <Table head={[{label:'Data',w:'20%'},{label:'Un.',right:true},{label:'Vl. venda',right:true},{label:'Líq. Mkt',right:true},...(imposto>0?[{label:'Imposto',right:true}]:[]),{label:'Custo',right:true},{label:'Lucro',right:true},{label:'Margem',right:true}]}>
            {(orders.orders||[]).map((o:any,i:number)=>{
              // ⭐ O PENDENTE ENTRA COM VALOR. Antes a linha ia toda a "—" enquanto o
              // card acima JÁ contava esse pedido pelo preço do anúncio — as duas
              // metades da tela afirmavam coisas diferentes, e a fatia de taxa do
              // pendente sumia da tabela mas continuava cobrada em cima. Agora a
              // linha usa o MESMO valor que entrou no card, marcado como provisório,
              // e a soma das linhas fecha com "Faturado".
              const pend=/pending/i.test(o.status||'') || (o.receita||0)<=0
              const oReceita=(o.receita||0)>0?o.receita:estPendUn*(o.qty||0)
              // ⭐ Coluna exibida = VALOR DA VENDA do pedido (Σ preço do anúncio,
              // o.precoItens) — a régua de 01/09; o rateio de taxas/imposto/CMV
              // continua sobre o RECEBIDO (oReceita), a base em que foram cobrados.
              const oVenda=(Number(o.precoItens)||0)>0?Number(o.precoItens):oReceita
              const rShare=M.receitaBruta>0?oReceita/M.receitaBruta:0
              const oFees=feesProduto===null?null:feesProduto*rShare
              const oAds=M.ads===null?null:M.ads*rShare
              // ⚠️ Estas duas eram as ÚNICAS colunas não escaladas pelo rShare:
              // usavam receita e unidade BRUTAS enquanto o card já usa as líquidas
              // de devolução. Somando a tabela, Imposto e Custo davam mais que as
              // linhas de cima. Como Σ rShare = 1, escalar fecha exato.
              const oImp=M.imposto*rShare, oCmv=temCusto?M.cmv*rShare:0
              const oLiq=oFees===null?null:oReceita-oFees
              const oLucro=(oFees===null)?null:oReceita-oFees-(oAds||0)-oImp-oCmv
              const oMarg=(oLucro!==null&&oReceita>0)?oLucro/oReceita*100:null
              const dash=<span style={{fontSize:11,color:t.t3}}>—</span>
              const money=(v:number|null)=>v===null?dash:brl2(v)
              return(
                <tr key={i}>
                  <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,fontSize:11.5,color:t.t2}}>
                    <div>{o.date?.slice(0,10).split('-').reverse().join('/')}</div>
                    <div style={{fontSize:9.5,color:pend?t.gold:t.t3}}>{o.channel==='AFN'?'FBA':'FBM'}{pend?' · Pendente':''}</div>
                  </td>
                  <NumTd>{o.qty}</NumTd>
                  <NumTd strong hide={hide}>{money(oVenda)}</NumTd>
                  <NumTd color={t.t2} hide={hide}>{money(oLiq)}</NumTd>
                  {imposto>0 && <NumTd color={t.red} hide={hide}>{money(oImp)}</NumTd>}
                  <NumTd color={temCusto?t.t1:t.t3} hide={hide}>{temCusto?money(oCmv):dash}</NumTd>
                  <NumTd color={temCusto&&oLucro!==null?(oLucro>=0?t.grn:t.red):t.t3} hide={hide}>{temCusto?money(oLucro):dash}</NumTd>
                  <PillTd>{pend?<Pill kind="gold">Pendente</Pill>:(temCusto&&oMarg!==null?<Pill kind={oMarg>20?'grn':oMarg>0?'gold':'red'}>{pc(oMarg)}</Pill>:dash)}</PillTd>
                </tr>
              )
            })}
          </Table>
        )}
        <div style={{fontSize:10,color:t.t3,marginTop:10}}>Comissão e Taxa FBA são as <b>deste produto</b> (tarifa da Amazon por ASIN), não um rateio do total da conta. {semAds?<>O gasto de ads <b>deste</b> produto ainda não chegou — e não rateamos o total, porque isso faria a margem dele cair só porque OUTRO produto gastou.</>:<><b>Ads é o gasto medido deste produto</b> (relatório de produto anunciado da Amazon).</>} {/* ⭐ A CONTA DA ESTIMATIVA, com números. "Preço totalmente diferente do
            produto" quase sempre é cupom embutido — R$47,99 de anúncio com 25% de
            cupom É R$35,99. Sem mostrar a decomposição, o cliente compara com o
            preço de tabela e conclui que o Oráculo errou. */}
        {p?.estimativa && (p?.unitsEstimadas||0)>0
          ? <>Pedido <b>Pendente</b> entra por estimativa: {
              p.estimativa.fonte==='anuncio-com-desconto'
                ? <>anúncio atual ({brl2(p.estimativa.base||0)}) − <b>{p.estimativa.descontoPct}% de desconto</b> observado nas suas vendas recentes (cupom/oferta embutidos) = <b>{brl2(p.estimativa.unit||0)}</b> por unidade</>
                : p.estimativa.fonte==='anuncio'
                ? <>preço atual do anúncio ({brl2(p.estimativa.unit||0)}) — suas vendas recentes não tiveram desconto</>
                : <>última venda real deste SKU ({brl2(p.estimativa.unit||0)}), já líquida de desconto</>
            }. Provisório: quando a Amazon faturar, o valor real substitui sozinho. </>
          : <>Pedido <b>Pendente</b> entra por estimativa (anúncio atual − desconto das suas vendas recentes), marcado como provisório — a Amazon substitui pelo valor real ao faturar. </>}{M.devolucaoValor>0.005&&<>As devoluções entram no cálculo acima e <b>não</b> são distribuídas por pedido (a Amazon informa o estorno por produto, não por pedido), então a soma da tabela fecha com o <b>Faturado</b>, não com o lucro final. </>}Imposto e custo (CMV) conforme o que você informou em Gerenciamento.</div>
      </div>
    </ModalOverlay>
  )
}

const clsColor=(t:Theme,cls:string)=> cls==='A'?t.grn:cls==='B'?t.blue:cls==='C'?t.gold:t.t3
function ClassBadge({t,cls}:{t:Theme;cls:string}){
  const c=clsColor(t,cls)
  return <span style={{display:'inline-flex',alignItems:'center',justifyContent:'center',width:26,height:26,borderRadius:'50%',background:c+'22',color:c,fontWeight:700,fontSize:12,fontFamily:FG}}>{cls}</span>
}
/* ── CURVA ABC ───────────────────────────────────────────────────────────────
   ⚠️ ABC só por RECEITA responde "o que vende", não "o que dá dinheiro" — e o
   seller decide estoque e preço com a segunda pergunta. Aqui a classe cruza com
   a MARGEM do produto e vira um diagnóstico:

     A + margem acima da média = carro-chefe   → proteger estoque, escalar ads
     A + margem abaixo         = ARMADILHA     → vende muito e ganha pouco
     B/C + margem acima        = oportunidade  → escalar
     B/C + margem abaixo       = peso morto    → rever preço ou matar
     estoque sem giro          = capital parado

   O eixo é escolhível: classificar por LUCRO em vez de receita revela na hora
   quem é "A" na venda e não é "A" no bolso.
   ────────────────────────────────────────────────────────────────────────── */
type DiagABC='chefe'|'adsPrejuizo'|'adsPesado'|'prejuizo'|'armadilha'|'oportunidade'|'apertado'|'incerto'
/* ⚠️ REESCRITO depois que o João olhou o painel dele e a curva A INTEIRA saiu
   como "Armadilha" — e uma Máquina de Donuts com +R$356 de lucro saiu como
   "Peso morto". Dois defeitos:

   1) BUG DE RÉGUA: a margem de cada produto era a DEPOIS do ads, e a média da
      conta usada como régua era a de ANTES. Descontar o anúncio de um lado e não
      do outro joga quase todo mundo "abaixo da média" por construção.

   2) DIAGNÓSTICO SEM CAUSA: "mate esse produto" quando o problema é a CAMPANHA
      é conselho errado. Produto com margem boa que o anúncio derruba não é
      produto ruim — é campanha mal ajustada, e a ação é outra.

   A régua do ads é a que o João já usa com os mentorados: ACOS contra a margem
   ANTES do anúncio. Se o anúncio consome mais do que o produto ganha, o
   problema tem nome. */
const DIAG:Record<DiagABC,{rotulo:string;kind:'grn'|'gold'|'red'|'cinza';motivo:string;acao:string}>={
  chefe:{rotulo:'Carro-chefe',kind:'grn',
    motivo:'Está entre os que mais vendem E a margem dele é acima da média da sua conta.',
    acao:'Proteja o estoque desse antes de qualquer outro e escale o anúncio: cada real investido nele volta melhor que na média.'},
  adsPrejuizo:{rotulo:'Ads comendo o lucro',kind:'red',
    motivo:'O produto GANHA dinheiro na operação, mas o anúncio consome mais do que a margem dele aguenta — o ACOS passou da margem antes do ads.',
    acao:'Não é o produto, é a campanha. Antes de mexer em preço: baixe o lance, corte as palavras que gastam sem converter, ou pause a campanha e veja o que sobra de venda orgânica.'},
  adsPesado:{rotulo:'Ads pesado',kind:'gold',
    motivo:'Sobra lucro, mas o anúncio já come mais da metade da margem que o produto gera.',
    acao:'Ainda dá lucro, então não pare — otimize. Veja as palavras de maior gasto e menor conversão; cada ponto de ACOS que você tira vira margem direta.'},
  prejuizo:{rotulo:'No prejuízo',kind:'red',
    motivo:'Não fecha nem sem o anúncio: a margem antes do ads já é negativa.',
    acao:'Aqui o anúncio não é o vilão. É preço, custo de compra, tarifa ou devolução. Revise o custo cadastrado primeiro — depois o preço.'},
  armadilha:{rotulo:'Armadilha',kind:'red',
    motivo:'Está entre os que mais vendem, dá lucro, mas rende bem menos que a média da sua conta.',
    acao:'Como tem volume, cada ponto de margem recuperado aqui vale muito mais que em qualquer outro produto. Comece por preço e custo de compra.'},
  oportunidade:{rotulo:'Oportunidade',kind:'gold',
    motivo:'Ganha acima da média da sua conta e vende pouco.',
    acao:'Ganha bem e quase ninguém compra. Vale testar anúncio ou melhorar o anúncio antes de investir em produto novo.'},
  apertado:{rotulo:'Margem apertada',kind:'cinza',
    motivo:'Dá lucro, mas abaixo da média da conta, e sem volume pra compensar.',
    acao:'Não é urgente nem é campeão. Se quiser mexer, veja preço e custo — mas priorize os de volume antes deste.'},
  incerto:{rotulo:'Informe o custo',kind:'cinza',
    motivo:'Sem o custo (CMV) cadastrado não dá pra saber se esse produto dá dinheiro.',
    acao:'Informe o custo dele em Ajustes → Gerenciamento — é o que falta pro Oráculo classificar.'},
}
const RESUMO_DIAG:Record<DiagABC,string>={
  chefe:'vende muito · margem acima da média',
  adsPrejuizo:'o anúncio consome mais que a margem',
  adsPesado:'o anúncio come mais da metade da margem',
  prejuizo:'negativo já antes do anúncio',
  armadilha:'vende muito · rende abaixo da média',
  oportunidade:'margem acima da média · vende pouco',
  apertado:'lucro abaixo da média · sem volume',
  incerto:'falta o custo',
}

/* A regra, num lugar só. `pre` = margem ANTES do ads, `pos` = DEPOIS, ambas em %.
   `acos` = quanto o anúncio consome da receita do produto. */
function diagnosticar(o:{cls:'A'|'B'|'C';temCusto:boolean;pre:number|null;pos:number|null;acos:number|null;media:number|null}):DiagABC{
  if(!o.temCusto||o.pre===null) return 'incerto'
  // Negativo ANTES do anúncio: o anúncio não tem culpa nenhuma.
  if(o.pre<0) return 'prejuizo'
  if(o.acos!==null){
    if(o.acos>o.pre) return 'adsPrejuizo'          // consome mais do que o produto gera
    if(o.acos>o.pre/2) return 'adsPesado'          // come mais da metade da margem
  }
  const m=o.pos??o.pre
  // ⚠️ PISO EM ZERO na régua. Num mês em que a conta inteira fecha no vermelho, a
  // média fica negativa e um produto de 1% de margem viraria "carro-chefe" por
  // estar "acima da média". Estar acima de uma média ruim não é ser bom.
  const regua=o.media===null?0:Math.max(0,o.media)
  if(m>=regua) return o.cls==='A'?'chefe':'oportunidade'
  return o.cls==='A'?'armadilha':'apertado'
}

/* Classifica uma lista de produtos igual a tela faz — usada pro período ATUAL e
   pro ANTERIOR, pra comparacao ser maca com maca. */
function classificarABC(dre:any,costs:Record<string,number>,imposto:number,eixo:'receita'|'lucro',ajustes?:AjustePedido[]){
  const L=dre?.linhas||{}
  const from=dre?.period?.from, to=dre?.period?.to
  const base=(dre?.produtos||[]).map((p:any)=>{
    // ⚠️ ads NAO entra: o periodo anterior exigiria uma segunda chamada de ads e
    // o relatorio so guarda ~95 dias. Os dois lados usam lucro ANTES do ads —
    // comparar um lado com ads e outro sem seria pior que nao comparar.
    const M=margemDoProduto({linhas:L,produto:p,reembolsos:dre?.reembolsos,
      custoUnit:costs[p.sku]||0,imposto,ads:null,
      ajustes:ajustesDoProduto(ajustes,p.sku,from,to)})
    // ⭐ Eixo "receita" da ABC = VALOR DA VENDA (principal) quando o payload traz —
    // a mesma régua exibida no Top 15/Analítico; os DOIS períodos comparados usam
    // esta MESMA função, então a comparação segue maçã com maçã.
    return {sku:p.sku,receita:(M.principal ?? M.receitaLiquida),lucro:M.lucroAntesAds}
  })
  const valorDe=(r:any)=>eixo==='lucro'?(r.lucro??null):r.receita
  const ord=base.filter((r:any)=>valorDe(r)!==null).sort((a:any,b:any)=>(valorDe(b)||0)-(valorDe(a)||0))
  const tot=ord.reduce((s:number,r:any)=>s+Math.max(0,valorDe(r)||0),0)
  let cum=0,aDone=false,bDone=false
  const mapa=new Map<string,{cls:'A'|'B'|'C';valor:number}>()
  for(const r of ord){
    cum+=Math.max(0,valorDe(r)||0)
    const acum=tot>0?cum/tot*100:0
    let cls:'A'|'B'|'C'; if(!aDone){cls='A'; if(acum>=80)aDone=true} else if(!bDone){cls='B'; if(acum>=95)bDone=true} else cls='C'
    mapa.set(r.sku,{cls,valor:valorDe(r)||0})
  }
  return mapa
}
const ORDEM_CLS:Record<string,number>={A:0,B:1,C:2}
function corDiag(t:Theme,k:DiagABC):string{
  return DIAG[k].kind==='grn'?t.grn:DIAG[k].kind==='red'?t.red:DIAG[k].kind==='gold'?t.gold:t.t3
}
function chipDiag(t:Theme,ativo:boolean,cor:string):React.CSSProperties{
  return {padding:'6px 12px',borderRadius:20,border:`1px solid ${ativo?cor:t.line2}`,
    background:ativo?cor+(t.dark?'22':'1A'):'transparent',color:ativo?cor:t.t2,
    fontSize:11.5,fontWeight:600,fontFamily:FG,cursor:'pointer',whiteSpace:'nowrap'}
}

function CurvaABC({realDre,costs={},adsReal,inv,connected,mockD,hide,imposto=0,ajustes,onDetail}:{realDre?:any;costs?:Record<string,number>;adsReal?:any;inv?:any;connected?:boolean|null;mockD?:ReturnType<typeof abcCurve>;hide:boolean;imposto?:number;ajustes?:AjustePedido[];onDetail?:(p:any)=>void}){
  const t=useT()
  const [eixo,setEixo]=useState<'receita'|'lucro'>('receita')
  const [filtro,setFiltro]=useState<DiagABC|null>(null)
  // ⚠️ Comparacao NASCE DESLIGADA e busca sob demanda: e uma segunda DRE inteira.
  // Ligar por padrao dobraria o tempo de abrir a aba pra quem nem quer comparar.
  const [comparar,setComparar]=useState(false)
  const [antes,setAntes]=useState<any|null|'erro'>(null)
  const pFrom=realDre?.period?.from, pTo=realDre?.period?.to
  useEffect(()=>{
    if(!comparar||!pFrom||!pTo){ return }
    const ini=Date.parse(pFrom), fim=Date.parse(pTo)
    if(!isFinite(ini)||!isFinite(fim)||fim<=ini) return
    const dur=fim-ini
    const aFrom=new Date(ini-dur-1).toISOString(), aTo=new Date(ini-1).toISOString()
    let vivo=true; setAntes(null)
    fetch(`/api/amazon/finance?from=${encodeURIComponent(aFrom)}&to=${encodeURIComponent(aTo)}`)
      .then(r=>r.json()).then(d=>{ if(vivo) setAntes(d&&d.produtos?d:'erro') })
      .catch(()=>{ if(vivo) setAntes('erro') })
    return ()=>{ vivo=false }
  },[comparar,pFrom,pTo])
  if(connected && !realDre) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Carregando dados da Amazon…</div>
  if(!realDre){ void mockD; return connected===false ? <ConnectEmpty/> : <LoadingBox/> }

  const L=realDre.linhas||{}
  const from=realDre?.period?.from, to=realDre?.period?.to
  // Uma passada por produto, com a fonte única. Nada de conta paralela aqui.
  const base=(realDre.produtos||[]).map((p:any)=>{
    const M=margemDoProduto({linhas:L,produto:p,reembolsos:realDre?.reembolsos,
      custoUnit:costs[p.sku]||0,imposto,ads:adsDoProduto(adsReal,p.sku,p.asin).valor,
      ajustes:ajustesDoProduto(ajustes,p.sku,from,to)})
    // `pre` e `pos` explícitas: a régua do diagnóstico compara SEMPRE a mesma
    // grandeza dos dois lados (foi misturar as duas que fez a curva A inteira
    // virar "armadilha" no painel do João).
    const pre=M.receitaLiquida>0&&M.lucroAntesAds!==null?M.lucroAntesAds/M.receitaLiquida*100:null
    const pos=M.receitaLiquida>0&&M.lucro!==null?M.lucro/M.receitaLiquida*100:null
    const acos=M.receitaLiquida>0&&M.ads!==null?M.ads/M.receitaLiquida*100:null
    return {p,units:p.units||0,receita:M.receitaLiquida,lucro:M.lucroAntesAds,
      lucroPos:M.lucro,margem:M.margem,temCusto:M.temCusto,pre,pos,acos,ads:M.ads}
  })

  // Margem média PONDERADA da conta (só quem tem custo) — é a régua do diagnóstico.
  // ⚠️ A régua tem que ser da MESMA grandeza que a margem mostrada na linha.
  // Se há ads medido por produto, a margem exibida é PÓS ads → a média também.
  // Antes eu comparava margem pós-ads contra média pré-ads: quase todo produto
  // caía "abaixo da média" por construção, e a curva A inteira virava armadilha.
  const usaPos=temAdsPorSku(adsReal)
  const comCusto=base.filter((r:any)=>r.temCusto&&(usaPos?r.pos!==null:r.pre!==null))
  const recCC=comCusto.reduce((s:number,r:any)=>s+r.receita,0)
  const margemMedia=recCC>0
    ? comCusto.reduce((s:number,r:any)=>s+((usaPos?r.lucroPos:r.lucro)||0),0)/recCC*100
    : null

  // Classificação: por RECEITA (padrão) ou por LUCRO. No eixo lucro, produto sem
  // custo não entra — classificar por um lucro que não existe seria inventar.
  const valorDe=(r:any)=>eixo==='lucro'?(r.lucro??null):r.receita
  const classificaveis=base.filter((r:any)=>valorDe(r)!==null)
  const semClasse=base.filter((r:any)=>valorDe(r)===null)
  const ordenado=[...classificaveis].sort((a:any,b:any)=>(valorDe(b)||0)-(valorDe(a)||0))
  const totalEixo=ordenado.reduce((s:number,r:any)=>s+Math.max(0,valorDe(r)||0),0)
  let cum=0,aDone=false,bDone=false
  const rows=ordenado.map((r:any)=>{
    cum+=Math.max(0,valorDe(r)||0)
    const acum=totalEixo>0?cum/totalEixo*100:0
    let cls:'A'|'B'|'C'; if(!aDone){cls='A'; if(acum>=80)aDone=true} else if(!bDone){cls='B'; if(acum>=95)bDone=true} else cls='C'
    const diag=diagnosticar({cls,temCusto:r.temCusto,pre:r.pre,pos:r.pos,acos:r.acos,media:margemMedia})
    return {...r,cls,acum,diag}
  })

  // Curva Z: estoque parado. O que importa não é quantos são — é quanto CAPITAL
  // está preso ali. `custoUnit` já soma CMV + custos extras.
  const vendeu=new Set(base.map((r:any)=>r.p.sku))
  const zItens=(inv?.inventario||[]).filter((it:any)=>(it.total||0)>0&&!vendeu.has(it.sku))
    .map((it:any)=>({...it,capital:(costs[it.sku]||0)*(it.total||0)}))
    .sort((a:any,b:any)=>b.capital-a.capital)
  const zCapital=zItens.reduce((s:number,it:any)=>s+it.capital,0)
  const zUnidades=zItens.reduce((s:number,it:any)=>s+(it.total||0),0)
  const zSemCusto=zItens.filter((it:any)=>!(costs[it.sku]>0)).length

  const agg=(cls:string)=>{
    const its=rows.filter((r:any)=>r.cls===cls)
    return {count:its.length,units:its.reduce((s:number,r:any)=>s+r.units,0),
      fat:its.reduce((s:number,r:any)=>s+r.receita,0),
      lb:its.some((r:any)=>r.lucro===null)?null:its.reduce((s:number,r:any)=>s+(r.lucro||0),0),
      lp:its.some((r:any)=>r.lucroPos===null)?null:its.reduce((s:number,r:any)=>s+(r.lucroPos||0),0),
      hasCusto:its.some((r:any)=>r.temCusto)}
  }
  const A=agg('A'), B=agg('B'), C=agg('C')
  const fatTotal=rows.reduce((s:number,r:any)=>s+r.receita,0)
  const top1=rows[0], top3=rows.slice(0,3).reduce((s:number,r:any)=>s+r.receita,0)
  const armadilhas=rows.filter((r:any)=>r.diag==='armadilha')
  const recArmadilha=armadilhas.reduce((s:number,r:any)=>s+r.receita,0)
  // ⭐ Quanto de lucro o ANÚNCIO está comendo nos produtos onde ele é o vilão.
  // É o número acionável que faltava: em vez de mandar matar o produto, mostra
  // quanto dá pra recuperar mexendo só na campanha.
  const adsVilao=rows.filter((r:any)=>r.diag==='adsPrejuizo'||r.diag==='adsPesado')
  const lucroComidoAds=adsVilao.reduce((s:number,r:any)=>s+((r.lucro||0)-(r.lucroPos??r.lucro??0)),0)
  const noPrejuizoPorAds=rows.filter((r:any)=>r.diag==='adsPrejuizo')
  const semAdsPorProduto=!temAdsPorSku(adsReal)

  // ── Comparação com o período anterior de MESMA duração ──────────────────────
  const antesOk=comparar&&antes&&antes!=='erro'
  const mapaAntes=antesOk?classificarABC(antes,costs,imposto,eixo,ajustes):null
  const movimento=(sku:string,valorAtual:number)=>{
    if(!mapaAntes) return null
    const a=mapaAntes.get(sku)
    if(!a) return {tipo:'novo' as const,clsAntes:null,delta:null}
    const delta=a.valor!==0?(valorAtual-a.valor)/Math.abs(a.valor)*100:null
    return {tipo:'existia' as const,clsAntes:a.cls,delta,valorAntes:a.valor}
  }
  // Produtos que vendiam antes e não venderam agora — sinal que ninguém mostra.
  const skusAgora=new Set(rows.map((r:any)=>r.sku||r.p.sku))
  const sumiram=mapaAntes?[...mapaAntes.entries()].filter(([sku])=>!skusAgora.has(sku)):[]
  // Pareia linha↔movimento pelo ÍNDICE (nada de indexOf sobre objetos: com dois
  // produtos de mesmo movimento ele casaria o errado, além de ser O(n²)).
  const linhas2=rows.map((r:any)=>({r,m:movimento(r.p.sku,eixo==='lucro'?(r.lucro||0):r.receita)}))
  const subiu=(x:any)=>!!x.m?.clsAntes&&ORDEM_CLS[x.m.clsAntes]>ORDEM_CLS[x.r.cls]
  const caiu =(x:any)=>!!x.m?.clsAntes&&ORDEM_CLS[x.m.clsAntes]<ORDEM_CLS[x.r.cls]
  const nSubiu=linhas2.filter(subiu).length
  const nCaiu=linhas2.filter(caiu).length
  const nNovos=linhas2.filter((x:any)=>x.m?.tipo==='novo').length

  const kpi=(rotulo:string,valor:string,nota:string,cor:string)=>(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:13,padding:'13px 16px'}}>
      <div style={{fontSize:10,color:t.t3,fontWeight:700,textTransform:'uppercase' as const,letterSpacing:'0.05em',fontFamily:FG}}>{rotulo}</div>
      <div style={{fontSize:19,fontWeight:700,color:cor,fontFamily:FG,marginTop:5,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>{valor}</div>
      <div style={{fontSize:10.5,color:t.t3,marginTop:3,lineHeight:1.4}}>{nota}</div>
    </div>
  )
  const Linha=({label,value,color}:{label:string;value:string;color?:string})=>(
    <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',padding:'5px 0',borderTop:`1px solid ${t.line}`,fontSize:12}}>
      <span style={{color:t.t2,fontFamily:FG}}>{label}</span>
      <span style={{color:color||t.t1,fontWeight:600,fontFamily:FG,filter:hide?'blur(5px)':'none'}}>{value}</span>
    </div>
  )
  const btnEixo=(v:'receita'|'lucro',rotulo:string)=>(
    <button onClick={()=>setEixo(v)} style={{padding:'6px 13px',borderRadius:8,border:`1px solid ${eixo===v?t.gold:t.line2}`,
      background:eixo===v?t.gold+(t.dark?'22':'1A'):'transparent',color:eixo===v?t.gold:t.t2,
      fontSize:11.5,fontWeight:600,fontFamily:FG,cursor:'pointer'}}>{rotulo}</button>
  )

  return(<>
    <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const,marginBottom:12}}>
      <span style={{fontSize:11.5,color:t.t2,fontFamily:FG,fontWeight:600}}>Classificar por:</span>
      {btnEixo('receita','Receita')}
      {btnEixo('lucro','Lucro')}
      <span style={{fontSize:10.5,color:t.t3,marginLeft:4}}>
        {eixo==='receita'?'quem mais fatura':'quem mais deixa dinheiro — costuma ser outra ordem'}
      </span>
      <button onClick={()=>setComparar(v=>!v)} style={{marginLeft:'auto',padding:'6px 13px',borderRadius:8,
        border:`1px solid ${comparar?t.blue:t.line2}`,background:comparar?t.blue+(t.dark?'22':'1A'):'transparent',
        color:comparar?t.blue:t.t2,fontSize:11.5,fontWeight:600,fontFamily:FG,cursor:'pointer',
        display:'inline-flex',alignItems:'center',gap:6}}>
        <i className={`ti ti-${comparar?'eye-off':'arrows-left-right'}`} style={{fontSize:14}} aria-hidden="true"/>
        {comparar?'Ocultar comparação':'Comparar com período anterior'}
      </button>
    </div>

    {/* Movimento entre períodos — só quando o seller pede. */}
    {comparar && (
      antes===null ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:12,padding:'13px 16px',marginBottom:14,fontSize:12,color:t.t3,fontFamily:FG}}>
          Buscando o período anterior de mesma duração…
        </div>
      ) : antes==='erro' ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:12,padding:'13px 16px',marginBottom:14,fontSize:12,color:t.t3,fontFamily:FG}}>
          Não consegui montar o período anterior agora. Tente de novo em instantes.
        </div>
      ) : (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderLeft:`3px solid ${t.blue}`,borderRadius:12,padding:'13px 16px',marginBottom:14}}>
          <div style={{display:'flex',gap:18,flexWrap:'wrap' as const,alignItems:'baseline'}}>
            <span style={{fontSize:12.5,fontWeight:700,color:t.t1,fontFamily:FG}}>vs. período anterior</span>
            <span style={{fontSize:12,color:t.grn,fontFamily:FG}}><b>{nSubiu}</b> {nSubiu===1?'subiu':'subiram'} de curva</span>
            <span style={{fontSize:12,color:t.red,fontFamily:FG}}><b>{nCaiu}</b> {nCaiu===1?'caiu':'caíram'}</span>
            <span style={{fontSize:12,color:t.t2,fontFamily:FG}}><b>{nNovos}</b> novo{nNovos===1?'':'s'}</span>
            {sumiram.length>0 && <span style={{fontSize:12,color:t.gold,fontFamily:FG}}><b>{sumiram.length}</b> {sumiram.length===1?'parou':'pararam'} de vender</span>}
          </div>
          {sumiram.length>0 && (
            <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.5}}>
              Vendiam antes e não venderam agora: {sumiram.slice(0,5).map(([sku]:any)=>sku).join(' · ')}{sumiram.length>5?` · +${sumiram.length-5}`:''}
            </div>
          )}
          <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.5}}>
            Compara com os {Math.max(1,Math.round((Date.parse(pTo||'')-Date.parse(pFrom||''))/86400000))} dia(s) imediatamente anteriores. Os dois lados usam lucro <b>antes do ads</b>, pra comparar maçã com maçã.
          </div>
        </div>
      )
    )}

    {/* Leitura do período, não só a classificação */}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(210px,1fr))',gap:12,marginBottom:16}} className="ora-kpis4">
      {kpi('Concentração',top1&&fatTotal>0?pc(top1.receita/fatTotal*100):'—',
        top1?`${top1.p.name?String(top1.p.name).slice(0,26):top1.p.sku} é seu maior produto`:'sem venda no período',
        (top1&&fatTotal>0&&top1.receita/fatTotal>0.4)?t.red:t.t1)}
      {kpi('Top 3 do faturamento',fatTotal>0?pc(top3/fatTotal*100):'—',
        `${A.count} produto${A.count===1?'':'s'} fazem 80% do total`,t.t1)}
      {adsVilao.length>0
        ? kpi('Lucro que o Ads comeu',brl2(lucroComidoAds),
            `${adsVilao.length} produto${adsVilao.length===1?'':'s'} com anúncio pesado${noPrejuizoPorAds.length?` · ${noPrejuizoPorAds.length} no prejuízo SÓ por causa dele`:''}`,
            noPrejuizoPorAds.length?t.red:t.gold)
        : kpi('Receita em armadilha',armadilhas.length?brl2(recArmadilha):'—',
            armadilhas.length?`${armadilhas.length} produto${armadilhas.length===1?'':'s'} vendem muito e ganham pouco`:'nenhum produto A abaixo da média',
            armadilhas.length?t.red:t.grn)}
      {kpi('Capital parado',zItens.length?brl2(zCapital):'—',
        zItens.length?`${zUnidades} un. em estoque sem giro${zSemCusto?` · ${zSemCusto} sem custo informado`:''}`:'nada parado no FBA',
        zCapital>0?t.gold:t.t1)}
    </div>

    {/* Barra de Pareto — a proporção antes dos números */}
    {fatTotal>0 && (
      <div style={{marginBottom:16}}>
        <div style={{display:'flex',height:12,borderRadius:7,overflow:'hidden',border:`1px solid ${t.line}`}}>
          {(['A','B','C'] as const).map(cl=>{
            const v=cl==='A'?A.fat:cl==='B'?B.fat:C.fat
            return v>0?<div key={cl} title={`Curva ${cl}: ${brl2(v)}`} style={{width:`${v/fatTotal*100}%`,background:clsColor(t,cl)}}/>:null
          })}
        </div>
        <div style={{display:'flex',gap:16,marginTop:7,flexWrap:'wrap' as const}}>
          {(['A','B','C'] as const).map(cl=>{
            const a=cl==='A'?A:cl==='B'?B:C
            return(<span key={cl} style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11,color:t.t2,fontFamily:FG}}>
              <span style={{width:9,height:9,borderRadius:3,background:clsColor(t,cl)}}/>
              Curva {cl} · {a.count} produto{a.count===1?'':'s'} · {fatTotal>0?pc(a.fat/fatTotal*100):'0%'}
            </span>)
          })}
        </div>
      </div>
    )}

    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))',gap:13,marginBottom:18}}>
      {([{cls:'A',...A},{cls:'B',...B},{cls:'C',...C}] as any[]).map(c=>{
        const color=clsColor(t,c.cls)
        const lbPct=(c.lb!==null&&c.fat>0)?c.lb/c.fat*100:0, lpPct=(c.lp!==null&&c.fat>0)?c.lp/c.fat*100:0
        const temLb=c.hasCusto&&c.lb!==null, temLp=c.hasCusto&&c.lp!==null
        return(
          <div key={c.cls} style={{background:t.card,border:`1px solid ${t.line}`,borderTop:`3px solid ${color}`,borderRadius:14,padding:'14px 16px 12px'}}>
            <div style={{textAlign:'center' as const,fontFamily:FG,fontSize:18,fontWeight:700,color:t.t1,marginBottom:10}}>Curva {c.cls}</div>
            <Linha label="Produtos diferentes" value={String(c.count)}/>
            <Linha label="Unidades vendidas" value={String(c.units)}/>
            <Linha label="Faturamento" value={brl2(c.fat)}/>
            <Linha label="Lucro" value={temLb?`${brl2(c.lb)} (${pc(lbPct)})`:'—'} color={temLb?(c.lb>=0?t.grn:t.red):t.t3}/>
            <Linha label="Lucro pós Ads" value={temLp?`${brl2(c.lp)} (${pc(lpPct)})`:'—'} color={temLp?(c.lp>=0?t.grn:t.red):t.t3}/>
          </div>
        )
      })}
      {/* Z não é uma curva de venda — é capital parado. Card com cara própria. */}
      <div style={{background:t.card,border:`1px solid ${t.line}`,borderTop:`3px solid ${t.t3}`,borderRadius:14,padding:'14px 16px 12px'}}>
        <div style={{textAlign:'center' as const,fontFamily:FG,fontSize:18,fontWeight:700,color:t.t1,marginBottom:10}}>Curva Z</div>
        <Linha label="Produtos parados" value={String(zItens.length)}/>
        <Linha label="Unidades no FBA" value={String(zUnidades)}/>
        <Linha label="Capital preso" value={zItens.length?brl2(zCapital):'—'} color={zCapital>0?t.gold:t.t3}/>
        <div style={{fontSize:10.5,color:t.t3,marginTop:9,lineHeight:1.45}}>
          Tem estoque e não vendeu nada no período. {zSemCusto>0?`${zSemCusto} sem custo informado — o capital real é maior.`:'Dinheiro parado que podia estar girando.'}
        </div>
      </div>
    </div>

    {/* FILTRO POR DIAGNÓSTICO — clicar mostra só aquele grupo E explica o que é.
        Sem isso o selo julgava sem dizer por quê, e não dava pra isolar o grupo
        que interessa naquele momento. */}
    <div style={{display:'flex',gap:8,flexWrap:'wrap' as const,marginBottom:12,alignItems:'center'}}>
      <button onClick={()=>setFiltro(null)} style={chipDiag(t,filtro===null,t.t2)}>
        Todos <span style={{opacity:0.7}}>({rows.length})</span>
      </button>
      {(['chefe','adsPrejuizo','adsPesado','prejuizo','armadilha','oportunidade','apertado','incerto'] as DiagABC[]).map(k=>{
        const n=rows.filter((r:any)=>r.diag===k).length
        if(!n) return null
        return(<button key={k} onClick={()=>setFiltro(filtro===k?null:k)} style={chipDiag(t,filtro===k,corDiag(t,k))}>
          {DIAG[k].rotulo} <span style={{opacity:0.7}}>({n})</span>
        </button>)
      })}
    </div>
    {filtro && (
      <div style={{background:t.card,border:`1px solid ${t.line}`,
        borderLeft:`3px solid ${corDiag(t,filtro)}`,
        borderRadius:12,padding:'13px 16px',marginBottom:14}}>
        <div style={{fontSize:12.5,fontWeight:700,color:t.t1,fontFamily:FG,marginBottom:5}}>
          {DIAG[filtro].rotulo} — por que esses produtos caíram aqui
        </div>
        <div style={{fontSize:12,color:t.t2,lineHeight:1.55}}>{DIAG[filtro].motivo}</div>
        <div style={{fontSize:12,color:t.t1,lineHeight:1.55,marginTop:7}}>
          <b>O que fazer:</b> {DIAG[filtro].acao}
        </div>
        {margemMedia!==null && filtro!=='incerto' && (
          <div style={{fontSize:10.5,color:t.t3,marginTop:7}}>
            A régua é a margem média ponderada da sua conta no período: <b>{pc(margemMedia)}</b>
            {margemMedia<0?', com piso em 0% — estar acima de uma média negativa não conta como estar bem':''}.
            Ela muda quando você muda o filtro de data.{temAdsPorSku(adsReal)?' Como há gasto de ads por produto, a régua e as margens são DEPOIS do anúncio, dos dois lados.':''}
          </div>
        )}
      </div>
    )}

    <Table minWidth={mapaAntes?1180:1020} head={[{label:'Produto',w:'24%'},{label:'Curva',right:true,w:'7%'},
      ...(mapaAntes?[{label:'vs. anterior',right:true,w:'13%'}]:[]),
      {label:'Un.',right:true,w:'6%'},
      {label:eixo==='lucro'?'Lucro':'Receita',right:true,w:'11%'},{label:'% acum.',right:true,w:'7%'},
      {label:margemMedia!==null?`Margem · média ${pc(margemMedia)}`:'Margem',right:true,w:'10%'},
      {label:'Lucro pós Ads',right:true,w:'11%'},{label:'Diagnóstico',right:true,w:'14%'},{label:'',right:true,w:'6%'}]}>
      {linhas2.filter(({r}:any)=>!filtro||r.diag===filtro).map(({r,m}:any,i:number)=>{
        const d=DIAG[r.diag as DiagABC]
        const dir=m?.clsAntes?(ORDEM_CLS[m.clsAntes]>ORDEM_CLS[r.cls]?'sobe':ORDEM_CLS[m.clsAntes]<ORDEM_CLS[r.cls]?'cai':'igual'):null
        return(
          <tr key={i}>
            <ProdCell p={{id:r.p.sku,image:r.p.image,name:r.p.name||r.p.sku,sku:r.p.sku}} blur={r.p.demoBlur ?? hide}/>
            <PillTd><ClassBadge t={t} cls={r.cls}/></PillTd>
            {mapaAntes && <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,textAlign:'right' as const,whiteSpace:'nowrap' as const}}>
              {!m ? <span style={{fontSize:11,color:t.t3}}>—</span>
                : m.tipo==='novo' ? <Pill kind="gold">novo</Pill>
                : (<span style={{display:'inline-flex',alignItems:'center',gap:6,justifyContent:'flex-end'}}>
                    <span style={{fontSize:11,color:t.t3,fontFamily:FG}}>{m.clsAntes}</span>
                    <i className={`ti ti-arrow-${dir==='sobe'?'up':dir==='cai'?'down':'right'}`}
                       style={{fontSize:13,color:dir==='sobe'?t.grn:dir==='cai'?t.red:t.t3}} aria-hidden="true"/>
                    {m.delta!==null && <span style={{fontSize:11.5,fontWeight:600,fontFamily:FG,fontVariantNumeric:'tabular-nums',
                      color:m.delta>=0?t.grn:t.red,filter:hide?'blur(5px)':'none'}}>
                      {m.delta>=0?'+':''}{m.delta.toFixed(0)}%</span>}
                  </span>)}
            </td>}
            <NumTd>{r.units}</NumTd>
            <NumTd strong hide={hide}>{eixo==='lucro'?(r.lucro!==null?brl2(r.lucro):'—'):brl2(r.receita)}</NumTd>
            <NumTd color={t.t2}>{r.acum.toFixed(0)}%</NumTd>
            <PillTd>{r.margem!==null?<Pill kind={r.margem>20?'grn':r.margem>0?'gold':'red'}>{pc(r.margem)}</Pill>:<span style={{fontSize:11,color:t.t3}}>—</span>}</PillTd>
            <NumTd color={r.lucroPos!==null?(r.lucroPos>=0?t.grn:t.red):t.t3} hide={hide}>{r.lucroPos!==null?brl2(r.lucroPos):'—'}</NumTd>
            <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,textAlign:'right' as const}}>
              <Pill kind={d.kind==='cinza'?'gold':d.kind}>{d.rotulo}</Pill>
              {/* O PORQUÊ na própria linha — não em tooltip, que some no celular. */}
              {/* O número que SUSTENTA o diagnóstico, não só o adjetivo. */}
              <div style={{fontSize:9.5,color:t.t3,marginTop:3,lineHeight:1.35,whiteSpace:'normal' as const}}>
                {(r.diag==='adsPrejuizo'||r.diag==='adsPesado')&&r.acos!==null&&r.pre!==null
                  ? `ACOS ${pc(r.acos)} · margem ${pc(r.pre)} antes do ads`
                  : RESUMO_DIAG[r.diag as DiagABC]}
              </div>
            </td>
            <PillTd><ZoomBtn onClick={()=>onDetail?.({sku:r.p.sku,name:r.p.name||r.p.sku,image:r.p.image,asin:r.p.asin})}/></PillTd>
          </tr>
        )
      })}
    </Table>
    {semClasse.length>0 && (
      <div style={{fontSize:11,color:t.t3,marginTop:9,fontFamily:FG}}>
        {semClasse.length} produto{semClasse.length===1?'':'s'} fora da classificação por lucro — falta o custo (CMV) em Gerenciamento.
      </div>
    )}
    <div style={{fontFamily:FG,fontSize:10.5,color:t.t3,marginTop:8,lineHeight:1.5}}>
      Curva A ≈ 80% do {eixo==='lucro'?'lucro':'faturamento'} · B ≈ 15% · C ≈ resto · Z = em estoque sem giro.
      O <b>diagnóstico</b> cruza a curva com a margem do produto contra a média da sua conta{margemMedia!==null?` (${pc(margemMedia)})`:''} — é isso que separa o que vende do que dá dinheiro.
      {semAdsPorProduto?' O gasto de ads por produto ainda está sincronizando: "Lucro pós Ads" fica vazio até chegar, em vez de sair de um rateio.':''}
    </div>
  </>)
}

/* Gerenciador de campanhas — SÓ ADMIN, em teste.
   ⚠️ ALTERA GASTO REAL DE ANÚNCIO. Toda alteração passa por confirmação e vai
   pra tabela de auditoria no backend. Mostra TODAS as campanhas (a aba Ads
   mostra só quem teve gasto na janela; aqui vêm as pausadas também). */
// ⭐ ACOS SE COMPARA COM A MARGEM, não com um número fixo (correção do João).
// ACOS é a fatia da venda que foi pro anúncio; margem é o que sobrava antes dele.
// Margem 20% com ACOS 25% = prejuízo de 5 pontos — mesmo sendo "só 25%".
// Régua fixa só quando a margem é desconhecida (CMV não cadastrado).
const ACOS_CRITICO_SEM_MARGEM=30, ACOS_ATENCAO_SEM_MARGEM=20
// Quanto da margem o ACOS pode comer antes de virar alerta amarelo.
const FATIA_ATENCAO=0.7
// Piso de gasto pra opinar. Recomendar "pause" numa campanha que gastou R$1,77
// é conselho ruim — ela mal foi testada. Abaixo disto o NEO fica calado, que é
// mais honesto que palpitar com dado insuficiente.
const GASTO_MINIMO_P_OPINAR=20

/** Cruza desempenho (relatório: nome+gasto+vendas) com gestão (id+estado) e devolve
 *  o que merece decisão. Só campanha ATIVA — sugerir pausar o que já está pausado é ruído.
 *  `margem` (%) = régua real do seller; null quando não dá pra saber. */
function recomendacoes(byCampaign:any[], campanhas:any[], margem:number|null){
  const critico = margem!=null ? margem : ACOS_CRITICO_SEM_MARGEM
  const atencao = margem!=null ? margem*FATIA_ATENCAO : ACOS_ATENCAO_SEM_MARGEM
  const porNome=new Map(campanhas.map((c:any)=>[String(c.nome||'').trim().toLowerCase(),c]))
  const out:any[]=[]
  for(const r of (byCampaign||[])){
    const g=Number(r.spend)||0, v=Number(r.sales)||0
    if(g<GASTO_MINIMO_P_OPINAR) continue
    const c=porNome.get(String(r.campaign||'').trim().toLowerCase())
    if(!c||c.estado!=='ENABLED') continue
    const acos=v>0?(g/v)*100:null
    if(v<=0){
      out.push({c,g,v,acos,sev:'critico',txt:`gastou ${brl2(g)} e não vendeu nada`})
    } else if(acos!==null&&acos>=critico){
      // Diz o PREJUÍZO em pontos, não só o ACOS — é o número que decide.
      const perda=margem!=null?` — come ${(acos-margem).toFixed(0)} pontos além da sua margem de ${margem.toFixed(0)}%`:''
      out.push({c,g,v,acos,sev:'critico',txt:`ACOS de ${acos.toFixed(0)}%${perda}. ${brl2(g)} investidos pra ${brl2(v)} em vendas`})
    } else if(acos!==null&&acos>=atencao){
      const quanto=margem!=null?` — está comendo quase toda a margem de ${margem.toFixed(0)}%`:', acima da faixa saudável'
      out.push({c,g,v,acos,sev:'atencao',txt:`ACOS de ${acos.toFixed(0)}%${quanto}`})
    }
  }
  // Quem queima mais dinheiro primeiro — é a ordem em que vale decidir.
  return out.sort((a,b)=>(a.sev===b.sev?b.g-a.g:a.sev==='critico'?-1:1))
}

// Piso pra opinar numa PALAVRA (menor que o de campanha: aqui os valores são
// naturalmente menores, mas ainda precisa de gasto que signifique alguma coisa).
const GASTO_MINIMO_KW=5
// Corte máximo num passo. A conta pura pode mandar cair pra 1/3 do lance; cortar
// tanto de uma vez costuma matar a palavra (perde posição e para de aparecer).
// Metade por vez, duas rodadas se precisar — o NEO recalcula na próxima.
const CORTE_MAXIMO=0.5

/** Lance sugerido pra trazer o ACOS até a margem.
 *  Regra de três clássica: se o ACOS está 3x a margem, o lance precisa cair a ~1/3.
 *  Limitado por CORTE_MAXIMO e nunca abaixo de R$0,02 (mínimo da Amazon). */
function lanceSugerido(lance:number, acos:number, alvo:number):number{
  if(!(lance>0)||!(acos>0)||!(alvo>0)) return 0
  const ideal=lance*(alvo/acos)
  return Math.max(0.02,Math.round(Math.max(lance*CORTE_MAXIMO,ideal)*100)/100)
}

/* Os tipos que a Amazon devolve em inglês → o nome que o vendedor entende, e o
   texto às vezes cru (asin-expanded="B0..", keyword-group="category") → legível.
   Nome interno de API não é rótulo de tela. */
function tipoPalavra(mt:string):string{
  const m=String(mt||'').toUpperCase()
  if(m==='BROAD') return 'ampla'
  if(m==='PHRASE') return 'frase'
  if(m==='EXACT') return 'exata'
  if(m.startsWith('TARGETING')) return 'por produto'
  return m.toLowerCase()||'—'
}
function nomePalavra(texto:string):string{
  const t=String(texto||'')
  const asin=/asin-expanded="?([A-Z0-9]{10})"?/i.exec(t)||/asin="?([A-Z0-9]{10})"?/i.exec(t)
  if(asin) return `produto ${asin[1]}`
  if(/keyword-group|category/i.test(t)) return 'categoria do produto'
  return t
}

/** Painel de palavras-chave de UMA campanha: desempenho + lance + sugestão do NEO. */
function Keywords({campaignId,nome,margem}:{campaignId:string;nome:string;margem?:number|null}){
  const t=useT()
  const [kws,setKws]=useState<any[]|null>(null)
  const [erro,setErro]=useState<string|null>(null)
  const [gerando,setGerando]=useState(false)
  const [salvando,setSalvando]=useState<string|null>(null)
  const [rasc,setRasc]=useState<Record<string,string>>({})
  const alvo=margem??20   // sem CMV cadastrado, mira genérica de 20%

  const carregar=async()=>{
    setErro(null)
    try{
      const r=await fetch(`/api/admin/ads-keywords?campaignId=${encodeURIComponent(campaignId)}`)
      const d=await r.json()
      if(d.ok) setKws(d.keywords||[]); else setErro(d.erro||d.error||'falhou')
    }catch{ setErro('sem resposta do servidor') }
  }
  useEffect(()=>{ carregar() },[campaignId])   // eslint-disable-line react-hooks/exhaustive-deps

  async function gerar(){
    setGerando(true); setErro(null)
    try{
      const r=await fetch('/api/admin/ads-keywords',{method:'POST'})
      const d=await r.json()
      if(!d.ok && !d.gerando){ setErro(d.erro||'não deu pra gerar'); setGerando(false); return }
      // O relatório roda em segundo plano (passa do timeout do gateway) — espera
      // terminar checando o status, senão a tela nunca mostraria o desempenho.
      for(let i=0;i<32;i++){
        await new Promise(res=>setTimeout(res,15000))
        const st=await fetch('/api/admin/ads-keywords?status=1').then(x=>x.json()).catch(()=>null)
        if(st && !st.gerando){ if(st.erro) setErro(String(st.erro).slice(0,200)); await carregar(); break }
      }
    }catch{ setErro('sem resposta do servidor') }
    setGerando(false)
  }
  async function salvarLance(k:any, bid:number){
    if(!confirm(`Mudar o lance de "${nomePalavra(k.texto)}"\n\nDe R$ ${k.lance} para R$ ${bid}?\n\nIsso altera de verdade na Amazon.`)) return
    setSalvando(k.keywordId)
    try{
      const r=await fetch('/api/admin/ads-keywords',{method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({keywordId:k.keywordId,bid})})
      const d=await r.json()
      if(d.ok){ setKws(v=>(v||[]).map(x=>x.keywordId===k.keywordId?{...x,lance:bid}:x)); setRasc(v=>{const n={...v};delete n[k.keywordId];return n}) }
      else setErro(d.erro||d.error||'não foi aplicado')
    }catch{ setErro('sem resposta do servidor') }
    setSalvando(null)
  }
  // Liga/desliga a palavra na Amazon. Desligar é o que faltava: palavra que gasta
  // e não vende às vezes precisa PARAR, não só baixar o lance.
  async function togglePalavra(k:any){
    const ativa=String(k.estado||'').toUpperCase()==='ENABLED'
    const novo=ativa?'PAUSED':'ENABLED'
    if(!confirm(`${ativa?'DESLIGAR':'LIGAR'} a palavra "${nomePalavra(k.texto)}"?\n\n${ativa?'Ela para de aparecer e de gastar na Amazon. Dá pra ligar de novo quando quiser.':'Ela volta a aparecer nas buscas e a gastar.'}`)) return
    setSalvando(k.keywordId)
    try{
      const r=await fetch('/api/admin/ads-keywords',{method:'PATCH',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({keywordId:k.keywordId,state:novo})})
      const d=await r.json()
      if(d.ok) setKws(v=>(v||[]).map(x=>x.keywordId===k.keywordId?{...x,estado:novo}:x))
      else setErro(d.erro||d.error||'não foi aplicado')
    }catch{ setErro('sem resposta do servidor') }
    setSalvando(null)
  }

  const semDados=kws!==null&&kws.every(k=>k.gasto<=0)
  return(
    <div style={{padding:'10px 0 12px 14px',borderLeft:`2px solid ${t.line}`,marginLeft:4}}>
      {erro && <div style={{fontSize:11,color:t.red,marginBottom:8,wordBreak:'break-all' as const}}>{erro}</div>}
      {kws===null && <div style={{fontSize:11,color:t.t3}}>Carregando palavras…</div>}
      {kws!==null && kws.length===0 && <div style={{fontSize:11,color:t.t3}}>Nenhuma palavra-chave nesta campanha (pode ser segmentação automática).</div>}
      {semDados && kws.length>0 && (
        <div style={{fontSize:11.5,color:t.t2,marginBottom:10,lineHeight:1.5,background:t.dark?'rgba(240,194,98,0.05)':'rgba(231,184,92,0.08)',border:`1px solid ${t.line}`,borderRadius:9,padding:'9px 12px'}}>
          Aqui estão os lances de cada palavra. Falta o <b>desempenho</b> — quanto cada uma gastou, vendeu e o ACoS.
          <button onClick={gerar} disabled={gerando} style={{marginLeft:8,padding:'5px 11px',borderRadius:7,cursor:gerando?'default':'pointer',fontFamily:'inherit',fontSize:11,fontWeight:700,border:`1px solid ${t.gold}`,background:'transparent',color:t.gold}}>
            {gerando?'baixando… (minutos)':'ver gasto e ACoS de cada'}
          </button>
        </div>
      )}
      {/* Legenda: explica UMA vez o que cada número da linha significa, pra não
          precisar adivinhar. Só aparece quando já há desempenho pra ler. */}
      {!semDados && kws!==null && kws.length>0 && (
        <div style={{fontSize:11,color:t.t3,marginBottom:10,lineHeight:1.55}}>
          Cada palavra mostra <b style={{color:t.t2}}>quanto gastou</b>, <b style={{color:t.t2}}>quanto vendeu</b> e o
          <b style={{color:t.t2}}> ACoS</b> (gasto ÷ venda). Verde é saudável, vermelho passou do seu alvo de {alvo.toFixed(0)}%
          {margem!=null?' (sua margem)':''}. O <b style={{color:t.red}}>▲</b> marca as que gastam e não vendem, ou vendem caro demais.
          No campo <b style={{color:t.t2}}>Lance</b> você muda o valor; o botão dourado baixa pro lance que o NEO sugere.
        </div>
      )}
      <div style={{display:'flex',flexDirection:'column' as const,gap:8}}>
      {(kws||[]).slice(0,25).map(k=>{
        const acos=k.vendas>0?(k.gasto/k.vendas)*100:null
        const opinavel=k.gasto>=GASTO_MINIMO_KW
        const ruim=opinavel&&(k.vendas<=0||(acos!==null&&acos>=alvo))
        const sug=ruim&&k.lance>0?(acos!==null?lanceSugerido(k.lance,acos,alvo):Math.max(0.02,Math.round(k.lance*CORTE_MAXIMO*100)/100)):0
        const val=rasc[k.keywordId]
        const mudou=val!=null&&val!==''&&Number(val)!==Number(k.lance)
        const temNum=k.gasto>0||k.vendas>0
        const pausada=String(k.estado||'').toUpperCase()==='PAUSED'
        return(
          <div key={k.keywordId} style={{border:`1px solid ${pausada?t.line:ruim?(t.dark?'rgba(255,122,110,0.35)':'rgba(220,38,38,0.28)'):t.line}`,borderRadius:10,padding:'10px 12px',
            background:pausada?(t.dark?'rgba(255,255,255,0.015)':'#FAFAFB'):ruim?(t.dark?'rgba(255,122,110,0.05)':'#FFF7F6'):'transparent',opacity:pausada?0.68:1}}>
            {/* Linha 1: a palavra, o tipo, e o selo de PAUSADA quando desligada. */}
            <div style={{display:'flex',alignItems:'center',gap:7,minWidth:0}}>
              {ruim&&!pausada&&<span style={{color:t.red,fontSize:12,flexShrink:0}} title="gasta sem vender ou acima do alvo">▲</span>}
              <span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const,fontSize:13,fontWeight:600,color:t.t1,textDecoration:pausada?'line-through':'none'}}>{nomePalavra(k.texto)}</span>
              {pausada && <span style={{flexShrink:0,fontSize:9,fontWeight:700,letterSpacing:.6,textTransform:'uppercase' as const,color:t.t3,background:t.dark?'rgba(255,255,255,0.06)':'#F1F2F4',borderRadius:5,padding:'2px 7px'}}>desligada</span>}
              <span style={{flexShrink:0,fontSize:9.5,fontWeight:700,letterSpacing:.4,textTransform:'uppercase' as const,color:t.t3,background:t.dark?'rgba(255,255,255,0.06)':'#F1F2F4',borderRadius:5,padding:'2px 7px'}}>{tipoPalavra(k.matchType)}</span>
            </div>
            {/* Linha 2: o desempenho, com RÓTULO em cada número. */}
            {temNum ? (
              <div style={{display:'flex',gap:9,flexWrap:'wrap' as const,alignItems:'baseline',marginTop:7,fontFamily:FG,fontSize:11.5,fontVariantNumeric:'tabular-nums' as const}}>
                <span style={{color:t.t2}}>gastou <b style={{color:t.t1}}>{brl2(k.gasto)}</b></span>
                <span style={{color:t.t3}}>·</span>
                {k.vendas>0
                  ? <span style={{color:t.t2}}>vendeu <b style={{color:t.grn}}>{brl2(k.vendas)}</b></span>
                  : <span style={{color:t.red,fontWeight:700}}>não vendeu</span>}
                {acos!=null && <><span style={{color:t.t3}}>·</span>
                  <span style={{color:acos>=alvo?t.red:t.grn,fontWeight:700}}>ACoS {acos.toFixed(0)}%</span></>}
              </div>
            ) : (
              <div style={{fontSize:11,color:t.t3,marginTop:6}}>sem gasto no período</div>
            )}
            {/* Linha 3: o lance, rotulado, com o botão de sugestão à direita. */}
            <div style={{display:'flex',alignItems:'center',gap:9,marginTop:9,flexWrap:'wrap' as const}}>
              <span style={{fontSize:9.5,fontWeight:700,letterSpacing:.6,textTransform:'uppercase' as const,color:t.t3}}>Lance</span>
              <div style={{display:'flex',alignItems:'center',gap:5,background:t.card2,border:`1px solid ${mudou?t.gold:t.line2}`,borderRadius:8,padding:'5px 9px'}}>
                <span style={{fontSize:11,color:t.t3}}>R$</span>
                <input value={val??String(k.lance??'')} onChange={e=>setRasc(v=>({...v,[k.keywordId]:e.target.value}))}
                  inputMode="decimal" aria-label={`Lance de ${nomePalavra(k.texto)}`}
                  style={{width:50,border:'none',background:'transparent',color:t.t1,fontSize:13,fontWeight:600,fontFamily:FH,fontVariantNumeric:'tabular-nums' as const,outline:'none',padding:0}}/>
              </div>
              {mudou && <button disabled={salvando===k.keywordId} onClick={()=>salvarLance(k,Number(val))}
                style={{padding:'6px 13px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,border:'none',background:t.gold,color:t.dark?'#1c1606':'#3a2a05'}}>
                {salvando===k.keywordId?'…':'salvar'}</button>}
              {/* Grupo à direita: baixar lance (quando o NEO sugere) e ligar/desligar. */}
              <div style={{marginLeft:'auto',display:'flex',gap:7,alignItems:'center',flexWrap:'wrap' as const}}>
                {sug>0&&sug<k.lance&&!mudou&&!pausada && (
                  <button disabled={salvando===k.keywordId} onClick={()=>salvarLance(k,sug)}
                    title={`ACoS ${acos?acos.toFixed(0)+'%':'sem venda'} contra seu alvo de ${alvo.toFixed(0)}% — o NEO sugere baixar pra trazer de volta`}
                    style={{padding:'6px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,border:`1px solid ${t.gold}`,background:t.dark?'rgba(240,194,98,0.10)':'rgba(231,184,92,0.14)',color:t.gold,display:'flex',alignItems:'center',gap:5}}>
                    <i className="ti ti-arrow-down-right" style={{fontSize:13}} aria-hidden="true"/>
                    {salvando===k.keywordId?'…':`baixar p/ ${brl2(sug)}`}
                  </button>
                )}
                {/* Ligar/desligar: parar a palavra de vez, não só baixar o lance. */}
                <button disabled={salvando===k.keywordId} onClick={()=>togglePalavra(k)}
                  style={{padding:'6px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,
                    border:`1px solid ${pausada?'rgba(52,211,153,0.45)':'rgba(248,113,113,0.4)'}`,
                    background:pausada?'rgba(52,211,153,0.08)':'transparent',color:pausada?t.grn:t.red,display:'flex',alignItems:'center',gap:5}}>
                  <i className={`ti ti-player-${pausada?'play':'pause'}`} style={{fontSize:13}} aria-hidden="true"/>
                  {salvando===k.keywordId?'…':pausada?'ligar':'desligar'}
                </button>
              </div>
            </div>
          </div>
        )
      })}
      </div>
      {kws!==null&&kws.length>25 && (
        <div style={{fontSize:10.5,color:t.t3,marginTop:8}}>Mostrando as 25 que mais gastaram, de {kws.length}.</div>
      )}
      {kws!==null&&kws.length>0 && (
        <div style={{fontSize:10,color:t.t3,marginTop:8,lineHeight:1.5}}>
          O lance sugerido corta no máximo metade por vez — cortar demais de uma vez faz a palavra perder posição e parar de aparecer. Palavra com menos de {brl2(GASTO_MINIMO_KW)} gastos ainda não tem amostra pra opinar.
        </div>
      )}
    </div>
  )
}

/* ── O BOTÃO QUE APLICA A RECOMENDAÇÃO ────────────────────────────────────────
   O NEO deixa de só apontar e passa a executar. Isto mexe no dinheiro do
   cliente, então o desenho é todo em torno de não errar:

   ⚠️ CONFIRMAÇÃO QUE DIZ O EFEITO, não "tem certeza?". "Ela para de gastar e de
   vender imediatamente" é a informação que faz a pessoa decidir; "confirmar?"
   só transfere a responsabilidade sem informar nada.
   ⚠️ O botão SÓ EXISTE quando o backend mandou `acao_botao` — e ele só manda com
   campanha inequívoca e ativa. Nome duplicado, campanha já pausada ou sinal de
   página (conversão baixa) não ganham botão.
   ⚠️ Depois de aplicado vira TEXTO, não volta a ser botão: o cartão está em
   cache de 12h e o número ao lado é o de ANTES. Reoferecer "baixar mais 10%"
   sobre um dado velho é como o cliente corta lance duas vezes sem perceber. */
function AplicarNeo({acao,feito,onFeito}:{acao:any;feito?:string;onFeito:(txt:string)=>void}){
  const t=useT()
  const [rodando,setRodando]=useState(false)
  const [erro,setErro]=useState<string|null>(null)
  if(feito) return(
    <div style={{display:'flex',alignItems:'center',gap:6,marginTop:9,fontSize:11.5,color:t.grn,fontWeight:600}}>
      <i className="ti ti-check" style={{fontSize:14}} aria-hidden="true"/>{feito}
    </div>
  )
  async function aplicar(){
    if(!confirm(acao.confirmacao)) return
    setRodando(true); setErro(null)
    try{
      const r=await fetch('/api/agent/aplicar',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({tipo:acao.tipo,campaignId:acao.campaignId})})
      const d=await r.json()
      if(d.ok) onFeito(acao.tipo==='pausar'?'Campanha pausada na Amazon.':`Lance reduzido em ${d.itens||''} ponto(s) da campanha.`)
      else setErro(String(d.erro||d.error||'não foi aplicado'))
    }catch{ setErro('sem resposta do servidor') }
    setRodando(false)
  }
  return(
    <div style={{marginTop:9}}>
      <button onClick={aplicar} disabled={rodando}
        style={{padding:'7px 13px',borderRadius:8,cursor:rodando?'default':'pointer',fontFamily:'inherit',
          fontSize:11.5,fontWeight:700,border:`1px solid ${t.gold}`,
          background:t.dark?'rgba(240,194,98,0.10)':'rgba(231,184,92,0.14)',color:t.gold,
          display:'flex',alignItems:'center',gap:6}}>
        <i className={`ti ti-${rodando?'loader-2':acao.tipo==='pausar'?'player-pause':'arrow-down-right'}`} style={{fontSize:13}} aria-hidden="true"/>
        {rodando?'aplicando na Amazon…':acao.rotulo}
      </button>
      {erro && <div style={{fontSize:11,color:t.red,marginTop:5,lineHeight:1.45}}>{erro}</div>}
    </div>
  )
}

/* ── AS 4 SEGMENTAÇÕES DA CAMPANHA AUTOMÁTICA ─────────────────────────────────
   Campanha automática não tem palavra-chave — tem QUATRO alvos, cada um com
   lance próprio, e a tela dizia "nenhuma palavra-chave nesta campanha" como se
   não houvesse nada a fazer.

   ⚠️ As quatro NÃO se comportam igual: "correspondência próxima" costuma
   converter melhor e "complementares" costuma ser a mais cara por venda. Deixar
   o mesmo lance nas quatro é o erro clássico de quem roda automática — na
   Furadeira Automática do João as quatro estavam em R$ 0,40. Por isso elas
   aparecem JUNTAS e na mesma ordem sempre: o valor de uma só significa alguma
   coisa ao lado das outras três. */
function AlvosAutomaticos({campaignId,nome}:{campaignId:string;nome:string}){
  const t=useT()
  const [alvos,setAlvos]=useState<any[]|null>(null)
  const [erro,setErro]=useState<string|null>(null)
  const [rasc,setRasc]=useState<Record<string,string>>({})
  const [salvando,setSalvando]=useState<string|null>(null)
  const [temPerf,setTemPerf]=useState(false)
  const [gerando,setGerando]=useState(false)
  const carregar=()=>fetch(`/api/admin/ads-auto-targets?campaignId=${encodeURIComponent(campaignId)}`)
    .then(r=>r.json())
    .then(d=>{ if(d?.ok){ setAlvos(d.alvos||[]); setTemPerf(!!d.temPerf) } else setErro(String(d?.erro||d?.error||'não consegui ler')) })
    .catch(()=>setErro('sem resposta do servidor'))
  useEffect(()=>{ let vivo=true; carregar().finally(()=>{void vivo}); return ()=>{vivo=false} },[campaignId])   // eslint-disable-line react-hooks/exhaustive-deps

  /* O relatório de desempenho é da CONTA inteira (todas as campanhas, 30 dias) e
     leva minutos — igual ao de palavra-chave, é o MESMO relatório. Um clique aqui
     enche o desempenho das segmentações E das palavras de uma vez.

     ⚠️ O backend gera em SEGUNDO PLANO (o relatório passa do timeout do gateway),
     então a tela DISPARA e depois FICA CHECANDO até o dado aparecer. Sem o poll,
     o clique voltaria "gerando" e nunca mostraria o resultado. */
  async function baixarDesempenho(){
    setGerando(true); setErro(null)
    try{
      const r=await fetch('/api/admin/ads-keywords',{method:'POST'})
      const d=await r.json()
      if(!d.ok && !d.gerando){ setErro(d.erro||'não deu pra gerar o relatório'); setGerando(false); return }
      // Checa a cada 15s por até ~8min (o relatório da Amazon costuma levar 2–5).
      for(let i=0;i<32;i++){
        await new Promise(res=>setTimeout(res,15000))
        const st=await fetch('/api/admin/ads-keywords?status=1').then(x=>x.json()).catch(()=>null)
        if(st && !st.gerando){
          if(st.erro){ setErro(String(st.erro).slice(0,200)) }
          await carregar()
          break
        }
      }
    }catch{ setErro('sem resposta do servidor') }
    setGerando(false)
  }

  async function salvar(a:any, bid:number){
    if(!confirm(`Mudar o lance da segmentação "${a.nome}"\n\nCampanha: ${nome}\nDe R$ ${a.lance} para R$ ${bid.toFixed(2)}?\n\nIsso altera o CPC de verdade na Amazon.`)) return
    setSalvando(a.targetId); setErro(null)
    try{
      const r=await fetch('/api/admin/ads-auto-target',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({targetId:a.targetId,campaignId,bid})})
      const d=await r.json()
      if(d.ok){
        setAlvos(xs=>(xs||[]).map(x=>x.targetId===a.targetId?{...x,lance:d.lance}:x))
        setRasc(v=>{ const n={...v}; delete n[a.targetId]; return n })
      } else setErro(d.erro||d.error||'não foi aplicado')
    }catch{ setErro('sem resposta do servidor') }
    setSalvando(null)
  }
  // Liga/desliga a segmentação. Desligar uma das 4 que gasta sem vender para de
  // vez — na Avespa Branco do João, "próxima" e "complementares" são o caso.
  async function toggleSeg(a:any){
    const ativa=String(a.estado||'').toUpperCase()==='ENABLED'
    const novo=ativa?'PAUSED':'ENABLED'
    if(!confirm(`${ativa?'DESLIGAR':'LIGAR'} a segmentação "${a.nome}"?\n\nCampanha: ${nome}\n\n${ativa?'Ela para de aparecer e de gastar. Dá pra ligar de novo quando quiser.':'Ela volta a aparecer e a gastar.'}`)) return
    setSalvando(a.targetId); setErro(null)
    try{
      const r=await fetch('/api/admin/ads-auto-target',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({targetId:a.targetId,campaignId,state:novo})})
      const d=await r.json()
      if(d.ok) setAlvos(xs=>(xs||[]).map(x=>x.targetId===a.targetId?{...x,estado:novo}:x))
      else setErro(d.erro||d.error||'não foi aplicado')
    }catch{ setErro('sem resposta do servidor') }
    setSalvando(null)
  }

  if(!alvos && !erro) return null          // ainda lendo: não pisca caixa vazia
  if(erro) return <div style={{padding:'11px 13px',borderBottom:`1px solid ${t.line}`,fontSize:11.5,color:t.red}}>{erro}</div>
  if(!alvos?.length) return null           // campanha manual: nada a mostrar aqui

  // Todos iguais é sinal, não detalhe — é o estado padrão que ninguém revisou.
  const todosIguais = alvos.length>1 && new Set(alvos.map(a=>Number(a.lance))).size===1
  return(
    <div style={{padding:'11px 13px',borderBottom:`1px solid ${t.line}`}}>
      <div style={{fontSize:9,fontWeight:700,letterSpacing:.8,textTransform:'uppercase' as const,color:t.t3,marginBottom:2}}>
        Campanha automática · as 4 segmentações
      </div>
      <div style={{fontSize:10.5,color:t.t3,marginBottom:9,lineHeight:1.45,display:'flex',gap:8,alignItems:'baseline',flexWrap:'wrap' as const}}>
        <span style={{flex:'1 1 auto'}}>
          {todosIguais
            ? <>As quatro estão no <b style={{color:t.gold}}>mesmo lance</b> — elas não convertem igual. Próxima costuma render mais; complementares costuma ser a mais cara por venda.</>
            : <>Cada uma tem lance próprio e se comporta como uma campanha diferente.</>}
        </span>
        {/* Baixar o desempenho: enche gasto/vendas/ACoS das 4, igual à Amazon. */}
        {!temPerf && <button onClick={baixarDesempenho} disabled={gerando}
          style={{flexShrink:0,padding:'4px 10px',borderRadius:7,cursor:gerando?'default':'pointer',fontFamily:'inherit',
            fontSize:10.5,fontWeight:700,border:`1px solid ${t.gold}`,background:'transparent',color:t.gold}}>
          {gerando?'baixando… (minutos)':'ver gasto e ACoS de cada'}
        </button>}
      </div>
      <div style={{display:'flex',flexDirection:'column' as const,gap:9}}>
        {alvos.map(a=>{
          const atual=Number(a.lance)||0
          const v=rasc[a.targetId]
          const novo=v!=null&&v!==''?Number(v):atual
          const mudou=isFinite(novo)&&novo>0&&Math.abs(novo-atual)>0.001
          const passo=(f:number)=>setRasc(r=>({...r,[a.targetId]:Math.max(0.02,+(atual*f).toFixed(2)).toFixed(2)}))
          // Desempenho da segmentação (null = relatório não baixado ainda).
          const temNum=a.gasto!=null
          const acos=temNum&&a.vendas>0?(a.gasto/a.vendas)*100:null
          const vendeu=temNum&&a.vendas>0
          const pausada=String(a.estado||'').toUpperCase()==='PAUSED'
          return(
            <div key={a.targetId} style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap' as const,opacity:pausada?0.62:1}}>
              <div style={{flex:'1 1 190px',minWidth:0}}>
                <div style={{fontSize:12.5,fontWeight:600,color:t.t1,display:'flex',alignItems:'center',gap:7}}>
                  <span style={{textDecoration:pausada?'line-through':'none'}}>{a.nome}</span>
                  {pausada && <span style={{fontSize:8.5,fontWeight:700,letterSpacing:.6,textTransform:'uppercase' as const,color:t.t3,background:t.dark?'rgba(255,255,255,0.06)':'#F1F2F4',borderRadius:4,padding:'2px 6px'}}>desligada</span>}
                </div>
                {temNum ? (
                  <div style={{display:'flex',gap:8,flexWrap:'wrap' as const,alignItems:'baseline',marginTop:2,
                    fontFamily:FG,fontSize:10.5,fontVariantNumeric:'tabular-nums' as const}}>
                    <span style={{color:t.t2}}>{brl2(a.gasto)} gastos</span>
                    <span style={{color:t.t3}}>·</span>
                    {vendeu
                      ? <span style={{color:t.grn}}>{brl2(a.vendas)} em venda</span>
                      : <span style={{color:t.red,fontWeight:700}}>sem venda</span>}
                    {acos!=null && <><span style={{color:t.t3}}>·</span>
                      <span style={{color:acos<15?t.grn:acos<30?t.gold:t.red,fontWeight:700}}>ACoS {pc(acos)}</span></>}
                    {a.impressoes!=null && <><span style={{color:t.t3}}>·</span>
                      <span style={{color:t.t3}}>{Number(a.impressoes).toLocaleString('pt-BR')} impr.</span></>}
                  </div>
                ) : (
                  <div style={{fontSize:10.5,color:t.t3,lineHeight:1.4}}>{a.dica}</div>
                )}
              </div>
              <button onClick={()=>passo(0.9)} title="baixar 10%" aria-label={`Baixar 10% o lance de ${a.nome}`}
                style={{width:30,height:30,borderRadius:8,cursor:'pointer',border:`1px solid ${t.line2}`,background:'transparent',color:t.t1,fontSize:15,fontWeight:700,fontFamily:'inherit',lineHeight:1}}>−</button>
              <div style={{display:'flex',alignItems:'center',gap:5,background:t.card,border:`1px solid ${mudou?t.gold:t.line2}`,borderRadius:8,padding:'5px 9px'}}>
                <span style={{fontSize:11,color:t.t3}}>R$</span>
                <input value={v??atual.toFixed(2)} onChange={e=>setRasc(r=>({...r,[a.targetId]:e.target.value}))}
                  inputMode="decimal" aria-label={`Lance de ${a.nome}`}
                  style={{width:52,border:'none',background:'transparent',color:t.t1,fontSize:13,fontWeight:600,
                    fontFamily:FH,fontVariantNumeric:'tabular-nums',outline:'none',padding:0}}/>
              </div>
              <button onClick={()=>passo(1.1)} title="subir 10%" aria-label={`Subir 10% o lance de ${a.nome}`}
                style={{width:30,height:30,borderRadius:8,cursor:'pointer',border:`1px solid ${t.line2}`,background:'transparent',color:t.t1,fontSize:15,fontWeight:700,fontFamily:'inherit',lineHeight:1}}>+</button>
              {mudou && <button disabled={salvando===a.targetId} onClick={()=>salvar(a,novo)}
                style={{padding:'6px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,
                  border:'none',background:t.gold,color:t.dark?'#1c1606':'#3a2a05'}}>
                {salvando===a.targetId?'…':`salvar ${novo<atual?'↓':'↑'}`}
              </button>}
              {/* Ligar/desligar a segmentação — parar de vez, não só baixar o lance. */}
              <button disabled={salvando===a.targetId} onClick={()=>toggleSeg(a)}
                title={pausada?'ligar esta segmentação':'desligar esta segmentação'}
                style={{padding:'6px 11px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11,fontWeight:700,
                  border:`1px solid ${pausada?'rgba(52,211,153,0.45)':'rgba(248,113,113,0.4)'}`,
                  background:pausada?'rgba(52,211,153,0.08)':'transparent',color:pausada?t.grn:t.red,display:'flex',alignItems:'center',gap:5}}>
                <i className={`ti ti-player-${pausada?'play':'pause'}`} style={{fontSize:13}} aria-hidden="true"/>
                {salvando===a.targetId?'…':pausada?'ligar':'desligar'}
              </button>
            </div>
          )
        })}
      </div>
    </div>
  )
}

/* ── O LANCE DA CAMPANHA ──────────────────────────────────────────────────────
   ⚠️ Na Amazon NÃO existe "lance da campanha". O lance mora no target (palavra
   ou produto) e, acima dele, no `defaultBid` do GRUPO DE ANÚNCIOS — o valor que
   vale pra todo target sem lance próprio. É essa a alavanca que o vendedor chama
   de "baixar o lance dessa campanha" sem abrir palavra por palavra.

   Os grupos carregam SOB DEMANDA, ao expandir: pedir os grupos das 93 campanhas
   de uma vez seriam 93 chamadas à Amazon pra mostrar número que ninguém pediu. */
function LanceDoGrupo({campaignId,nome}:{campaignId:string;nome:string}){
  const t=useT()
  const [grupos,setGrupos]=useState<any[]|null>(null)
  const [erro,setErro]=useState<string|null>(null)
  const [rasc,setRasc]=useState<Record<string,string>>({})
  const [salvando,setSalvando]=useState<string|null>(null)
  useEffect(()=>{
    let vivo=true
    fetch(`/api/admin/ads-adgroups?campaignId=${encodeURIComponent(campaignId)}`)
      .then(r=>r.json())
      .then(d=>{ if(!vivo) return; if(d?.ok) setGrupos(d.grupos||[]); else setErro(d?.error||'não consegui ler os grupos') })
      .catch(()=>{ if(vivo) setErro('sem resposta do servidor') })
    return ()=>{ vivo=false }
  },[campaignId])

  async function salvar(g:any, bid:number){
    if(!confirm(`Mudar o lance de "${nome}"\n\nGrupo: ${g.nome}\nDe R$ ${g.lance} para R$ ${bid.toFixed(2)}?\n\nIsso altera o CPC de verdade na Amazon.`)) return
    setSalvando(g.adGroupId); setErro(null)
    try{
      const r=await fetch('/api/admin/ads-adgroup',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({adGroupId:g.adGroupId,campaignId,bid})})
      const d=await r.json()
      if(d.ok){
        setGrupos(gs=>(gs||[]).map(x=>x.adGroupId===g.adGroupId?{...x,lance:d.lance}:x))
        setRasc(v=>{ const n={...v}; delete n[g.adGroupId]; return n })
      } else setErro(d.erro||d.error||'não foi aplicado')
    }catch{ setErro('sem resposta do servidor') }
    setSalvando(null)
  }

  const cx={padding:'11px 13px',borderBottom:`1px solid ${t.line}`}
  if(erro) return <div style={{...cx,fontSize:11.5,color:t.red}}>{erro}</div>
  if(!grupos) return <div style={{...cx,fontSize:11.5,color:t.t3}}>Lendo o lance na Amazon…</div>
  if(!grupos.length) return <div style={{...cx,fontSize:11.5,color:t.t3}}>Esta campanha não tem grupo de anúncios.</div>

  return(
    <div style={cx}>
      <div style={{fontSize:9,fontWeight:700,letterSpacing:.8,textTransform:'uppercase' as const,color:t.t3,marginBottom:8}}>
        Lance do grupo · vale pra toda palavra sem lance próprio
      </div>
      <div style={{display:'flex',flexDirection:'column' as const,gap:8}}>
        {grupos.map(g=>{
          const atual=Number(g.lance)||0
          const v=rasc[g.adGroupId]
          const novo=v!=null&&v!==''?Number(v):atual
          const mudou=isFinite(novo)&&novo>0&&Math.abs(novo-atual)>0.001
          // −10% / +10%: o passo que o vendedor realmente usa pra calibrar CPC.
          const passo=(f:number)=>setRasc(r=>({...r,[g.adGroupId]:Math.max(0.02,+(atual*f).toFixed(2)).toFixed(2)}))
          return(
            <div key={g.adGroupId} style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap' as const}}>
              <span style={{flex:'1 1 150px',minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const,fontSize:12,color:t.t2}}>{g.nome}</span>
              <button onClick={()=>passo(0.9)} title="baixar 10%" aria-label={`Baixar 10% o lance de ${g.nome}`}
                style={{width:30,height:30,borderRadius:8,cursor:'pointer',border:`1px solid ${t.line2}`,background:'transparent',color:t.t1,fontSize:15,fontWeight:700,fontFamily:'inherit',lineHeight:1}}>−</button>
              <div style={{display:'flex',alignItems:'center',gap:5,background:t.card,border:`1px solid ${mudou?t.gold:t.line2}`,borderRadius:8,padding:'5px 9px'}}>
                <span style={{fontSize:11,color:t.t3}}>R$</span>
                <input value={v??atual.toFixed(2)} onChange={e=>setRasc(r=>({...r,[g.adGroupId]:e.target.value}))}
                  inputMode="decimal" aria-label={`Lance do grupo ${g.nome}`}
                  style={{width:52,border:'none',background:'transparent',color:t.t1,fontSize:13,fontWeight:600,
                    fontFamily:FH,fontVariantNumeric:'tabular-nums',outline:'none',padding:0}}/>
              </div>
              <button onClick={()=>passo(1.1)} title="subir 10%" aria-label={`Subir 10% o lance de ${g.nome}`}
                style={{width:30,height:30,borderRadius:8,cursor:'pointer',border:`1px solid ${t.line2}`,background:'transparent',color:t.t1,fontSize:15,fontWeight:700,fontFamily:'inherit',lineHeight:1}}>+</button>
              {mudou && <button disabled={salvando===g.adGroupId} onClick={()=>salvar(g,novo)}
                style={{padding:'6px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,
                  border:'none',background:t.gold,color:t.dark?'#1c1606':'#3a2a05'}}>
                {salvando===g.adGroupId?'…':`salvar ${novo<atual?'↓':'↑'}`}
              </button>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function AdsAdmin({margem}:{margem?:number|null}){
  const t=useT()
  const [st,setSt]=useState<{loading:boolean;data:any}|null>(null)
  // ⭐ O NEO analisa SEMPRE 30 DIAS, ignorando o seletor de período da tela.
  // Dois motivos: (1) em "Hoje" o gasto é de centavos e ele ficava mudo, então o
  // cliente nunca descobria que o NEO existe; (2) conselho sobre campanha precisa
  // de janela longa pra ser sério. O seletor é pra VER número; isto é diagnóstico.
  const [ads30,setAds30]=useState<any[]|null>(null)
  useEffect(()=>{
    let vivo=true
    fetch('/api/ads/report?window=30d').then(r=>r.json())
      .then(d=>{ if(vivo&&Array.isArray(d?.byCampaign)) setAds30(d.byCampaign) }).catch(()=>{})
    return ()=>{ vivo=false }
  },[])
  const [busca,setBusca]=useState('')
  const [salvando,setSalvando]=useState<string|null>(null)
  const [aviso,setAviso]=useState<{ok:boolean;txt:string}|null>(null)
  const [rascunho,setRascunho]=useState<Record<string,string>>({})   // orçamento sendo digitado
  const [aberta,setAberta]=useState<string|null>(null)               // campanha expandida (palavras)
  /* ⚠️ Abre em ATIVAS, não em "todas". Numa conta com 93 campanhas a maioria
     está pausada há meses, e o que a pessoa quer mexer é no que está gastando
     agora. "Todas" continua a um clique — mas não é o que ela procura ao abrir. */
  const [estado,setEstado]=useState<'ativas'|'pausadas'|'todas'>('ativas')

  async function carregar(){
    setSt({loading:true,data:null}); setAviso(null)
    try{
      const r=await fetch('/api/admin/ads-campaigns')
      setSt({loading:false,data:await r.json()})
    }catch{ setSt({loading:false,data:{ok:false,erro:'sem resposta do servidor'}}) }
  }

  // Aplica no servidor e atualiza a linha na tela sem recarregar as 93.
  async function aplicar(c:any, patch:{state?:string;budget?:number}, confirmacao:string){
    if(!confirm(confirmacao)) return
    setSalvando(c.campaignId); setAviso(null)
    try{
      const r=await fetch('/api/admin/ads-campaign',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({campaignId:c.campaignId,...patch})})
      const d=await r.json()
      if(d.ok){
        setAviso({ok:true,txt:`${c.nome}: ${patch.state?`agora ${patch.state==='ENABLED'?'ativa':'pausada'}`:`orçamento ${brl2(patch.budget||0)}`}`})
        setSt(s=>s?{...s,data:{...s.data,campanhas:(s.data.campanhas||[]).map((x:any)=>x.campaignId===c.campaignId
          ?{...x,...(patch.state?{estado:patch.state}:{}),...(patch.budget!=null?{orcamento:patch.budget}:{})}:x)}}:s)
        setRascunho(v=>{ const n={...v}; delete n[c.campaignId]; return n })
      } else setAviso({ok:false,txt:d.erro||d.error||'não foi aplicado'})
    }catch{ setAviso({ok:false,txt:'sem resposta do servidor'}) }
    setSalvando(null)
  }

  // Carrega sozinho ao abrir a aba: as recomendações precisam do estado/ID que só
  // a API de gestão dá, e obrigar um clique antes esconderia justo o que importa.
  useEffect(()=>{ carregar() },[])   // eslint-disable-line react-hooks/exhaustive-deps

  const d=st?.data
  const todas:any[]=d?.campanhas||[]
  const recs=d?.ok&&ads30?recomendacoes(ads30,todas,margem??null):[]
  /* Filtro de estado + nome. A contagem de cada aba sai de `todas`, não do que
     já está filtrado: o número em "Ativas" tem que dizer quantas a conta tem,
     não quantas sobraram da busca por nome. */
  const ativas=todas.filter(c=>c.estado==='ENABLED').length
  const vis=todas
    .filter(c=>estado==='todas'||(estado==='ativas'?c.estado==='ENABLED':c.estado!=='ENABLED'))
    .filter(c=>!busca||String(c.nome||'').toLowerCase().includes(busca.toLowerCase()))
  const btn={padding:'7px 14px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,border:`1px solid ${t.line}`,background:'transparent',color:t.t2}

  return(
    <div style={{marginTop:18,padding:'14px 16px',borderRadius:12,border:`1px dashed ${t.line}`,background:'rgba(255,255,255,0.02)'}}>
      <span style={{fontSize:10,fontWeight:700,letterSpacing:'0.1em',color:t.t3,textTransform:'uppercase' as const}}>Admin · gerenciar campanhas</span>
      <p style={{fontSize:11,color:t.t3,margin:'8px 0 0',lineHeight:1.5}}>
        Pausar/reativar e mudar orçamento diário — <b style={{color:t.gold}}>altera de verdade na Amazon</b>. Toda alteração é confirmada e registrada. Abre nas <b>ativas</b> — as pausadas estão a um clique.
      </p>
      <button onClick={carregar} disabled={st?.loading} style={{...btn,marginTop:10,cursor:st?.loading?'default':'pointer'}}>
        {st?.loading?'Carregando…':todas.length?'Recarregar':'Carregar campanhas'}
      </button>

      {aviso && <div style={{marginTop:10,padding:'8px 11px',borderRadius:8,fontSize:11.5,lineHeight:1.5,
        background:aviso.ok?'rgba(52,211,153,0.10)':'rgba(248,113,113,0.10)',color:aviso.ok?t.grn:t.red}}>{aviso.txt}</div>}

      {d && !d.ok && (
        <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${t.line}`}}>
          <div style={{fontSize:12.5,color:t.red,fontWeight:600,marginBottom:6}}>✗ Não passou{d.status?` (HTTP ${d.status})`:''}</div>
          {d.dica && <div style={{fontSize:11.5,color:t.t2,marginBottom:8,lineHeight:1.5}}>{d.dica}</div>}
          <pre style={{fontFamily:FG,fontSize:10,color:t.t3,whiteSpace:'pre-wrap' as const,wordBreak:'break-all' as const,margin:0}}>{JSON.stringify(d.erro??d,null,2).slice(0,900)}</pre>
        </div>
      )}

      {/* ⭐ O NEO RECOMENDA — o que transforma o botão em conselho.
          Recomenda, o humano aprova: nunca aplica sozinho (é dinheiro real e a
          Amazon não tem "desfazer"). */}
      {d?.ok && recs.length>0 && (
        <div style={{marginTop:14,padding:'12px 14px',borderRadius:10,border:`1px solid rgba(240,180,41,0.28)`,background:'rgba(240,180,41,0.05)'}}>
          <div style={{fontSize:11.5,fontWeight:700,color:t.gold,marginBottom:2}}>O NEO olhou suas campanhas · últimos 30 dias</div>
          <div style={{fontSize:10.5,color:t.t3,marginBottom:10}}>{recs.length} pedem decisão. Nada é aplicado sem você clicar.</div>
          {recs.slice(0,6).map((r:any)=>(
            <div key={r.c.campaignId} style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap' as const,padding:'7px 0',borderTop:`1px solid ${t.line}`}}>
              <span style={{fontSize:13,lineHeight:1,color:r.sev==='critico'?t.red:t.gold}}>{r.sev==='critico'?'▲':'●'}</span>
              <span style={{flex:'1 1 210px',minWidth:0,fontSize:11.5,color:t.t2,lineHeight:1.45}}>
                <b style={{color:t.t1}}>{r.c.nome}</b> — {r.txt}
              </span>
              {r.sev==='critico' && (
                <button disabled={salvando===r.c.campaignId}
                  onClick={()=>aplicar(r.c,{state:'PAUSED'},`PAUSAR "${r.c.nome}"?\n\n${r.txt}.\n\nIsso altera de verdade na Amazon.`)}
                  style={{padding:'5px 12px',borderRadius:7,cursor:'pointer',fontFamily:'inherit',fontSize:11,fontWeight:700,border:`1px solid rgba(248,113,113,0.4)`,background:'transparent',color:t.red}}>
                  {salvando===r.c.campaignId?'…':'pausar'}
                </button>
              )}
            </div>
          ))}
          <div style={{fontSize:10,color:t.t3,marginTop:9,lineHeight:1.5}}>
            {margem!=null
              ? <>Régua: sua <b>margem é {margem.toFixed(0)}%</b> — ACOS acima disso vende no prejuízo. Reduzir o orçamento é alternativa mais branda que pausar.</>
              : <>⚠️ <b>Cadastre o custo (CMV) em Ajustes → Gerenciamento</b> — sem ele não dá pra saber sua margem, e ACOS só faz sentido comparado a ela. Enquanto isso uso a régua genérica ({ACOS_ATENCAO_SEM_MARGEM}% atenção, {ACOS_CRITICO_SEM_MARGEM}% prejuízo), que pode errar pro seu produto.</>}
            {' '}Campanha com menos de {brl2(GASTO_MINIMO_P_OPINAR)} gastos fica de fora — ainda não deu pra saber.
          </div>
        </div>
      )}
      {d?.ok && ads30 && recs.length===0 && (
        <div style={{marginTop:12,fontSize:11.5,color:t.grn,lineHeight:1.5}}>
          ✓ O NEO olhou os últimos 30 dias: nenhuma campanha ativa vendendo no prejuízo.
        </div>
      )}

      {d?.ok && (
        <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${t.line}`}}>
          <div style={{display:'flex',gap:8,alignItems:'center',flexWrap:'wrap' as const,marginBottom:10}}>
            {/* Cada aba carrega a CONTAGEM: "quantas estão ativas" é a primeira
                pergunta de quem abre esta tela, e responder no rótulo evita ter
                que clicar pra descobrir. */}
            <div style={{display:'flex',gap:4,background:t.dark?'rgba(255,255,255,0.04)':'#F1F2F4',borderRadius:9,padding:3}}>
              {([['ativas','Ativas',ativas],['pausadas','Pausadas',todas.length-ativas],['todas','Todas',todas.length]] as const).map(([k,rot,n])=>{
                const on=estado===k
                return(
                  <button key={k} onClick={()=>setEstado(k as typeof estado)} aria-pressed={on}
                    style={{padding:'5px 11px',borderRadius:7,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:on?700:600,
                      border:'none',background:on?(t.dark?'rgba(255,255,255,0.10)':'#FFFFFF'):'transparent',
                      color:on?t.t1:t.t3,display:'flex',alignItems:'center',gap:6}}>
                    {k==='ativas' && <span style={{width:6,height:6,borderRadius:99,background:on?t.grn:t.t3,flexShrink:0}}/>}
                    {rot}
                    <span style={{fontVariantNumeric:'tabular-nums',fontWeight:700,color:on?t.gold:t.t3}}>{n}</span>
                  </button>
                )
              })}
            </div>
            <input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="filtrar por nome…"
              style={{marginLeft:'auto',padding:'6px 10px',borderRadius:8,border:`1px solid ${t.line}`,background:'transparent',color:t.t1,fontSize:11.5,fontFamily:'inherit',outline:'none',minWidth:170}}/>
          </div>
          {vis.length===0 && (
            <div style={{padding:'18px 14px',textAlign:'center' as const,fontSize:12,color:t.t3,
              border:`1px dashed ${t.line}`,borderRadius:10}}>
              {busca
                ? <>Nenhuma campanha {estado==='todas'?'':estado==='ativas'?'ativa ':'pausada '}com “{busca}” no nome.</>
                : estado==='ativas' ? 'Nenhuma campanha ativa no momento.' : 'Nenhuma campanha pausada.'}
            </div>
          )}
          {/* ⚠️ ERA UMA LINHA SÓ com tudo espremido em fonte 9,5–12: nome, estado,
              R$, input, dois botões e o id, sem separação nenhuma. Em 93
              campanhas isso vira parede de risco cinza — o João não conseguia
              nem enxergar. Agora cada campanha é um BLOCO com o nome legível em
              cima e os controles rotulados embaixo. */}
          <div style={{display:'flex',flexDirection:'column' as const,gap:8}}>
          {vis.slice(0,40).map((c:any)=>{
            const ativa=c.estado==='ENABLED'
            const val=rascunho[c.campaignId]
            const mudou=val!=null&&val!==''&&Number(val)!==Number(c.orcamento)
            const expandida=aberta===c.campaignId
            return(
              <div key={c.campaignId} style={{background:t.card,border:`1px solid ${expandida?t.line2:t.line}`,borderRadius:11,overflow:'hidden'}}>
                <div style={{padding:'11px 13px'}}>
                  {/* Linha 1: quem é a campanha e como ela está. */}
                  <div style={{display:'flex',alignItems:'center',gap:9,minWidth:0}}>
                    <span style={{flex:1,minWidth:0,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const,
                      fontSize:13.5,fontWeight:600,color:t.t1}} title={`#${c.campaignId}`}>{c.nome}</span>
                    <span style={{flexShrink:0,fontSize:9.5,fontWeight:700,letterSpacing:.8,textTransform:'uppercase' as const,
                      padding:'3px 9px',borderRadius:5,color:ativa?t.grn:t.t3,
                      background:ativa?t.pillGrn[0]:(t.dark?'rgba(255,255,255,0.06)':'#F1F2F4')}}>{ativa?'ativa':'pausada'}</span>
                  </div>
                  {/* Linha 2: os controles, cada um com rótulo. */}
                  <div style={{display:'flex',alignItems:'flex-end',gap:14,marginTop:10,flexWrap:'wrap' as const}}>
                    <div>
                      <div style={{fontSize:9,fontWeight:700,letterSpacing:.8,textTransform:'uppercase' as const,color:t.t3,marginBottom:4}}>Orçamento/dia</div>
                      <div style={{display:'flex',alignItems:'center',gap:6}}>
                        <div style={{display:'flex',alignItems:'center',gap:5,background:t.card2,border:`1px solid ${mudou?t.gold:t.line2}`,borderRadius:8,padding:'5px 9px'}}>
                          <span style={{fontSize:11,color:t.t3}}>R$</span>
                          <input value={val??String(c.orcamento??'')} onChange={e=>setRascunho(v=>({...v,[c.campaignId]:e.target.value}))}
                            inputMode="decimal" aria-label={`Orçamento diário de ${c.nome}`}
                            style={{width:58,border:'none',background:'transparent',color:t.t1,fontSize:13,fontWeight:600,
                              fontFamily:FH,fontVariantNumeric:'tabular-nums',outline:'none',padding:0}}/>
                        </div>
                        {mudou && <button disabled={salvando===c.campaignId}
                          onClick={()=>aplicar(c,{budget:Number(val)},`Mudar o orçamento diário de "${c.nome}"\n\nDe R$ ${c.orcamento} para R$ ${Number(val)}?\n\nIsso altera de verdade na Amazon.`)}
                          style={{padding:'6px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,
                            border:'none',background:t.gold,color:t.dark?'#1c1606':'#3a2a05'}}>
                          {salvando===c.campaignId?'…':'salvar'}
                        </button>}
                      </div>
                    </div>
                    <div style={{marginLeft:'auto',display:'flex',gap:8}}>
                      <button onClick={()=>setAberta(a=>a===c.campaignId?null:c.campaignId)}
                        style={{padding:'7px 12px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:600,
                          border:`1px solid ${t.line2}`,background:'transparent',color:t.t2,display:'flex',alignItems:'center',gap:5}}>
                        <i className={`ti ti-chevron-${expandida?'up':'down'}`} style={{fontSize:13}} aria-hidden="true"/>
                        lance e palavras
                      </button>
                      <button disabled={salvando===c.campaignId}
                        onClick={()=>aplicar(c,{state:ativa?'PAUSED':'ENABLED'},`${ativa?'PAUSAR':'REATIVAR'} a campanha "${c.nome}"?\n\nIsso altera de verdade na Amazon.`)}
                        style={{padding:'7px 14px',borderRadius:8,cursor:'pointer',fontFamily:'inherit',fontSize:11.5,fontWeight:700,
                          border:`1px solid ${ativa?'rgba(248,113,113,0.45)':'rgba(52,211,153,0.45)'}`,
                          background:ativa?'rgba(248,113,113,0.08)':'rgba(52,211,153,0.08)',color:ativa?t.red:t.grn}}>
                        {salvando===c.campaignId?'…':ativa?'pausar':'reativar'}
                      </button>
                    </div>
                  </div>
                </div>
                {expandida && (
                  <div style={{borderTop:`1px solid ${t.line}`,background:t.dark?'rgba(0,0,0,0.18)':'#FAFBFC'}}>
                    {/* As 4 vêm ANTES: numa automática elas são a alavanca, e o
                        lance do grupo é só o teto delas. Numa campanha manual
                        este bloco não renderiza nada. */}
                    <AlvosAutomaticos campaignId={c.campaignId} nome={c.nome}/>
                    <LanceDoGrupo campaignId={c.campaignId} nome={c.nome}/>
                    <Keywords campaignId={c.campaignId} nome={c.nome} margem={margem}/>
                  </div>
                )}
              </div>
            )
          })}
          </div>
          {vis.length>40 && <div style={{fontSize:10.5,color:t.t3,marginTop:8}}>Mostrando 40 de {vis.length} {estado==='todas'?'campanhas':estado==='ativas'?'ativas':'pausadas'} — filtre por nome pra achar as outras.</div>}
        </div>
      )}
    </div>
  )
}
/* ── A ÍRIS DO NEO ────────────────────────────────────────────────────────────
   O rosto do agente é o olho da própria marca (o `oracle-eye`), não um mascote
   de IA. E ele não decora: MEDE.
     · a íris veste a cor da severidade;
     · a pupila CONTRAI no crítico (14) e relaxa no tudo-certo (20);
     · o anel externo é um medidor — a fração `carga` dos 40 traços acende.
   Quem olha sabe a gravidade antes de ler uma palavra.

   Desenhado por laço, não por `path` escrito à mão: os traços saem de seno e
   cosseno, então mudar o número deles é mudar uma constante. */
function IrisNeo({tam=56,sev='ok',carga=0}:{tam?:number;sev?:'critico'|'atencao'|'ok';carga?:number}){
  const t=useT()
  const cor = sev==='critico'?t.red : sev==='atencao'?t.gold : t.grn
  const cx=60, cy=60
  const N=40, acesos=Math.round(N*Math.max(0,Math.min(1,carga)))
  const rp = sev==='critico'?14 : sev==='atencao'?17 : 20
  // A pupila é escura NOS DOIS TEMAS — olho não inverte junto com o painel.
  const pupila = t.dark?'#07070E':'#141422'
  const opIris = t.dark?0.22:0.5
  return(
    <svg width={tam} height={tam} viewBox="0 0 120 120" aria-hidden="true" style={{display:'block',flexShrink:0}}>
      <g className="ora-iris-ring">
        {Array.from({length:N},(_,i)=>{
          const a=(i/N)*Math.PI*2-Math.PI/2, on=i<acesos, r1=44, r2=on?51:48
          return <line key={i} x1={cx+Math.cos(a)*r1} y1={cy+Math.sin(a)*r1}
            x2={cx+Math.cos(a)*r2} y2={cy+Math.sin(a)*r2}
            stroke={on?cor:t.line2} strokeWidth={on?2.2:1.2} strokeLinecap="round" opacity={on?.95:.5}/>
        })}
      </g>
      <circle cx={cx} cy={cy} r={38} fill={t.gold} opacity={opIris*0.5}/>
      <circle cx={cx} cy={cy} r={38} fill="none" stroke={t.gold} strokeWidth={1.4} opacity={.55}/>
      <g className="ora-iris-fib">
        {Array.from({length:56},(_,i)=>{
          const a=(i/56)*Math.PI*2, r1=20+(i%3)*2.2, r2=36-(i%4)
          return <line key={i} x1={cx+Math.cos(a)*r1} y1={cy+Math.sin(a)*r1}
            x2={cx+Math.cos(a)*r2} y2={cy+Math.sin(a)*r2}
            stroke={t.gold} strokeWidth={.9} opacity={i%5===0?opIris*2:opIris}/>
        })}
      </g>
      <circle cx={cx} cy={cy} r={26} fill="none" stroke={cor} strokeWidth={1.1} opacity={.45}/>
      <circle cx={cx} cy={cy} r={rp} fill={pupila}/>
      <circle cx={cx} cy={cy} r={rp} fill="none" stroke={cor} strokeWidth={1.6} opacity={.9}/>
      <circle cx={cx+rp*.42} cy={cy-rp*.46} r={rp*.2} fill={t.goldText} opacity={.85}/>
    </svg>
  )
}

/* ── O NEO NA ABA DE ADS ──────────────────────────────────────────────────────
   As regras do backend acham o que fazer e JÁ ESCREVEM a ação; o modelo só
   narra. Por isso a lista de ações aparece aqui mesmo quando a narração falha:
   o conselho não depende do modelo ter respondido.

   ⭐ CADA SINAL É UMA LEITURA, não uma frase: o NÚMERO QUE DÓI → onde → a
   evidência crua → o que fazer. Antes tudo isso vinha embrulhado num parágrafo,
   e os números — que são o assunto — sumiam no meio do texto.

   ⚠️ Recomendação sobre lance mexe no dinheiro do cliente. Nada aqui executa
   nada na Amazon — é leitura. Quem clica em pausar é o seller, no Seller Central. */
function NeoAds({hide}:{hide:boolean}){
  const t=useT()
  const [d,setD]=useState<any>(null)
  const [carregando,setCarregando]=useState(true)
  // 🚨 NASCE FECHADO. Aberto, o cartão empurrava os cards e as duas tabelas pra
  // baixo da dobra — a aba de Ads já tem muita coisa, e o diagnóstico virava
  // parede de texto antes de a pessoa ver o próprio gasto.
  const [aberto,setAberto]=useState(false)
  /* 🚨 O GIRO FICA AQUI EM CIMA, antes dos `return` de carregando/sem-dado.
     Hook depois de early return muda a ORDEM dos hooks entre renders — foi
     exatamente o que o `rules-of-hooks` pegou: o cartão renderiza `null` numa
     passada e o card inteiro na seguinte, e o React perde o pareamento. Um bug
     que não aparece em tsc nem em teste, só na tela do cliente. */
  // O que já foi aplicado nesta sessão, por campanha+ação.
  const [feitos,setFeitos]=useState<Record<string,string>>({})
  const [giro,setGiro]=useState(0)
  const quantasChamadas=Math.min(((d?.sinais||[]) as any[]).length,3)
  useEffect(()=>{
    if(aberto || quantasChamadas<2) return
    // 7s: tempo de ler a frase inteira sem a próxima roubar a leitura no meio.
    const id=setInterval(()=>setGiro(g=>g+1),7000)
    return ()=>clearInterval(id)
  },[aberto,quantasChamadas])
  useEffect(()=>{
    let vivo=true
    fetch('/api/agent/insight-ads',{cache:'no-store'})
      .then(r=>r.json())
      .then(x=>{ if(vivo && x?.texto) setD(x) })
      .catch(()=>{})
      .finally(()=>{ if(vivo) setCarregando(false) })
    return ()=>{ vivo=false }
  },[])
  if(carregando) return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:16,padding:'16px 18px',marginBottom:14,fontSize:12.5,color:t.t3,display:'flex',alignItems:'center',gap:11}}>
      <IrisNeo tam={30} sev="ok" carga={0}/>O NEO está olhando suas campanhas…
    </div>
  )
  if(!d) return null
  const sinais:any[] = d.sinais||[]
  const criticos = sinais.filter(s=>s.sev==='critico').length
  const atencoes = sinais.filter(s=>s.sev==='atencao').length
  const cor = d.severidade==='critico'?t.red : d.severidade==='atencao'?t.gold : t.grn
  // O anel MEDE: fração de sinais graves sobre o total. Sem sinal, anel apagado.
  const carga = sinais.length ? (criticos+atencoes*0.5)/sinais.length : 0
  /* ⚠️ Taxa abaixo de 1% ganha uma casa a mais. `pc()` usa uma só, e 0,23% e
     0,31% viravam ambas "0,2%"/"0,3%" — arredondando justo onde a diferença
     importa, e discordando do título, que escreve 0,23%. Número grande e frase
     têm que dizer o mesmo. */
  const fmt=(v:number,f:string)=> f==='brl'?brl2(v)
    : f==='pct'?(Math.abs(v)<1?v.toFixed(2).replace('.',',')+'%':pc(v))
    : f==='dias'?`${v}d` : String(v)
  const veredito = criticos>0
    ? `${criticos} ${criticos===1?'crítico':'críticos'}${atencoes?` · ${atencoes} de atenção`:''}`
    : atencoes>0 ? `${atencoes} ${atencoes===1?'ponto de atenção':'pontos de atenção'}` : 'tudo dentro da régua'

  /* ⭐ A CHAMADA FECHADA. Ela precisa fazer a pessoa querer abrir, então fala do
     que ELA tem, não "veja as recomendações": o dinheiro queimando, o nome da
     campanha, o produto sem estoque. Sai do sinal mais grave — o mesmo que o
     olho já está sinalizando na cor.

     ⚠️ Rotativa entre os sinais, não entre frases decorativas: cada volta mostra
     um problema REAL diferente. Frase de efeito girando sem conteúdo vira ruído
     de banner e a pessoa aprende a ignorar. */
  const chamadas = sinais.slice(0,3).map((s:any)=>{
    const v = typeof s.valor==='number'?fmt(s.valor,s.formato):''
    switch(s.tipo){
      case 'anuncia-sem-estoque': return `${s.alvo} está sem estoque e já consumiu ${v} em anúncio`
      case 'queima':              return `${v} gastos em "${s.alvo}" sem uma venda sequer`
      case 'acos-campanha':       return `"${s.alvo}" está com ${v} de ACoS — acima do que o produto aguenta`
      case 'conversao-baixa':     return `"${s.alvo}" traz clique e não fecha venda: ${v} de conversão`
      case 'encalhado-sem-ads':   return `${s.alvo} tem ${v} de estoque parado sem anúncio nenhum`
      case 'campea':              return `"${s.alvo}" está com ${v} de ACoS — é onde escalar`
      default:                    return s.titulo
    }
  })
  const chamada = chamadas.length ? chamadas[giro%chamadas.length] : d.texto
  return(
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:16,marginBottom:14,overflow:'hidden'}}>
      {/* A CABEÇA É O BOTÃO. Fechado, ela mostra a chamada rotativa; aberto, o
          diagnóstico inteiro. Um clique em qualquer lugar da faixa alterna —
          alvo grande em vez de uma setinha de 13px. */}
      <button onClick={()=>setAberto(v=>!v)} aria-expanded={aberto}
        style={{width:'100%',display:'flex',gap:14,padding:'14px 16px',alignItems:'center',textAlign:'left' as const,
          background:t.dark?'rgba(240,194,98,0.045)':'rgba(231,184,92,0.06)',border:'none',cursor:'pointer',fontFamily:'inherit'}}>
        <IrisNeo tam={aberto?54:42} sev={d.severidade} carga={carga}/>
        <div style={{minWidth:0,flex:1}}>
          <div style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap' as const}}>
            <span style={{fontFamily:FH,fontSize:12.5,fontWeight:600,letterSpacing:.6,color:t.t1}}>NEO</span>
            <span style={{fontSize:9.5,fontWeight:700,letterSpacing:.9,textTransform:'uppercase' as const,
              padding:'3px 8px',borderRadius:5,color:cor,
              background:d.severidade==='critico'?t.pillRed[0]:d.severidade==='atencao'?t.pillGold[0]:t.pillGrn[0]}}>{veredito}</span>
          </div>
          {aberto ? (
            <div style={{fontSize:13,color:t.t1,lineHeight:1.68,marginTop:7,whiteSpace:'pre-wrap' as const,filter:hide?'blur(5px)':'none'}}>{d.texto}</div>
          ) : (
            <div key={giro} className="ora-neo-chamada" style={{fontSize:12.5,color:t.t2,lineHeight:1.5,marginTop:4,
              overflow:'hidden',textOverflow:'ellipsis',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical' as const,
              filter:hide?'blur(5px)':'none'}}>{chamada}</div>
          )}
        </div>
        <span style={{flexShrink:0,fontSize:11,fontWeight:700,color:t.gold,display:'flex',alignItems:'center',gap:5}}>
          {aberto?'fechar':'ver o que fazer'}
          <i className={`ti ti-chevron-${aberto?'up':'down'}`} style={{fontSize:13}} aria-hidden="true"/>
        </span>
      </button>

      {sinais.length>0 && aberto && (<>
        {sinais.map((s,i)=>{
          const c = s.sev==='critico'?t.red : s.sev==='atencao'?t.gold : t.grn
          return(
            <div key={i} style={{display:'grid',gridTemplateColumns:'auto minmax(0,1fr)',gap:'0 15px',
              padding:'14px 18px',borderTop:`1px solid ${t.line}`,alignItems:'start'}}>
              {/* O número que dói, em tabular pra alinhar de linha em linha. */}
              <div style={{textAlign:'right' as const,minWidth:88}}>
                <div style={{fontFamily:FH,fontSize:20,fontWeight:600,letterSpacing:'-0.02em',color:c,
                  fontVariantNumeric:'tabular-nums',lineHeight:1.15,filter:hide&&s.formato==='brl'?'blur(5px)':'none'}}>
                  {typeof s.valor==='number'?fmt(s.valor,s.formato):'—'}
                </div>
                <div style={{fontSize:9,fontWeight:700,letterSpacing:.9,textTransform:'uppercase' as const,color:t.t3,marginTop:3}}>{s.rotulo}</div>
              </div>
              <div style={{minWidth:0}}>
                <div style={{fontSize:13,fontWeight:600,color:t.t1,lineHeight:1.4}}>{s.alvo||s.titulo}</div>
                {Array.isArray(s.chips)&&s.chips.length>0 && (
                  <div style={{display:'flex',flexWrap:'wrap' as const,gap:6,marginTop:7}}>
                    {s.chips.map((ch:string,j:number)=>(
                      <span key={j} style={{fontFamily:'ui-monospace,SFMono-Regular,Menlo,monospace',fontSize:10.5,
                        color:t.t2,background:t.card2,border:`1px solid ${t.line}`,borderRadius:5,padding:'2.5px 7px',
                        fontVariantNumeric:'tabular-nums',filter:hide?'blur(4px)':'none'}}>{ch}</span>
                    ))}
                  </div>
                )}
                <div style={{display:'flex',gap:8,marginTop:9,alignItems:'flex-start',fontSize:12,color:t.t2,lineHeight:1.55}}>
                  <i className="ti ti-arrow-narrow-right" style={{fontSize:14,color:t.gold,flexShrink:0,marginTop:1}} aria-hidden="true"/>
                  <span>{s.acao}</span>
                </div>
                {s.acao_botao && <AplicarNeo acao={s.acao_botao} feito={feitos[s.acao_botao.campaignId+s.acao_botao.tipo]}
                  onFeito={txt=>setFeitos(f=>({...f,[s.acao_botao.campaignId+s.acao_botao.tipo]:txt}))}/>}
              </div>
            </div>
          )
        })}
      </>)}
      {aberto && (
        <div style={{padding:'10px 18px',fontSize:10,color:t.t3,borderTop:`1px solid ${t.line}`,background:t.card2}}>
          Campanhas dos últimos 14 dias cruzadas com o seu estoque · o NEO não mexe em nada, quem aplica é você
        </div>
      )}
    </div>
  )
}
/* As fotinhas dos produtos que a campanha anuncia.
   ⚠️ Mostra ATÉ TRÊS e conta o resto. Uma campanha automática pode anunciar o
   catálogo inteiro: exibir só a primeira foto daria a impressão de campanha de
   um produto só, e é justamente o tipo de coisa que faz o cliente cortar lance
   olhando para o produto errado. */
function ProdutosDaCampanha({produtos}:{produtos:{sku:string;name:string;image:string}[]}){
  const t=useT()
  if(!produtos.length) return <span style={{fontSize:11,color:t.t3}}>—</span>
  const mostra=produtos.slice(0,3), resto=produtos.length-mostra.length
  return(
    <div style={{display:'flex',alignItems:'center',gap:6,minWidth:0}} title={produtos.map(p=>p.name).join(' · ')}>
      {mostra.map((p,i)=><Thumb key={i} p={{id:p.sku,name:p.name,image:p.image}}/>)}
      {resto>0 && <span style={{fontSize:11,color:t.t3,fontWeight:600}}>+{resto}</span>}
      {produtos.length===1 && <span style={{fontSize:11.5,color:t.t2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const}}>{produtos[0].name}</span>}
    </div>
  )
}
/* ═══ PILOTO NEO — o "m19 do Oráculo" (08/09/2026) ════════════════════════════
   A virada que o João pediu: a aba de Ads deixa de ESPELHAR o que a Amazon já
   mostra e passa a AGIR. O NEO lê a conta, entrega as decisões prontas (parar
   vazamento, capturar termo que vende, acertar lance) e a pessoa — mesmo leiga —
   só dá o OK. As tabelas técnicas descem pra um "ver detalhes" recolhido. */
function PilotoNeo({hide,isAdmin,margem,fotos}:{hide:boolean;isAdmin?:boolean;margem?:number|null;fotos?:Record<string,{image?:string;name?:string}>}){
  /* ⭐ PILOTO NEO v3 (23/09/2026) — feedback do João: "tá escrito um tanto de coisa,
     eu não sei se ele está fazendo ou não; quero um botão de ligar/desligar, ele
     pausar o que não tem estoque e me avisar o que economizou". A tela virou:
       1) UM painel "NEO no comando": ligar/desligar (todos os clientes), objetivo,
          e O QUE O NEO FEZ (rodadas, ações, R$ estancados, pausas por estoque) —
          lido do livro de rodadas (/api/ads/neo-relatorio), não de estimativa.
       2) Cards com 3 estados: 🟢 NEO cuidando · ⏸ pausado sem estoque · 👤 você cuida.
          Produto sem estoque gerenciado NÃO é "crítico": está pausado (ou pausa no
          próximo ciclo) e religa sozinho quando o estoque volta.
     A prévia ("se rodasse agora") virou uma linha discreta. */
  const t=useT()
  const [d,setD]=useState<any>(null)
  const [rel,setRel]=useState<any>(null)      // o que o NEO fez (livro de rodadas)
  const [carregando,setCarregando]=useState(true)
  const [feitos,setFeitos]=useState<Record<string,'ok'|'erro'|'indo'>>({})
  const [objetivo,setObjetivo]=useState<string>('equilibrar')
  const [gerencia,setGerencia]=useState<Record<string,boolean>>({})
  const [bot,setBot]=useState<any>(null)
  // 21/10: Modo Black Friday (opt-in) — calendário e estado vêm do backend (GET /api/ads/autopilot → evento)
  const [evento,setEvento]=useState<any>(null)
  // 17/11 (v5): freio da conta — ACoS maduro de 14 dias acima de 1,5× o alvo → o NEO só corta.
  const [contencao,setContencao]=useState<any>(null)
  const [criando,setCriando]=useState<Record<string,'indo'|'ok'|'erro'>>({})
  const [filtro,setFiltro]=useState<'acao'|'saudavel'|'estoque'|'todos'>('acao')
  const [abertos,setAbertos]=useState<Record<string,boolean>>({})
  const [simReal,setSimReal]=useState<any>(null)
  const [verFeitos,setVerFeitos]=useState(false)
  const [pausando,setPausando]=useState<Record<string,'indo'|'ok'|'erro'>>({})
  const chave=(r:any)=>`${r.tipo}:${r.campaignId}:${r.keywordId||r.termo}`
  async function criarCampanha(p:any){
    if(criando[p.sku]==='indo'||criando[p.sku]==='ok') return
    setCriando(c=>({...c,[p.sku]:'indo'}))
    try{
      const r=await fetch('/api/ads/criar-campanha',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sku:p.sku,asin:p.asin,nome:p.nome})})
      const j=await r.json(); setCriando(c=>({...c,[p.sku]:j?.ok?'ok':'erro'}))
    }catch{ setCriando(c=>({...c,[p.sku]:'erro'})) }
  }
  // Liga/desliga o NEO (todos os clientes — kill-switch no proxy).
  function alternarBot(){
    const novo=!(bot?.automatico)
    setBot((b:any)=>({...b,automatico:novo}))
    fetch('/api/ads/autopilot',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({automatico:novo})})
      .then(r=>r.json()).then(x=>{ if(x&&typeof x.automatico==='boolean') setBot((b:any)=>({...b,automatico:x.automatico})); else setBot((b:any)=>({...b,automatico:!novo})) })
      .catch(()=>setBot((b:any)=>({...b,automatico:!novo})))
  }
  function alternarEvento(){
    if(!evento) return
    const novo=!evento.ligado
    setEvento((e:any)=>({...e,ligado:novo}))
    fetch('/api/ads/autopilot',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({eventoBf:novo})})
      .then(r=>r.json()).then(x=>{ if(typeof x?.eventoBf==='boolean') setEvento((e:any)=>({...e,ligado:x.eventoBf})); else setEvento((e:any)=>({...e,ligado:!novo})) })
      .catch(()=>setEvento((e:any)=>({...e,ligado:!novo})))
  }
  // 23/12: só vale o que o servidor confirmou. Falhou (rede, 401, 5xx) → o botão volta e a tela avisa.
  const [erroGer,setErroGer]=useState<Record<string,boolean>>({})
  const [erroObj,setErroObj]=useState(false)
  const gravandoGer=useRef<Set<string>>(new Set())
  async function alternarProduto(sku:string,valorAtual:boolean){
    if(gravandoGer.current.has(sku)) return
    gravandoGer.current.add(sku)
    const novo=!valorAtual
    setErroGer(e=>({...e,[sku]:false})); setGerencia(g=>({...g,[sku]:novo}))
    try{
      const r=await fetch('/api/ads/produto-config',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sku,gerenciar:novo})})
      const j=await r.json()
      if(!r.ok||j?.ok!==true) throw new Error('produto-config')
    }catch{ setGerencia(g=>({...g,[sku]:valorAtual})); setErroGer(e=>({...e,[sku]:true})) }
    gravandoGer.current.delete(sku)
  }
  const avisoGer=(sku:string)=>erroGer[sku]?<span role="alert" style={{fontSize:11,fontWeight:600,color:t.red}}>Não consegui salvar. Tente de novo.</span>:null
  // Pausar/religar os anúncios de um produto na mão (modo "eu cuido" / sem estoque).
  async function pausarProduto(sku:string,state:'PAUSED'|'ENABLED'){
    if(pausando[sku]==='indo') return
    setPausando(p=>({...p,[sku]:'indo'}))
    try{ const r=await fetch('/api/ads/pausar-produto',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sku,state})}); const j=await r.json(); setPausando(p=>({...p,[sku]:j?.ok?'ok':'erro'})) }
    catch{ setPausando(p=>({...p,[sku]:'erro'})) }
  }
  const [vez,setVez]=useState(0)              // "Tentar de novo" refaz a carga inteira
  const [relErro,setRelErro]=useState(false)
  function lerRelatorio(vivo:()=>boolean=()=>true){
    setRelErro(false)
    fetch('/api/ads/neo-relatorio?dias=7',{cache:'no-store'}).then(async r=>{ const x=await r.json(); if(!r.ok||typeof x?.acoes!=='number') throw new Error('relatorio'); if(vivo()) setRel(x) })
      .catch(()=>{ if(vivo()) setRelErro(true) })
  }
  useEffect(()=>{
    let vivo=true
    const url='/api/ads/copiloto'+(margem!=null&&isFinite(margem)?`?margem=${margem}`:'')
    // 17/11 (caso gtacessorios): resposta com erro/timeout deixava a tela em "Preparando sua análise…" PRA SEMPRE (sem msg,
    // sem nova tentativa). Agora tenta de novo 3× e, se não der, diz o que houve.
    const FALHOU={pronto:false,falhou:true,msg:'Não consegui carregar a análise agora (a Amazon está lenta). Tente de novo em alguns minutos.'}
    const carregarCop=(tent:number)=>fetch(url,{cache:'no-store'}).then(r=>r.json()).then(x=>{
      if(!vivo) return
      if(x&&x.error&&!x.pronto){
        if(tent<3){ setD({pronto:false,msg:'A Amazon está demorando pra responder — tentando de novo…'}); setTimeout(()=>{ if(vivo) carregarCop(tent+1) },8000); return }
        setD({...x,...FALHOU}); return
      }
      setD(x)
    }).catch(()=>{ if(!vivo) return
      if(tent<3){ setD({pronto:false,msg:'Sem resposta agora — tentando de novo…'}); setTimeout(()=>{ if(vivo) carregarCop(tent+1) },8000) } else setD(FALHOU) }).finally(()=>{ if(vivo)setCarregando(false) })
    carregarCop(1)
    fetch('/api/ads/autopilot',{cache:'no-store'}).then(r=>r.json()).then(x=>{ if(vivo&&x?.objetivo){ setObjetivo(x.objetivo); setBot({automatico:!!x.automatico,lastRunAt:x.lastRunAt||null,lastResult:x.lastResult||null}); if(x.evento) setEvento(x.evento); setContencao(x.contencao||null) } }).catch(()=>{})
    lerRelatorio(()=>vivo)
    // Prévia REAL do motor (dry, não gasta) — vira uma linha discreta.
    fetch('/api/ads/autopilot/run',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({dry:true,margem})}).then(r=>r.json()).then(x=>{ if(vivo&&x&&typeof x.mudancas==='number') setSimReal(x) }).catch(()=>{})
    return ()=>{vivo=false}
  },[margem,vez])
  async function escolherObjetivo(o:string){
    const antes=objetivo
    setErroObj(false); setObjetivo(o)
    try{
      const r=await fetch('/api/ads/autopilot',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({objetivo:o})})
      const j=await r.json()
      if(!r.ok||j?.error||(j?.objetivo&&j.objetivo!==o)) throw new Error('objetivo')
    }catch{ setObjetivo(antes); setErroObj(true) }
  }
  const OBJS=[
    {id:'economizar',emoji:'🛡️',rot:'Economizar',sub:'ACoS baixo, protege a margem'},
    {id:'equilibrar',emoji:'⚖️',rot:'Equilibrar',sub:'crescer com o pé no chão'},
    {id:'escalar',emoji:'🚀',rot:'Escalar',sub:'vender mais, gastar mais'},
  ]
  async function aplicar(r:any){
    const k=chave(r); if(feitos[k]==='indo'||feitos[k]==='ok') return
    setFeitos(f=>({...f,[k]:'indo'}))
    try{
      const res=await fetch('/api/ads/aplicar',{method:'POST',headers:{'content-type':'application/json'},
        body:JSON.stringify({tipo:r.tipo,campaignId:r.campaignId,adGroupId:r.adGroupId,keywordId:r.keywordId,termo:r.termo,lance:r.lanceSugerido,sku:r.sku})})
      const j=await res.json(); setFeitos(f=>({...f,[k]:j?.ok?'ok':'erro'}))
    }catch{ setFeitos(f=>({...f,[k]:'erro'})) }
  }
  const card:React.CSSProperties={background:t.card,border:`1px solid ${t.line}`,borderRadius:16,padding:'18px 20px',marginBottom:16}
  if(carregando) return <div style={{...card,display:'flex',alignItems:'center',gap:11,color:t.t3,fontSize:12.5}}><IrisNeo tam={30} sev="ok" carga={0}/>O NEO está lendo suas campanhas…</div>
  if(!d) return null
  if(d.connected===false) return null
  if(!d.pronto) return <div style={{...card,display:'flex',alignItems:'center',gap:11,color:t.t2,fontSize:12.5}}><IrisNeo tam={30} sev="ok" carga={0.3}/><span style={{flex:1}}>{d.msg||'Preparando sua análise de anúncios…'}</span>{d.falhou&&<button onClick={()=>{ setCarregando(true); setD(null); setVez(v=>v+1) }} style={{flexShrink:0,background:t.gold,color:t.dark?'#1c1606':'#3a2a05',border:'none',borderRadius:9,padding:'8px 14px',fontSize:12,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Tentar de novo</button>}</div>

  const neg:any[]=d.negativar||[], prom:any[]=d.promover||[], lan:any[]=d.lances||[]
  const totalAcoes=neg.length+prom.length+lan.length
  const ligado=!!bot?.automatico
  const tint=(hex:string,a:number)=>{const h=hex.replace('#','');const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a/100})`}
  const previaTotal=simReal?((simReal.baixar||0)+(simReal.subir||0)+(simReal.pausar||0)+(simReal.negativou||0)+(simReal.promoveu||0)+(simReal.criou||0)+(simReal.campanhasPausadas||0)+(simReal.produtosPausados||0)+(simReal.produtosReativados||0)+(simReal.alvosAjustados||0)+(simReal.alvosPausados||0)+(simReal.orcamentosAjustados||0)+(simReal.topoAjustados||0)):0
  const fmtDH=(iso?:string|null)=>iso?new Date(iso).toLocaleString('pt-BR',{day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'}):'—'
  const emHoras=(iso?:string|null)=>{ if(!iso) return null; const h=(Date.parse(iso)-Date.now())/3600000; return h<=0?'em instantes':h<1?`em ${Math.max(1,Math.round(h*60))} min`:`em ${Math.round(h)} h` }
  const pausadosPeloNeo=new Set<string>((rel?.pausasAtivas||[]).map((p:any)=>p.sku).filter(Boolean))
  const feitosPorSku:Record<string,any[]>={}; for(const a of (rel?.ultimasAcoes||[])) if(a?.sku) (feitosPorSku[a.sku]||(feitosPorSku[a.sku]=[])).push(a)
  const TIPO_ROT:Record<string,string>={'pausar-produto':'pausou anúncio sem estoque','reativar-produto':'religou anúncio (estoque voltou)','pausar-campanha':'pausou campanha sem estoque','reativar-campanha':'religou campanha','pausar-palavra':'pausou palavra sem venda','pausar-alvo':'pausou segmentação sem venda','lance':'ajustou lance','orcamento':'ajustou orçamento diário','topo-busca':'ajustou o topo de busca','posicao':'ajustou o % por posição','reativar-palavra':'religou palavra com lance menor','reativar-alvo':'religou segmentação com lance menor','alerta':'avisou: precisa de você','evento':'Black Friday: ajustou campanha','negativar':'cortou termo que só gastava','promover':'promoveu termo que vende','criar-campanha':'criou campanha'}
  const TIPO_ICON:Record<string,string>={'pausar-produto':'ti-player-pause','reativar-produto':'ti-player-play','pausar-campanha':'ti-player-pause','reativar-campanha':'ti-player-play','pausar-palavra':'ti-player-pause','pausar-alvo':'ti-player-pause','lance':'ti-adjustments','orcamento':'ti-wallet','topo-busca':'ti-arrow-bar-to-up','posicao':'ti-arrow-bar-to-up','reativar-palavra':'ti-player-play','reativar-alvo':'ti-player-play','alerta':'ti-alert-triangle','evento':'ti-shopping-bag','negativar':'ti-ban','promover':'ti-star','criar-campanha':'ti-rocket'}

  const Acao=({r,cor,rotulo,acaoTxt}:{r:any;cor:string;rotulo:string;acaoTxt:string})=>{
    const st=feitos[chave(r)]
    return(
      <div style={{display:'flex',alignItems:'flex-start',gap:12,padding:'11px 0',borderTop:`1px solid ${t.line}`}}>
        <div style={{flex:1,minWidth:0}}>
          <div style={{fontSize:13,fontWeight:600,color:t.t1}}>
            <span style={{color:cor}}>{rotulo}</span> {r.termo||''}
            {r.lanceSugerido?<span style={{color:t.t2,fontWeight:400}}> · lance R$ {brl2(r.lanceSugerido).replace('R$','').trim()}</span>:null}
          </div>
          <div style={{fontSize:11,color:t.t3,marginTop:2,lineHeight:1.35}}>{r.motivo}</div>
        </div>
        {st==='ok'?<span style={{fontSize:11,color:t.grn,fontWeight:700,whiteSpace:'nowrap',paddingTop:2}}>✓ feito</span>
         :st==='erro'?<button onClick={()=>aplicar(r)} style={{fontSize:11,color:t.red,background:'none',border:`1px solid ${t.red}`,borderRadius:8,padding:'5px 10px',cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap'}}>tentar de novo</button>
         :isAdmin?<button onClick={()=>aplicar(r)} disabled={st==='indo'} style={{fontSize:11,fontWeight:700,color:t.dark?'#1c1606':'#3a2a05',background:cor,border:'none',borderRadius:8,padding:'6px 12px',cursor:st==='indo'?'default':'pointer',fontFamily:'inherit',whiteSpace:'nowrap',opacity:st==='indo'?0.6:1}}>{st==='indo'?'aplicando…':acaoTxt}</button>
         :<span style={{fontSize:10,color:t.t3,whiteSpace:'nowrap',paddingTop:2}}>em breve</span>}
      </div>
    )
  }
  async function aplicarTudo(lista:any[]){ for(const r of lista){ if(feitos[chave(r)]!=='ok') await aplicar(r) } }
  const REC:Record<string,{cor:string;rot:string;btn:string}>={
    negativar:{cor:t.red,rot:'Cortar palavra que só gasta',btn:'Cortar'},
    promover:{cor:t.grn,rot:'Transformar em palavra certeira',btn:'Criar'},
    'ajustar-lance':{cor:t.gold,rot:'Acertar o lance',btn:'Ajustar'},
    'pausar-keyword':{cor:t.gold,rot:'Pausar palavra sem venda',btn:'Pausar'},
    'desligar-sem-estoque':{cor:t.red,rot:'Desligar (sem estoque)',btn:'Desligar'},
  }
  const produtos:any[] = d.temMapaProduto ? (d.produtos||[]) : []
  const gerenDe=(g:any)=> g.sku in gerencia ? gerencia[g.sku] : (g.gerenciar!==false)
  // "Precisam de ação" = só o que depende do SELLER (vitrine/página) ou produto em "eu cuido" com ações.
  const precisaAcao=(g:any)=> !g.semEstoque && (
       (!gerenDe(g) && (g.acoes?.length>0 || ['alerta','sangrando','prejuizo'].includes(g.diagnostico?.severidade)))
    || ['vitrine','pagina'].includes(g.diagnostico?.causa))
  const nAcao=produtos.filter(precisaAcao).length
  const nSaudavel=produtos.filter((g:any)=>!g.semEstoque && g.diagnostico?.causa==='saudavel').length
  const nSemEstoque=produtos.filter((g:any)=>g.semEstoque).length
  const listaProdutos = filtro==='acao' ? produtos.filter(precisaAcao)
    : filtro==='saudavel' ? produtos.filter((g:any)=>!g.semEstoque && g.diagnostico?.causa==='saudavel')
    : filtro==='estoque' ? produtos.filter((g:any)=>g.semEstoque)
    : produtos
  const CAUSA:Record<string,{icon:string}>={
    'sem-estoque':{icon:'ti-box-off'}, 'nao-gasta':{icon:'ti-eye-off'},
    'vitrine':{icon:'ti-photo'}, 'pagina':{icon:'ti-file-description'},
    'lance-alto':{icon:'ti-trending-down'}, 'saudavel':{icon:'ti-circle-check'},
    'sem-dado':{icon:'ti-hourglass'},
  }
  const corSev=(sev?:string|null)=> sev==='saudavel'?t.grn : sev==='alerta'?t.gold : sev==='sangrando'?t.red : sev==='prejuizo'?(t.dark?'#ff5470':'#c81e3a') : t.t3
  const corAcos=(a:number|null)=> a==null?t.t3 : a<10?t.grn : a<20?t.gold : a<30?t.red : (t.dark?'#ff5470':'#c81e3a')
  const Metrica=({rot,val,cor}:{rot:string;val:string;cor?:string})=>(
    <div style={{textAlign:'center' as const,minWidth:52}}>
      <div style={{fontSize:14,fontWeight:800,color:cor||t.t1,fontFamily:FG,lineHeight:1.1}}>{val}</div>
      <div style={{fontSize:9.5,color:t.t3,marginTop:2,textTransform:'uppercase' as const,letterSpacing:'0.04em'}}>{rot}</div>
    </div>
  )
  const num=(v:any,suf='')=>v==null?'—':(typeof v==='number'?(Math.round(v*100)/100):v)+suf
  const kpi=(rot:string,val:string,cor:string,sub?:string)=>(
    <div style={{flex:'1 1 130px',minWidth:120,padding:'10px 12px',borderRadius:12,background:t.dark?'rgba(255,255,255,0.03)':'#FCFCFD',border:`1px solid ${t.line}`}}>
      <div style={{fontSize:9.5,color:t.t3,textTransform:'uppercase' as const,letterSpacing:'0.06em',fontWeight:700}}>{rot}</div>
      <div style={{fontSize:20,fontWeight:800,color:cor,fontFamily:FG,lineHeight:1.15,marginTop:3}}>{val}</div>
      {sub&&<div style={{fontSize:10.5,color:t.t3,marginTop:2,lineHeight:1.3}}>{sub}</div>}
    </div>
  )
  const nPausasEstoque=(rel?.pausasAtivas||[]).length
  const acoesOk=(rel?.ultimasAcoes||[]).filter((a:any)=>a.sucesso)

  return(
    <div style={{...card,padding:'20px 22px'}}>
      {/* 13/10: relatório da Amazon chegou VAZIO (conta sem anúncio rodando no período) — antes a tela ficava em
          "Baixando seus dados…" pra sempre. */}
      {d.semAtividade&&<div style={{padding:'12px 14px',borderRadius:12,marginBottom:14,background:tint(t.gold,8),border:`1px solid ${tint(t.gold,30)}`,color:t.t2,fontSize:12.5,lineHeight:1.55}}>
        <b style={{color:t.t1}}>Seus dados da Amazon já chegaram — mas não há anúncio com movimento nos últimos 30 dias.</b> {d.msg||''}
      </div>}
      {/* ═══ NEO NO COMANDO — um painel, um botão ═══ */}
      <div style={{padding:'16px 18px',borderRadius:16,marginBottom:16,background:ligado?tint(t.grn,6):(t.dark?'rgba(255,255,255,0.02)':'#FCFCFD'),border:`1.5px solid ${ligado?tint(t.grn,35):t.line}`}}>
        <div style={{display:'flex',alignItems:'center',gap:14,flexWrap:'wrap' as const}}>
          <IrisNeo tam={44} sev={ligado?'ok':'atencao'} carga={ligado?0.6:0.1}/>
          <div style={{flex:1,minWidth:200}}>
            <div style={{fontFamily:FH,fontSize:18,fontWeight:800,color:t.t1,letterSpacing:'-0.02em'}}>NEO no comando dos seus anúncios {ligado?<span style={{color:t.grn}}>· ligado</span>:<span style={{color:t.t3}}>· desligado</span>}</div>
            <div style={{fontSize:12,color:t.t2,marginTop:3,lineHeight:1.45}}>
              {ligado
                ? <>Todo dia eu reviso suas campanhas e <b style={{color:t.t1}}>mexo sozinho na sua Amazon</b>: pauso produto sem estoque (e religo quando volta), corto termo que só gasta, acerto o lance de palavra, segmentação automática, categoria e produto, ajusto orçamento e topo de busca, promovo o que vende e crio campanha pra quem tem estoque e não anuncia. Você não precisa fazer nada.</>
                : <>Desligado, eu só observo e recomendo. Ligue e eu passo a executar sozinho, todo dia, dentro dos tetos de segurança (lance até R$1, no máximo 50 ajustes, 20 cortes e 2 campanhas novas por dia). Produto que você marcar "eu cuido" eu não toco. Se você me desligar, eu religo o que pausei por falta de estoque.</>}
            </div>
          </div>
          <button onClick={alternarBot} style={{flexShrink:0,display:'flex',alignItems:'center',gap:9,padding:'10px 16px',borderRadius:12,cursor:'pointer',fontFamily:'inherit',fontSize:13,fontWeight:800,
            color:ligado?t.red:(t.dark?'#1c1606':'#3a2a05'),background:ligado?'transparent':t.grn,border:ligado?`1.5px solid ${tint(t.red,55)}`:'none'}}>
            <i className={`ti ${ligado?'ti-power':'ti-player-play'}`} style={{fontSize:16}} aria-hidden="true"/>{ligado?'Desligar o NEO':'Ligar o NEO'}
          </button>
        </div>
        {/* 17/11 (v5): freio da conta — o cliente precisa VER por que o NEO parou de subir lance */}
        {ligado&&contencao?.ativa&&(
          <div style={{display:'flex',gap:10,alignItems:'flex-start',marginTop:12,padding:'10px 12px',borderRadius:12,background:tint(t.gold,8),border:`1px solid ${tint(t.gold,35)}`}}>
            <i className="ti ti-shield" style={{fontSize:18,color:t.gold,marginTop:1}} aria-hidden="true"/>
            <div style={{fontSize:12,color:t.t2,lineHeight:1.5}}>
              <b style={{color:t.t1}}>Modo contenção ligado.</b> Seu ACoS dos últimos 14 dias está em <b style={{color:t.t1}}>{contencao.acosPct!=null?`${String(contencao.acosPct).replace('.',',')}%`:'— (gastou sem vender)'}</b>, acima do limite de {String(contencao.limitePct).replace('.',',')}% da estratégia. Até baixar, eu <b style={{color:t.t1}}>só corto gasto</b>: baixo o lance do que não vende, não subo lance, não aumento orçamento e não crio campanha nova.
            </div>
          </div>
        )}
        {/* Objetivo — inline, 3 chips */}
        <div style={{display:'flex',alignItems:'center',gap:8,flexWrap:'wrap' as const,marginTop:12}}>
          <span style={{fontSize:11.5,color:t.t3}}>Estratégia:</span>
          {OBJS.map(o=>{const on=objetivo===o.id;return(
            <button key={o.id} onClick={()=>escolherObjetivo(o.id)} title={o.sub}
              style={{fontSize:11.5,fontWeight:700,padding:'5px 11px',borderRadius:99,cursor:'pointer',fontFamily:'inherit',background:on?tint(t.gold,14):'transparent',border:`1px solid ${on?t.gold:t.line}`,color:on?t.gold:t.t3}}>
              {o.emoji} {o.rot}
            </button>)})}
          {erroObj&&<span role="alert" style={{fontSize:11,fontWeight:600,color:t.red}}>Não consegui salvar. Tente de novo.</span>}
          <span style={{fontSize:11,color:t.t3,marginLeft:'auto'}}>{OBJS.find(o=>o.id===objetivo)?.sub}</span>
        </div>

        {/* ═══ MODO BLACK FRIDAY (21/10, opt-in) — material da Amazon: +59% de vendas pra quem anunciou na BF 2025 ═══ */}
        {evento && (()=>{
          const hoje=new Date(Date.now()-3*3600_000).toISOString().slice(0,10)
          if(hoje>evento.depoisAte) return null
          const dm=(d:string)=>`${d.slice(8,10)}/${d.slice(5,7)}`
          const somaDia=(d:string,n:number)=>{ const x=new Date(d+'T12:00:00Z'); x.setUTCDate(x.getUTCDate()+n); return x.toISOString().slice(0,10) }
          const faseTxt=evento.fase==='antes'?'preparação em andamento':evento.fase==='durante'?'evento em andamento':evento.fase==='depois'?'evento acabou — devolvendo ao normal':`começa ${dm(evento.antesDe)}`
          const on=!!evento.ligado
          return <div style={{marginTop:12,padding:'12px 14px',borderRadius:12,background:on?tint(t.gold,9):'transparent',border:`1px solid ${on?tint(t.gold,45):t.line}`}}>
            <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const}}>
              <i className="ti ti-shopping-bag" style={{fontSize:18,color:t.gold}} aria-hidden="true"/>
              <div style={{flex:1,minWidth:200}}>
                <div style={{fontSize:13.5,fontWeight:800,color:t.t1,fontFamily:FH}}>Modo Black Friday {on?<span style={{color:t.gold}}>· ligado</span>:null} <span style={{fontSize:11,fontWeight:600,color:t.t3}}>· {faseTxt}</span></div>
                <div style={{fontSize:12,color:t.t2,marginTop:3,lineHeight:1.5}}>
                  A Amazon mediu <b style={{color:t.t1}}>+59% de vendas</b> para quem anunciou na Black Friday de 2025. Ligado, eu preparo só as campanhas que já vendem:
                  de <b style={{color:t.t1}}>{dm(evento.antesDe)}</b> a {dm(somaDia(evento.duranteDe,-1))} orçamento +30%;
                  de <b style={{color:t.t1}}>{dm(evento.duranteDe)} a {dm(evento.duranteAte)}</b> orçamento em dobro, lance que sobe quando a chance de venda é alta e mais topo de pesquisa.
                  No dia <b style={{color:t.t1}}>{dm(somaDia(evento.duranteAte,1))}</b> eu devolvo tudo exatamente como estava.
                  {!ligado&&<> <span style={{color:t.gold}}>Precisa do NEO ligado.</span></>}
                </div>
              </div>
              {evento.fase!=='depois'&&<button onClick={alternarEvento} style={{flexShrink:0,padding:'8px 14px',borderRadius:10,cursor:'pointer',fontFamily:'inherit',fontSize:12.5,fontWeight:800,
                color:on?t.t2:(t.dark?'#1c1606':'#3a2a05'),background:on?'transparent':t.gold,border:on?`1px solid ${t.line}`:'none'}}>{on?'Desligar (volta ao normal)':'Ligar Modo Black Friday'}</button>}
            </div>
          </div>
        })()}

        {/* ═══ O QUE O NEO FEZ (7 dias) — números reais do livro de rodadas ═══ */}
        {ligado && <div style={{marginTop:14,paddingTop:14,borderTop:`1px solid ${t.line}`}}>
          <div style={{display:'flex',alignItems:'center',gap:8,marginBottom:10,flexWrap:'wrap' as const}}>
            <div style={{fontSize:13,fontWeight:800,color:t.t1,fontFamily:FH}}>O que eu fiz nos últimos 7 dias</div>
            <span style={{fontSize:11,color:t.t3}}>· última passada {fmtDH(rel?.bot?.ultimaPassada||bot?.lastRunAt)}{rel?.bot?.proximaPassada?<> · próxima {emHoras(rel.bot.proximaPassada)}</>:null}</span>
          </div>
          {!rel ? (relErro
            ? <div role="alert" style={{fontSize:12,color:t.t2,display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const}}>Não consegui ler o histórico agora. <button onClick={()=>lerRelatorio()} style={{background:'none',border:`1px solid ${t.gold}`,borderRadius:9,padding:'5px 11px',fontSize:11.5,fontWeight:700,color:t.gold,cursor:'pointer',fontFamily:'inherit'}}>Tentar de novo</button></div>
            : <div style={{fontSize:12,color:t.t3}}>Lendo o histórico…</div>)
          : rel.acoes===0 ? <div style={{fontSize:12.5,color:t.t2,lineHeight:1.5}}>Ainda não executei nada nesta semana{rel.rodadas>0?` (${rel.rodadas} passada${rel.rodadas>1?'s':''} sem ajuste necessário — está na régua)`:' — a primeira passada acontece em até 24 h depois de ligar'}.{previaTotal>0&&<> Na próxima passada devo fazer <b style={{color:t.gold}}>{previaTotal} ações</b>.</>}</div>
          : <>
            <div style={{display:'flex',gap:10,flexWrap:'wrap' as const,marginBottom:10}}>
              {kpi('Ações executadas',String(rel.acoes),t.t1,`${rel.rodadas} passada${rel.rodadas===1?'':'s'}`)}
              {kpi('Estancado por mês',rel.economiaMensal>0?brl2(rel.economiaMensal):'—',t.grn,'gasto sem retorno que cortei (estimativa)')}
              {kpi('Sem estoque pausados',String(nPausasEstoque),nPausasEstoque?t.gold:t.t1,'religo sozinho quando o estoque voltar')}
              {previaTotal>0&&kpi('Próxima passada',`${previaTotal} ações`,t.t2,'prévia do que devo fazer')}
            </div>
            <div style={{display:'flex',gap:6,flexWrap:'wrap' as const,marginBottom:8}}>
              {(rel.porTipo||[]).map((x:any)=>(
                <span key={x.tipo} style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:11,color:t.t2,padding:'4px 9px',borderRadius:99,background:t.dark?'rgba(255,255,255,0.04)':'#f1f1f4'}}>
                  <i className={`ti ${TIPO_ICON[x.tipo]||'ti-check'}`} style={{fontSize:13,color:t.gold}} aria-hidden="true"/><b style={{color:t.t1}}>{x.n}</b> {TIPO_ROT[x.tipo]||x.tipo}{x.economiaMensal>0&&<span style={{color:t.grn}}> · {brl2(x.economiaMensal)}/mês</span>}
                </span>))}
            </div>
            <button onClick={()=>setVerFeitos(v=>!v)} style={{fontSize:11.5,fontWeight:600,color:t.t2,background:'none',border:`1px solid ${t.line}`,borderRadius:9,padding:'5px 11px',cursor:'pointer',fontFamily:'inherit'}}>{verFeitos?'esconder o histórico':'ver cada mudança'}</button>
            {verFeitos && <div style={{marginTop:8}}>
              {acoesOk.slice(0,25).map((a:any,i:number)=>(
                <div key={i} style={{display:'flex',gap:10,alignItems:'flex-start',padding:'8px 0',borderTop:`1px solid ${t.line}`,fontSize:12}}>
                  <i className={`ti ${TIPO_ICON[a.tipo]||'ti-check'}`} style={{fontSize:14,color:t.gold,marginTop:2}} aria-hidden="true"/>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{color:t.t1,lineHeight:1.4}}>{a.descricao}</div>
                    <div style={{color:t.t3,fontSize:10.5,marginTop:1}}>{fmtDH(a.em)}{a.antes||a.depois?<> · {a.antes||'—'} → {a.depois||'—'}</>:null}{a.economiaMensal>0&&<span style={{color:t.grn}}> · ≈ {brl2(a.economiaMensal)}/mês</span>}</div>
                  </div>
                </div>))}
              {(rel.ultimasAcoes||[]).some((a:any)=>!a.sucesso)&&<div style={{fontSize:11,color:t.t3,marginTop:6}}>{(rel.ultimasAcoes||[]).filter((a:any)=>!a.sucesso).length} tentativa(s) que a Amazon recusou — eu tento de novo na próxima passada.</div>}
            </div>}
          </>}
        </div>}
        {!ligado && previaTotal>0 && <div style={{fontSize:12,color:t.t2,marginTop:12,paddingTop:12,borderTop:`1px solid ${t.line}`}}><i className="ti ti-wand" style={{color:t.gold,marginRight:5}} aria-hidden="true"/>Se você ligar agora, na primeira passada eu faria <b style={{color:t.gold}}>{previaTotal} ações</b>{simReal?.produtosPausados?<> — inclusive pausar <b>{simReal.produtosPausados}</b> anúncio{simReal.produtosPausados>1?'s':''} de produto sem estoque</>:null}.</div>}
      </div>

      {/* 🆕 PRODUTOS COM ESTOQUE E SEM CAMPANHA */}
      {Array.isArray(d.semCampanha)&&d.semCampanha.length>0&&<div style={{marginBottom:14,padding:'13px 15px',borderRadius:13,background:tint(t.gold,7),border:`1.5px solid ${tint(t.gold,30)}`}}>
        <div style={{display:'flex',gap:9,alignItems:'flex-start'}}>
          <i className="ti ti-rocket" style={{fontSize:18,color:t.gold,marginTop:1}} aria-hidden="true"/>
          <div style={{flex:1,minWidth:0}}>
            <div style={{fontSize:13.5,fontWeight:700,color:t.t1}}>{d.semCampanha.length} produto{d.semCampanha.length>1?'s':''} com estoque SEM campanha</div>
            <div style={{fontSize:12,color:t.t2,marginTop:2,lineHeight:1.4}}>{ligado?'Eu crio a campanha automática deles sozinho (até 2 por dia, lance R$0,55, R$20/dia) e otimizo depois.':'Sem anúncio esses produtos quase não vendem. Ligue o NEO e eu crio a campanha deles sozinho.'}</div>
            <div style={{marginTop:8,display:'flex',flexDirection:'column' as const,gap:6}}>
              {d.semCampanha.slice(0,6).map((p:any,i:number)=>(
                <div key={i} style={{display:'flex',alignItems:'center',gap:9,fontSize:12.5}}>
                  <span style={{flex:1,minWidth:0,color:t.t1,fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const}}>{p.nome}</span>
                  <span style={{fontSize:10.5,color:t.grn,background:tint(t.grn,10),padding:'2px 8px',borderRadius:99,whiteSpace:'nowrap'}}>{p.fulfillable} un</span>
                  {isAdmin
                    ? (criando[p.sku]==='ok' ? <span style={{fontSize:11,color:t.grn,fontWeight:700,whiteSpace:'nowrap'}}>✓ criada</span>
                      : <button onClick={()=>criarCampanha(p)} disabled={criando[p.sku]==='indo'} style={{fontSize:11,fontWeight:700,color:criando[p.sku]==='erro'?t.red:(t.dark?'#1c1606':'#3a2a05'),background:criando[p.sku]==='erro'?'none':t.gold,border:criando[p.sku]==='erro'?`1px solid ${t.red}`:'none',borderRadius:8,padding:'4px 10px',cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap'}}>{criando[p.sku]==='indo'?'criando…':criando[p.sku]==='erro'?'tentar de novo':'Criar agora'}</button>)
                    : <span style={{fontSize:10,color:t.t3,whiteSpace:'nowrap'}}>{ligado?'o NEO cria':'ligue o NEO'}</span>}
                </div>))}
              {d.semCampanha.length>6&&<div style={{fontSize:11,color:t.t3}}>+{d.semCampanha.length-6} outros</div>}
            </div>
          </div>
        </div>
      </div>}

      {/* ── SEUS PRODUTOS + filtro ── */}
      {produtos.length>0 && <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const,margin:'6px 0 12px',paddingTop:14,borderTop:`1px solid ${t.line}`}}>
        <div style={{fontFamily:FH,fontSize:15,fontWeight:800,color:t.t1,letterSpacing:'-0.01em',flex:1,minWidth:120}}>Seus produtos</div>
        <div style={{display:'flex',gap:6,flexWrap:'wrap' as const}}>
          {[
            {id:'acao' as const,rot:'Dependem de você',n:nAcao,cor:t.gold},
            {id:'saudavel' as const,rot:'Saudáveis',n:nSaudavel,cor:t.grn},
            ...(nSemEstoque>0?[{id:'estoque' as const,rot:'Sem estoque',n:nSemEstoque,cor:t.t2}]:[]),
            {id:'todos' as const,rot:'Todos',n:produtos.length,cor:t.t2},
          ].map(f=>{const on=filtro===f.id;return(
            <button key={f.id} onClick={()=>setFiltro(f.id)}
              style={{display:'flex',alignItems:'center',gap:6,fontSize:12,fontWeight:700,padding:'6px 11px',borderRadius:99,cursor:'pointer',fontFamily:'inherit',
                background:on?tint(f.cor,14):'transparent',border:`1px solid ${on?f.cor:t.line}`,color:on?f.cor:t.t3}}>
              {f.rot}<span style={{fontSize:10.5,opacity:0.85}}>{f.n}</span>
            </button>)})}
        </div>
      </div>}

      {produtos.length>0 && listaProdutos.length===0 && <div style={{fontSize:12.5,color:t.grn,padding:'10px 2px'}}>✓ {filtro==='acao'?'Nada depende de você agora — o resto eu cuido.':filtro==='saudavel'?'Nenhum produto saudável neste momento.':filtro==='estoque'?'Nenhum produto sem estoque.':'Nenhum produto aqui.'}</div>}
      {produtos.length>0 ? listaProdutos.map((g:any,gi:number)=>{
        const acoes:any[]=g.acoes||[]
        const dg=g.diagnostico||{}; const czIcon=(CAUSA[dg.causa]||CAUSA['sem-dado']).icon
        const geren=gerenDe(g)
        const me=g.metricas||{}
        const foto=fotos?.[g.sku]?.image
        const feitosAqui=(feitosPorSku[g.sku]||[]).filter((a:any)=>a.sucesso)
        /* ── ESTADO 1: ⏸ SEM ESTOQUE + NEO cuidando → card curto, sem "crítico" ── */
        if(g.semEstoque && geren){
          const jaPausado=pausadosPeloNeo.has(g.sku)
          const inbound=Number(g.estoque?.inbound)||0
          return(
            <div key={gi} style={{position:'relative' as const,overflow:'hidden',border:`1px solid ${t.line}`,borderRadius:16,padding:'13px 16px 13px 18px',marginBottom:10,background:t.dark?'rgba(255,255,255,0.015)':'#FCFCFD',opacity:0.92}}>
              <div style={{position:'absolute' as const,left:0,top:0,bottom:0,width:4,background:t.t3}}/>
              <div style={{display:'flex',alignItems:'center',gap:12}}>
                <div style={{width:44,height:44,borderRadius:10,overflow:'hidden',flexShrink:0,background:t.dark?'rgba(255,255,255,0.05)':'#f3f3f7',border:`1px solid ${t.line}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                  {foto?<img src={foto} alt="" style={{width:'100%',height:'100%',objectFit:'cover' as const,filter:hide?'blur(7px)':'none',opacity:0.7}}/>:<i className="ti ti-package" style={{fontSize:20,color:t.t3}} aria-hidden="true"/>}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontSize:13.5,fontWeight:700,color:t.t2,lineHeight:1.3,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const}}>{g.nome}</div>
                  <div style={{display:'flex',gap:6,flexWrap:'wrap' as const,marginTop:5,alignItems:'center'}}>
                    <span style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:10.5,fontWeight:800,color:t.t2,background:t.dark?'rgba(255,255,255,0.06)':'#eeeef2',padding:'3px 9px',borderRadius:99,textTransform:'uppercase' as const}}><i className="ti ti-player-pause" style={{fontSize:12}} aria-hidden="true"/>{jaPausado?'pausado pelo NEO · sem estoque':ligado?'sem estoque · pauso na próxima passada':'sem estoque'}</span>
                    {inbound>0&&<span style={{fontSize:10,color:t.t3}}>{inbound} un a caminho</span>}
                    {g.gastoMes>0&&<span style={{fontSize:10,color:t.t3}}>gastou {brl2(g.gastoMes)} no mês</span>}
                  </div>
                  <div style={{fontSize:11.5,color:t.t3,marginTop:5,lineHeight:1.4}}>{jaPausado?'Repõe o estoque e eu religo o anúncio sozinho.':ligado?'Vou pausar o anúncio pra não gastar com produto que não tem — e religo quando o estoque voltar.':'Ligue o NEO pra eu pausar sozinho (ou pause abaixo).'}</div>
                </div>
                <div style={{display:'flex',flexDirection:'column' as const,gap:6,alignItems:'flex-end',flexShrink:0}}>
                  <button onClick={()=>alternarProduto(g.sku,geren)} title="Clique para você mesmo cuidar" style={{display:'flex',alignItems:'center',gap:6,background:tint(t.gold,10),border:`1.5px solid ${tint(t.gold,50)}`,borderRadius:99,padding:'4px 10px',cursor:'pointer',fontFamily:'inherit'}}><span style={{width:7,height:7,borderRadius:99,background:t.gold}}/><span style={{fontSize:11,fontWeight:700,color:t.gold}}>NEO gerencia</span></button>{avisoGer(g.sku)}
                  {!jaPausado && (pausando[g.sku]==='ok'?<span style={{fontSize:11,color:t.grn,fontWeight:700}}>✓ pausado</span>
                    :<button onClick={()=>pausarProduto(g.sku,'PAUSED')} disabled={pausando[g.sku]==='indo'} style={{fontSize:11,fontWeight:700,color:t.t2,background:'none',border:`1px solid ${t.line}`,borderRadius:8,padding:'4px 10px',cursor:'pointer',fontFamily:'inherit'}}>{pausando[g.sku]==='indo'?'pausando…':pausando[g.sku]==='erro'?'tentar de novo':'pausar agora'}</button>)}
                </div>
              </div>
            </div>
          )
        }
        const cz={cor:dg.severidade?corSev(dg.severidade):(dg.causa==='saudavel'?t.grn:dg.causa==='sem-dado'||dg.causa==='nao-gasta'?t.t3:t.gold),icon:czIcon}
        const planoVoce=Array.isArray(g.plano)?g.plano.filter((p:any)=>p.quem!=='neo'):[]
        const planoNeo=Array.isArray(g.plano)?g.plano.filter((p:any)=>p.quem==='neo'):[]
        return(
          <div key={gi} style={{position:'relative' as const,overflow:'hidden',border:`1px solid ${g.semEstoque?tint(t.red,28):t.line}`,borderRadius:16,padding:'15px 16px 15px 18px',marginBottom:12,background:t.dark?'rgba(255,255,255,0.02)':'#fff'}}>
            <div style={{position:'absolute' as const,left:0,top:0,bottom:0,width:4,background:cz.cor}}/>
            <div style={{display:'flex',alignItems:'flex-start',gap:13,marginBottom:13}}>
              <div style={{width:56,height:56,borderRadius:12,overflow:'hidden',flexShrink:0,background:t.dark?'rgba(255,255,255,0.05)':'#f3f3f7',border:`1px solid ${t.line}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                {foto?<img src={foto} alt="" style={{width:'100%',height:'100%',objectFit:'cover' as const,filter:hide?'blur(7px)':'none'}}/>:<i className="ti ti-package" style={{fontSize:24,color:t.t3}} aria-hidden="true"/>}
              </div>
              <div style={{flex:1,minWidth:0}}>
                <div style={{fontSize:14.5,fontWeight:700,color:t.t1,lineHeight:1.32,letterSpacing:'-0.01em',display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical' as const,overflow:'hidden'}}>{g.nome}</div>
                <div style={{display:'flex',gap:6,flexWrap:'wrap' as const,marginTop:7,alignItems:'center'}}>
                  {dg.titulo && <span style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:10.5,fontWeight:800,color:cz.cor,background:tint(cz.cor,13),padding:'3px 9px',borderRadius:99,textTransform:'uppercase' as const}}><i className={`ti ${cz.icon}`} style={{fontSize:12}} aria-hidden="true"/>{dg.titulo}</span>}
                  {g.estoque && (g.semEstoque
                    ? <span style={{fontSize:10,fontWeight:700,color:t.red,background:tint(t.red,10),padding:'3px 8px',borderRadius:99,whiteSpace:'nowrap' as const}}>sem estoque</span>
                    : <span style={{fontSize:10,fontWeight:600,color:t.t3,background:t.dark?'rgba(255,255,255,0.04)':'#f1f1f4',padding:'3px 8px',borderRadius:99,whiteSpace:'nowrap' as const}}>{g.estoque.fulfillable} em estoque</span>)}
                  {geren&&ligado&&feitosAqui.length>0&&<span style={{fontSize:10,fontWeight:700,color:t.grn,background:tint(t.grn,9),padding:'3px 8px',borderRadius:99,whiteSpace:'nowrap' as const}}>NEO mexeu aqui: {feitosAqui.length}×</span>}
                </div>
              </div>
              <button onClick={()=>alternarProduto(g.sku,geren)} title={geren?'O NEO está no comando — clique para você mesmo cuidar':'Você cuida deste — clique para devolver ao NEO'}
                style={{display:'flex',alignItems:'center',gap:6,flexShrink:0,background:geren?tint(t.gold,12):'transparent',border:`1.5px solid ${geren?t.gold:t.line}`,borderRadius:99,padding:'5px 11px',cursor:'pointer',fontFamily:'inherit'}}>
                <span style={{width:7,height:7,borderRadius:99,background:geren?t.gold:t.t3}}/>
                <span style={{fontSize:11,fontWeight:700,color:geren?t.gold:t.t3}}>{geren?'NEO gerencia':'Eu cuido'}</span>
              </button>{avisoGer(g.sku)}
            </div>
            <div style={{display:'flex',alignItems:'stretch',gap:12,marginBottom:12,flexWrap:'wrap' as const}}>
              <div style={{display:'flex',flexDirection:'column' as const,justifyContent:'center',padding:'8px 16px 8px 0',borderRight:`1px solid ${t.line}`,minWidth:96}}>
                <div style={{fontSize:26,fontWeight:800,color:corAcos(me.acos),fontFamily:FG,lineHeight:1,letterSpacing:'-0.02em'}}>{num(me.acos,'%')}</div>
                <div style={{fontSize:9.5,color:t.t3,marginTop:4,textTransform:'uppercase' as const,letterSpacing:'0.06em',fontWeight:600}}>ACoS</div>
              </div>
              <div style={{flex:1,display:'flex',flexWrap:'wrap' as const,gap:'8px 20px',alignItems:'center'}}>
                <Metrica rot="ROAS" val={me.roas==null?'—':num(me.roas)+'x'} cor={t.t1}/>
                <Metrica rot="CTR" val={num(me.ctr,'%')} cor={me.ctr==null?t.t3:me.ctr<2?t.red:t.grn}/>
                <Metrica rot="CPC" val={me.cpc==null?'—':brl2(me.cpc)} cor={t.t2}/>
                <Metrica rot="Vendas" val={brl2(g.vendasMes)} cor={t.grn}/>
                <Metrica rot="Ads" val={brl2(g.gastoMes)} cor={t.t2}/>
                <Metrica rot="TACoS" val={num(me.tacos,'%')} cor={me.tacos==null?t.t3:t.t2}/>
              </div>
            </div>
            {/* ── ESTADO 2: 🟢 NEO CUIDANDO → diagnóstico + o que EU fiz aqui + o que depende de VOCÊ ── */}
            {geren ? <>
              {dg.texto && <div style={{fontSize:12.5,color:t.t2,lineHeight:1.5,marginBottom:9}}>{dg.texto}</div>}
              {ligado && <div style={{padding:'10px 13px',marginBottom:9,background:tint(t.grn,6),borderRadius:12,borderLeft:`3px solid ${t.grn}`}}>
                <div style={{fontSize:10,fontWeight:700,color:t.grn,textTransform:'uppercase' as const,letterSpacing:'0.04em',marginBottom:5}}>Comigo (o NEO)</div>
                {feitosAqui.length>0
                  ? <div style={{display:'flex',flexDirection:'column' as const,gap:4}}>{feitosAqui.slice(0,3).map((a:any,i:number)=><div key={i} style={{fontSize:12,color:t.t1,lineHeight:1.4}}>✓ {a.descricao}{a.economiaMensal>0&&<span style={{color:t.grn}}> · ≈ {brl2(a.economiaMensal)}/mês</span>}</div>)}{feitosAqui.length>3&&<div style={{fontSize:11,color:t.t3}}>+{feitosAqui.length-3} mudanças (ver histórico acima)</div>}</div>
                  : <div style={{fontSize:12,color:t.t2,lineHeight:1.4}}>{planoNeo.length>0?<>Na próxima passada: {planoNeo.map((p:any)=>p.titulo.toLowerCase()).join(' · ')}.</>:'Nada a ajustar aqui agora — está na régua. Sigo de olho todo dia.'}</div>}
              </div>}
              {!ligado && planoNeo.length>0 && <div style={{fontSize:12,color:t.t3,marginBottom:9,lineHeight:1.45}}>Se ligar o NEO, eu faço aqui: {planoNeo.map((p:any)=>p.titulo.toLowerCase()).join(' · ')}.</div>}
              {planoVoce.length>0 && <div style={{padding:'10px 13px',background:tint(t.gold,6),borderRadius:12,borderLeft:`3px solid ${t.gold}`}}>
                <div style={{fontSize:10,fontWeight:700,color:t.gold,textTransform:'uppercase' as const,letterSpacing:'0.04em',marginBottom:6}}>Depende de você</div>
                {planoVoce.map((p:any,i:number)=><div key={i} style={{marginBottom:i<planoVoce.length-1?6:0}}><div style={{fontSize:12.5,color:t.t1,fontWeight:700,lineHeight:1.4}}>{p.titulo}</div><div style={{fontSize:11,color:t.t3,lineHeight:1.45}}>{p.detalhe}</div></div>)}
              </div>}
            </> : <>
              {/* ── ESTADO 3: 👤 VOCÊ CUIDA → diagnóstico + plano completo + ações (aplicar) ── */}
              {(dg.texto || (Array.isArray(g.plano)&&g.plano.length>0)) && <div style={{padding:'11px 13px',marginBottom:acoes.length?11:2,background:tint(cz.cor,6),borderRadius:12,borderLeft:`3px solid ${cz.cor}`}}>
                {dg.texto && <div style={{fontSize:12.5,color:t.t2,lineHeight:1.5,marginBottom:(Array.isArray(g.plano)&&g.plano.length>0)?10:0}}>{dg.texto}</div>}
                {Array.isArray(g.plano) && g.plano.length>0 && <>
                  <div style={{fontSize:10,fontWeight:700,color:t.t3,textTransform:'uppercase' as const,letterSpacing:'0.04em',marginBottom:7}}>Plano pra baixar o ACoS</div>
                  <div style={{display:'flex',flexDirection:'column' as const,gap:8}}>
                    {g.plano.map((p:any,i:number)=>(
                      <div key={i} style={{display:'flex',gap:9,alignItems:'flex-start'}}>
                        <span style={{flexShrink:0,width:19,height:19,borderRadius:6,background:tint(cz.cor,15),color:cz.cor,fontSize:11,fontWeight:800,display:'flex',alignItems:'center',justifyContent:'center',marginTop:1,fontFamily:FG}}>{i+1}</span>
                        <div style={{minWidth:0,flex:1}}><div style={{fontSize:12.5,color:t.t1,fontWeight:700,lineHeight:1.4}}>{p.titulo}</div><div style={{fontSize:11,color:t.t3,lineHeight:1.45,marginTop:1}}>{p.detalhe}</div></div>
                      </div>))}
                  </div>
                </>}
              </div>}
              {acoes.length>0 && (()=>{
                const aberto=!!abertos[g.sku]
                const cont:Record<string,number>={}; for(const r of acoes) cont[r.tipo]=(cont[r.tipo]||0)+1
                const resumo=Object.entries(cont).map(([tp,n])=>`${n} ${(REC[tp]?.rot||tp).toLowerCase()}`).join(' · ')
                return(<>
                  <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const,paddingTop:9,borderTop:`1px solid ${t.line}`}}>
                    <div style={{flex:1,minWidth:0,fontSize:12,color:t.t2}}><b style={{color:t.t1}}>{acoes.length} {acoes.length===1?'ação':'ações'}</b> — {resumo}</div>
                    {isAdmin && <button onClick={()=>aplicarTudo(acoes)} style={{fontSize:11.5,fontWeight:700,color:t.dark?'#1c1606':'#3a2a05',background:t.gold,border:'none',borderRadius:9,padding:'6px 12px',cursor:'pointer',fontFamily:'inherit'}}>Aplicar todas</button>}
                    <button onClick={()=>setAbertos(a=>({...a,[g.sku]:!aberto}))} style={{fontSize:11.5,fontWeight:600,color:t.t2,background:'none',border:`1px solid ${t.line}`,borderRadius:9,padding:'6px 11px',cursor:'pointer',fontFamily:'inherit'}}>{aberto?'esconder':'ver ações'}</button>
                  </div>
                  {aberto && <div style={{marginTop:2}}>{acoes.map((r:any,i:number)=>{ const cfg=REC[r.tipo]||REC['ajustar-lance']; return <Acao key={i} r={{...r,sku:g.sku}} cor={cfg.cor} rotulo={cfg.rot} acaoTxt={cfg.btn}/> })}</div>}
                </>)
              })()}
              <div style={{fontSize:11,color:t.t3,paddingTop:6,borderTop:`1px solid ${t.line}`,marginTop:acoes.length?0:4}}>Você está cuidando deste produto — eu só mostro o diagnóstico, sem mexer nas campanhas.</div>
            </>}
          </div>
        )
      }) : (
        <>
          {(!d.temMapaProduto && totalAcoes>0) && <div style={{fontSize:11,color:t.t3,marginBottom:8}}>Organizando por produto… (na 1ª vez leva alguns minutos; recarregue em instantes)</div>}
          {neg.length>0&&<div style={{marginTop:6}}><div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:2}}>🛑 Cortar o que só gasta <span style={{color:t.t3,fontWeight:400}}>({neg.length})</span></div>{neg.slice(0,8).map((r:any,i:number)=><Acao key={i} r={r} cor={t.red} rotulo="Cortar" acaoTxt="Cortar"/>)}</div>}
          {prom.length>0&&<div style={{marginTop:14}}><div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:2}}>⭐ Capturar quem já vende <span style={{color:t.t3,fontWeight:400}}>({prom.length})</span></div>{prom.slice(0,8).map((r:any,i:number)=><Acao key={i} r={r} cor={t.grn} rotulo="Criar exata" acaoTxt="Criar"/>)}</div>}
          {lan.length>0&&<div style={{marginTop:14}}><div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:2}}>📉 Acertar os lances <span style={{color:t.t3,fontWeight:400}}>({lan.length})</span></div>{lan.slice(0,8).map((r:any,i:number)=><Acao key={i} r={r} cor={t.gold} rotulo={r.tipo==='pausar-keyword'?'Pausar':'Ajustar'} acaoTxt={r.tipo==='pausar-keyword'?'Pausar':'Ajustar'}/>)}</div>}
        </>
      )}
    </div>
  )
}

/* ⭐ ESTRATÉGIAS (v2 — o coração do m19). Uma Estratégia = 1 algoritmo + 1 meta +
   produtos. Por ora: listar e criar (o NEO passa a executar por estratégia numa
   fase seguinte). É ADITIVO — não mexe no Piloto atual. */
const ALGS=[
  {id:'acos',emoji:'🎯',rot:'Meta de ACoS',sub:'quero um ACoS de…',campo:'ACoS-alvo (%)',ph:'ex: 10',suf:'%'},
  {id:'orcamento',emoji:'💰',rot:'Orçamento mensal',sub:'tenho R$X/mês pra gastar',campo:'Orçamento mensal (R$)',ph:'ex: 500',suf:''},
  {id:'visibilidade',emoji:'🚀',rot:'Forçar visibilidade',sub:'empurrar produto novo',campo:'Lance fixo (R$)',ph:'ex: 0,55',suf:''},
]
function descAlg(a:string,p:any):string{
  if(a==='acos') return `Meta de ACoS ${p?.acosAlvoPct??'—'}%`
  if(a==='orcamento') return `Orçamento R$${p?.orcamentoMensalReais??'—'}/mês`
  if(a==='visibilidade') return `Forçar visibilidade · lance R$${p?.lanceFixo??'—'}`
  return a
}
function EstrategiasAds({isAdmin}:{isAdmin?:boolean}){
  const t=useT()
  const [lista,setLista]=useState<any[]|null>(null)
  const [criando,setCriando]=useState(false)
  const [nome,setNome]=useState('')
  const [alg,setAlg]=useState('acos')
  const [valor,setValor]=useState('')
  const [erro,setErro]=useState('')
  const [salvando,setSalvando]=useState(false)
  const [editId,setEditId]=useState<number|null>(null)   // id em edição (null = criando)
  const [catalogo,setCatalogo]=useState<any[]>([])   // produtos da loja (com imagem) pro picker
  const [picker,setPicker]=useState<number|null>(null)   // id da estratégia com o picker aberto
  const pickerRef=useRef<number|null>(null)              // versão síncrona pra evitar race no carregamento dos SKUs
  const [detalhe,setDetalhe]=useState<number|null>(null)   // id da estratégia com as estatísticas por produto abertas
  const [sel,setSel]=useState<Set<string>>(new Set())    // SKUs selecionados no picker
  const [buscaProd,setBuscaProd]=useState('')
  const [salvandoProd,setSalvandoProd]=useState(false)
  // 23/12: erro ≠ vazio. Sem ler o grupo atual não dá para salvar (o servidor troca o grupo inteiro).
  const [listaErro,setListaErro]=useState(false)
  const [catEstado,setCatEstado]=useState<'lendo'|'ok'|'erro'>('lendo')
  const [grupoEstado,setGrupoEstado]=useState<'lendo'|'ok'|'erro'>('lendo')
  const [erroProd,setErroProd]=useState('')
  function carregar(){
    setListaErro(false)
    fetch('/api/ads/estrategias',{cache:'no-store'}).then(async r=>{ const x=await r.json(); if(!r.ok||!Array.isArray(x?.estrategias)) throw new Error('estrategias'); setLista(x.estrategias) })
      .catch(()=>setListaErro(true))
  }
  useEffect(()=>{ carregar() },[])
  // Catálogo da loja (com IMAGEM) — base do "montar o grupo de produtos" do m19.
  function lerCatalogo(){
    setCatEstado('lendo')
    fetch('/api/amazon/inventory',{cache:'no-store'}).then(async r=>{ const x=await r.json(); if(!r.ok||!Array.isArray(x?.inventario)) throw new Error('inventario')
      setCatalogo(x.inventario.map((it:any)=>({sku:it.sku,name:it.name||it.sku,image:it.image,asin:it.asin||'',fulfillable:Number(it.fulfillable)||0}))); setCatEstado('ok') })
      .catch(()=>setCatEstado('erro'))
  }
  useEffect(()=>{ lerCatalogo() },[])
  // Saúde real por produto (do copiloto) — pra cada grupo mostrar ACoS/gasto/estado.
  const [prodMap,setProdMap]=useState<Record<string,any>>({})
  useEffect(()=>{ fetch('/api/ads/copiloto',{cache:'no-store'}).then(r=>r.json()).then(x=>{const m:Record<string,any>={};for(const p of (x?.produtos||[]))m[p.sku]=p;setProdMap(m)}).catch(()=>{}) },[])
  function statsDe(skus:string[]){
    let gasto=0,vendas=0,sangrando=0,comDado=0
    for(const sku of skus){const p=prodMap[sku];if(!p)continue;comDado++;gasto+=Number(p.gastoMes)||0;vendas+=Number(p.vendasMes)||0;if(['sangrando','prejuizo'].includes(p.diagnostico?.severidade))sangrando++}
    const acos=vendas>0?gasto/vendas*100:null
    return {gasto,vendas,acos,sangrando,comDado}
  }
  const corAcosLocal=(a:number|null)=>a==null?t.t3:a<10?t.grn:a<20?t.gold:a<30?t.red:(t.dark?'#ff5470':'#c81e3a')
  async function abrirPicker(id:number){
    if(picker===id){ setPicker(null); pickerRef.current=null; return }
    setPicker(id); pickerRef.current=id; setBuscaProd('')
    await lerGrupo(id)
  }
  async function lerGrupo(id:number){
    setSel(new Set()); setErroProd(''); setGrupoEstado('lendo')
    try{
      const r=await fetch(`/api/ads/estrategias/${id}`,{cache:'no-store'}); const e=await r.json()
      if(!r.ok||!Array.isArray(e?.skus)) throw new Error('grupo')
      // Só aplica se o picker ainda for ESTE grupo (troca rápida A→B não sobrescreve o de B com os SKUs de A).
      if(pickerRef.current===id){ setSel(new Set(e.skus)); setGrupoEstado('ok') }
    }catch{ if(pickerRef.current===id) setGrupoEstado('erro') }
  }
  function toggleSku(sku:string){ setSel(s=>{const n=new Set(s); n.has(sku)?n.delete(sku):n.add(sku); return n}) }
  const podeSalvarGrupo=grupoEstado==='ok'&&catEstado==='ok'&&!salvandoProd
  async function salvarProdutos(id:number){
    if(!podeSalvarGrupo) return
    setSalvandoProd(true); setErroProd('')
    try{
      const produtos=[...sel].map(sku=>{const c=catalogo.find(x=>x.sku===sku); return {sku,asin:c?.asin}})
      const r=await fetch(`/api/ads/estrategias/${id}/produtos`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({produtos})})
      const j=await r.json()
      if(!r.ok||j?.ok!==true) throw new Error('produtos')
      setPicker(null); pickerRef.current=null; carregar()
    }catch{ setErroProd('Não consegui salvar o grupo. Tente de novo.') } finally{ setSalvandoProd(false) }
  }
  const imgDe=(sku:string)=>catalogo.find(x=>x.sku===sku)?.image
  const tint=(hex:string,a:number)=>{const h=hex.replace('#','');const n=parseInt(h.length===3?h.split('').map(c=>c+c).join(''):h,16);return `rgba(${(n>>16)&255},${(n>>8)&255},${n&255},${a/100})`}
  const formRef=useRef<HTMLDivElement>(null)
  function fecharForm(){ setCriando(false); setEditId(null); setNome(''); setValor(''); setAlg('acos'); setErro('') }
  function abrirEdicao(e:any){
    setEditId(e.id); setNome(e.nome); setAlg(e.algoritmo)
    const v=e.param?.acosAlvoPct ?? e.param?.orcamentoMensalReais ?? e.param?.lanceFixo ?? ''
    setValor(String(v).replace('.',',')); setCriando(true); setErro('')
    // o formulário abre no topo da lista: leva a tela até ele (com a lista rolada, o lápis parecia não fazer nada)
    setTimeout(()=>formRef.current?.scrollIntoView({behavior:'smooth',block:'center'}),60)
  }
  async function salvar(){
    setErro('')
    if(!nome.trim()){ setErro('dê um nome pra estratégia'); return }
    const v=Number(String(valor).replace(',','.'))
    if(!isFinite(v)||v<=0){ setErro('informe o número do objetivo'); return }
    setSalvando(true)
    try{
      const editando=editId!=null
      const r=await fetch(editando?`/api/ads/estrategias/${editId}`:'/api/ads/estrategias',
        {method:editando?'PUT':'POST',headers:{'content-type':'application/json'},body:JSON.stringify({nome:nome.trim(),algoritmo:alg,valor:v})})
      const j=await r.json()
      if(j?.ok){ fecharForm(); carregar() }
      else setErro(j?.error||'não deu pra salvar')
    }catch{ setErro('falha de conexão') } finally{ setSalvando(false) }
  }
  async function excluir(id:number){
    if(!confirm('Excluir esta estratégia? (não mexe nas campanhas da Amazon)')) return
    const ok=await fetch(`/api/ads/estrategias/${id}`,{method:'DELETE'}).then(async r=>r.ok&&(await r.json())?.ok===true).catch(()=>false)
    if(!ok) alert('Não consegui excluir a estratégia. Tente de novo.')
    carregar()
  }
  const card:React.CSSProperties={background:t.card,border:`1px solid ${t.line}`,borderRadius:16,padding:'18px 20px'}
  const algSel=ALGS.find(a=>a.id===alg)!
  return(
    <div>
      {/* Cabeçalho explicando o conceito (m19) */}
      <div style={{...card,marginBottom:14,borderColor:t.gold}}>
        <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:6}}>
          <i className="ti ti-target" style={{fontSize:20,color:t.gold}} aria-hidden="true"/>
          <div style={{fontFamily:FH,fontSize:16,fontWeight:800,color:t.t1}}>Estratégias <span style={{fontSize:11,fontWeight:700,color:t.t3,background:tint(t.t3,12),padding:'2px 8px',borderRadius:99,verticalAlign:'middle'}}>opcional</span></div>
        </div>
        <div style={{fontSize:12,color:t.t2,lineHeight:1.55,background:tint(t.gold,7),border:`1px solid ${tint(t.gold,22)}`,borderRadius:10,padding:'9px 12px',marginBottom:8}}>
          <b>Não precisa preencher isto pra ligar o bot.</b> O Piloto NEO já otimiza sua conta inteira só com o <b>objetivo</b> (na aba Piloto NEO). Estratégias é um refinamento <b>opcional</b> pra quem quer dar objetivos <b>diferentes por grupo de produtos</b> — e a execução por estratégia entra em breve.
        </div>
        <div style={{fontSize:12.5,color:t.t2,lineHeight:1.55}}>
          Uma estratégia é um <b>grupo de produtos</b> com <b>um objetivo</b> — igual ao m19. Você dá um nome, escolhe o objetivo (ACoS-alvo, orçamento do mês ou forçar visibilidade) e diz quais produtos entram. O NEO cuida do resto.
        </div>
      </div>

      {/* Botão criar / formulário */}
      {!criando && <button onClick={()=>setCriando(true)} style={{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:700,color:t.dark?'#1c1606':'#3a2a05',background:t.gold,border:'none',borderRadius:11,padding:'10px 16px',cursor:'pointer',fontFamily:'inherit',marginBottom:14}}>
        <i className="ti ti-plus" style={{fontSize:16}} aria-hidden="true"/>Criar estratégia
      </button>}
      {criando && <div ref={formRef} style={{...card,marginBottom:14}}>
        <div style={{fontSize:13.5,fontWeight:700,color:t.t1,marginBottom:11}}>{editId!=null?'Editar estratégia':'Nova estratégia'}</div>
        <input value={nome} onChange={e=>setNome(e.target.value)} placeholder="Nome (ex: Meus campeões, Lançamentos…)"
          style={{width:'100%',boxSizing:'border-box' as const,fontSize:13,padding:'10px 12px',borderRadius:10,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.03)':'#fff',color:t.t1,marginBottom:12,fontFamily:'inherit'}}/>
        <div style={{fontSize:11.5,color:t.t3,marginBottom:7}}>Objetivo</div>
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:8,marginBottom:12}}>
          {ALGS.map(a=>{const on=alg===a.id;return(
            <button key={a.id} onClick={()=>setAlg(a.id)} style={{textAlign:'left' as const,background:on?(t.dark?'rgba(240,180,41,0.12)':'#FFF8E6'):(t.dark?'rgba(255,255,255,0.02)':'#FCFCFD'),border:`1.5px solid ${on?t.gold:t.line}`,borderRadius:11,padding:'10px 11px',cursor:'pointer',fontFamily:'inherit'}}>
              <div style={{fontSize:13,fontWeight:700,color:on?t.gold:t.t1}}>{a.emoji} {a.rot}</div>
              <div style={{fontSize:10.5,color:t.t3,marginTop:2}}>{a.sub}</div>
            </button>
          )})}
        </div>
        <div style={{fontSize:11.5,color:t.t3,marginBottom:6}}>{algSel.campo}</div>
        <div style={{display:'flex',alignItems:'center',gap:10,flexWrap:'wrap' as const}}>
          <input value={valor} onChange={e=>setValor(e.target.value)} placeholder={algSel.ph} inputMode="decimal"
            style={{width:130,fontSize:14,fontWeight:700,padding:'10px 12px',borderRadius:10,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.03)':'#fff',color:t.t1,fontFamily:'inherit'}}/>
          <button onClick={salvar} disabled={salvando} style={{fontSize:13,fontWeight:700,color:t.dark?'#1c1606':'#3a2a05',background:t.gold,border:'none',borderRadius:10,padding:'10px 18px',cursor:salvando?'default':'pointer',opacity:salvando?0.6:1,fontFamily:'inherit'}}>{salvando?'salvando…':editId!=null?'Salvar':'Criar'}</button>
          <button onClick={fecharForm} style={{fontSize:12.5,color:t.t3,background:'none',border:'none',cursor:'pointer',fontFamily:'inherit'}}>cancelar</button>
        </div>
        {erro && <div style={{fontSize:12,color:t.red,marginTop:9}}>{erro}</div>}
      </div>}

      {/* Lista */}
      {listaErro && <AvisoErro onAcao={carregar}>Não consegui carregar suas estratégias agora. Nada foi apagado.</AvisoErro>}
      {lista===null && !listaErro && <div style={{color:t.t3,fontSize:12.5,padding:'8px 2px'}}>Carregando estratégias…</div>}
      {lista!==null && lista.length===0 && !criando && <div style={{color:t.t3,fontSize:12.5,padding:'8px 2px'}}>Nenhuma estratégia ainda. Crie a primeira acima.</div>}
      {lista!==null && lista.map((e:any)=>{
        const skus:string[]=e.skus||[]
        const aberto=picker===e.id
        const st=statsDe(skus)
        const cat=buscaProd.trim()?catalogo.filter(c=>(c.name||'').toLowerCase().includes(buscaProd.toLowerCase())||(c.sku||'').toLowerCase().includes(buscaProd.toLowerCase())):catalogo
        return(
        <div key={e.id} style={{...card,marginBottom:10,padding:'15px 17px'}}>
          <div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' as const}}>
            <div style={{flex:1,minWidth:0}}>
              <div style={{fontSize:15,fontWeight:700,color:t.t1}}>{e.nome}</div>
              <div style={{fontSize:12,color:t.t3,marginTop:2}}>{descAlg(e.algoritmo,e.param)} · {e.numProdutos||0} produto{(e.numProdutos||0)===1?'':'s'}</div>
            </div>
            <span style={{fontSize:10.5,fontWeight:700,color:e.automatico?t.grn:t.t3,background:e.automatico?(t.dark?'rgba(34,197,94,0.1)':'#ECFDF5'):'transparent',border:`1px solid ${e.automatico?t.grn:t.line}`,padding:'4px 10px',borderRadius:99,whiteSpace:'nowrap'}}>{e.automatico?'piloto ligado':'piloto desligado'}</span>
            <button onClick={()=>abrirEdicao(e)} title="Editar objetivo/meta" style={{background:'none',border:`1px solid ${t.line}`,borderRadius:9,width:34,height:34,color:t.t3,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><i className="ti ti-pencil" style={{fontSize:16}} aria-hidden="true"/></button>
            <button onClick={()=>excluir(e.id)} title="Excluir estratégia" style={{background:'none',border:`1px solid ${t.line}`,borderRadius:9,width:34,height:34,color:t.t3,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center',flexShrink:0}}><i className="ti ti-trash" style={{fontSize:16}} aria-hidden="true"/></button>
          </div>
          {/* Saúde real do grupo (do copiloto) — ACoS médio, gasto, vendas, alertas */}
          {st.comDado>0 && <div style={{display:'flex',alignItems:'center',gap:'6px 20px',flexWrap:'wrap' as const,marginTop:11,padding:'10px 13px',borderRadius:11,background:t.dark?'rgba(255,255,255,0.02)':'#FCFCFD',border:`1px solid ${t.line}`}}>
            <div style={{display:'flex',flexDirection:'column' as const}}>
              <span style={{fontSize:16,fontWeight:800,color:corAcosLocal(st.acos),fontFamily:FG,lineHeight:1}}>{st.acos==null?'—':(Math.round(st.acos*10)/10)+'%'}</span>
              <span style={{fontSize:9,color:t.t3,marginTop:3,textTransform:'uppercase' as const,letterSpacing:'0.05em'}}>ACoS do grupo</span>
            </div>
            <div style={{display:'flex',flexDirection:'column' as const}}><span style={{fontSize:13,fontWeight:700,color:t.grn}}>{brl2(st.vendas)}</span><span style={{fontSize:9,color:t.t3,marginTop:3,textTransform:'uppercase' as const,letterSpacing:'0.05em'}}>vendas</span></div>
            <div style={{display:'flex',flexDirection:'column' as const}}><span style={{fontSize:13,fontWeight:700,color:t.t2}}>{brl2(st.gasto)}</span><span style={{fontSize:9,color:t.t3,marginTop:3,textTransform:'uppercase' as const,letterSpacing:'0.05em'}}>gasto ads</span></div>
            {st.sangrando>0 && <span style={{marginLeft:'auto',fontSize:10.5,fontWeight:700,color:t.red,background:tint(t.red,10),padding:'4px 10px',borderRadius:99,whiteSpace:'nowrap' as const}}>{st.sangrando} sangrando</span>}
          </div>}
          {/* Grupo de produtos: thumbnails + gerenciar (o "montar o grupo" do m19) */}
          <div style={{display:'flex',alignItems:'center',gap:8,marginTop:12,flexWrap:'wrap' as const}}>
            {skus.slice(0,10).map((sku:string)=>{const img=imgDe(sku);return(
              <div key={sku} title={sku} style={{width:38,height:38,borderRadius:8,overflow:'hidden',flexShrink:0,background:t.dark?'rgba(255,255,255,0.05)':'#f3f3f7',border:`1px solid ${t.line}`,display:'flex',alignItems:'center',justifyContent:'center'}}>
                {img?<img src={img} alt="" style={{width:'100%',height:'100%',objectFit:'cover' as const}}/>:<i className="ti ti-package" style={{fontSize:15,color:t.t3}} aria-hidden="true"/>}
              </div>
            )})}
            {skus.length>10 && <span style={{fontSize:11,color:t.t3}}>+{skus.length-10}</span>}
            {skus.length===0 && <span style={{fontSize:11.5,color:t.t3}}>Nenhum produto neste grupo ainda.</span>}
            <div style={{marginLeft:'auto',display:'flex',gap:7,flexWrap:'wrap' as const}}>
              {st.comDado>0 && <button onClick={()=>setDetalhe(d=>d===e.id?null:e.id)} style={{fontSize:11.5,fontWeight:700,color:detalhe===e.id?t.gold:t.t2,background:detalhe===e.id?tint(t.gold,10):'transparent',border:`1px solid ${detalhe===e.id?t.gold:t.line}`,borderRadius:9,padding:'6px 12px',cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap' as const}}>
                <i className="ti ti-chart-bar" style={{fontSize:14,marginRight:5}} aria-hidden="true"/>{detalhe===e.id?'fechar':'estatísticas'}
              </button>}
              <button onClick={()=>abrirPicker(e.id)} style={{fontSize:11.5,fontWeight:700,color:aberto?t.gold:t.t2,background:aberto?tint(t.gold,10):'transparent',border:`1px solid ${aberto?t.gold:t.line}`,borderRadius:9,padding:'6px 12px',cursor:'pointer',fontFamily:'inherit',whiteSpace:'nowrap' as const}}>
                <i className="ti ti-photo" style={{fontSize:14,marginRight:5}} aria-hidden="true"/>{aberto?'fechar':'gerenciar produtos'}
              </button>
            </div>
          </div>
          {/* Estatísticas por produto do grupo (m19) — do pior ACoS pro melhor */}
          {detalhe===e.id && <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${t.line}`}}>
            {skus.map(sku=>prodMap[sku]).filter(Boolean).sort((a,b)=>(b?.metricas?.acos??-1)-(a?.metricas?.acos??-1)).map((p:any,i:number)=>{
              const ac=p.metricas?.acos, sev=p.diagnostico?.severidade
              const cor=ac==null?t.t3:ac<10?t.grn:ac<20?t.gold:ac<30?t.red:(t.dark?'#ff5470':'#c81e3a')
              return(
                <div key={i} style={{display:'flex',alignItems:'center',gap:10,padding:'8px 0',borderTop:i?`1px solid ${t.line}`:'none'}}>
                  <div style={{width:32,height:32,borderRadius:7,overflow:'hidden',flexShrink:0,background:t.dark?'rgba(255,255,255,0.05)':'#f3f3f7',display:'flex',alignItems:'center',justifyContent:'center'}}>
                    {imgDe(p.sku)?<img src={imgDe(p.sku)} alt="" style={{width:'100%',height:'100%',objectFit:'cover' as const}}/>:<i className="ti ti-package" style={{fontSize:14,color:t.t3}} aria-hidden="true"/>}
                  </div>
                  <span style={{flex:1,minWidth:0,fontSize:12.5,color:t.t1,fontWeight:600,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const}}>{p.nome}</span>
                  {p.diagnostico?.titulo && <span style={{fontSize:9.5,fontWeight:700,color:cor,background:tint(cor,12),padding:'2px 8px',borderRadius:99,whiteSpace:'nowrap' as const,textTransform:'uppercase' as const}}>{p.diagnostico.titulo}</span>}
                  <span style={{fontSize:14,fontWeight:800,color:cor,fontFamily:FG,minWidth:52,textAlign:'right' as const}}>{ac==null?'—':(Math.round(ac*10)/10)+'%'}</span>
                </div>
              )
            })}
          </div>}
          {/* Picker: grade de TODOS os produtos da loja (com imagem) + seleção */}
          {aberto && <div style={{marginTop:12,paddingTop:12,borderTop:`1px solid ${t.line}`}}>
            <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:10,flexWrap:'wrap' as const}}>
              <input value={buscaProd} onChange={ev=>setBuscaProd(ev.target.value)} placeholder="Buscar produto…"
                style={{flex:1,minWidth:160,fontSize:12.5,padding:'8px 11px',borderRadius:9,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.03)':'#fff',color:t.t1,fontFamily:'inherit'}}/>
              <span style={{fontSize:11.5,color:t.t3}}>{grupoEstado==='ok'?`${sel.size} selecionado${sel.size===1?'':'s'}`:grupoEstado==='lendo'?'lendo o grupo…':'—'}</span>
              <button onClick={()=>salvarProdutos(e.id)} disabled={!podeSalvarGrupo} style={{fontSize:12,fontWeight:700,color:t.dark?'#1c1606':'#3a2a05',background:t.gold,border:'none',borderRadius:9,padding:'8px 15px',cursor:podeSalvarGrupo?'pointer':'default',opacity:podeSalvarGrupo?1:0.6,fontFamily:'inherit'}}>{salvandoProd?'salvando…':'Salvar grupo'}</button>
            </div>
            {erroProd && <div role="alert" style={{fontSize:12,color:t.red,padding:'0 0 8px'}}>{erroProd}</div>}
            {grupoEstado==='erro' && <AvisoErro onAcao={()=>void lerGrupo(e.id)}>Não consegui ler os produtos deste grupo. Para não apagar nada, salvar fica travado até carregar.</AvisoErro>}
            {catEstado==='erro' && <AvisoErro onAcao={lerCatalogo}>Não consegui carregar os produtos da sua loja agora.</AvisoErro>}
            {catEstado==='lendo' && <div style={{fontSize:12,color:t.t3,padding:'6px 0'}}>Carregando seus produtos…</div>}
            {catEstado==='ok' && catalogo.length===0 && <div style={{fontSize:12,color:t.t3,padding:'6px 0'}}>Nenhum produto no estoque FBA.</div>}
            <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fill,minmax(150px,1fr))',gap:8,maxHeight:320,overflowY:'auto' as const}}>
              {cat.map((c:any)=>{const on=sel.has(c.sku);return(
                <button key={c.sku} disabled={grupoEstado!=='ok'} onClick={()=>toggleSku(c.sku)} style={{display:'flex',alignItems:'center',gap:9,textAlign:'left' as const,padding:'8px 10px',borderRadius:10,cursor:'pointer',fontFamily:'inherit',background:on?tint(t.gold,10):(t.dark?'rgba(255,255,255,0.02)':'#FCFCFD'),border:`1.5px solid ${on?t.gold:t.line}`}}>
                  <div style={{width:36,height:36,borderRadius:7,overflow:'hidden',flexShrink:0,background:t.dark?'rgba(255,255,255,0.05)':'#f3f3f7',display:'flex',alignItems:'center',justifyContent:'center'}}>
                    {c.image?<img src={c.image} alt="" style={{width:'100%',height:'100%',objectFit:'cover' as const}}/>:<i className="ti ti-package" style={{fontSize:15,color:t.t3}} aria-hidden="true"/>}
                  </div>
                  <div style={{flex:1,minWidth:0}}>
                    <div style={{fontSize:11.5,fontWeight:600,color:t.t1,lineHeight:1.25,display:'-webkit-box',WebkitLineClamp:2,WebkitBoxOrient:'vertical' as const,overflow:'hidden'}}>{c.name}</div>
                    <div style={{fontSize:9.5,color:c.fulfillable>0?t.t3:t.red,marginTop:2}}>{c.fulfillable>0?`${c.fulfillable} em estoque`:'sem estoque'}</div>
                  </div>
                  {on && <i className="ti ti-circle-check-filled" style={{fontSize:16,color:t.gold,flexShrink:0}} aria-hidden="true"/>}
                </button>
              )})}
            </div>
          </div>}
        </div>
      )})}
    </div>
  )
}

function Ads({m,hide,adsReal,adsConnected,adsLoading,isAdmin,margemAds,realDre,inv}:{m:ProductMetrics[];hide:boolean;adsReal?:any;adsConnected?:boolean|null;adsLoading?:boolean;isAdmin?:boolean;margemAds?:number|null;realDre?:any;inv?:any}){
  const t=useT()
  const [subaba,setSubaba]=useState<'piloto'|'estrategias'|'numeros'>('piloto')   // sub-abas no topo do Ads (estilo m19)
  // Não conectou a conta de Ads ainda
  if(adsConnected===false) return(
    <div style={{background:t.card,border:`1px solid ${t.gold}`,borderRadius:14,padding:'22px 20px',textAlign:'center' as const}}>
      <i className="ti ti-speakerphone" style={{fontSize:28,color:t.gold}} aria-hidden="true"/>
      <div style={{fontSize:15,fontWeight:600,color:t.t1,marginTop:8}}>Conecte sua conta de Ads</div>
      <div style={{fontSize:12.5,color:t.t2,margin:'5px 0 16px'}}>Gasto, ACoS e ROAS reais das suas campanhas Sponsored Products — direto da Amazon.</div>
      <a href="/api/ads/connect" style={{background:t.gold,color:t.dark?'#1c1606':'#3a2a05',fontWeight:600,fontSize:12.5,padding:'10px 18px',borderRadius:9,textDecoration:'none'}}>Conectar Ads</a>
    </div>
  )
  // Barra de sub-abas (m19): Piloto NEO · Estratégias · Campanhas & Números.
  const SUBABAS=[
    {id:'piloto' as const,label:'Piloto NEO',icon:'ti-rocket'},
    {id:'estrategias' as const,label:'Estratégias',icon:'ti-target'},
    {id:'numeros' as const,label:'Campanhas & Números',icon:'ti-table'},
  ]
  const subNav=(
    <div style={{display:'flex',gap:7,flexWrap:'wrap' as const,marginBottom:16,borderBottom:`1px solid ${t.line}`,paddingBottom:10}}>
      {SUBABAS.map(s=>{const on=subaba===s.id;return(
        <button key={s.id} onClick={()=>setSubaba(s.id)}
          style={{display:'flex',alignItems:'center',gap:7,fontSize:12.5,fontWeight:700,padding:'8px 14px',borderRadius:10,cursor:'pointer',fontFamily:'inherit',transition:'all .15s',
            background:on?(t.dark?'rgba(240,180,41,0.12)':'#FFF8E6'):'transparent',border:`1px solid ${on?t.gold:t.line}`,color:on?t.gold:t.t3}}>
          <i className={`ti ${s.icon}`} style={{fontSize:15}} aria-hidden="true"/>{s.label}
        </button>
      )})}
    </div>
  )
  // Estratégias tem dados próprios — funciona mesmo sem o relatório de ads pronto.
  if(subaba==='estrategias') return(<>{subNav}<EstrategiasAds isAdmin={isAdmin}/></>)
  // Piloto e Números precisam do relatório; se ainda gera, mostra o aviso sob a barra.
  if(!adsReal?.ready) return(<>{subNav}
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px 20px',textAlign:'center' as const,color:t.t2,fontSize:12.5}}>
      <i className={`ti ti-${adsLoading?'loader-2':'clock'}`} style={{fontSize:24,color:t.gold,display:'block',marginBottom:8}} aria-hidden="true"/>
      {adsLoading?'Gerando o relatório de ads na Amazon… na 1ª vez leva alguns minutos; depois fica instantâneo (atualiza no fundo).':adsReal?.desatualizado?<>Os anúncios pararam de atualizar{adsReal?.atualizadoAte?` (último dado: ${String(adsReal.atualizadoAte).split('-').reverse().slice(0,2).join('/')})`:''}. A Amazon costuma pedir nova autorização. <a href="/api/ads/connect" style={{color:t.gold,fontWeight:600}}>Reconectar Ads</a> (não apaga nada).</>:'Relatório de ads indisponível no momento. Tente atualizar em instantes.'}
    </div>
  </>)
  /* Catálogo pra foto e nome: quem VENDEU no período (DRE) ∪ quem tem ESTOQUE.
     Produto anunciado que não vendeu não aparece na DRE — e é justamente ele que
     mais interessa numa tela de Ads, porque é onde o dinheiro some sem retorno. */
  const catalogo:AdsProdutoDre[]=(()=>{
    const map=new Map<string,AdsProdutoDre>()
    /* ⚠️ AQUI FICA A RECEITA COM FRETE DE PROPÓSITO (01/09): ela é o DENOMINADOR
       do TACoS por produto (lib/adsMetricas linhasPorProduto). Trocar pra
       `principal` mudaria a métrica de todo mundo sem decisão do João — TACoS e
       "Fat. total" da aba Ads seguem na base recebida até ele decidir (registrado
       no handoff). O resto da Gestão já exibe o valor da venda. */
    for(const p of (realDre?.produtos||[])) map.set(p.sku,{sku:p.sku,asin:p.asin,name:p.name,image:p.image,units:p.units,receita:p.receita})
    for(const it of (inv?.inventario||[])){
      const at=map.get(it.sku)
      if(at){ if(!at.image) at.image=it.image; if(!at.name) at.name=it.name }
      else map.set(it.sku,{sku:it.sku,asin:it.asin,name:it.name,image:it.image,units:0,receita:0})
    }
    return [...map.values()]
  })()
  const linhasCamp=linhasPorCampanha(adsReal.byCampaign||[],catalogo)
  const linhasProd=linhasPorProduto(adsReal.bySku||[],catalogo,periodosCasam(adsReal.period,realDre?.period))
  const fatTotal=Number(realDre?.linhas?.receitaBruta)||0
  // ⚠️ Só divide as duas fontes quando elas falam do MESMO intervalo — ver
  // `periodosCasam`. ACoS e ROAS não precisam disso: saem do mesmo relatório.
  const mesmoPeriodo=periodosCasam(adsReal.period,realDre?.period)
  const tacosConta=mesmoPeriodo?tacos(Number(adsReal.spend)||0,fatTotal):null
  // `metricas.completo` vem do backend: os dias mais velhos do espelho foram
  // gravados antes de pedidos/unidades existirem, e somá-los assim mesmo faria
  // "90 dias" mostrar o número de 31 chamando de total.
  const met=adsReal.metricas
  const parcial=!!met && !met.completo
  const tot=[
    {label:'Gasto',value:brl2(adsReal.spend),icon:'ti-speakerphone',color:t.gold},
    {label:'Vendas por Ads',value:brl2(adsReal.sales),icon:'ti-cash',color:t.grn},
    {label:'TACoS',value:tacosConta!=null?pc(tacosConta):'—',icon:'ti-chart-pie',color:tacosConta==null?t.t3:tacosConta<10?t.grn:tacosConta<20?t.gold:t.red},
    {label:'ACoS',value:pc(adsReal.acos),icon:'ti-target',color:adsReal.acos<20?t.grn:adsReal.acos<30?t.gold:t.red},
    {label:'ROAS',value:(Number(adsReal.roas)||0).toFixed(2)+'x',icon:'ti-rotate-clockwise',color:t.grn},
  ]
  const upd=adsReal.updatedAt?new Date(adsReal.updatedAt):null
  const noteStyle:React.CSSProperties={fontSize:10,color:t.t3,marginTop:5,textAlign:'center' as const,fontFamily:FG,lineHeight:1.3}
  return(<>
    {subNav}
    {subaba==='piloto' && <>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(150px,1fr))',gap:11,marginBottom:16,alignItems:'start'}}>
      {tot.map((k,i)=><div key={i}>
        <KPI {...k} hide={hide}/>
        {k.label==='TACoS'&&tacosConta==null&&<div style={noteStyle}>{mesmoPeriodo?'sem faturamento no período':'o anúncio ainda responde por outro intervalo'}</div>}
      </div>)}
    </div>
    {/* ⭐ O NEO NO COMANDO (08/09): o Piloto entrega as decisões prontas e a
        pessoa só dá o OK. É a estrela da aba agora — o resto virou "detalhes". */}
    <PilotoNeo hide={hide} isAdmin={isAdmin} margem={margemAds} fotos={Object.fromEntries(catalogo.map(c=>[c.sku,{image:c.image,name:c.name}]))}/>
    </>}
    {subaba==='numeros' && <>
    {/* As tabelas que espelham a Amazon — agora numa sub-aba própria (m19). */}
    <div style={{marginTop:2}}>
    {/* ⚠️ Isto era uma faixa de texto corrido numa linha só — o João não
        conseguia ler. Virou três blocos: as duas siglas lado a lado e a régua
        embaixo, que é a parte que muda decisão. */}
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(230px,1fr))',gap:11,marginBottom:12}}>
      {[
        {sigla:'ACoS',oque:'gasto ÷ venda que o anúncio trouxe',mede:'mede o ANÚNCIO'},
        {sigla:'TACoS',oque:'gasto ÷ faturamento inteiro',mede:'mede quanto da OPERAÇÃO o anúncio come'},
      ].map(k=>(
        <div key={k.sigla} style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:11,padding:'11px 13px'}}>
          <div style={{fontFamily:FH,fontSize:13,fontWeight:600,color:t.t1}}>{k.sigla}</div>
          <div style={{fontFamily:'ui-monospace,SFMono-Regular,Menlo,monospace',fontSize:11,color:t.gold,margin:'4px 0 5px'}}>{k.oque}</div>
          <div style={{fontSize:11,color:t.t2,lineHeight:1.5}}>{k.mede}</div>
        </div>
      ))}
      <div style={{background:t.dark?'rgba(240,194,98,0.06)':'rgba(231,184,92,0.09)',border:`1px solid ${t.gold}`,borderRadius:11,padding:'11px 13px'}}>
        <div style={{fontFamily:FH,fontSize:13,fontWeight:600,color:t.gold}}>O ACoS sai da sua margem</div>
        <div style={{fontSize:11.5,color:t.t1,lineHeight:1.55,marginTop:5}}>
          Num produto que deixa <b>20%</b>, um ACoS de <b>20%</b> é venda com <b>lucro zero</b>. A régua é a margem
          do produto: gastar menos da <b>metade</b> dela é saudável, passar dela é prejuízo.
        </div>
        <div style={{fontSize:10.5,color:t.t3,lineHeight:1.5,marginTop:6}}>
          Sem o CMV cadastrado o Oráculo assume 20% de margem — e avisa que assumiu.
        </div>
      </div>
    </div>
    {parcial && (
      <div style={{background:t.dark?'rgba(240,180,41,0.07)':'#FFFDF5',border:`1px solid ${t.gold}`,borderRadius:11,padding:'10px 13px',margin:'0 0 12px',fontSize:11.5,color:t.t2,lineHeight:1.55}}>
        <b style={{color:t.gold}}>Pedidos e unidades ainda não cobrem o período inteiro.</b> A Amazon só reescreve os
        últimos 31 dias sozinha — {met.diasComMetrica} de {met.diasAtivos} dias com anúncio já têm o dado.
        Gasto, vendas, ACoS e ROAS estão completos; as colunas de pedido e unidade aparecem como “—” onde falta.
      </div>
    )}
    <Table minWidth={980} head={[{label:'Campanha',w:'26%'},{label:'Produto anunciado',w:'20%'},{label:'Gasto',right:true},{label:'Vendas',right:true},{label:'Pedidos',right:true},{label:'Conversão',right:true},{label:'ROAS',right:true},{label:'ACoS',right:true}]}>
      {linhasCamp.map((c,i)=>(<tr key={i}>
        <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,fontSize:13,color:t.t1,fontWeight:500,whiteSpace:'nowrap' as const,overflow:'hidden',textOverflow:'ellipsis'}}>{c.campaign}</td>
        <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`}}><ProdutosDaCampanha produtos={c.produtos}/></td>
        <NumTd hide={hide}>{brl2(c.spend)}</NumTd><NumTd hide={hide}>{brl2(c.sales)}</NumTd>
        <NumTd color={t.t2}>{c.pedidos!=null?c.pedidos:'—'}</NumTd>
        <NumTd color={t.t2}>{c.conversao!=null?pc(c.conversao):'—'}</NumTd>
        <NumTd>{c.roas!=null?c.roas.toFixed(1)+'x':'—'}</NumTd>
        <PillTd><Pill kind={c.acos==null?'red':c.acos<20?'grn':c.acos<30?'gold':'red'}>{c.acos!=null?pc(c.acos):'—'}</Pill></PillTd>
      </tr>))}
    </Table>
    {/* ── POR PRODUTO — a leitura do Gestor Seller, do lado da de campanha ──── */}
    {linhasProd.length>0 && (<>
      <div style={{fontFamily:FG,fontSize:15,fontWeight:600,color:t.t1,margin:'22px 0 8px'}}>Por produto anunciado</div>
      <Hint>Quanto cada produto custou de anúncio e o que ele devolveu — inclusive o que a campanha não mostra: o <b>faturamento total</b> dele e quanto vendeu <b>sem anúncio</b>.</Hint>
      <Table minWidth={1120} head={[{label:'Produto',w:'24%'},{label:'Custo Ads',right:true},{label:'Fat. Ads',right:true},{label:'Un. Ads',right:true},{label:'Un. orgânicas',right:true},{label:'Fat. total',right:true},{label:'Conversão',right:true},{label:'ROAS',right:true},{label:'TACoS',right:true},{label:'ACoS',right:true}]}>
        {linhasProd.map((p,i)=>(<tr key={i}>
          <ProdCell p={{id:p.sku,image:p.image,name:p.name,sku:p.sku}} blur={(p as any).demoBlur ?? hide}/>
          <NumTd color={t.gold} hide={hide}>{brl2(p.custoAds)}</NumTd>
          <NumTd color={t.grn} hide={hide}>{brl2(p.fatAds)}</NumTd>
          <NumTd color={t.t2}>{p.unAds!=null?p.unAds:'—'}</NumTd>
          <NumTd color={t.t2}>{p.unOrganicas!=null?p.unOrganicas:'—'}</NumTd>
          <NumTd hide={hide}>{p.fatTotal!=null&&p.fatTotal>0?brl2(p.fatTotal):'—'}</NumTd>
          <NumTd color={t.t2}>{p.conversao!=null?pc(p.conversao):'—'}</NumTd>
          <NumTd>{p.roas!=null?p.roas.toFixed(1)+'x':'—'}</NumTd>
          <PillTd><Pill kind={p.tacos==null?'red':p.tacos<10?'grn':p.tacos<20?'gold':'red'}>{p.tacos!=null?pc(p.tacos):'—'}</Pill></PillTd>
          <PillTd><Pill kind={p.acos==null?'red':p.acos<20?'grn':p.acos<30?'gold':'red'}>{p.acos!=null?pc(p.acos):'—'}</Pill></PillTd>
        </tr>))}
      </Table>
      {(Number(adsReal.adsNaoAtribuido)||0)>0.005 && (
        <div style={{fontSize:10.5,color:t.t3,marginTop:8}}>
          {brl2(adsReal.adsNaoAtribuido)} de gasto que nenhum produto reivindica (Sponsored Brands e campanha sem produto ativo)
          ficam fora desta tabela — espalhar entre os produtos seria rateio.
        </div>
      )}
    </>)}
    {upd && <div style={{fontSize:10.5,color:t.t3,marginTop:10,display:'flex',gap:6,alignItems:'center'}}>
      <i className="ti ti-refresh" style={{fontSize:12}} aria-hidden="true"/>Atualizado {upd.toLocaleString('pt-BR')} · dado real da Advertising API{adsReal.stale?' · revalidando no fundo':''}
    </div>}
    </div>
    </>}
    {/* Painel antigo ADMIN·GERENCIAR CAMPANHAS removido (08/09): o Piloto NEO
        substituiu com folga (recomendações acionáveis + meta pela margem real).
        A definição de AdsAdmin fica no arquivo caso o pausar-campanha/orçamento
        precise migrar pro Piloto depois. */}
  </>)
}
/* ── ADMIN · ARMAZENAGEM POR SKU ─────────────────────────────────────────────
   O relatório mensal da Amazon é a fonte da armazenagem por produto, e ele chega
   com o cabeçalho que a Amazon quiser: hífen, underscore ou traduzido. Um botão
   aqui vale mais que uma linha de curl porque a informação que importa —
   `colunasNaoReconhecidas` — é justamente a que não aparece em log nenhum sem
   alguém ir olhar. É o antídoto do `ship-price`, que zerou 24 meses de frete em
   silêncio por uma chave com o nome errado. */
function ArmazenagemAdmin({fonte}:{fonte?:any}){
  const t=useT()
  const [st,setSt]=useState<{loading:boolean;data:any}|null>(null)
  const [meses,setMeses]=useState(3)
  async function rodar(){
    setSt({loading:true,data:null})
    try{
      const r=await fetch(`/api/amazon/storage-sync?meses=${meses}`,{method:'POST'})
      setSt({loading:false,data:await r.json()})
    }catch{ setSt({loading:false,data:{ok:false,erro:'sem resposta do servidor'}}) }
  }
  const d=st?.data
  const naoReconhecidas:string[]=Array.isArray(d?.colunasNaoReconhecidas)?d.colunasNaoReconhecidas:[]
  return(
    <div style={{marginTop:22,padding:'14px 16px',borderRadius:12,border:`1px dashed ${t.line2}`,background:t.dark?'rgba(255,255,255,0.02)':'#FAFAFA'}}>
      <div style={{fontSize:10.5,fontWeight:700,color:t.t3,letterSpacing:.4,textTransform:'uppercase' as const,marginBottom:8}}>
        Admin · Armazenagem por SKU
      </div>
      <div style={{fontSize:11.5,color:t.t2,lineHeight:1.6,marginBottom:11}}>
        Baixa o relatório mensal de tarifa de armazenagem da Amazon e grava por produto. A tarifa é mensal —
        o Oráculo já faz isso 1x por dia sozinho. Este botão serve pra rodar agora e, principalmente, pra
        conferir se o <b>nome da coluna</b> do relatório foi reconhecido.
      </div>
      {/* Estado atual, direto do payload da DRE: diz se a Gestão está medindo. */}
      {fonte && (
        <div style={{fontSize:11,color:t.t2,lineHeight:1.6,marginBottom:11,paddingLeft:10,borderLeft:`2px solid ${fonte.medido?t.grn:fonte.isenta?t.gold:t.line2}`}}>
          {fonte.isenta
            ? <>No período que está na tela: <b style={{color:t.gold}}>armazenagem ISENTA</b> — o repasse não cobra nada.
                O relatório mede <b>{brl2(fonte.economiaNoPeriodo||0)}</b> que você deixou de pagar.
                <br/><span style={{color:t.t3}}>{fonte.motivo}</span></>
            : fonte.medido
            ? <>No período que está na tela: <b style={{color:t.grn}}>medindo</b> · {brl2(fonte.total||0)} no total,
                {' '}{brl2(fonte.atribuido||0)} atribuídos a produtos{(fonte.naoAtribuido||0)>0.005?<>, {brl2(fonte.naoAtribuido)} sem dono</>:null}
                {fonte.parcial?<> · <b>proporcional aos dias</b> (o período não cobre o mês inteiro)</>:null}
                {Array.isArray(fonte.meses)&&fonte.meses.length?<> · meses: {fonte.meses.join(', ')}</>:null}
                {Array.isArray(fonte.asinsAmbiguos)&&fonte.asinsAmbiguos.length
                  ? <><br/><span style={{color:t.gold}}>{fonte.asinsAmbiguos.length===1?'1 ASIN com SKU duplicado ficou fora':`${fonte.asinsAmbiguos.length} ASINs com SKU duplicado ficaram fora`}</span> — dividir seria rateio, atribuir aos dois contaria a mesma tarifa duas vezes.</>
                  : null}</>
            : <>No período que está na tela: <b>sem medição</b> — a armazenagem segue como custo fixo.
                {/* O motivo importa: "sem medição" por falta de sync e "sem medição"
                    porque o repasse do período não cobrou armazenagem são coisas
                    diferentes, e a segunda não se resolve sincronizando. */}
                {fonte.motivo
                  ? <><br/><span style={{color:t.t3}}>{fonte.motivo}</span>
                      {(fonte.totalMedidoNoRelatorio||0)>0 && <><br/><span style={{color:t.t3}}>O relatório tem {brl2(fonte.totalMedidoNoRelatorio)} medidos nos meses deste período — o que falta é a cobrança aparecer no repasse.</span></>}</>
                  : <> Rode o sync abaixo.</>}</>}
        </div>
      )}
      <div style={{display:'flex',alignItems:'center',gap:9,flexWrap:'wrap' as const}}>
        <button onClick={rodar} disabled={st?.loading}
          style={{background:t.gold,color:t.dark?'#1c1606':'#3a2a05',border:'none',borderRadius:9,padding:'9px 14px',fontSize:12,fontWeight:700,cursor:st?.loading?'wait':'pointer',fontFamily:'inherit',opacity:st?.loading?.6:1}}>
          {st?.loading?'Baixando o relatório…':'Sincronizar agora'}
        </button>
        <label style={{fontSize:11.5,color:t.t2,display:'flex',alignItems:'center',gap:6}}>
          meses
          <input type="number" min={0} max={12} value={meses} onChange={e=>setMeses(Math.max(0,Math.min(12,parseInt(e.target.value)||0)))}
            style={{width:56,padding:'6px 8px',borderRadius:7,border:`1px solid ${t.line2}`,background:'transparent',color:t.t1,fontFamily:'inherit',fontSize:12}}/>
        </label>
        {st?.loading && <span style={{fontSize:11,color:t.t3}}>a Amazon leva de segundos a alguns minutos por mês pedido</span>}
      </div>
      {d && (
        <div style={{marginTop:12,fontSize:11.5,lineHeight:1.6}}>
          {/* ⭐ O caso que este botão existe pra revelar. */}
          {naoReconhecidas.length>0 ? (
            <div style={{padding:'10px 12px',borderRadius:9,background:'rgba(248,113,113,0.10)',color:t.red}}>
              <b>O relatório veio com dados e nenhuma coluna de tarifa foi reconhecida.</b><br/>
              <span style={{color:t.t2}}>Manda esta lista pro suporte — o nome real da coluna está aqui:</span>
              <div style={{marginTop:7,fontFamily:'ui-monospace,monospace',fontSize:10.5,color:t.t1,wordBreak:'break-all' as const}}>
                {naoReconhecidas.join(' · ')}
              </div>
            </div>
          /* ⚠️ SUCESSO NÃO SE PRESUME. Este ramo era `d.ok===false || d.erro`, e o
             proxy responde `{error}` (não `erro`) em 401/403/500 — então uma falha
             de autorização caía no ramo de baixo e a tela dizia "nenhuma linha, NÃO
             É ERRO". Tranquilizar o dono sobre uma chamada que falhou é a mesma
             doença do `ship-price` com outra roupa: só que aqui eu mesmo escrevi a
             frase que mentia. Agora só é sucesso o que se declara sucesso. */
          ) : (d.ok!==true || d.error || d.erro) ? (
            <div style={{padding:'10px 12px',borderRadius:9,background:'rgba(248,113,113,0.10)',color:t.red}}>
              <b>A chamada não completou.</b> <span style={{color:t.t2}}>{String(d.error||d.erro||'resposta inesperada do servidor')}</span>
            </div>
          ) : (d.linhas||0)>0 ? (
            <div style={{padding:'10px 12px',borderRadius:9,background:'rgba(52,211,153,0.10)',color:t.grn}}>
              <b>{d.linhas} linha(s) gravada(s)</b>{Array.isArray(d.meses)&&d.meses.length?<span style={{color:t.t2}}> · meses: {d.meses.join(', ')}</span>:null}
              <div style={{color:t.t2,marginTop:4}}>Recarregue a Gestão pra ver a armazenagem no card de cada produto.</div>
            </div>
          ) : (
            <div style={{padding:'10px 12px',borderRadius:9,background:t.dark?'rgba(255,255,255,0.04)':'#F1F5F9',color:t.t2}}>
              Nenhuma linha de armazenagem gravada. Veja abaixo o que a Amazon respondeu em cada tentativa —
              <b> cancelado</b> significa janela sem dado (é resposta dela, não falha nossa).
            </div>
          )}
          {/* ⚠️ O DIAGNÓSTICO APARECE SEMPRE. Antes os erros por mês morriam num
              console.warn do servidor e a resposta trazia só `linhas: 0`, que a tela
              traduzia como "não é erro" — quatro falhas da Amazon viravam uma frase
              tranquilizadora. O que ela respondeu tem que chegar em quem decide. */}
          {Array.isArray(d.diagnostico) && d.diagnostico.length>0 && (
            <div style={{marginTop:10,border:`1px solid ${t.line}`,borderRadius:9,overflow:'hidden'}}>
              {d.diagnostico.map((x:any,i:number)=>{
                const cor = x.status==='ok'?t.grn : x.status==='erro'?t.red : x.status==='nao-reconhecido'?t.gold : t.t3
                return(
                  <div key={i} style={{padding:'7px 11px',borderTop:i?`1px solid ${t.line}`:'none',display:'flex',gap:9,alignItems:'baseline',flexWrap:'wrap' as const}}>
                    <span style={{fontFamily:'ui-monospace,monospace',fontSize:10.5,color:t.t2,minWidth:150}}>{x.via}</span>
                    <b style={{fontSize:10.5,color:cor,textTransform:'uppercase' as const,letterSpacing:.3}}>{x.status}</b>
                    {x.linhasGravadas>0 && <span style={{fontSize:10.5,color:t.t2}}>{x.linhasGravadas} gravada(s)</span>}
                    {x.linhasBrutas!==undefined && <span style={{fontSize:10.5,color:t.t3}}>{x.linhasBrutas} linha(s) brutas</span>}
                    {x.detalhe && <span style={{fontSize:10.5,color:t.t3,flex:1,minWidth:200,wordBreak:'break-word' as const}}>{x.detalhe}</span>}
                    {Array.isArray(x.colunas)&&x.colunas.length>0 && <span style={{fontSize:10,color:t.gold,fontFamily:'ui-monospace,monospace',flex:1,minWidth:200,wordBreak:'break-all' as const}}>{x.colunas.join(' · ')}</span>}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function Analitico({realDre,hide,connected,mockM,costs={},imposto=0,adsReal}:{realDre?:any;hide:boolean;connected?:boolean|null;mockM?:ProductMetrics[];costs?:Record<string,number>;imposto?:number;adsReal?:any}){
  const t=useT()
  if(connected && !realDre) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Carregando dados da Amazon…</div>
  if(realDre){
    const produtos:any[] = realDre.produtos||[]
    const reembolsos:any[] = realDre.reembolsos||[]
    // reembolsos agregados por SKU (p/ coluna da tabela geral)
    const refBySku:Record<string,{units:number;valor:number}> = {}
    for(const r of reembolsos){ const a=refBySku[r.sku]||(refBySku[r.sku]={units:0,valor:0}); a.units+=r.units||0; a.valor+=r.valor||0 }
    const totalDev = reembolsos.reduce((s,r)=>s+(r.valor||0),0)
    const totalDevUn = reembolsos.reduce((s,r)=>s+(r.units||0),0)
    // ⭐ Total do período na régua do VALOR DA VENDA (principal) quando disponível.
    const receitaTotal = produtos.reduce((s,p)=>s+((p.principal ?? p.receita)||0),0)
    const unidadesTotal = produtos.reduce((s,p)=>s+(p.units||0),0)
    // Mesma fonte única do modal / Top 15 / Curva ABC. ⚠️ Antes esta aba exibia a
    // coluna "Reembolsos" ao lado de um "Lucro bruto" que ignorava esse mesmo
    // reembolso — na MESMA linha da tabela.
    const L=realDre.linhas||{}
    const rows=[...produtos].sort((a:any,b:any)=>(b.receita||0)-(a.receita||0)).map((p:any)=>{
      const M=margemDoProduto({linhas:L,produto:p,reembolsos:realDre?.reembolsos,
        custoUnit:costs[p.sku]||0,imposto,ads:adsDoProduto(adsReal,p.sku,p.asin).valor})
      const units=p.units||0
      // ⭐ Receita/ticket/share exibidos = VALOR DA VENDA (principal, fallback régua antiga).
      return {p,receita:(M.principal ?? M.receitaLiquida),units,
        ticket:units>0?((M.principal ?? M.receitaBruta))/units:0,
        shareRec:receitaTotal>0?((M.principal ?? M.receitaBruta))/receitaTotal*100:0,
        custoTotal:M.cmv,temCusto:M.temCusto,
        // Margem ANTES do ads, pra parear com o Lucro (antes do ads) e com a
        // margemMedia ponderada logo abaixo — que também usa o lucro antes do ads.
        lucro:M.lucroAntesAds,margem:(M.lucroAntesAds!=null&&M.receitaLiquida>0)?M.lucroAntesAds/M.receitaLiquida*100:null,
        // base da MARGEM MÉDIA (métrica): receita líquida — a mesma da margem por linha.
        recLiq:M.receitaLiquida,
        ref:refBySku[p.sku]||{units:0,valor:0}}
    })
    const comCusto=rows.filter(r=>r.temCusto&&r.lucro!==null)
    // ⚠️ Denominador da margem média = receita LÍQUIDA (mesma base da margem por
    // linha) — NÃO o valor-da-venda exibido, senão a média discorda das linhas.
    const recCusto=comCusto.reduce((s,r)=>s+r.recLiq,0)
    const margemMedia = recCusto>0 ? comCusto.reduce((s,r)=>s+(r.lucro||0),0)/recCusto*100 : null
    if(produtos.length===0 && reembolsos.length===0)
      return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Nenhuma venda no período selecionado — nada para analisar por aqui.</div>
    const Chip=({label,value,color}:{label:string;value:string;color?:string})=>(
      <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:11,padding:'9px 14px',display:'flex',flexDirection:'column' as const,gap:3,minWidth:130,flex:'1 1 130px'}}>
        <span style={{fontSize:10,color:t.t3,fontFamily:FG,fontWeight:600,textTransform:'uppercase' as const,letterSpacing:'0.05em'}}>{label}</span>
        <span style={{fontSize:15,fontWeight:700,fontFamily:FG,color:color||t.t1,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>{value}</span>
      </div>
    )
    return(<>
      <Hint>Analítico geral do período · desempenho por produto com ticket médio, participação na receita e reembolsos.</Hint>
      {/* Mini-KPIs do período */}
      <div style={{display:'flex',gap:11,flexWrap:'wrap' as const,marginBottom:16}}>
        <Chip label="Receita do período" value={brl2(receitaTotal)} color={t.t1}/>
        <Chip label="Unidades" value={String(unidadesTotal)}/>
        <Chip label="Produtos vendidos" value={String(produtos.length)}/>
        <Chip label="Reembolsos" value={`${totalDevUn} un · ${brl2(totalDev)}`} color={totalDev>0?t.red:t.t1}/>
        <Chip label="Margem média" value={margemMedia!=null?pc(margemMedia):'—'} color={margemMedia!=null?(margemMedia>=0?t.grn:t.red):t.t3}/>
      </div>
      {margemMedia==null && <div style={{fontSize:10.5,color:t.t3,marginBottom:14,fontFamily:FG}}>Margem média aparece quando você informa os custos (CMV) em Gerenciamento.</div>}
      {/* Tabela por produto (receita DESC) */}
      {produtos.length===0 ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG,marginBottom:22}}>Nenhuma venda no período selecionado.</div>
      ) : (
        <Table head={[
          {label:'Produto',w:'24%'},{label:'Unid.',right:true},{label:'Receita',right:true},{label:'Ticket médio',right:true},
          {label:'% da receita',right:true},{label:'Custo total',right:true},{label:'Lucro bruto',right:true},{label:'Margem',right:true},{label:'Reembolsos',right:true},
        ]}>
          {rows.map((r,i)=>(
            <tr key={i}>
              <ProdCell p={{id:r.p.sku,image:r.p.image,name:r.p.name||r.p.sku,sku:r.p.sku}} blur={r.p.demoBlur ?? hide}/>
              <NumTd>{r.units}</NumTd>
              <NumTd strong hide={hide}>{brl2(r.receita)}</NumTd>
              <NumTd hide={hide}>{brl2(r.ticket)}</NumTd>
              <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`,textAlign:'right'}}>
                <div style={{fontSize:12,fontFamily:FG,fontWeight:600,color:t.t2,fontVariantNumeric:'tabular-nums'}}>{r.shareRec.toFixed(1).replace('.',',')}%</div>
                <div style={{height:3,borderRadius:2,background:t.dark?'rgba(255,255,255,0.08)':'#EFF1F4',marginTop:4,overflow:'hidden'}}>
                  <div style={{width:`${Math.min(100,Math.max(0,r.shareRec))}%`,height:'100%',borderRadius:2,background:t.vio}}/>
                </div>
              </td>
              <NumTd color={r.temCusto?t.gold:t.t3} hide={hide}>{r.temCusto?brl2(r.custoTotal):'—'}</NumTd>
              <NumTd color={r.temCusto&&r.lucro!==null?(r.lucro>=0?t.grn:t.red):t.t3} hide={hide}>{r.temCusto&&r.lucro!==null?brl2(r.lucro):'—'}</NumTd>
              <PillTd>{r.temCusto&&r.margem!==null?<Pill kind={r.margem>20?'grn':r.margem>0?'gold':'red'}>{pc(r.margem)}</Pill>:<span style={{fontSize:11,color:t.t3}}>—</span>}</PillTd>
              <NumTd color={r.ref.units>0?t.red:t.t3} hide={hide}>{r.ref.units>0?`${r.ref.units} un · ${brl2(r.ref.valor)}`:'0'}</NumTd>
            </tr>
          ))}
        </Table>
      )}
      {produtos.length>0 && <div style={{fontFamily:FG,fontSize:10.5,color:t.t3,marginTop:8}}>Custo total, lucro e margem usam o CMV informado em Gerenciamento + comissão/FBA rateados por faturamento.</div>}
      {/* Detalhe: reembolsos por produto (seção existente) */}
      <div style={{fontFamily:FG,fontSize:15,fontWeight:600,color:t.t1,margin:'22px 0 8px'}}>Reembolsos por produto</div>
      <Hint>Base de repasse · acha o que vende mas volta. Total devolvido no período: <b style={{color:t.red}}>{brl2(totalDev)}</b></Hint>
      {reembolsos.length===0 ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Nenhuma devolução no período selecionado. 🎉</div>
      ) : (
        <Table head={[{label:'Produto',w:'46%'},{label:'Devolvidas',right:true},{label:'R$ devolvido',right:true},{label:'Taxa devol.',right:true}]}>
          {reembolsos.map((r,i)=>{
            const vendidas=produtos.find((p:any)=>p.sku===r.sku)?.units||0
            const taxa=vendidas>0?(r.units/vendidas*100):0
            return(<tr key={i}>
              <ProdCell p={{id:r.sku,image:r.image,name:r.name||r.sku,sku:r.sku}}/>
              <NumTd>{r.units} un</NumTd>
              <NumTd color={t.red} hide={hide}>{brl2(r.valor)}</NumTd>
              <PillTd>{vendidas>0?<Pill kind={taxa<5?'grn':taxa<15?'gold':'red'}>{pc(taxa)}</Pill>:<span style={{fontSize:11,color:t.t3}}>—</span>}</PillTd>
            </tr>)
          })}
        </Table>
      )}
    </>)
  }
  void mockM
  return connected===false ? <ConnectEmpty/> : <LoadingBox/>   // não conectado → vazio (sem mock)
}
function Gerenciamento({realDre,inv,costs,extras,onCost,onExtra,mockM,hide,connected,imposto=0,onImposto,isAdmin,custosProntos,impostoPronto,situacao}:{custosProntos:boolean;impostoPronto:boolean;situacao:string;realDre?:any;inv?:any;costs:Record<string,number>;extras:Record<string,number>;onCost:(sku:string,v:number)=>void;onExtra:(sku:string,v:number)=>void;mockM:ProductMetrics[];hide:boolean;connected?:boolean|null;imposto?:number;onImposto?:(v:number)=>void;isAdmin?:boolean}){
  const t=useT()
  void mockM
  if(connected===false) return <ConnectEmpty texto="Conecte sua conta Amazon para informar o custo dos seus produtos."/>
  if(!realDre) return <LoadingBox/>

  // ── A LISTA = quem VENDEU no período ∪ quem tem ESTOQUE FBA ──────────────
  // Antes só listava quem vendeu no período. Efeito colateral (reportado pelo
  // João): produto novo, ou parado sem venda no dia, não tinha ONDE cadastrar o
  // custo — e o "Capital em estoque" do Estoque FBA saía subestimado, avisando
  // "N SKUs sem custo não somados" sem dar como resolver. Agora o seller
  // cadastra o custo assim que o produto entra no estoque.
  const vendidos = (realDre.produtos||[]) as any[]
  const estoque = (inv?.inventario||[]) as any[]
  const porSku = new Map<string,any>()
  for(const p of vendidos) porSku.set(p.sku,{sku:p.sku,name:p.name,image:p.image,units:p.units||0,receita:(p.principal ?? p.receita)||0,emEstoque:0})
  for(const it of estoque){
    const emEstoque=(it.fulfillable||0)+(it.inbound||0)+(it.reserved||0)
    const atual=porSku.get(it.sku)
    if(atual) atual.emEstoque=emEstoque
    else porSku.set(it.sku,{sku:it.sku,name:it.name,image:it.image,units:0,receita:0,emEstoque})
  }
  // Quem vendeu primeiro (maior receita), depois quem só tem estoque parado.
  const prods=[...porSku.values()].sort((a,b)=> (b.units-a.units) || (b.receita-a.receita) || (b.emEstoque-a.emEstoque))
  if(!prods.length) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Nenhum produto vendido no período nem em estoque FBA.</div>
  const cmvTotal=prods.reduce((sum,p)=>sum+p.units*((costs[p.sku]||0)+(extras[p.sku]||0)),0)
  const semCustoQtd=!custosProntos?0:prods.filter(p=>((p.units||0)>0||(p.emEstoque||0)>0) && !((costs[p.sku]||0)>0)).length
  const inp:React.CSSProperties={width:84,background:t.dark?'rgba(255,255,255,0.05)':'#FFFFFF',border:`1px solid ${t.line2}`,borderRadius:7,color:t.t1,fontSize:12.5,fontWeight:600,padding:'6px 8px',fontFamily:'inherit',outline:'none',textAlign:'right'}
  return(<>
    <Hint>Informe o custo unitário de cada produto — <b>os que você vendeu e os que estão em estoque</b>. É o que falta pro Oráculo calcular o seu <b>lucro real</b>: a Amazon não sabe quanto você paga. Em <b>Custos extras</b> vai o que você gasta por unidade além do produto (prep center, etiqueta, embalagem, frete de entrada). Os que ainda faltam estão marcados em <b style={{color:t.gold}}>dourado</b>.{semCustoQtd>0 && <> Faltam <b style={{color:t.gold}}>{semCustoQtd}</b>.</>}</Hint>
    {/* Alíquota de imposto — dedução % sobre a receita em todas as abas (Simples/DAS, etc.) */}
    <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:12,padding:'12px 16px',marginBottom:14,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap' as const}}>
      <div style={{minWidth:0}}>
        <div style={{fontSize:12.5,fontWeight:600,color:t.t1}}>Alíquota de imposto (%)</div>
        <div style={{fontSize:10.5,color:t.t3,marginTop:2}}>Ex.: alíquota do Simples/DAS sobre a receita. Entra como dedução no lucro e na margem de todas as abas. Deixe 0 se não quiser considerar.</div>
      </div>
      <input type="number" min={0} max={100} step={0.1} value={imposto||''} disabled={!impostoPronto} placeholder={impostoPronto?'0':'…'} onChange={e=>onImposto?.(Math.max(0,Math.min(100,parseFloat(e.target.value)||0)))} style={{...inp,width:96}}/>
    </div>
    <Table head={[{label:'Produto',w:'34%'},{label:'Un. vendidas',right:true},{label:'Em estoque',right:true},{label:'Receita',right:true},{label:'Custo unit.',right:true},{label:'Custos extras',right:true},{label:'CMV',right:true}]}>
      {prods.map((p)=>{
        const cost=costs[p.sku]||0
        const extra=extras[p.sku]||0
        const cmv=p.units*(cost+extra)
        // Destaca quem PRECISA de custo: vendeu OU tem estoque parado. Antes só
        // olhava venda — e produto em estoque sem custo é justamente o que
        // desanda o "Capital em estoque".
        const falta=custosProntos && ((p.units||0)>0||(p.emEstoque||0)>0) && cost<=0
        return(
          <tr key={p.sku} style={falta?{background:t.dark?'rgba(240,180,41,0.055)':'#FFFDF5'}:undefined}>
            <td style={{padding:'9px 8px',borderTop:`1px solid ${t.line}`}}>
              <div style={{display:'flex',alignItems:'center',gap:10,minWidth:0}}>
                <Thumb p={{id:p.sku,name:p.name||p.sku,image:p.image}}/>
                <div style={{minWidth:0}}>
                  <div style={{fontSize:12.5,fontWeight:500,color:t.t1,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{p.name||p.sku}</div>
                  <div style={{fontSize:10,color:t.t3,marginTop:1}}>{p.sku}</div>
                </div>
              </div>
            </td>
            <NumTd>{p.units||'—'}</NumTd>
            <NumTd>{p.emEstoque||'—'}</NumTd>
            <NumTd hide={hide}>{p.receita>0?brl2(p.receita):'—'}</NumTd>
            <PillTd><input type="number" min={0} step={0.5} value={cost||''} disabled={!custosProntos} placeholder={!custosProntos?'…':falta?'informe':'0,00'} onChange={e=>onCost(p.sku,parseFloat(e.target.value)||0)}
              style={falta?{...inp,border:`1px solid ${t.gold}`,boxShadow:`0 0 0 3px ${t.dark?'rgba(240,180,41,0.10)':'rgba(240,180,41,0.14)'}`}:inp}/></PillTd>
            <PillTd><input type="number" min={0} step={0.5} value={extra||''} disabled={!custosProntos} placeholder={custosProntos?'0,00':'…'} onChange={e=>onExtra(p.sku,parseFloat(e.target.value)||0)} style={inp}/></PillTd>
            <NumTd color={t.gold} hide={hide}>{cmv>0?brl2(cmv):'—'}</NumTd>
          </tr>
        )
      })}
    </Table>
    <div style={{display:'flex',justifyContent:'flex-end',alignItems:'baseline',gap:8,marginTop:12,fontSize:13}}>
      <span style={{color:t.t2,fontWeight:500}}>Custo total do período (produto + extras)</span>
      <span style={{color:t.gold,fontWeight:700,fontFamily:FG,filter:hide?'blur(6px)':'none'}}>{custosProntos?brl2(cmvTotal):'—'}</span>
    </div>
    <div style={{fontSize:11,color:t.t3,marginTop:8}}>{situacao} · <b>Custo unit. + Custos extras</b> entram juntos no lucro, margem, ROI, MPA, Curva ABC e no capital em estoque · volte ao Resumo pra ver os números reais.</div>
    {isAdmin && <ArmazenagemAdmin fonte={realDre?.armazenagemFonte}/>}
  </>)
}
function Fulfillment({inv,realDre,connected,mockM,costs={},hide}:{inv?:any;realDre?:any;connected?:boolean|null;mockM?:ProductMetrics[];costs?:Record<string,number>;hide:boolean}){
  const t=useT()
  if(connected){
    if(!inv) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Carregando estoque FBA da Amazon…</div>
    const itens:any[] = inv.inventario||[]
    // velocidade de venda (un/dia) pelo período atual p/ estimar cobertura
    const vendaPorSku:Record<string,number> = {}
    for(const p of (realDre?.produtos||[])) vendaPorSku[p.sku]=p.units
    const from=realDre?.period?.from, to=realDre?.period?.to
    const days = from&&to ? Math.max(1,Math.round((Date.parse(to)-Date.parse(from))/86400000)) : 30
    /* ── KPIs do estoque (topo) ────────────────────────────────────────────────
     *
     * 🚨 A "Venda projetada" era o PREÇO MÉDIO DO PERÍODO (receita ÷ unidades da
     * DRE) × unidades em estoque. Com o filtro em "Hoje" — que é o padrão da
     * tela — só quem vendeu HOJE tinha preço, e todo o resto do estoque sumia da
     * conta: a tela do João mostrava R$ 8.341 de um estoque de R$ 30.141, com
     * "7 SKUs sem preço no período não somados" como se fosse detalhe. Não era
     * detalhe: era quase todo o estoque. E o número que sobrava também não era o
     * preço do produto, era a média de quanto ele saiu (com cupom, com frete
     * grátis, com preço antigo) no recorte que o usuário clicou.
     *
     * Agora é o PREÇO DO ANÚNCIO × unidades disponíveis, que é a pergunta que a
     * tela faz: "quanto vale o que eu tenho no armazém se vender pelo preço de
     * hoje?". O preço vem da Listings API pelo backend e não depende de filtro
     * nenhum — igual à cobertura, que já tinha saído do período pelo mesmo
     * motivo. */
    const {unidades:unidadesEstoque,custoTotal:capital,valorVenda:vendaProj,liquido,semPreco,semCusto}
      = totaisDoEstoque(itens,costs,!!inv.taxasCompletas)
    const noteStyle:React.CSSProperties={fontSize:10,color:t.t3,marginTop:5,textAlign:'center' as const,fontFamily:FG,lineHeight:1.3}
    // 9 colunas: sem min-width o `tableLayout:fixed` espreme tudo em tela média,
    // como já aconteceu na Curva ABC. Com ele, a tabela ROLA em vez de esmagar.
    const LARGURA_MIN=1020
    return(<>
      {!inv.error && (
        <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(200px,1fr))',gap:13,marginBottom:16,alignItems:'start'}}>
          <div>
            <KPI label="Unidades em estoque" value={String(unidadesEstoque)} color={t.blue} hide={hide}/>
          </div>
          <div>
            <KPI label="Custo total em estoque" value={capital!=null?brl2(capital):'—'} color={t.gold} hide={hide}/>
            {capital==null && <div style={noteStyle}>Defina os custos em Gerenciamento</div>}
            {capital!=null && semCusto>0 && <div style={noteStyle}>{semCusto} SKU{semCusto>1?'s':''} sem custo não somado{semCusto>1?'s':''}</div>}
          </div>
          <div>
            <KPI label="Valor previsto de venda" value={vendaProj!=null?brl2(vendaProj):'—'} color={t.grn} hide={hide}/>
            {vendaProj==null && <div style={noteStyle}>buscando o preço dos seus anúncios na Amazon</div>}
            {vendaProj!=null && semPreco>0 && <div style={noteStyle}>{semPreco} SKU{semPreco>1?'s':''} sem anúncio ativo não somado{semPreco>1?'s':''}</div>}
          </div>
          <div>
            <KPI label="Líq. Marketplace previsto" value={liquido!=null?brl2(liquido):'—'} color={t.blue} hide={hide}/>
            <div style={noteStyle}>{liquido!=null?'já sem comissão e tarifa FBA da Amazon':'medindo a tarifa dos produtos — volte em alguns minutos'}</div>
          </div>
        </div>
      )}
      <Hint>Estoque FBA real · <b>valor de venda</b> pelo preço do anúncio × disponíveis · <b>valor de mercadoria</b> pelo seu CMV × disponíveis · cobertura pela velocidade dos últimos 14 dias. Nenhum dos dois depende do período selecionado.</Hint>
      {inv.error ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Estoque FBA temporariamente indisponível (verificando permissão da API).</div>
      ) : itens.length===0 ? (
        <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:'22px',textAlign:'center' as const,color:t.t3,fontSize:12.5,fontFamily:FG}}>Nenhum item em estoque FBA.</div>
      ) : (
        <Table minWidth={LARGURA_MIN} head={[{label:'Produto',w:'26%'},{label:'Valor de venda',right:true},{label:'Valor de mercadoria',right:true},{label:'Disponíveis',right:true},{label:'A caminho',right:true},{label:'Reservado',right:true},{label:'Impedidas',right:true},{label:'Cobertura',right:true},{label:'Status',right:true}]}>
          {itens.map((it,i)=>{
            // ⚠️ Velocidade dos 14 dias, vinda do backend — MESMA fonte do NEO.
            // Era "unidades do período ÷ dias do período": no filtro "Hoje" isso é
            // 1 dia, e às 9h a tela dizia "50 dias · Saudável" enquanto o NEO
            // mandava push crítico de 5 dias pro MESMO SKU.
            const vel=typeof it.velocidadeDia==='number'?it.velocidadeDia:(vendaPorSku[it.sku]||0)/days
            const cob = vel>0 ? Math.round(it.fulfillable/vel) : null
            const k = it.fulfillable<=0?'red':(cob!=null&&cob<10)?'red':(cob!=null&&cob>120)?'gold':'grn'
            const lbl = it.fulfillable<=0?'Ruptura':(cob!=null&&cob<10)?'Baixo':(cob!=null&&cob>120)?'Excesso':'Saudável'
            // As duas colunas do topo, abertas por produto — MESMAS funções que
            // somam os cards, pra tabela e card não poderem divergir.
            const vVenda=valorDeVenda(it)
            const vMerc=valorDeMercadoria(it,costs[it.sku]||0)
            return(<tr key={i}>
              <ProdCell p={{id:it.sku,image:it.image,name:it.name||it.sku,sku:it.sku}} blur={it.demoBlur ?? hide}/>
              <NumTd color={t.grn} hide={hide}>{vVenda!=null?brl2(vVenda):'—'}</NumTd>
              <NumTd color={t.gold} hide={hide}>{vMerc!=null?brl2(vMerc):'—'}</NumTd>
              <NumTd strong>{it.fulfillable}</NumTd>
              <NumTd color={t.t2}>{it.inbound}</NumTd>
              <NumTd color={t.t2}>{it.reserved}</NumTd>
              <NumTd color={(it.unavailable||0)>0?t.red:t.t2}>{it.unavailable||0}</NumTd>
              <NumTd>{cob!=null?`${cob} dias`:'—'}</NumTd>
              <PillTd><Pill kind={k}>{lbl}</Pill></PillTd>
            </tr>)
          })}
        </Table>
      )}
    </>)
  }
  void mockM
  return connected===false ? <ConnectEmpty/> : <LoadingBox/>   // não conectado → vazio (sem mock)
}
function toCSV(headers:string[],rows:(string|number)[][]):string{
  const esc=(v:any)=>{const s0=String(v??'');const s=typeof v==='string'&&/^[=+@\t\r]|^-[^\d.,\s]/.test(s0)?"'"+s0:s0;return /[",;\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s}
  return [headers.map(esc).join(';'),...rows.map(r=>r.map(esc).join(';'))].join('\n')
}
function downloadCSV(filename:string,content:string){
  if(typeof document==='undefined') return
  const blob=new Blob(['﻿'+content],{type:'text/csv;charset=utf-8'})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a'); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url)
}
function Relatorio({realDre,inv,costs={},adsReal,cmv={},extras={},imposto=0}:{realDre?:any;inv?:any;costs?:Record<string,number>;adsReal?:any;cmv?:Record<string,number>;extras?:Record<string,number>;imposto?:number}){
  const t=useT()
  const produtos:any[]=realDre?.produtos||[]
  const reembolsos:any[]=realDre?.reembolsos||[]
  const inventario:any[]=inv?.inventario||[]
  const L=realDre?.linhas||{}
  const reps:{label:string;icon:string;off:boolean;gen:()=>string;file:string;destaque?:string}[]=[
    // 04/12 (ideia de cliente via Marli): tudo que a pessoa tem na conta — investido, valor para vender,
    // custo de cada produto, prep center, lucro potencial. Fonte única em lib/relatorioConta.
    {label:'Relatório completo da conta',icon:'ti-report-money',off:!inventario.length,file:'conta-completa',
      destaque:'Quanto você tem investido, quanto tem para vender, custo de cada produto e do prep',
      gen:()=>{
        // taxasCompletas: a MESMA régua da aba Estoque (sem a garantia do backend, tarifa vira "não medida").
        const linhas=planilhaDaConta(relatorioDaConta(inventario,cmv,extras,imposto,!!inv?.taxasCompletas),new Date())
        return toCSV(linhas[0].map(String),linhas.slice(1))
      }},
    {label:'Produtos / Vendas',icon:'ti-list',off:!produtos.length,file:'produtos-vendas',
      gen:()=>toCSV(['Produto','SKU','ASIN','Unidades','Valor de venda (preço do anúncio)','Preço médio','Custo un. (produto + extras)'],produtos.map(p=>{const vv=(p.principal ?? p.receita)||0;return [p.name||p.sku,p.sku,p.asin||'',p.units,vv,p.units>0?(vv/p.units).toFixed(2):'0',costs[p.sku]||0]}))},
    {label:'Reembolsos',icon:'ti-arrow-back-up',off:!reembolsos.length,file:'reembolsos',
      gen:()=>toCSV(['Produto','SKU','Unidades devolvidas','R$ devolvido'],reembolsos.map(r=>[r.name||r.sku,r.sku,r.units,r.valor]))},
    {label:'Estoque FBA',icon:'ti-package',off:!inventario.length,file:'estoque-fba',
      gen:()=>toCSV(['Produto','SKU','FBA disponível','A caminho','Reservado','Total'],inventario.map(it=>[it.name||it.sku,it.sku,it.fulfillable,it.inbound,it.reserved,it.total]))},
    {label:'DRE / Operacional',icon:'ti-file-spreadsheet',off:!realDre,file:'dre',
      // ⚠️ O CSV exportava Ads SEMPRE R$0 (o backend chumba `linhas.ads=0`; o gasto
      // real vem da Advertising API, como na tela) e omitia duas linhas que a DRE
      // desconta — Taxa Amazon pra Todos e Outras taxas. Resultado: a planilha não
      // fechava com a tela nem consigo mesma. Agora usa a MESMA expressão do card.
      // ⭐ A decomposição do valor da venda abre a planilha (régua 01/09): valor da
      // venda − descontos + frete + embrulho = recebido (receita bruta) — a mesma
      // identidade da lupinha; payload antigo (sem principal) exporta '' nas novas.
      gen:()=>toCSV(['Linha','Valor (R$)'],[['Valor da venda (preço do anúncio)',L.principal??''],['Cupom/desconto concedido',L.promocoes??''],['Frete pago pelo comprador',L.freteReceita??''],['Embrulho pra presente',L.embrulho??''],['Recebido da venda (receita bruta)',L.receitaBruta||0],['Devoluções',L.devolucoes||0],['Receita líquida',L.receitaLiquida||0],['Comissão',L.comissao||0],['Tarifa FBA',L.fba||0],['Parcelamento sem juros (Amazon pra Todos)',L.taxaPrograma||0],['Outras taxas',L.outrasTaxas||0],['Armazenagem',L.armazenagem||0],['Assinatura',L.assinatura||0],['Líq. Marketplace',realDre?.liqMarketplace||0],['Ads',adsReal?.ready?(Number(adsReal.spend)||0):''],['Reembolsos e ajustes',L.ajustes||0],['Ajustes depois do fechamento (fora dos números acima)',L.ajustesPosFechamento||0]])},
  ]
  return(<>
    <Hint>Relatórios reais exportáveis em CSV (abre direto no Excel).</Hint>
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(190px,1fr))',gap:11}}>
      {reps.map((r,i)=>(
        <div key={i} onClick={()=>{ if(!r.off) downloadCSV(`oraculo-${r.file}.csv`,r.gen()) }}
          style={{background:t.card,border:`1px solid ${r.destaque?t.gold:t.line}`,borderRadius:12,padding:'14px 15px',display:'flex',alignItems:'center',justifyContent:'space-between',gap:10,cursor:r.off?'default':'pointer',opacity:r.off?0.45:1,gridColumn:r.destaque?'1 / -1':undefined}}>
          <span style={{display:'flex',alignItems:'center',gap:8,fontSize:13,fontWeight:r.destaque?700:500,color:t.t1,fontFamily:FG}}><i className={`ti ${r.icon}`} style={{fontSize:18,color:t.gold}} aria-hidden="true"/>
            <span>{r.label}{r.destaque && <span style={{display:'block',fontSize:11.5,fontWeight:400,color:t.t2,marginTop:2}}>{r.destaque}</span>}</span></span>
          <i className="ti ti-download" style={{fontSize:16,color:r.off?t.t3:t.grn}} aria-hidden="true"/>
        </div>
      ))}
    </div>
    {!realDre && <div style={{fontSize:11,color:t.t3,marginTop:10,fontFamily:FG}}>Conecte a conta Amazon para exportar dados reais.</div>}
  </>)
}

/* ── Hub ─────────────────────────────────────────────────────────────────── */
/* ── REPASSES — "quanto a Amazon me pagou" ───────────────────────────────────
   A terceira pergunta da Gestão. Vendas diz o que está acontecendo agora; o Resumo
   diz se está ganhando dinheiro; isto diz quanto CAIU NA CONTA.

   ⭐ E é a única tela conferível do produto. O repasse traz o saldo inicial e o
   valor transferido: se a soma dos eventos que o Oráculo lê der esse valor, nada
   está sendo perdido na leitura. É o critério de pronto adotado em 27/07 — fechar
   com o "Valor a ser transferido", e não com a ferramenta do concorrente.

   ⚠️ A conferência é opt-in porque custa paginação por repasse. */
/* ── INVESTIGAR UM REPASSE QUE NÃO FECHA ─────────────────────────────────────
   ⭐ O mapa do dinheiro: cada campo monetário que a Amazon mandou naquele grupo,
   somado pelo caminho, com ✓ nos que a conferência já lê. A diferença mora, por
   construção, numa linha com ✗ — o culpado aparece com nome e valor, em vez de
   virar a quarta rodada de chute. */
function InvestigarRepasse({id}:{id:string}){
  const t=useT()
  const [st,setSt]=useState<{loading:boolean;data:any}|null>(null)
  const rodar=async()=>{
    setSt({loading:true,data:null})
    try{
      const r=await fetch(`/api/amazon/repasse-caminhos?groupId=${encodeURIComponent(id)}`)
      setSt({loading:false,data:await r.json()})
    }catch{ setSt({loading:false,data:{error:'sem resposta do servidor'}}) }
  }
  const d=st?.data
  const caminhos:any[]=Array.isArray(d?.caminhos)?d.caminhos:[]
  return(
    <div style={{marginTop:10,paddingTop:9,borderTop:`1px dashed ${t.line2}`}}>
      <button onClick={rodar} disabled={st?.loading}
        style={{background:'transparent',color:t.t2,border:`1px dashed ${t.line2}`,borderRadius:8,padding:'7px 12px',fontSize:11.5,cursor:st?.loading?'wait':'pointer',fontFamily:'inherit'}}>
        {st?.loading?'Perguntando à Amazon…':'Admin · ver cada linha de dinheiro deste repasse'}
      </button>
      {d&&(d.error||d.erro)&&<div style={{marginTop:8,fontSize:11.5,color:t.red}}>{String(d.error||d.erro)}</div>}
      {caminhos.length>0&&(
        <div style={{marginTop:9}}>
          {caminhos.map((c:any,i:number)=>(
            <div key={i} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'3px 0',fontSize:10.5,fontFamily:'ui-monospace,monospace',color:c.lido?t.t3:t.gold,lineHeight:1.5}}>
              <span style={{wordBreak:'break-all' as const}}>{c.lido?'✓':'✗'} {c.caminho} <span style={{opacity:.7}}>·{c.eventos}×</span></span>
              <b style={{whiteSpace:'nowrap' as const}}>{c.soma<0?'−':'+'}{brl2(Math.abs(c.soma))}</b>
            </div>
          ))}
          <div style={{fontSize:10.5,color:t.t3,marginTop:7,lineHeight:1.55}}>
            <b style={{color:t.gold}}>✗</b> = caminho que a conferência ainda não lê — a diferença mora numa dessas linhas.
            Algumas são detalhamento de valores já contados (por isso isto é diagnóstico, não uma segunda conta).
            {d.truncado&&<> <b style={{color:t.gold}}>⚠️ Leitura cortada no meio</b> — as somas estão incompletas.</>}
          </div>
        </div>
      )}
    </div>
  )
}

/* ── CONCILIAÇÃO PEDIDO A PEDIDO ─────────────────────────────────────────────
   "Este pedido já me pagou? Pagou o quanto eu esperava?"

   A visão por ciclo responde ao contador: quanto caiu em cada liquidação e se a
   nossa leitura fecha com o extrato. Esta responde ao seller olhando UM pedido.

   ⭐ Não custa chamada de API: as linhas por pedido saem das conferências já
   guardadas — o mesmo clique de "Conferir se o Oráculo lê tudo" que já baixava
   os eventos agora guarda também a quebra por pedido.

   ⚠️ E é por isso que a cobertura tem que ser DITA na tela. Pedido de repasse
   não conferido apareceria como "não liquidado" — a tela estaria acusando a
   Amazon de não ter pago quando quem não leu fomos nós. */
const STATUS_REPASSE:Record<string,{rotulo:string;cor:(t:Theme)=>string;fundo:(t:Theme)=>[string,string]}> = {
  pago:          {rotulo:'Pago',          cor:t=>t.grn,  fundo:t=>t.pillGrn},
  agendado:      {rotulo:'Agendado',      cor:t=>t.gold, fundo:t=>t.pillGold},
  // Vermelho como no Gestor: é o vocabulário que o seller já lê ("Não pago").
  nao_liquidado: {rotulo:'Não liquidado', cor:t=>t.red,  fundo:t=>t.pillRed},
}
/** Status do PEDIDO (relógio da operação) — coluna própria, como no Gestor.
 *  É outra pergunta que o status do repasse: "enviou?" ≠ "pagou?". */
function statusDoPedido(t:Theme,s:string){
  if(/partial/i.test(s)) return {txt:'Envio parcial',cor:t.gold}
  if(/pend/i.test(s))    return {txt:'Pendente',     cor:t.gold}
  if(/ship/i.test(s))    return {txt:'Enviado',      cor:t.grn}
  return {txt:s||'—',cor:t.t3}
}
const POR_PAGINA = 25

/* ⭐ O ESTADO DA LINHA É PELO RESÍDUO, não pela diferença crua. Cupom e frete
   são explicação, não furo — o cliente pagou menos porque VOCÊ deu o cupom, e o
   dinheiro está reconciliado. Foi o dado do João (37 cupons, 0 resíduos) que
   provou: comparar a diferença crua nos dava 37 "divergências"; o Gestor, que
   ignora cupom, dava ~2. */
type EstadoDif = 'exato' | 'explicado' | 'menos' | 'mais' | 'parcial' | 'aguardando'
function estadoDif(l:any):EstadoDif{
  if(l.diferenca===null) return l.parcial?'parcial':'aguardando'
  const resid = l.residuo ?? l.diferenca
  if(Math.abs(resid)>0.005) return resid<0?'menos':'mais'
  return Math.abs(l.diferenca)>0.005?'explicado':'exato'
}

/** Copia texto pra área de transferência. Fallback pro textarea porque
 *  navigator.clipboard falha fora de contexto seguro / em alguns webviews. */
function copiarTexto(txt:string):boolean{
  try{ if(navigator?.clipboard){ navigator.clipboard.writeText(txt); return true } }catch{}
  try{
    const ta=document.createElement('textarea'); ta.value=txt
    ta.style.position='fixed'; ta.style.opacity='0'; document.body.appendChild(ta)
    ta.select(); document.execCommand('copy'); document.body.removeChild(ta); return true
  }catch{ return false }
}

/* Cartão de KPI no formato do Gestor Seller: rótulo em cima com a bolinha do
   status, número grande embaixo, tudo centralizado, e a BORDA na cor do status —
   é ela que faz a linha inteira se ler de relance, sem depender do texto.
   A paleta continua a do Oráculo (o dourado é a marca); o que vem de lá é a
   estrutura e o semáforo, que são vocabulário de mercado, não identidade. */
function CardTotal({label,valor,cor,hide,sub,ponto,grande}:{
  label:string;valor:string;cor?:string;hide:boolean;sub?:string;ponto?:string;grande?:boolean
}){
  const t=useT()
  return(
    <div style={{background:t.card,border:`1px solid ${ponto?ponto+(t.dark?'55':'66'):t.line}`,borderRadius:13,
      padding:grande?'17px 18px':'14px 16px',flex:grande?'1 1 260px':'1 1 165px',minWidth:0,
      display:'flex',flexDirection:'column' as const,alignItems:'center',gap:5,textAlign:'center' as const}}>
      <div style={{fontSize:11.5,color:t.t2,fontFamily:FG,fontWeight:600,display:'flex',alignItems:'center',gap:6,justifyContent:'center'}}>
        {ponto && <Ponto cor={ponto}/>}{label}
      </div>
      <div style={{fontSize:grande?25:20,fontWeight:700,fontFamily:FG,color:cor||t.t1,
        letterSpacing:'-0.01em',fontVariantNumeric:'tabular-nums',filter:hide?'blur(7px)':'none'}}>{valor}</div>
      {sub && <div style={{fontSize:10.5,color:t.t3,lineHeight:1.45}}>{sub}</div>}
    </div>
  )
}
function Ponto({cor}:{cor:string}){
  return <span style={{width:7,height:7,borderRadius:99,background:cor,display:'inline-block',flexShrink:0}}/>
}
/* Linha "rótulo … valor" do comparativo. ⚠️ `null` sai como "—", nunca R$ 0,00:
   a mesma regra da coluna Diferença, e pelo mesmo motivo. */
function LinhaCmp({label,val,cor,strong,hide,comSinal}:{
  label:string;val:number|null;cor?:string;strong?:boolean;hide:boolean;comSinal?:boolean
}){
  const t=useT()
  const sinal = comSinal && val!==null ? (val>0.005?'+':val<-0.005?'−':'') : ''
  return(
    <div style={{display:'flex',alignItems:'center',gap:10,fontSize:12.5,color:t.t2,padding:'4px 0'}}>
      <span style={{flex:1}}>{label}</span>
      <span style={{fontWeight:strong?700:600,color:val===null?t.t3:(cor||t.t1),fontFamily:FG,
        fontVariantNumeric:'tabular-nums',filter:hide&&val!==null?'blur(6px)':'none'}}>
        {val===null?'—':`${sinal}${brl2(comSinal?Math.abs(val):val)}`}
      </span>
    </div>
  )
}

function Conciliacao({connected,range,hide}:{connected?:boolean|null;range:{from:string;to:string};hide:boolean}){
  const t=useT()
  const [st,setSt]=useState<{loading:boolean;data:any}|null>(null)
  const [busca,setBusca]=useState('')
  const [filtro,setFiltro]=useState<'todos'|'pago'|'agendado'|'nao_liquidado'|'divergente'|'explicado'|'taxa'>('todos')
  const [pagina,setPagina]=useState(0)
  const [lendo,setLendo]=useState(false)
  const [detalhe,setDetalhe]=useState<any>(null)
  const [copiado,setCopiado]=useState(false)

  const carregar=async()=>{
    const r=await fetch(`/api/amazon/conciliacao?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`)
    return await r.json()
  }
  useEffect(()=>{
    if(!connected) return
    let alive=true
    setSt({loading:true,data:null})
    carregar().then(d=>{ if(alive) setSt({loading:false,data:d}) })
      .catch(()=>{ if(alive) setSt({loading:false,data:{erro:'sem resposta do servidor'}}) })
    return ()=>{ alive=false }
  },[connected,range.from,range.to])
  useEffect(()=>{ setPagina(0) },[busca,filtro,range.from,range.to])

  /* ⭐ O BOTÃO DE LER OS REPASSES MORA AQUI TAMBÉM.
     Ele existia só na visão Por repasse, e o cliente que entra direto nesta não
     tem como adivinhar que precisa clicar em outra tela pra esta funcionar. Tela
     que depende de uma ação escondida em outro lugar não é "opt-in": é uma tela
     quebrada com instrução ausente. Mesma rota, mesmo lote, mesmo resultado
     guardado — muda só o lugar de onde se pede. */
  const lerRepasses=async()=>{
    setLendo(true)
    try{
      await fetch('/api/amazon/repasses?meses=3&conferir=1')
      setSt({loading:false,data:await carregar()})
    }catch{/* o banner segue com a contagem antiga; nada se perde */}
    setLendo(false)
  }

  /* 🚨 PEDIDO SEM PREÇO NO ESPELHO. O backfill usa o relatório da Amazon, que
     não traz o preço de pedido pendente; a Orders API traz, mas o sync só
     reprocessa pedido que MUDA — então quem nasceu pendente fica sem preço.
     Isso apareceu comparando com o concorrente: o mesmo pedido, com o mesmo
     status Pendente nos dois, aparecia "a faturar" pra nós e com valor pra ele.
     Este botão pergunta pra Amazon de novo. Não inventa: o que ela também não
     tiver segue "a faturar". */
  const [reparando,setReparando]=useState(false)
  const [reparo,setReparo]=useState<any>(null)
  const repararEspelho=async()=>{
    setReparando(true); setReparo(null)
    try{
      const r=await fetch('/api/amazon/mirror-repair?limite=400',{method:'POST'})
      const d=await r.json()
      setReparo(d)
      if(d?.corrigidos>0) setSt({loading:false,data:await carregar()})
    }catch{ setReparo({ok:false,erro:'sem resposta do servidor'}) }
    setReparando(false)
  }

  /* ⭐ RECOMPLETAR O ESPELHO — sem apagar nada.
     O desconto de FRETE só passou a ser gravado separado do desconto de item
     agora; no pedido antigo os dois vêm somados e não dá pra saber quanto o
     comprador pagou de frete de verdade. Sem esse dado a tela se RECUSA a
     mostrar o bruto na régua do Gestor: mostrar seria chutar, e chutar aqui
     inventa divergência. O sync incremental não conserta sozinho porque só
     reprocessa pedido que MUDA — pedido antigo já entregue nunca mais muda.
     ⚠️ Rota `mirror-refresh`, não `mirror-rebuild`: aquela apaga o espelho antes
     e deixaria a Gestão em branco pelos ~25min do backfill. */
  const [refazendo,setRefazendo]=useState(false)
  const [refeito,setRefeito]=useState(false)
  const refazerEspelho=async()=>{
    setRefazendo(true)
    try{
      const r=await fetch('/api/amazon/mirror-refresh',{method:'POST'})
      if((await r.json())?.ok) setRefeito(true)
    }catch{/* silencioso: o aviso continua na tela, nada se perde */}
    setRefazendo(false)
  }

  if(connected===false) return <ConnectEmpty texto="Conecte sua conta Amazon pra conciliar os pedidos."/>
  if(!st||st.loading) return <LoadingBox/>
  const d=st.data||{}
  if(d.erro||d.error) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:22,color:t.red,fontSize:12.5}}>{String(d.erro||d.error)}</div>

  const linhas:any[]=Array.isArray(d.linhas)?d.linhas:[]
  const R=d.resumo||{}
  const conferidos=Number(d.repassesConferidos||0), totalReps=Number(d.repassesTotal||0)
  const faltamConferir=Math.max(0,totalReps-conferidos)

  /* ⭐ DIAGNÓSTICO PRA MANDAR PRO SUPORTE — sem screenshot, com os números
     exatos. Cada divergente sai com os DOIS lados e as causas já decompostas,
     que é o que decide se "recebeu a menos" é cupom legítimo (causa nomeada,
     resíduo 0) ou furo de verdade (resíduo). É o que me deixa consertar com o
     dado na mão em vez de chutar de novo. */
  const copiarDiag=()=>{
    const f=(n:number|null|undefined)=>n==null?'—':Number(n).toFixed(2)
    const linha=(l:any)=>{
      const causas=(l.causas||[]).map((c:any)=>`${c.rotulo} ${c.valor>0?'+':''}${f(c.valor)}`).join(' · ')||'(sem causa)'
      const resid=Math.abs(l.residuo||0)>0.005?` · RESÍDUO ${f(l.residuo)}`:''
      const un=l.unidadesVendidas!=null?` · un ${l.unidadesPagas??'?'}/${l.unidadesVendidas}`:''
      return `• ${l.orderId} [${(l.skus||[]).join(',')}] venda ${f(l.brutoVenda)} → pago ${f(l.bruto)} = dif ${l.diferenca>0?'+':''}${f(l.diferenca)}${un} | ${causas}${resid}`
    }
    // ⭐ FUROS separados de EXPLICADOS: o furo (resíduo) é o que vale investigar;
    // o explicado é cupom/frete legítimo. Misturá-los foi o que gerou o susto.
    const furos=linhas.filter(l=>['menos','mais'].includes(estadoDif(l)))
    const explic=linhas.filter(l=>estadoDif(l)==='explicado')
    const taxaFora=linhas.filter(l=>(l.causasTaxa||[]).length>0)
    /* ⚠️ O diagnóstico mostra os MESMOS números da tela. Ele ficou lendo os
       campos antigos (`recebido`, que soma órfão; `naoLiquidadoBruto`, que é
       bruto) enquanto os cards já mostravam a partição — dizia "já caiu
       17.743,79" ao lado de um card escrito "Recebido 10.959,61". Dois números
       pra mesma coisa é a doença-mãe deste projeto, e num texto feito pra
       investigar defeito ela é pior: manda o suporte caçar o fantasma errado. */
    const soma=(r:any)=>Math.round(((r.recebidoDeVendas||0)+(r.agendadoDeVendas||0)+(r.naoLiquidadoLiquido||0))*100)/100
    const bloco=[
      'ORÁCULO · Conciliação — diagnóstico',
      `período ${range.from.slice(0,10)} → ${range.to.slice(0,10)} · ${conferidos}/${totalReps} repasses lidos`,
      `total bruto ${f(R.totalBruto)}${(R.totalBrutoEstimado||0)>0.005?` (${f(R.totalBrutoEstimado)} ≈ a faturar)`:''} · a receber ${R.aReceberCompleto===false?'≥':''}${f(R.totalAReceber)}` +
        (R.taxaLiquida?` (taxa medida ${Math.round((R.taxaLiquida.fator||0)*100)}% em ${R.taxaLiquida.amostra} pedidos)`:' (sem taxa medida)'),
      `  partição: recebido ${f(R.recebidoDeVendas)} + agendado ${f(R.agendadoDeVendas)} + não liquidado ≈${f(R.naoLiquidadoLiquido)} = ${f(soma(R))}` +
        (Math.abs(soma(R)-(R.totalAReceber||0))>0.02?`  ⚠️ NÃO FECHA (total diz ${f(R.totalAReceber)})`:'  ✓ fecha'),
      `  fora da partição: ${f(R.recebidoDeVendasAnteriores)} recebido de ${R.orfaos||0} venda(s) anterior(es) · ${R.semEstimativa||0} pedido(s) sem como estimar`,
      `conciliados ${R.conciliados||0} (${R.explicados||0} via cupom/frete) · a menos ${R.recebeuAMenos||0} · a mais ${R.recebeuAMais||0} · aguardando ${(R.semComparacao||0)+(R.parciais||0)} · apurado ${f(R.diferencaTotal)}`,
      /* ⭐ AS TAXAS ENTRAM NO DIAGNÓSTICO, EM SEÇÃO PRÓPRIA. Misturá-las com os
         furos de bruto mandaria o suporte investigar a coisa errada — foi
         exatamente o defeito do diagnóstico em 01/08, que lia campos antigos e
         apontava um fantasma. */
      `taxas fora do padrão ${R.taxasDivergentes||0} em ${R.skusComBaseDeTaxa||0} produto(s) com base medida · ${f(R.diferencaTaxasTotal)}`,
      ...(R.pedidosSemDadoDeFrete?[`⚠️ ${R.pedidosSemDadoDeFrete} pedido(s) sem o desconto de frete separado — bruto sem frete indisponível`]:[]),
      '',
      `FUROS — resíduo sem explicação (${furos.length}):`,
      ...(furos.length?furos.map(linha):['(nenhum — tudo que diverge é cupom/frete)']),
      '',
      `EXPLICADOS — cupom/frete, já reconciliados (${explic.length}):`,
      ...explic.slice(0,40).map(linha),
      ...(explic.length>40?[`… e mais ${explic.length-40}`]:[]),
      '',
      `TAXAS FORA DO PADRÃO — tarifa FBA vs a mediana do próprio SKU/canal/qtd/tabela (${taxaFora.length}):`,
      ...(taxaFora.length?taxaFora.slice(0,40).map((l:any)=>
        `• ${l.orderId} [${(l.skus||[]).join(',')}] ` +
        (l.causasTaxa||[]).map((c:any)=>`${c.rotulo} ${f(c.valor)}`).join(' · ') +
        // ⚠️ `logisticaFba` (tarifa sem o frete repassado) — é o que foi comparado.
        (l.logisticaEsperada!=null?` | tarifa esperada ${f(l.logisticaEsperada)} · cobrada ${f(l.logisticaFba)}`:'')
      ):['(nenhuma — ou sem amostra por SKU pra afirmar)']),
    ].join('\n')
    if(copiarTexto(bloco)){ setCopiado(true); setTimeout(()=>setCopiado(false),2200) }
  }

  const filtradas=linhas.filter(l=>{
    // ⭐ "Divergentes" = FUROS (resíduo), não diferença crua. Cupom vai no filtro
    // próprio "Com cupom/frete".
    if(filtro==='divergente'){ const e=estadoDif(l); if(e!=='menos'&&e!=='mais') return false }
    else if(filtro==='explicado'){ if(estadoDif(l)!=='explicado') return false }
    /* ⭐ SEGUNDA DIMENSÃO. "Divergente" fala do BRUTO (o comprador pagou o
       combinado?); isto fala da TAXA (a Amazon cobrou deste pedido o que cobra
       dos outros deste mesmo produto?). São perguntas diferentes e um pedido
       pode estar perfeito numa e torto na outra — por isso filtro próprio, e não
       um balde só chamado "problema". */
    else if(filtro==='taxa'){ if(!(l.causasTaxa||[]).length) return false }
    else if(filtro!=='todos' && l.statusRepasse!==filtro) return false
    const q=busca.trim().toLowerCase()
    if(!q) return true
    return String(l.orderId||'').toLowerCase().includes(q) || (l.skus||[]).some((s:string)=>s.toLowerCase().includes(q))
  })
  const paginas=Math.max(1,Math.ceil(filtradas.length/POR_PAGINA))
  const pag=Math.min(pagina,paginas-1)
  const visiveis=filtradas.slice(pag*POR_PAGINA,(pag+1)*POR_PAGINA)

  // Pedidos cujo preço da venda a Amazon ainda não informou (o "a faturar").
  const semPreco=linhas.filter(l=>l.precoPendente && !l.ehOrfao).length

  // Colunas que só existem quando há o que mostrar (ver a nota na tabela).
  const temOutras=linhas.some(l=>Math.abs(l.outrasTaxas||0)>0.005)
  const temDevolucao=linhas.some(l=>Math.abs(l.devolucao||0)>0.005)
  const temImposto=linhas.some(l=>Math.abs(l.imposto||0)>0.005)
  // ⭐ Frete que o comprador pagou de fato. Quando é 0 em todo mundo (FBA/Prime),
  // a régua do Gestor e a nossa dão o MESMO número e não há nada a mostrar —
  // linha extra sempre presente e sempre igual é ruído.
  const temFrete=linhas.some(l=>(l.freteLiquidoVenda||0)>0.005)
  const semDadoFrete=Number(R.pedidosSemDadoDeFrete||0)

  const dt=(iso:string|null)=>{ if(!iso) return '—'; const x=new Date(iso); return isNaN(x.getTime())?'—':x.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'}) }
  // ⚠️ null NUNCA vira R$ 0,00. Zero diz "medi e deu zero"; traço diz "não tenho".
  // Nesta tela a distinção é o produto: a linha sem medida é a que o seller usa
  // pra cobrar o que ainda não caiu.
  const val=(v:number|null,cor?:string)=>v===null
    ? <span style={{color:t.t3}}>—</span>
    : <span style={{color:cor||t.t1,filter:hide?'blur(6px)':'none'}}>{brl2(v)}</span>

  /* ⭐ MARCA A CÉLULA DA TAXA QUANDO ELA FOGE DO PADRÃO DO PRÓPRIO PRODUTO.
     O valor continua sendo o MEDIDO — nada é substituído pelo esperado. O que
     muda é só o aviso de "olhe aqui", com a conta no tooltip: o esperado, o
     cobrado e a diferença. Sem o esperado ao lado, marcar a célula seria pedir
     confiança cega. */
  const marcaTaxa=(l:any,parcela:'logistica',dentro:React.ReactNode)=>{
    const c=(l.causasTaxa||[]).find((x:any)=>x.parcela===parcela)
    if(!c) return dentro
    const esperado=l.logisticaEsperada
    const aMais=c.valor<0
    /* ⚠️ `logisticaFba`, NÃO `logistica`: a comparação usa a TARIFA sem o frete
       repassado. Mostrar `logistica` aqui daria um "cobrado" que não fecha com a
       diferença ao lado — o erro nº11 de 01/08 (diagnóstico com números
       diferentes da tela) nascendo de novo. */
    return(
      <button onClick={()=>setDetalhe(l)}
        title={`Os outros pedidos deste produto pagam ${brl2(Math.abs(esperado||0))} de tarifa; este pagou ${brl2(Math.abs(l.logisticaFba??0))} — ${brl2(Math.abs(c.valor))} a ${aMais?'mais':'menos'}. Clique pra ver.`}
        style={{background:'none',border:'none',padding:0,cursor:'pointer',fontFamily:'inherit',fontSize:'inherit',
          color:'inherit',textDecoration:'underline',textDecorationColor:'#A855F7',
          textDecorationStyle:'wavy' as const,textUnderlineOffset:3}}>
        {dentro}
      </button>
    )
  }

  const chip=(k:typeof filtro,label:string,n:number,cor?:string)=>(
    <button key={k} onClick={()=>setFiltro(k)}
      style={{display:'flex',alignItems:'center',gap:6,padding:'6px 11px',borderRadius:20,cursor:'pointer',fontFamily:'inherit',
        fontSize:11.5,fontWeight:filtro===k?700:500,whiteSpace:'nowrap' as const,
        border:`1px solid ${filtro===k?t.gold:t.line}`,background:filtro===k?t.pillGold[0]:'transparent',
        color:filtro===k?t.goldText:t.t2}}>
      {cor && <Ponto cor={cor}/>}{label}<span style={{color:t.t3,fontWeight:500}}>{n}</span>
    </button>
  )

  return(<>
    {/* ⭐ A COBERTURA VEM ANTES DOS NÚMEROS. Sem isto, pedido de repasse ainda não
        conferido aparece como "não liquidado" e a tela acusa a Amazon de não ter
        pago — quando quem não leu fomos nós. */}
    {faltamConferir>0 ? (
      <div style={{background:t.dark?'rgba(240,180,41,0.07)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(240,180,41,0.3)':'#FDE68A'}`,borderRadius:12,padding:'13px 15px',marginBottom:14,
        display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap' as const}}>
        <i className="ti ti-alert-triangle" style={{fontSize:17,color:t.gold,marginTop:1,flexShrink:0}} aria-hidden="true"/>
        <div style={{flex:1,minWidth:210,fontSize:11.5,color:t.t2,lineHeight:1.55}}>
          <div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:3}}>
            {conferidos===0
              // Primeira vez: não dá pra falar de "os que faltam" pra quem ainda
              // não viu nada funcionar. A frase tem que dizer o que fazer.
              ? 'Falta 1 passo: ler os seus repasses'
              : `${conferidos} de ${totalReps} repasses lidos`}
          </div>
          {conferidos===0
            ? <>Os pedidos abaixo aparecem como <b>não liquidados</b> até o Oráculo abrir os repasses da sua conta e ver o que a Amazon já pagou em cada um. É só clicar no botão — leva alguns segundos por lote e <b>o que for lido vale pra sempre</b>.</>
            : <>Os pedidos dos <b>{faltamConferir}</b> que faltam ainda aparecem como <b>não liquidados</b> — não porque a Amazon não pagou, mas porque ainda não abrimos aquele repasse. Cada clique lê mais um lote.</>}
        </div>
        <button onClick={lerRepasses} disabled={lendo}
          style={{flexShrink:0,background:lendo?'transparent':t.gold,color:lendo?t.t2:(t.dark?'#1c1606':'#3a2a05'),
            border:`1px solid ${lendo?t.line2:t.gold}`,borderRadius:9,padding:'10px 15px',fontSize:12,fontWeight:700,
            cursor:lendo?'default':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:7}}>
          <i className={`ti ${lendo?'ti-loader-2':'ti-refresh'}`} style={{fontSize:15,animation:lendo?'ora-spin 1s linear infinite':'none'}} aria-hidden="true"/>
          {lendo?'Lendo os repasses…':conferidos===0?'Ler meus repasses':'Ler os que faltam'}
        </button>
        <style>{`@keyframes ora-spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    ) : totalReps>0 && (
      /* ⭐ TUDO LIDO ≠ SEM BOTÃO. Quando não falta repasse o banner de aviso some
         (é sucesso), mas o seller ficava sem NENHUM jeito de reconferir — e
         repasse novo aparece a cada ~2 semanas. Aqui fica um confirmador discreto
         com "Atualizar", que relê e pega repasse novo se surgiu. */
      <div style={{background:t.dark?'rgba(34,197,94,0.06)':'#F0FDF4',border:`1px solid ${t.dark?'rgba(34,197,94,0.25)':'#BBF7D0'}`,borderRadius:12,padding:'10px 14px',marginBottom:14,
        display:'flex',alignItems:'center',gap:11,flexWrap:'wrap' as const}}>
        <i className="ti ti-circle-check" style={{fontSize:16,color:t.grn,flexShrink:0}} aria-hidden="true"/>
        <div style={{flex:1,minWidth:180,fontSize:11.5,color:t.t2,lineHeight:1.5}}>
          <b style={{color:t.t1}}>Todos os {totalReps} repasses lidos.</b> A conciliação está completa — o que a Amazon pagou já foi conferido em cada pedido. Repasse novo chega a cada ~2 semanas; clique em atualizar pra pegar.
        </div>
        <button onClick={lerRepasses} disabled={lendo}
          style={{flexShrink:0,background:'transparent',color:lendo?t.t3:t.grn,border:`1px solid ${lendo?t.line2:(t.dark?'rgba(34,197,94,0.4)':'#86EFAC')}`,
            borderRadius:9,padding:'8px 13px',fontSize:11.5,fontWeight:700,cursor:lendo?'default':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6}}>
          <i className={`ti ${lendo?'ti-loader-2':'ti-refresh'}`} style={{fontSize:14,animation:lendo?'ora-spin 1s linear infinite':'none'}} aria-hidden="true"/>
          {lendo?'Atualizando…':'Atualizar'}
        </button>
        <style>{`@keyframes ora-spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )}

    {/* ═══ A PARTIÇÃO, no formato do Gestor Seller ═══════════════════════════
        Recebido + Agendado + Não liquidado = Total a receber, SEMPRE.
        Os três são LÍQUIDO e falam das VENDAS DO PERÍODO. Antes a tela misturava
        dois domínios (venda do período × dinheiro que caiu no período) e duas
        grandezas (bruto × líquido) nos mesmos cards — por isso "já caiu" dava
        R$17.743 contra R$13.232 do concorrente, e "não liquidado" dava R$8.510
        em bruto contra R$7.385 em líquido. */}
    {/* 🚨 PEDIDO SEM PREÇO: o "a faturar" da tabela. Enquanto existir, o Total
        bruto está SUBESTIMADO — e é isso que fazia a nossa conta sair menor que
        a do concorrente, que tem o preço desses pedidos. Não é venda a menos, é
        preço que não sabemos. Aviso + botão que pergunta pra Amazon de novo. */}
    {semPreco>0 && (
      <div style={{background:t.dark?'rgba(59,130,246,0.07)':'#EFF6FF',border:`1px solid ${t.dark?'rgba(59,130,246,0.3)':'#BFDBFE'}`,borderRadius:12,padding:'12px 15px',marginBottom:12,
        display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap' as const}}>
        <i className="ti ti-receipt-off" style={{fontSize:17,color:t.blue,marginTop:1,flexShrink:0}} aria-hidden="true"/>
        <div style={{flex:1,minWidth:220,fontSize:11.5,color:t.t2,lineHeight:1.55}}>
          <div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:3}}>
            {semPreco} pedido{semPreco>1?'s':''} sem o valor da venda
          </div>
          O relatório da Amazon só informa o preço quando o pedido é faturado, então estes entram no total <b>sem valor ou por estimativa (≈)</b> — o <b>Total bruto está subestimado</b> enquanto isso.
          {' '}Dá pra perguntar de novo à Amazon: o que ela já souber entra na hora.
          {reparo && (
            <div style={{marginTop:7,fontSize:11.5,color:reparo.ok===false?t.red:t.grn,fontWeight:600}}>
              {reparo.ok===false
                ? `Não deu: ${reparo.erro||reparo.error||'erro'}`
                : reparo.corrigidos>0
                  ? `✓ ${reparo.corrigidos} pedido${reparo.corrigidos>1?'s':''} com preço recuperado (+${brl2(reparo.brutoRecuperado||0)})${reparo.semPrecoNaAmazon>0?` · ${reparo.semPrecoNaAmazon} a Amazon também ainda não tem`:''}`
                  /* ⚠️ "de N" e não "os N do período": o reparo varre a conta
                     INTEIRA, então esse número é maior que o do título e
                     confundia ("6 pedidos" em cima, "19" embaixo). */
                  : `A Amazon ainda não tem o preço de nenhum deles — nem dos ${reparo.semPrecoNaAmazon||reparo.candidatos||0} pendentes de outros períodos. Só ficam completos ao faturar.`}
            </div>
          )}
        </div>
        <button onClick={repararEspelho} disabled={reparando}
          style={{flexShrink:0,background:'transparent',color:reparando?t.t3:t.blue,
            border:`1px solid ${reparando?t.line2:(t.dark?'rgba(59,130,246,0.4)':'#93C5FD')}`,borderRadius:9,
            padding:'9px 14px',fontSize:11.5,fontWeight:700,cursor:reparando?'default':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6}}>
          <i className={`ti ${reparando?'ti-loader-2':'ti-download'}`} style={{fontSize:14,animation:reparando?'ora-spin 1s linear infinite':'none'}} aria-hidden="true"/>
          {reparando?'Buscando na Amazon…':'Buscar o valor na Amazon'}
        </button>
        <style>{`@keyframes ora-spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )}

    {/* ⭐ O BURACO DO FRETE, DECLARADO — com o conserto ao lado.
        Um total que subtrai o frete de alguns pedidos e não de outros produz um
        número que PARECE comparável com o Gestor e não é. Preferimos mostrar "—"
        e dizer por quê. */}
    {semDadoFrete>0 && (
      <div style={{background:t.dark?'rgba(168,85,247,0.07)':'#FAF5FF',border:`1px solid ${t.dark?'rgba(168,85,247,0.28)':'#E9D5FF'}`,
        borderRadius:12,padding:'13px 15px',marginBottom:14,display:'flex',alignItems:'center',gap:12,flexWrap:'wrap' as const}}>
        <i className="ti ti-truck-delivery" style={{fontSize:17,color:'#A855F7',flexShrink:0}} aria-hidden="true"/>
        <div style={{flex:1,minWidth:230}}>
          <div style={{fontSize:12.5,fontWeight:700,color:t.t1,marginBottom:3}}>
            {refeito
              ? 'Recompletando o espelho em segundo plano'
              : <>{semDadoFrete} pedido{semDadoFrete>1?'s':''} sem o dado do frete separado</>}
          </div>
          <div style={{fontSize:11.5,color:t.t2,lineHeight:1.55}}>
            {refeito
              ? <>Leva alguns minutos e roda sozinho. <b>Seus números continuam na tela o tempo todo</b> — nada é apagado. Volte aqui depois e a régua do Gestor aparece completa.</>
              : <>No &ldquo;frete grátis&rdquo; a Amazon <b>cobra</b> o frete e devolve pelo desconto — os dois se anulam. Nestes pedidos os dois descontos foram gravados <b>somados</b>, então não dá pra saber quanto o comprador pagou de frete de verdade. Por isso o <b>bruto sem frete</b> aparece como &ldquo;—&rdquo; em vez de um chute: chutar aqui inventaria divergência. Recompletar o espelho busca o dado de novo na Amazon.</>}
          </div>
        </div>
        {!refeito && (
          <button onClick={refazerEspelho} disabled={refazendo}
            style={{flexShrink:0,background:'transparent',color:refazendo?t.t3:'#A855F7',
              border:`1px solid ${refazendo?t.line2:(t.dark?'rgba(168,85,247,0.4)':'#D8B4FE')}`,borderRadius:9,
              padding:'9px 14px',fontSize:11.5,fontWeight:700,cursor:refazendo?'default':'pointer',fontFamily:'inherit',display:'flex',alignItems:'center',gap:6}}>
            <i className={`ti ${refazendo?'ti-loader-2':'ti-refresh'}`} style={{fontSize:14,animation:refazendo?'ora-spin 1s linear infinite':'none'}} aria-hidden="true"/>
            {refazendo?'Pedindo…':'Recompletar o espelho'}
          </button>
        )}
        <style>{`@keyframes ora-spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )}

    <div style={{display:'flex',gap:10,flexWrap:'wrap' as const,marginBottom:10}}>
      {/* ⚠️ "≈" quando parte do total é estimativa de pendente. O pendente entra
          aqui E no "a receber" — contá-lo de um lado só fazia a tabela exibir
          "≈ R$499,99" numa linha que o total de cima ignorava. */}
      {/* ⭐ A RÉGUA DO GESTOR VIVE NO SUBTÍTULO, NÃO NO VALOR.
          O Gestor mostra o bruto SEM o frete (R$79,90 onde nós mostramos
          R$88,80). Em 01/08 eu troquei a régua do valor principal e isso gerou
          34 falsos "recebeu a mais" (+R$220,27) numa tela que estava com ZERO
          divergências — porque a comparação com o repasse inclui frete dos dois
          lados. Agora o número do Gestor é INFORMAÇÃO ao lado, e a régua que
          concilia não se mexe. */}
      <CardTotal grande label="Total bruto" ponto={t.blue}
        valor={`${(R.totalBrutoEstimado||0)>0.005?'≈ ':''}${brl2(R.totalBruto||0)}`} hide={hide}
        sub={[
          (R.totalBrutoEstimado||0)>0.005
            ? `o que o comprador pagou · inclui ${brl2(R.totalBrutoEstimado)} ainda a faturar (≈)`
            : 'o que o comprador pagou nas vendas do período',
          R.totalBrutoSemFrete!=null && temFrete
            ? `sem o frete: ${hide?'•••':brl2(R.totalBrutoSemFrete)} (a régua do Gestor Seller)`
            : '',
        ].filter(Boolean).join(' · ')}/>
      <CardTotal grande label="Total a receber dos marketplaces" ponto={t.grn}
        // ⚠️ "≥" quando há pedido sem estimativa: o total vira PISO, e omitir
        // isso seria anunciar como completo um número que não é.
        valor={`${R.aReceberCompleto===false?'≥ ':''}${brl2(R.totalAReceber||0)}`}
        cor={t.grn} hide={hide}
        sub={R.taxaLiquida
          ? `líquido após as taxas · sobram ${Math.round((R.taxaLiquida.fator||0)*100)}% de cada R$1 vendido (medido na sua conta)`
          : 'líquido esperado após as taxas da Amazon'}/>
    </div>
    <div style={{display:'flex',gap:10,flexWrap:'wrap' as const,marginBottom:10}}>
      <CardTotal label="Recebido" ponto={t.grn} valor={brl2(R.recebidoDeVendas||0)} cor={t.grn} hide={hide}
        sub={(R.recebidoDeVendasAnteriores||0)>0.005
          ? `já transferido · +${brl2(R.recebidoDeVendasAnteriores)} de vendas anteriores, fora deste total`
          : 'já transferido pra sua conta'}/>
      <CardTotal label="Agendado" ponto={t.gold} valor={brl2(R.agendadoDeVendas||0)} cor={t.gold} hide={hide}
        sub="em repasse aberto, ainda não transferido"/>
      {/* ⭐ LÍQUIDO estimado, não bruto — é o que faz os três somarem. A taxa
          vem MEDIDA da própria conta; marcada ≈ e nunca entra em comparação. */}
      <CardTotal label="Não liquidado" ponto={t.t3}
        valor={`${(R.naoLiquidadoLiquido||0)>0.005?'≈ ':''}${brl2(R.naoLiquidadoLiquido||0)}`} hide={hide}
        sub={(R.semEstimativa||0)>0
          ? `líquido ≈ estimado · ${R.semEstimativa} pedido${R.semEstimativa>1?'s':''} sem como estimar, fora da conta`
          : 'vendeu e a Amazon ainda não lançou — líquido ≈ estimado pela taxa da sua conta'}/>
    </div>
    {/* Terceira faixa, na ordem do Gestor: Diferença · a menos · a mais ·
        Conciliados. O "Aguardando" é nosso e fica no fim — é o que o
        concorrente não declara, e a honestidade dele vale a coluna a mais. */}
    <div style={{display:'flex',gap:10,flexWrap:'wrap' as const,marginBottom:14}}>
      {/* Mesmo tratamento de sinal da coluna Diferença — "R$ -47,36" no card e
          "−R$ 49,90" na tabela seriam duas grandezas para o mesmo olho. */}
      <CardTotal label="Diferença total" ponto={t.blue}
        valor={`${(R.diferencaTotal||0)>0.005?'+':(R.diferencaTotal||0)<-0.005?'−':''}${brl2(Math.abs(R.diferencaTotal||0))}`}
        cor={Math.abs(R.diferencaTotal||0)<=0.01?t.grn:t.red} hide={hide}
        sub="o que a Amazon pagou diferente SEM explicação — cupom e frete já descontados"/>
      <CardTotal label="Recebeu a menos pela venda" ponto={t.red} valor={String(R.recebeuAMenos||0)} cor={(R.recebeuAMenos||0)>0?t.red:undefined} hide={false} sub="caiu menos SEM explicação — é o que vale cobrar"/>
      <CardTotal label="Recebeu a mais pela venda" ponto={t.blue} valor={String(R.recebeuAMais||0)} cor={(R.recebeuAMais||0)>0?t.blue:undefined} hide={false} sub="caiu mais do que o esperado"/>
      <CardTotal label="Conciliados" ponto={t.grn} valor={String(R.conciliados||0)} cor={t.grn} hide={false}
        sub={(R.explicados||0)>0
          ? `${(R.conciliados||0)-(R.explicados||0)} exatos · ${R.explicados} via cupom/frete`
          : 'o depósito bateu com a venda'}/>
      <CardTotal label="Aguardando" ponto={t.t3} valor={String((R.semComparacao||0)+(R.parciais||0))} hide={false}
        sub="a faturar · repasse não lido · pagamento parcial"/>
      {/* ⭐ AS TAXAS — card PRÓPRIO, de propósito. Ele não soma com os outros
          quatro e não deve: aqueles falam do bruto (o comprador pagou o
          combinado?), este fala da taxa (a Amazon cobrou o de sempre?). Um card,
          um domínio. Só aparece quando há base medida — sem amostra a tela não
          afirma nada, e dizer "0 divergências" sem ter conferido é pior que
          não dizer. */}
      {(R.skusComBaseDeTaxa||0)>0 && (
        <CardTotal label="Taxas fora do padrão" ponto="#A855F7" valor={String(R.taxasDivergentes||0)}
          cor={(R.taxasDivergentes||0)>0?'#A855F7':undefined} hide={false}
          sub={(R.taxasDivergentes||0)>0
            ? `${(R.diferencaTaxasTotal||0)<0?`${brl2(Math.abs(R.diferencaTaxasTotal||0))} a mais`:`${brl2(Math.abs(R.diferencaTaxasTotal||0))} a menos`} que o normal destes produtos`
            : `comissão e FBA na régua da sua conta (${R.skusComBaseDeTaxa} produto${(R.skusComBaseDeTaxa||0)>1?'s':''} com base medida)`}/>
      )}
    </div>

    <div style={{display:'flex',gap:7,flexWrap:'wrap' as const,marginBottom:12,alignItems:'center'}}>
      {chip('todos','Todos',linhas.length)}
      {chip('pago','Pago',linhas.filter(l=>l.statusRepasse==='pago').length,t.grn)}
      {chip('agendado','Agendado',linhas.filter(l=>l.statusRepasse==='agendado').length,t.gold)}
      {chip('nao_liquidado','Não liquidado',linhas.filter(l=>l.statusRepasse==='nao_liquidado').length,t.red)}
      {chip('divergente','Divergentes',(R.recebeuAMenos||0)+(R.recebeuAMais||0),t.red)}
      {(R.explicados||0)>0 && chip('explicado','Com cupom/frete',R.explicados,t.gold)}
      {(R.taxasDivergentes||0)>0 && chip('taxa','Taxa fora do padrão',R.taxasDivergentes,'#A855F7')}
      <div style={{marginLeft:'auto',display:'flex',gap:8,alignItems:'center',justifyContent:'flex-end',flex:'1 1 auto',flexWrap:'wrap' as const}}>
        {/* Aparece quando há QUALQUER diferença a explicar (furo ou cupom). */}
        {((R.recebeuAMenos||0)+(R.recebeuAMais||0)+(R.explicados||0)+(R.taxasDivergentes||0))>0 && (
          <button onClick={copiarDiag}
            title="Copia um resumo das diferenças (furos e cupons, com os dois lados e as causas) pra você colar no suporte — sem precisar de print."
            style={{display:'inline-flex',alignItems:'center',gap:6,padding:'8px 12px',borderRadius:20,cursor:'pointer',fontFamily:'inherit',
              fontSize:11.5,fontWeight:600,whiteSpace:'nowrap' as const,border:`1px solid ${copiado?t.grn:t.line}`,background:t.card,color:copiado?t.grn:t.t2}}>
            <i className={`ti ${copiado?'ti-check':'ti-clipboard-text'}`} style={{fontSize:14}} aria-hidden="true"/>
            {copiado?'Copiado — cole no suporte':'Copiar diferenças'}
          </button>
        )}
        <div style={{position:'relative' as const,flex:'0 1 240px',minWidth:160,display:'flex',alignItems:'center'}}>
          <i className="ti ti-search" style={{position:'absolute',left:11,fontSize:14,color:t.t3,pointerEvents:'none'}} aria-hidden="true"/>
          <input value={busca} onChange={e=>setBusca(e.target.value)} placeholder="Buscar por pedido ou SKU"
            style={{width:'100%',background:t.card,border:`1px solid ${t.line}`,borderRadius:20,padding:'8px 12px 8px 32px',
              fontSize:12,color:t.t1,fontFamily:'inherit',outline:'none'}}/>
        </div>
      </div>
    </div>

    {/* ⭐ O que NÃO dá pra comparar é declarado, não escondido num "0 divergências". */}
    {((R.semComparacao||0)+(R.parciais||0))>0 && filtro==='todos' && (
      <div style={{fontSize:11,color:t.t3,marginBottom:9,lineHeight:1.5}}>
        <b>{(R.semComparacao||0)+(R.parciais||0)} pedido{((R.semComparacao||0)+(R.parciais||0))>1?'s':''} aguardando</b> — ainda <b>a faturar</b> (valores com ≈ são estimativa pela sua última venda), com o repasse por lançar, com <b>pagamento parcial</b> (parte das unidades ainda não liquidou), ou de venda anterior ao histórico. Nenhum deles entra na diferença apurada: comparar pagamento incompleto acusaria a Amazon do que ela ainda vai pagar.
      </div>
    )}

    {!linhas.length ? (
      <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:22,textAlign:'center' as const,color:t.t3,fontSize:12.5}}>
        Nenhum pedido no período selecionado.
      </div>
    ) : !filtradas.length ? (
      /* ⚠️ Tabela vazia sem frase é lida como defeito. "Não achei o que você
         pediu" e "não há nada aqui" são respostas diferentes. */
      <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:22,textAlign:'center' as const,color:t.t3,fontSize:12.5}}>
        Nenhum pedido {busca.trim()?<>com <b style={{color:t.t2}}>{busca.trim()}</b></>:'neste filtro'}
        {' '}entre os {linhas.length} do período.{' '}
        <button onClick={()=>{ setBusca(''); setFiltro('todos') }}
          style={{background:'none',border:'none',color:t.goldText,cursor:'pointer',fontFamily:'inherit',fontSize:12.5,textDecoration:'underline',padding:0}}>
          limpar
        </button>
      </div>
    ) : (<>
      {/* ⭐ A LINHA TEM QUE FECHAR COM ELA MESMA. Sem as colunas de devolução e
          outras taxas, um pedido devolvido mostrava Bruto 49,90 − Comissão 5,99 −
          Logística 5,00 e Líquido −5,00: o seller soma, dá 38,91, e conclui que a
          ferramenta erra. Elas só aparecem quando existem — coluna sempre visível
          e sempre zerada é ruído, mas coluna ausente com valor é a conta mentindo. */}
      {/* A base é o mínimo pra tabela não espremer; cada coluna condicional soma o
          que ela ocupa. ⚠️ Diferença é a ÚLTIMA e a mais importante — 60px a mais
          na base a empurravam pra fora da tela em laptop com o menu aberto. */}
      {/* ⚠️ `temFrete` soma largura porque a linha "s/ frete R$ 1.234,56" é mais
          larga que o valor sozinho. Sem isso a coluna Diferença — a última e a
          mais importante — é empurrada pra fora da tela, que foi o erro nº10 de
          01/08 acontecendo de novo por outro caminho. */}
      <Table minWidth={1040+(temOutras?80:0)+(temDevolucao?90:0)+(temImposto?80:0)+(temFrete?40:0)}
        head={[{label:'Pedido',w:'16%'},{label:'SKU',w:'12%'},
        {label:'Bruto',right:true},
        ...(temImposto?[{label:'Imposto',right:true}]:[]),
        {label:'Comissão',right:true},{label:'Logística',right:true},
        ...(temOutras?[{label:'Outras',right:true}]:[]),
        ...(temDevolucao?[{label:'Devolução',right:true}]:[]),
        {label:'Líquido',right:true},{label:'Venda',right:true},{label:'Depósito',right:true},
        {label:'Status'},{label:'Repasse'},{label:'Diferença',right:true}]}>
        {visiveis.map((l,i)=>{
          const S=STATUS_REPASSE[l.statusRepasse]||STATUS_REPASSE.nao_liquidado
          const [bg,fg]=S.fundo(t)
          const P=statusDoPedido(t,l.statusPedido)
          const est=estadoDif(l)
          const furo=est==='menos'||est==='mais'
          return(
            // Zebra: metade das linhas com fundo sutil — é o que faz a tabela do
            // Gestor parecer "arrumada". Sutileza importa: forte demais compete
            // com o vermelho das taxas.
            <tr key={l.orderId} style={{background:i%2?(t.dark?'rgba(255,255,255,0.022)':'#F8FAFC'):'transparent'}}>
              <td style={{padding:'10px 10px',fontSize:11.5,color:t.t1,fontFamily:FG,fontVariantNumeric:'tabular-nums',whiteSpace:'nowrap' as const}}>
                <span style={{display:'inline-flex',alignItems:'center',gap:7}}>
                  <i className="ti ti-brand-amazon" style={{fontSize:15,color:'#FF9900',flexShrink:0}} aria-hidden="true" title="Amazon"/>
                  {l.orderId}
                </span>
              </td>
              <td style={{padding:'10px 10px',fontSize:11.5,color:t.t2,overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap' as const}}
                title={(l.skus||[]).join(' · ')}>{(l.skus||[]).join(' · ')||'—'}</td>
              {/* ⚠️ Pendente não tem preço até a Amazon faturar. Mostramos a
                  ESTIMATIVA da última venda real, com ≈ — número informativo em
                  vez de célula vazia. Nunca entra em soma nem em comparação. */}
              <NumTd hide={hide}>
                {(l.bruto ?? l.brutoVenda)===null && l.precoPendente
                  ? (l.estimadoBruto>0
                      ? <span style={{color:t.t3,fontStyle:'italic'}} title="Estimativa pela sua última venda real deste produto — a Amazon confirma o valor ao faturar. Não entra em nenhuma soma."
                          >≈ <span style={{filter:hide?'blur(6px)':'none'}}>{brl2(l.estimadoBruto)}</span></span>
                      : <span style={{color:t.t3}} title="Pedido ainda pendente — a Amazon só informa o valor da venda ao faturar.">a faturar</span>)
                  : val(l.bruto ?? l.brutoVenda)}
                {/* ⭐ A RÉGUA DO GESTOR, EMBAIXO DO NÚMERO — não no lugar dele.
                    Era esta a queixa: o Gestor mostra R$79,90 onde mostramos
                    R$88,80. Trocar o valor principal foi o que gerou 34 falsos
                    "recebeu a mais" em 01/08, porque a comparação com o repasse
                    inclui frete dos dois lados. Aqui o número dele aparece SEM
                    mexer no que concilia. Só quando há frete de verdade: linha
                    extra sempre igual ao de cima é ruído. */}
                {temFrete && !l.ehOrfao && (
                  (l.freteLiquidoVenda||0)>0.005
                    ? <div style={{fontSize:10,color:t.t3,marginTop:2,whiteSpace:'nowrap' as const}}
                        title={`O comprador pagou ${brl2(l.freteLiquidoVenda)} de frete. O Gestor Seller mostra o bruto sem ele.`}>
                        s/ frete <span style={{filter:hide?'blur(6px)':'none'}}>{l.brutoVendaSemFrete!=null?brl2(l.brutoVendaSemFrete):'—'}</span>
                      </div>
                    : l.freteLiquidoVenda===null
                      ? <div style={{fontSize:10,color:t.t3,marginTop:2,whiteSpace:'nowrap' as const}}
                          title="Este pedido foi gravado antes de separarmos o desconto de frete do desconto de item — não dá pra saber quanto o comprador pagou de frete. Recompletar o espelho resolve.">s/ frete —</div>
                      : null
                )}
              </NumTd>
              {temImposto && <NumTd hide={hide}>{val(l.imposto)}</NumTd>}
              {/* ⭐ TAXA FORA DO PADRÃO ganha marca própria (roxa, pontilhada), não
                  vermelha: vermelho nesta tela significa "a Amazon te pagou a
                  menos", que é outra acusação. Aqui é "cobrou diferente do que
                  cobra nos outros pedidos deste produto" — vale olhar, não
                  necessariamente cobrar. */}
              <NumTd hide={hide}>{val(l.comissao,t.red)}</NumTd>
              <NumTd hide={hide}>{marcaTaxa(l,'logistica',val(l.logistica,t.red))}</NumTd>
              {temOutras && <NumTd hide={hide}>{val(l.outrasTaxas,t.red)}</NumTd>}
              {temDevolucao && <NumTd hide={hide}>{val(l.devolucao,t.red)}</NumTd>}
              <NumTd hide={hide} strong>{val(l.liquido)}</NumTd>
              <NumTd hide={hide}>{dt(l.vendaEm)}</NumTd>
              <NumTd hide={hide}>{dt(l.depositoEm)}</NumTd>
              {/* "Enviou?" e "pagou?" são perguntas diferentes — duas colunas,
                  como no Gestor. Status do pedido é ponto+texto; repasse é pill. */}
              <PillTd>
                <span style={{display:'inline-flex',alignItems:'center',gap:5,fontSize:11,fontWeight:600,color:P.cor,whiteSpace:'nowrap' as const}}>
                  <Ponto cor={P.cor}/>{P.txt}
                </span>
              </PillTd>
              <PillTd>
                <span title={l.numeroLiquidacao?`Liquidação ${l.numeroLiquidacao}`:undefined}
                  style={{display:'inline-flex',alignItems:'center',gap:5,background:bg,color:fg,fontSize:10.5,fontWeight:700,padding:'3px 9px',borderRadius:20,whiteSpace:'nowrap' as const}}>
                  <Ponto cor={S.cor(t)}/>{S.rotulo}
                </span>
              </PillTd>
              <NumTd hide={hide} color={furo?(est==='menos'?t.red:t.blue):undefined} strong={furo}>
                {est==='aguardando'
                  ? <span style={{color:t.t3}} title="A Amazon ainda não liquidou este pedido — não há o que comparar. Zero aqui diria &quot;conferi e bateu&quot;.">—</span>
                  : est==='parcial'
                    // ⭐ Parcial ≠ sem dado: os dois lados existem, o pagamento é
                    // que não terminou. Rotulado, com a conta no tooltip.
                    ? <span style={{color:t.gold,fontSize:11,fontWeight:600}}
                        title={`${l.unidadesPagas??'?'} de ${l.unidadesVendidas??'?'} unidades liquidadas — a comparação fecha quando o resto cair.`}>parcial</span>
                  : est==='exato'
                    // ⭐ Zero MEDIDO merece o símbolo de conferido.
                    ? <span style={{color:t.grn,fontWeight:700}} title="O que a Amazon depositou bate com a venda.">✓</span>
                  : est==='explicado'
                    // ⭐ CUPOM/FRETE NÃO É VERMELHO. O dinheiro bateu — a diferença é
                    // desconto seu, não furo da Amazon. Dourado suave, clicável pra
                    // ver a conta. Vermelho aqui era o susto que gerava "não bate".
                    ? <button onClick={()=>setDetalhe(l)} title="Bateu — a diferença é cupom/frete seu. Clique pra ver a conta."
                        style={{background:'none',border:'none',padding:0,cursor:'pointer',fontFamily:'inherit',
                          fontSize:11,fontWeight:600,color:t.gold,display:'inline-flex',alignItems:'center',gap:4,filter:hide?'blur(6px)':'none'}}>
                        <i className="ti ti-discount-2" style={{fontSize:13}} aria-hidden="true"/>cupom
                      </button>
                  // Furo de verdade: valor clicável, vermelho (a menos) ou azul (a mais).
                  : <button onClick={()=>setDetalhe(l)} title="Diferença SEM explicação — clique pra ver"
                      style={{background:'none',border:'none',padding:0,cursor:'pointer',fontFamily:'inherit',
                        fontSize:'inherit',fontWeight:'inherit',color:'inherit',textDecoration:'underline',
                        textDecorationStyle:'dotted' as const,textUnderlineOffset:3,filter:hide?'blur(6px)':'none'}}>
                      {(l.residuo??l.diferenca)>0?'+':'−'}{brl2(Math.abs(l.residuo??l.diferenca))}
                    </button>}
              </NumTd>
            </tr>
          )
        })}
      </Table>

      <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap' as const,marginTop:12}}>
        <span style={{fontSize:11.5,color:t.t3}}>
          {filtradas.length} pedido{filtradas.length===1?'':'s'}{filtradas.length!==linhas.length&&` de ${linhas.length}`}
        </span>
        {paginas>1 && (
          <div style={{display:'flex',alignItems:'center',gap:6}}>
            <button onClick={()=>setPagina(p=>Math.max(0,p-1))} disabled={pag===0}
              style={{background:'none',border:`1px solid ${t.line}`,borderRadius:8,padding:'6px 10px',cursor:pag===0?'default':'pointer',color:pag===0?t.t3:t.t2,fontFamily:'inherit',fontSize:12,opacity:pag===0?.5:1}}>‹</button>
            <span style={{fontSize:11.5,color:t.t2,fontVariantNumeric:'tabular-nums'}}>{pag+1} / {paginas}</span>
            <button onClick={()=>setPagina(p=>Math.min(paginas-1,p+1))} disabled={pag>=paginas-1}
              style={{background:'none',border:`1px solid ${t.line}`,borderRadius:8,padding:'6px 10px',cursor:pag>=paginas-1?'default':'pointer',color:pag>=paginas-1?t.t3:t.t2,fontFamily:'inherit',fontSize:12,opacity:pag>=paginas-1?.5:1}}>›</button>
          </div>
        )}
      </div>
    </>)}

    {/* ⭐ POR QUE DIVERGIU — as causas SOMAM a diferença, e o que sobra aparece
        como resíduo DECLARADO. Foi a lição da reconciliação do período em 29/07:
        anunciar um total e explicar um pedaço é PIOR que não explicar nada —
        quem confere descobre dinheiro sem explicação e conclui que a ferramenta
        esconde algo. Aqui vale linha a linha. */}
    {detalhe && (
      <ModalOverlay onClose={()=>setDetalhe(null)} zIndex={70}>
        {/* ⚠️ O ModalOverlay é SÓ o fundo — o card (largura, fundo, padding e o
            stopPropagation que impede o clique de fechar) é do filho. Sem ele o
            conteúdo se espalha pelo overlay inteiro: título quebrado, blocos
            lado a lado, rodapé no topo. Mesmo `card` do ProdutoDetalhe:
            `margin:auto` centraliza quando cabe e deixa ROLAR quando não cabe. */}
        <div onClick={e=>e.stopPropagation()} style={{background:t.card,border:`1px solid ${t.line}`,
          borderRadius:16,width:'min(560px,96vw)',margin:'auto',padding:'clamp(14px,3.5vw,22px)',
          boxShadow:'0 24px 70px rgba(0,0,0,0.35)'}}>
        {(()=>{ const est=estadoDif(detalhe); const furo=est==='menos'||est==='mais'
        return(<>
        <div style={{display:'flex',alignItems:'flex-start',justifyContent:'space-between',gap:12,marginBottom:4}}>
          <div>
            <div style={{fontSize:15,fontWeight:700,color:t.t1,fontFamily:FG}}>
              {furo?'Por que este pedido divergiu':'Como este pedido fechou'}
            </div>
            <div style={{fontSize:11.5,color:t.t3,fontVariantNumeric:'tabular-nums',marginTop:2}}>
              {detalhe.orderId}{(detalhe.skus||[]).length?` · ${detalhe.skus.join(' · ')}`:''}
            </div>
          </div>
          <button onClick={()=>setDetalhe(null)} style={{background:'none',border:'none',color:t.t3,cursor:'pointer',fontSize:22,lineHeight:1,width:40,height:40,margin:'-8px -8px 0 0',flexShrink:0,fontFamily:'inherit'}} aria-label="Fechar">×</button>
        </div>

        {/* ⭐ O VEREDITO EM UMA FRASE, antes dos números. É o que o seller quer
            saber: "a Amazon me deu golpe ou fui eu que dei desconto?" */}
        <div style={{margin:'12px 0 2px',padding:'10px 13px',borderRadius:10,fontSize:12,lineHeight:1.5,
          background:furo?(t.dark?'rgba(248,113,113,0.08)':'#FEF2F2'):(t.dark?'rgba(34,197,94,0.08)':'#F0FDF4'),
          border:`1px solid ${furo?(t.dark?'rgba(248,113,113,0.3)':'#FECACA'):(t.dark?'rgba(34,197,94,0.3)':'#BBF7D0')}`,
          color:furo?t.red:t.grn,fontWeight:600}}>
          {furo
            ? <>Sobrou <b>{brl2(Math.abs(detalhe.residuo||0))}</b> {est==='menos'?'que a Amazon pagou a MENOS':'que a Amazon pagou a MAIS'} sem explicação — é isto que vale conferir com ela.</>
            : <>✓ Bateu. A diferença é <b>cupom/frete que você mesmo deu</b>, não erro da Amazon — o dinheiro está todo reconciliado.</>}
        </div>

        <div style={{margin:'12px 0 4px',padding:'12px 14px',borderRadius:11,border:`1px solid ${t.line}`,background:t.dark?'rgba(255,255,255,0.02)':'#FAFAFA'}}>
          <LinhaCmp label="A venda registrou" val={detalhe.brutoVenda} hide={hide}/>
          <LinhaCmp label="A Amazon pagou" val={detalhe.bruto} hide={hide}/>
          <div style={{height:1,background:t.line,margin:'8px 0'}}/>
          <LinhaCmp label="Diferença" val={detalhe.diferenca} strong comSinal
            cor={Math.abs(detalhe.diferenca||0)<=0.005?t.grn:furo?(est==='menos'?t.red:t.blue):t.gold} hide={hide}/>
        </div></>)})()}

        {detalhe.causas?.length>0 ? (
          <div style={{marginTop:14}}>
            <div style={{fontSize:11,fontWeight:700,color:t.t3,letterSpacing:.3,textTransform:'uppercase' as const,marginBottom:8}}>E a diferença tem nome</div>
            {detalhe.causas.map((c:any,i:number)=>(
              <div key={i} style={{display:'flex',alignItems:'center',gap:9,fontSize:12.5,color:t.t2,padding:'7px 0',borderTop:i?`1px solid ${t.line}`:'none'}}>
                <i className={`ti ti-arrow-${c.valor>0?'up':'down'}`} style={{fontSize:15,flexShrink:0,color:c.valor>0?t.grn:t.red}} aria-hidden="true"/>
                <span style={{flex:1}}>{c.rotulo}</span>
                <span style={{fontWeight:700,color:c.valor>0?t.grn:t.red,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>
                  {c.valor>0?'+':'−'}{brl2(Math.abs(c.valor))}
                </span>
              </div>
            ))}
            {/* ⚠️ O resíduo aparece DECLARADO quando existe, nunca diluído numa
                das causas. É a diferença entre explicar e parecer explicar. */}
            {Math.abs(detalhe.residuo||0)>0.005 && (
              <div style={{display:'flex',alignItems:'center',gap:9,fontSize:12.5,color:t.gold,padding:'7px 0',borderTop:`1px solid ${t.line}`}}>
                <i className="ti ti-help-circle" style={{fontSize:15,flexShrink:0}} aria-hidden="true"/>
                <span style={{flex:1}}>Ainda sem explicação</span>
                <span style={{fontWeight:700,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>
                  {(detalhe.residuo||0)>0?'+':'−'}{brl2(Math.abs(detalhe.residuo||0))}
                </span>
              </div>
            )}
          </div>
        ) : (
          <div style={{marginTop:14,fontSize:11.5,color:t.t3,lineHeight:1.6}}>
            Ainda não dá pra dizer <b>por que</b> divergiu: o histórico deste pedido não tem o detalhe do preço, do frete e do desconto separados —
            só o total. Sem os dois lados abertos, apontar uma causa seria adivinhar.
          </div>
        )}

        {/* ═══ AS TAXAS DESTE PEDIDO ═══════════════════════════════════════
            ⭐ Bloco SEPARADO, embaixo da diferença, e nunca somado a ela. Em
            cima está "o comprador pagou o combinado?"; aqui está "a Amazon
            cobrou o de sempre?". São perguntas diferentes sobre o mesmo pedido —
            juntá-las num número só é misturar duas grandezas, que é exatamente o
            defeito que esta tela existe pra não cometer.

            ⚠️ A referência é MEDIDA na própria conta (a mediana dos outros
            pedidos deste mesmo SKU), nunca a tabela de categoria da Amazon.
            Comparar o que ela cobrou com o que a gente ACHA que ela deveria
            cobrar transforma todo erro nosso em acusação contra ela — foi assim
            que 37 cupons viraram 37 "divergências" em 01/08. */}
        {(detalhe.taxasDetalhe?.length>0 || detalhe.causasTaxa?.length>0) && (
          <div style={{marginTop:16,paddingTop:14,borderTop:`1px dashed ${t.line}`}}>
            <div style={{fontSize:11,fontWeight:700,color:t.t3,letterSpacing:.3,textTransform:'uppercase' as const,marginBottom:8}}>
              O que a Amazon cobrou deste pedido
            </div>
            {(detalhe.taxasDetalhe||[]).map((tx:any,i:number)=>(
              <div key={i} style={{display:'flex',alignItems:'center',gap:9,fontSize:12.5,color:t.t2,padding:'6px 0',borderTop:i?`1px solid ${t.line}`:'none'}}>
                <span style={{flex:1}}>
                  {tx.rotulo}
                  {/* O nome CRU vai junto quando é diferente do rótulo: é o que
                      o seller cola no chamado do suporte da Amazon. */}
                  {tx.rotulo!==tx.tipo && <span style={{color:t.t3,fontSize:10.5}}> · {tx.tipo}</span>}
                </span>
                <span style={{fontWeight:600,color:t.red,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>
                  {brl2(tx.valor)}
                </span>
              </div>
            ))}

            {detalhe.causasTaxa?.length>0 ? (
              <div style={{marginTop:11,padding:'11px 13px',borderRadius:10,
                background:t.dark?'rgba(168,85,247,0.07)':'#FAF5FF',
                border:`1px solid ${t.dark?'rgba(168,85,247,0.28)':'#E9D5FF'}`}}>
                <div style={{fontSize:12,fontWeight:700,color:'#A855F7',marginBottom:7}}>
                  Fora do padrão dos outros pedidos deste produto
                </div>
                {detalhe.causasTaxa.map((c:any,i:number)=>{
                  // ⚠️ `logisticaFba` é o que foi COMPARADO. `logistica` traz o
                  // frete repassado junto e não fecharia com a diferença acima.
                  const esp=c.parcela==='logistica'?detalhe.logisticaEsperada:null
                  const real=c.parcela==='logistica'?detalhe.logisticaFba:null
                  return(
                    <div key={i} style={{fontSize:12,color:t.t2,padding:'5px 0',borderTop:i?`1px solid ${t.line}`:'none'}}>
                      <div style={{display:'flex',alignItems:'center',gap:9}}>
                        <span style={{flex:1}}>{c.rotulo}</span>
                        <span style={{fontWeight:700,color:c.valor<0?t.red:t.grn,fontFamily:FG,fontVariantNumeric:'tabular-nums',filter:hide?'blur(6px)':'none'}}>
                          {brl2(Math.abs(c.valor))} a {c.valor<0?'mais':'menos'}
                        </span>
                      </div>
                      {/* ⭐ O ESPERADO AO LADO DO COBRADO. Sem os dois números, a
                          marca roxa seria "confie em mim". */}
                      {esp!=null && real!=null && (
                        <div style={{fontSize:10.5,color:t.t3,marginTop:2,filter:hide?'blur(6px)':'none'}}>
                          os outros pedidos deste produto pagam {brl2(Math.abs(esp))} · este pagou {brl2(Math.abs(real))}
                        </div>
                      )}
                    </div>
                  )
                })}
                <div style={{fontSize:10.5,color:t.t3,marginTop:8,lineHeight:1.55}}>
                  ⚠️ Isto <b>não entra</b> na diferença acima: lá é o que o comprador pagou, aqui é o que a Amazon cobrou. Tarifa fora do padrão costuma ter causa legítima (peso remedido, mudança de tabela, promoção que deixou de valer) — é onde <b>olhar</b>, não uma cobrança pronta.
                </div>
              </div>
            ) : detalhe.logisticaEsperada!=null ? (
              <div style={{marginTop:10,fontSize:11,color:t.grn,display:'flex',alignItems:'center',gap:6}}>
                <i className="ti ti-check" style={{fontSize:14}} aria-hidden="true"/>
                Tarifa de logística na régua dos outros pedidos deste produto.
              </div>
            ) : (
              <div style={{marginTop:10,fontSize:10.5,color:t.t3,lineHeight:1.6}}>
                Ainda <b>não dá pra dizer</b> se a tarifa está fora do padrão: são precisos pelo menos 4 pedidos liquidados do mesmo produto, mesmo canal, mesma quantidade e da mesma tabela de tarifa. Sem isso, comparar seria chute.
                {' '}A <b>comissão não é comparada</b> de propósito — ela varia legitimamente por faixa de preço e piso mínimo, e não temos como dizer quanto ela <i>deveria</i> ser.
              </div>
            )}
          </div>
        )}

        <div style={{marginTop:16,fontSize:10.5,color:t.t3,lineHeight:1.6}}>
          As causas comparam <b>parcela a parcela</b>: preço, frete, embrulho e desconto, do jeito que a venda registrou contra o jeito que a Amazon pagou.
          {detalhe.numeroLiquidacao && <> Liquidação <b>{detalhe.numeroLiquidacao}</b>{detalhe.depositoEm?<>, depositada em <b>{dt(detalhe.depositoEm)}</b></>:null}.</>}
        </div>
        </div>
      </ModalOverlay>
    )}
  </>)
}

/* Duas perguntas sobre o mesmo dinheiro, e as duas precisam existir:

     · POR PEDIDO  — "este pedido já me pagou?". É a do seller, todo dia.
     · POR REPASSE — "o depósito de sexta fecha com o extrato?". É a do contador,
       e é a que PROVA que a leitura não perde nada. Sem ela, a de cima seria só
       mais uma tela bonita cheia de número que ninguém verificou.

   Abre em Por pedido porque é a pergunta mais frequente — e o aviso de cobertura
   leva pra outra quando falta conferência. */
function RepassesHub({connected,range,hide}:{connected?:boolean|null;range:{from:string;to:string};hide:boolean}){
  const t=useT()
  const [vista,setVista]=useState<'pedido'|'repasse'>('pedido')
  const bt=(k:'pedido'|'repasse',icone:string,label:string)=>(
    <button onClick={()=>setVista(k)} aria-current={vista===k?'page':undefined}
      style={{display:'flex',alignItems:'center',gap:6,padding:'7px 13px',borderRadius:9,cursor:'pointer',fontFamily:'inherit',
        fontSize:12.5,fontWeight:vista===k?700:500,whiteSpace:'nowrap' as const,
        border:`1px solid ${vista===k?t.gold:t.line}`,background:vista===k?t.pillGold[0]:'transparent',
        color:vista===k?t.goldText:t.t2}}>
      <i className={`ti ${icone}`} style={{fontSize:14}} aria-hidden="true"/>{label}
    </button>
  )
  return(<>
    <div style={{display:'flex',gap:6,flexWrap:'wrap' as const,marginBottom:13}}>
      {bt('pedido','ti-list-check','Por pedido')}
      {bt('repasse','ti-building-bank','Por repasse')}
    </div>
    {vista==='pedido'
      ? <Conciliacao connected={connected} range={range} hide={hide}/>
      : <Repasses connected={connected}/>}
  </>)
}

function Repasses({connected}:{connected?:boolean|null}){
  const t=useT()
  const [st,setSt]=useState<{loading:boolean;data:any}|null>(null)
  const [conferindo,setConferindo]=useState(false)
  const [cru,setCru]=useState<any[]|null>(null)
  const [buscandoCru,setBuscandoCru]=useState(false)

  const carregar=async(conferir=false)=>{
    conferir?setConferindo(true):setSt({loading:true,data:null})
    try{
      const r=await fetch(`/api/amazon/repasses?meses=3${conferir?'&conferir=1':''}`)
      setSt({loading:false,data:await r.json()})
    }catch{ setSt({loading:false,data:{erro:'sem resposta do servidor'}}) }
    setConferindo(false)
  }

  /* ⭐ DIAGNÓSTICO: o que SEPARA duas liquidações do mesmo ciclo?
     A Amazon paga por bandeira e eu ainda não sei qual campo carrega isso — três
     chutes meus já falharam. Em vez de despejar o JSON inteiro, isto compara os
     grupos do MESMO ciclo e mostra só os campos cujos valores DIFEREM: o campo da
     bandeira é, por definição, um deles. Perguntar ao dado custa uma rodada;
     adivinhar custou três. */
  const descobrir=async()=>{
    setBuscandoCru(true)
    try{
      const r=await fetch('/api/amazon/repasses?meses=3&cru=1')
      const d=await r.json()
      const porCiclo=new Map<string,any[]>()
      for(const rep of (d?.repasses||[])){
        if(!rep?.cru) continue
        const k=rep.ciclo||''
        porCiclo.set(k,[...(porCiclo.get(k)||[]),rep])
      }
      const achados:any[]=[]
      for(const [k,grupos] of porCiclo){
        if(grupos.length<2) continue   // sem dois pra comparar, não há o que separar
        const chaves=[...new Set(grupos.flatMap((g:any)=>Object.keys(g.cru||{})))]
        const diferentes=chaves.map(c=>{
          const vals=grupos.map((g:any)=>{
            const v=(g.cru||{})[c]
            return v&&typeof v==='object'?JSON.stringify(v):String(v??'—')
          })
          return {campo:c,valores:vals,difere:new Set(vals).size>1}
        }).filter(x=>x.difere)
        achados.push({ciclo:k,inicio:grupos[0].inicio,fim:grupos[0].fim,qtd:grupos.length,diferentes})
      }
      setCru(achados)
    }catch{ setCru([]) }
    setBuscandoCru(false)
  }
  useEffect(()=>{ if(connected) carregar(false) },[connected])

  if(connected===false) return <ConnectEmpty texto="Conecte sua conta Amazon pra ver os repasses."/>
  if(!st||st.loading) return <LoadingBox/>
  const d=st.data||{}
  if(d.erro||d.error) return <div style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:14,padding:22,color:t.red,fontSize:12.5}}>{String(d.erro||d.error)}</div>
  const reps:any[]=Array.isArray(d.repasses)?d.repasses:[]
  /* ⭐ A AMAZON BR LIQUIDA POR MEIO DE PAGAMENTO DO COMPRADOR.
     Boleto, Visa, Mastercard, Elo, Amex, Diners, débito — cada bandeira tem prazo
     próprio, então o MESMO ciclo de 14 dias gera VÁRIOS grupos de liquidação. O
     Seller Central mostra um por vez: o seletor "Tipo de conta" troca entre eles.

     Conferido na conta real: 23–30/jul tinha R$1.170,73 no Boleto, R$921,16 no Visa
     e R$2.019,14 no Mastercard. Os três legítimos, os três no extrato dela.

     ⚠️ Eu tratei essas linhas como ruído, depois como problema de TraceId, depois
     como moeda — três hipóteses, três erros. Eram todas pagamentos de verdade. O
     que faltava não era filtro: era AGRUPAR POR CICLO e dizer o porquê. */
  const comValor=reps.filter(r=>Math.abs(r.valorTransferido||0)>0.005||r.ehPagamento)
  // ⚠️ Cada valor na moeda do PRÓPRIO grupo. Na conta do João é tudo BRL, mas a
  // Finances devolve a conta INTEIRA da região — um cliente com venda nos EUA
  // receberia grupos em USD, e formatá-los com "R$" seria o número errado na tela
  // que existe pra conferir com o banco. Moeda entra na chave do ciclo: bloco de
  // dólar não se mistura com bloco de real.
  const dinheiro=(v:number,m?:string)=>{
    const mo=String(m||'BRL')
    if(mo==='BRL') return brl2(v)
    try{ return v.toLocaleString('pt-BR',{style:'currency',currency:mo}) }catch{ return `${mo} ${v.toFixed(2)}` }
  }
  const ciclos=(()=>{
    const m=new Map<string,{inicio:string|null;fim:string|null;itens:any[];total:number;pago:string|null;moeda:string}>()
    for(const r of comValor){
      // Mesma regra do backend: agrupa pela DATA, não pelo timestamp. A Amazon abre
      // os grupos do mesmo ciclo em horários diferentes.
      const k=(r.ciclo||`${String(r.inicio||'').slice(0,10)}|${String(r.fim||'').slice(0,10)}`)+'|'+String(r.moeda||'BRL')
      const g=m.get(k)||{inicio:r.inicio,fim:r.fim,itens:[] as any[],total:0,pago:r.dataTransferencia,moeda:String(r.moeda||'BRL')}
      g.itens.push(r)
      // ⚠️ SÓ O QUE FOI TRANSFERIDO ENTRA NO TOTAL. Grupo com FundTransferStatus
      // "Unknown" é saldo que não saiu — normalmente negativo — e rola pro ciclo
      // seguinte como saldo inicial. Somá-lo fazia o total discordar do Seller
      // Central por exatamente o valor dele: 23–30/jul dá R$4.111,03 nos cards da
      // Amazon e a tela mostrava R$4.107,47, os R$3,56 do grupo não transferido.
      if(r.foiTransferido!==false) g.total=Math.round((g.total+(r.valorTransferido||0))*100)/100
      if(!g.pago&&r.dataTransferencia) g.pago=r.dataTransferencia
      m.set(k,g)
    }
    return [...m.values()].sort((a,b)=>Date.parse(b.inicio||'')-Date.parse(a.inicio||''))
  })()
  const confs:any[]=Array.isArray(d.conferencias)?d.conferencias:[]
  const confDe=(id:string)=>confs.find(c=>c?.repasse?.id===id)
  // ⚠️ timeZone UTC de propósito. As datas do repasse são MARCOS de período, não
  // instantes: `2026-07-16T00:00:00Z` formatado no fuso de SP vira "15 de jul." —
  // um dia a menos. Numa tela feita pra conferir contra o extrato da Amazon, um dia
  // de diferença faz o seller procurar o repasse errado.
  const data=(iso:string|null)=>{ if(!iso) return '—'; const x=new Date(iso); return isNaN(x.getTime())?'—':x.toLocaleDateString('pt-BR',{day:'2-digit',month:'short',timeZone:'UTC'}) }

  return(<>
    <Hint>Cada repasse é um fechamento da Amazon: o que ela juntou no período e transferiu pra sua conta. <b>Esta é a tela que fecha com o banco</b> — a Gestão conta por data do pedido, o repasse conta por data do lançamento.</Hint>

    <div style={{display:'flex',alignItems:'center',gap:10,margin:'12px 0 14px',flexWrap:'wrap' as const}}>
      <button onClick={()=>carregar(true)} disabled={conferindo}
        style={{background:conferindo?'transparent':t.gold,color:conferindo?t.t2:(t.dark?'#1c1606':'#3a2a05'),border:`1px solid ${conferindo?t.line2:t.gold}`,borderRadius:9,padding:'9px 14px',fontSize:12,fontWeight:700,cursor:conferindo?'wait':'pointer',fontFamily:'inherit'}}>
        {conferindo?'Conferindo com a Amazon…'
          :(d.naoConferidos||0)>0&&confs.length>0?`Conferir as próximas ${Math.min(d.limiteConferencia||8,d.naoConferidos)}`
          :'Conferir se o Oráculo lê tudo'}
      </button>
      <span style={{fontSize:11,color:t.t3,flex:1,minWidth:240,lineHeight:1.5}}>
        Soma os lançamentos de cada repasse fechado e compara com o valor transferido. Bateu = nenhuma linha está passando batido.
      </span>
    </div>

    {/* Uma linha por CICLO, com o total, e dentro dela cada meio de pagamento. É
        assim que a tela bate com o Seller Central: lá o seletor "Tipo de conta"
        mostra um por vez; aqui os dois níveis aparecem juntos. */}
    {ciclos.map((g,gi)=>(
      <div key={gi} style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:12,marginBottom:10,overflow:'hidden'}}>
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:12,padding:'11px 14px',flexWrap:'wrap' as const,borderBottom:`1px solid ${t.line}`}}>
          <div>
            <b style={{fontSize:13,color:t.t1}}>{data(g.inicio)} — {data(g.fim)}</b>
            <span style={{fontSize:11,color:t.t3,marginLeft:8}}>
              {g.itens.length} {g.itens.length===1?'liquidação':'liquidações'}{g.pago?` · pago em ${data(g.pago)}`:''}
              {g.moeda!=='BRL'&&<b style={{color:t.gold,marginLeft:6}}>{g.moeda} · outro marketplace</b>}
            </span>
          </div>
          <div style={{textAlign:'right' as const}}>
            <b style={{fontFamily:FG,fontSize:15,color:t.grn}}>{dinheiro(g.total,g.moeda)}</b>
            {g.itens.some((x:any)=>x.foiTransferido===false) &&
              <div style={{fontSize:10,color:t.t3}}>só o que foi transferido</div>}
          </div>
        </div>
        <Table minWidth={720} head={[{label:'Grupo de liquidação',w:'26%'},{label:'Transferido',right:true},
          {label:'Pago em',right:true},{label:'O Oráculo leu',right:true},{label:'Diferença',right:true}]}>
          {g.itens.map((r:any)=>{
            const c=confDe(r.id)
            // ⚠️ `== null` pega null E undefined. Com `=== null`, um campo ausente
            // passava direto pro brl2 e derrubava a ABA INTEIRA com "O Oráculo teve
            // um soluço". Campo que a Amazon não mandou não pode virar tela de erro.
            const aberto=r.valorTransferido==null
            return(
              <tr key={r.id}>
                <td style={{padding:'8px 10px',fontSize:11,color:t.t2,fontFamily:'ui-monospace,monospace'}}>
                  {r.numeroLiquidacao||String(r.id).slice(0,14)}
                  {r.foiTransferido===false && <div style={{fontSize:10,color:t.gold,fontFamily:'inherit'}}>não transferido · rola pro próximo ciclo</div>}
                </td>
                <NumTd hide={false} strong>{aberto?'—':dinheiro(r.valorTransferido,r.moeda)}</NumTd>
                <NumTd hide={false}>{data(r.dataTransferencia)}</NumTd>
                <NumTd hide={false}>{c?.leitura?dinheiro(c.esperado,r.moeda):'—'}</NumTd>
                <td style={{padding:'8px 10px',textAlign:'right' as const,fontSize:12,fontFamily:FG,whiteSpace:'nowrap' as const}}>
                  {/* ⚠️ "—" aqui parecia leitura falhando. É só o limite de conferência. */}
                  {!c ? <span style={{color:t.t3,fontSize:10.5}}>não conferido</span>
                    : c.erro ? <span style={{color:t.red,fontSize:11}}>{String(c.erro).slice(0,40)}</span>
                    : c.truncado ? <span style={{color:t.gold,fontSize:11}}>soma parcial</span>
                    : c.fecha ? <span style={{color:t.grn,fontWeight:700}}>fecha ✓</span>
                    : <span style={{color:t.red,fontWeight:700}}>{c.diferenca>0?'+':'−'}{brl2(Math.abs(c.diferenca||0))}</span>}
                </td>
              </tr>
            )
          })}
        </Table>
      </div>
    ))}
    {!ciclos.length && <div style={{fontSize:12,color:t.t3,marginTop:12}}>Nenhum repasse nos últimos 3 meses.</div>}

    {/* ⭐ O progresso ACUMULA: repasse fechado é imutável, então cada conferência
        fica guardada no servidor pra sempre. "Não conferido" é fila, não falha —
        e a fila só anda pra frente. */}
    {(d.naoConferidos||0)>0 ? (
      <div style={{fontSize:11,color:t.t3,marginTop:9,lineHeight:1.6}}>
        <b style={{color:t.t2}}>{confs.length}</b> conferida{confs.length===1?'':'s'} · <b style={{color:t.gold}}>{d.naoConferidos}</b> na fila.
        Cada clique confere até {d.limiteConferencia||8} e o resultado fica <b>guardado</b> — repasse fechado não muda nunca,
        então conferiu uma vez, ficou verde pra sempre. Clique de novo até zerar a fila.
      </div>
    ) : confs.length>0 ? (
      <div style={{fontSize:11,color:t.grn,marginTop:9,lineHeight:1.6}}>
        ✓ Todas as liquidações pagas foram conferidas — e os resultados ficam guardados.
      </div>
    ) : null}

    {/* ⭐ A EXPLICAÇÃO QUE FALTAVA. Sem ela, ver quatro linhas no mesmo ciclo parece
        erro do Oráculo — e foi o que me fez caçar defeito onde não havia. */}
    <div style={{marginTop:14,padding:'12px 14px',borderRadius:11,background:t.dark?'rgba(255,255,255,0.02)':'#FAFAFA',border:`1px solid ${t.line}`}}>
      <div style={{fontSize:12,fontWeight:600,color:t.t1,marginBottom:4}}>Por que um período tem várias liquidações</div>
      <div style={{fontSize:11.5,color:t.t2,lineHeight:1.6}}>
        A Amazon paga <b>separado por meio de pagamento do comprador</b> — boleto, Visa, Mastercard, Elo, Amex, Diners, débito.
        Cada bandeira tem prazo próprio, então o mesmo ciclo de 14 dias vira <b>vários</b> grupos de liquidação (e o Amex costuma
        levar meses, o que explica um período longo aparecer no meio da lista).
        <br/><br/>
        No Seller Central você vê <b>um por vez</b>: é o seletor <b>“Tipo de conta”</b> em Pagamentos → Todos os extratos que troca
        entre eles. Aqui os dois níveis aparecem juntos — o <b>total do ciclo</b> em cima e cada liquidação embaixo.
        <br/><br/>
        {/* ⚠️ Verificado nos campos crus da conta real: os únicos que diferem entre
            liquidações do mesmo ciclo são id, valor, status da transferência e o
            final da conta. Não existe campo de bandeira. Dizer isso é melhor que
            rotular por dedução e errar — e melhor que deixar o seller achando que
            é omissão nossa. */}
        <b style={{color:t.t2}}>A Amazon não informa a bandeira pela API</b> — só o final da conta que recebeu, quando existe.
        Pra saber qual liquidação é de qual meio de pagamento, troque o <b>Tipo de conta</b> no Seller Central: o <b>valor e a data</b> casam
        exatamente com as linhas acima. O número do grupo de liquidação também não vem pela API, então ele aparece em “—” quando a Amazon não manda.
      </div>
      {/* Só admin: procura, nos campos crus da Amazon, qual deles identifica a
          bandeira. Mostra apenas o que DIFERE entre liquidações do mesmo ciclo. */}
      <div style={{marginTop:11,paddingTop:10,borderTop:`1px dashed ${t.line2}`}}>
        <button onClick={descobrir} disabled={buscandoCru}
          style={{background:'transparent',color:t.t2,border:`1px dashed ${t.line2}`,borderRadius:8,padding:'7px 12px',fontSize:11.5,cursor:buscandoCru?'wait':'pointer',fontFamily:'inherit'}}>
          {buscandoCru?'Perguntando à Amazon…':'Admin · descobrir o que separa as liquidações'}
        </button>
        {cru!==null && (
          <div style={{marginTop:10}}>
            {!cru.length && <div style={{fontSize:11.5,color:t.t3}}>Nenhum ciclo com duas ou mais liquidações pra comparar.</div>}
            {cru.map((a:any,i:number)=>(
              <div key={i} style={{marginTop:9,padding:'10px 12px',borderRadius:9,background:t.dark?'rgba(255,255,255,0.03)':'#F4F4F5'}}>
                <div style={{fontSize:11.5,fontWeight:700,color:t.t1,marginBottom:6}}>
                  {data(a.inicio)} — {data(a.fim)} · {a.qtd} liquidações · {a.diferentes.length} campo(s) diferem
                </div>
                {a.diferentes.map((x:any,j:number)=>(
                  <div key={j} style={{fontSize:10.5,fontFamily:'ui-monospace,monospace',color:t.t2,lineHeight:1.7,wordBreak:'break-all' as const}}>
                    <b style={{color:t.gold}}>{x.campo}</b>: {x.valores.join('  |  ')}
                  </div>
                ))}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>

    {confs.some(c=>c?.leitura?.listasNaoLidas?.length>0) && (
      <div style={{marginTop:16,padding:'13px 15px',borderRadius:12,background:t.dark?'rgba(240,180,41,0.07)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(240,180,41,0.3)':'#FDE68A'}`}}>
        <div style={{fontSize:12.5,fontWeight:600,color:t.t1,marginBottom:5}}>Lançamentos que o Oráculo ainda não lê</div>
        <div style={{fontSize:11.5,color:t.t2,lineHeight:1.6}}>
          A Amazon mandou estas categorias nos seus repasses e nós ainda não sabemos interpretá-las. Elas explicam parte da diferença acima —
          e aparecem aqui com o nome dela justamente pra não virarem número sem dono:
          <div style={{marginTop:7,fontFamily:'ui-monospace,monospace',fontSize:10.5,color:t.gold}}>
            {[...new Set(confs.flatMap(c=>(c?.leitura?.listasNaoLidas||[]).map((l:any)=>`${l.lista} (${l.eventos})`)))].join(' · ')}
          </div>
        </div>
      </div>
    )}

    {confs.length>0 && (
      <div style={{marginTop:16}}>
        <div style={{fontSize:11,fontWeight:700,color:t.t3,letterSpacing:.4,textTransform:'uppercase' as const,marginBottom:9}}>Como cada repasse foi somado</div>
        {confs.filter(c=>c?.leitura).map((c,i)=>(
          <div key={i} style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:12,padding:'12px 14px',marginBottom:10}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'baseline',gap:10,marginBottom:8,flexWrap:'wrap' as const}}>
              <span style={{fontSize:12,color:t.t1}}>{data(c.repasse?.inicio)} — {data(c.repasse?.fim)}</span>
              <b style={{fontFamily:FG,fontSize:13,color:c.fecha?t.grn:t.red}}>
                {c.fecha?'a leitura fecha com o valor transferido':`diferença de ${brl2(Math.abs(c.diferenca??0))}`}
              </b>
            </div>
            {[['Vendas','vendas'],['Devoluções','devolucoes'],['Taxas de venda','taxasDeVenda'],['Serviços (assinatura, armazenagem)','servicos'],['Ads','ads'],['Ajustes e remoções','ajustes']].map(([rot,k])=>{
              const v=Number(c.leitura[k as string])||0
              if(Math.abs(v)<0.005) return null
              return(
                <div key={k as string} style={{display:'flex',justifyContent:'space-between',gap:10,padding:'4px 0',fontSize:11.5}}>
                  <span style={{color:t.t2}}>{rot}</span>
                  <b style={{fontFamily:FG,color:v<0?t.red:t.grn}}>{v<0?'−':'+'}{brl2(Math.abs(v))}</b>
                </div>
              )
            })}
            <div style={{marginTop:7,paddingTop:7,borderTop:`1px solid ${t.line}`,display:'flex',justifyContent:'space-between',gap:10,fontSize:11.5}}>
              <span style={{color:t.t2}}>Saldo que veio do repasse anterior</span>
              <b style={{fontFamily:FG,color:t.t2}}>{brl2(c.repasse.saldoInicial)}</b>
            </div>
            <div style={{display:'flex',justifyContent:'space-between',gap:10,fontSize:12.5,marginTop:4}}>
              <b style={{color:t.t1}}>Deveria ter sido transferido</b>
              <b style={{fontFamily:FG,color:t.t1}}>{brl2(c.esperado)}</b>
            </div>
            <div style={{display:'flex',justifyContent:'space-between',gap:10,fontSize:12.5,marginTop:2}}>
              <b style={{color:t.t1}}>A Amazon transferiu</b>
              <b style={{fontFamily:FG,color:t.grn}}>{brl2(c.repasse.valorTransferido||0)}</b>
            </div>
            {c.truncado && <div style={{fontSize:10.5,color:t.gold,marginTop:7,lineHeight:1.5}}>
              ⚠️ Este repasse tem lançamentos demais e a leitura foi cortada no meio — a soma acima está incompleta, então a diferença não significa nada aqui.
            </div>}
            {/* Só quando NÃO fecha: repasse verde não tem diferença pra caçar. */}
            {!c.fecha && !c.truncado && !c.erro && <InvestigarRepasse id={String(c.repasse?.id||'')}/>}
          </div>
        ))}
      </div>
    )}
  </>)
}

/* ── NAVEGAÇÃO: GRUPO (relógio) → TELA ───────────────────────────────────────
   Dez telas numa fila só faziam o seller comparar "Resumo" (lucro estimado, que
   muda) com "Repasses" (dinheiro pago, que não muda) como se fossem a mesma
   pergunta — e concluir que uma das duas estava errada, quando as duas estavam
   certas. ⭐ Agora o relógio de cada grupo aparece ANTES do clique.

   O corte e os nomes vivem em lib/navegacaoGestao.ts, com teste que trava tela
   órfã (sem grupo, ela sumiria da navegação sem erro nenhum).

   Componente separado de propósito: dá pra montar sozinho numa página local
   descartável e conferir todos os estados (cada grupo ativo, os três selos, com
   e sem conta conectada, claro/escuro, 360px). Foi assim que apareceram os dois
   defeitos que o `tsc` e o `npm test` não pegam: os quatro grupos NÃO cabiam
   numa linha de 360px, e o ponto do semáforo sumia sobre o dourado do ativo. */
export function BarraGestao({grupo,tab,semCusto,onGrupo,onTab}:{
  grupo:string; tab:string; semCusto:number
  onGrupo:(id:string)=>void; onTab:(id:string)=>void
}){
  const t=useT()
  const g=grupoPorId(grupo)!
  return(<>
    {/* ⚠️ WRAP, não scroll horizontal. Trocar dez pílulas que rolam por quatro
        que rolam não resolveria nada: em 360px os quatro grupos não cabem numa
        linha. Com wrap eles viram 2×2 sozinhos no celular e seguem em fila no
        desktop — sem media query e sem esconder nada de ninguém. */}
    <div style={{display:'flex',gap:7,flexWrap:'wrap' as const,marginBottom:11}}>
      {GRUPOS.map(gr=>{
        const on=grupo===gr.id
        // O contador de produtos sem custo mora no Gerenciamento, que agora vive
        // dentro de Ajustes: sem repetir aqui, o aviso ficaria escondido atrás de
        // um clique — e é ele que destrava Lucro, Margem, ROI e MPA.
        const badge = gr.tabs.includes('gerenc') && semCusto>0 ? semCusto : null
        return(
          <button key={gr.id} onClick={()=>onGrupo(gr.id)} aria-current={on?'page':undefined}
            title={gr.pergunta}
            style={{display:'flex',alignItems:'center',gap:7,
              padding:ehOuro(t)?'11px 18px':'9px 15px',borderRadius:ehOuro(t)?999:11,cursor:'pointer',fontFamily:'inherit',flexShrink:0,
              fontSize:ehOuro(t)?14:13,fontWeight:on?700:600,whiteSpace:'nowrap' as const,
              border:`1px solid ${on?(ehOuro(t)?'transparent':t.gold):(ehOuro(t)?'var(--ou-linha2)':t.line)}`,
              background:on?(ehOuro(t)?'linear-gradient(180deg,#FFE7A3,#FFC83D 50%,#EBA31A)':t.gold):(ehOuro(t)?'var(--ou-sup1)':t.card),
              boxShadow:on&&ehOuro(t)?'0 10px 26px -12px rgba(255,200,61,.75)':undefined,
              color:on?(t.dark?'#1c1606':'#3a2a05'):t.t2}}>
            <i className={`ti ${gr.icon}`} style={{fontSize:15}} aria-hidden="true"/>{gr.label}
            {badge!==null && (
              <span style={{background:on?'rgba(0,0,0,0.22)':t.pillGold[0],color:on?'inherit':t.pillGold[1],fontSize:9.5,fontWeight:700,minWidth:17,height:16,padding:'0 5px',borderRadius:99,display:'flex',alignItems:'center',justifyContent:'center'}}>{badge}</span>
            )}
          </button>
        )
      })}
    </div>

    {/* A pergunta que o grupo responde. Rótulo que classifica sem dizer o porquê
        vira desconfiança — mesma regra do diagnóstico da Curva ABC. */}
    <div style={{fontSize:11.5,color:t.t3,marginBottom:g.tabs.length>1?9:0,lineHeight:1.5}}>{g.pergunta}</div>

    {/* Telas do grupo. Some quando o grupo tem uma só (Repasses): aba sozinha é
        ruído que finge que existe escolha. */}
    {g.tabs.length>1 && (
      <div style={{display:'flex',gap:4,flexWrap:'wrap' as const,marginBottom:2}}>
        {g.tabs.map(id=>{
          const tb=tabPorId(id)!
          const on=tab===id
          return(
            <button key={id} onClick={()=>onTab(id)} aria-current={on?'page':undefined}
              style={{display:'flex',alignItems:'center',gap:6,fontSize:ehOuro(t)?13.5:12.5,whiteSpace:'nowrap' as const,
                padding:ehOuro(t)?'8px 14px':'7px 11px',borderRadius:ehOuro(t)?999:8,cursor:'pointer',fontFamily:'inherit',border:`1px solid ${ehOuro(t)&&on?'rgba(255,200,61,.35)':'transparent'}`,
                background:on?(t.dark?'rgba(240,180,41,0.13)':'rgba(240,180,41,0.16)'):'transparent',
                color:on?t.goldText:t.t2,fontWeight:on?700:500,flexShrink:0}}>
              <i className={`ti ${tb.icon}`} style={{fontSize:14}} aria-hidden="true"/>{tb.label}
              {id==='gerenc' && semCusto>0 && (
                <span style={{background:t.pillGold[0],color:t.pillGold[1],fontSize:9.5,fontWeight:700,minWidth:17,height:16,padding:'0 5px',borderRadius:99,display:'flex',alignItems:'center',justifyContent:'center'}}>{semCusto}</span>
              )}
            </button>
          )
        })}
      </div>
    )}
    <div style={{borderBottom:`1px solid ${t.line}`,marginBottom:18,paddingTop:9}}/>
  </>)
}

const THEME_KEY='oraculo_theme'

export default function GestaoHub({promoActive=false,promoType=null,theme,isAdmin=false,soAds=false}:{promoActive?:boolean;promoType?:'comissao'|'fba'|'ambas'|null;userEmail?:string;theme?:'dark'|'light';isAdmin?:boolean;soAds?:boolean}){
  // soAds: hub de Ads standalone (menu esquerdo "Ads Amazon") — reusa TODA a
  // engrenagem de dados do GestaoHub e mostra só a view de Ads, sem a barra da Gestão.
  const [tab,setTab]=useState<string>(soAds?'ads':TELA_INICIAL)
  const [hide,setHide]=useState(false)
  const [themeKey,setThemeKey]=useState('dark')
  const [amazonConnected,setAmazonConnected]=useState<boolean|null>(null)
  const [amazonErro,setAmazonErro]=useState(false)
  const [adsErro,setAdsErro]=useState(false)
  const [vezConexao,setVezConexao]=useState(0)
  const [realDre,setRealDre]=useState<any>(null)
  const [dreErro,setDreErro]=useState(false)   // 30/09: falha no cálculo → aviso, nunca barra girando pra sempre
  const [period,setPeriod]=useState(soAds?'30d':'hoje')   // Ads abre em 30 dias (anúncio precisa de janela; "Hoje" mostraria vazio)
  const [customRange,setCustomRange]=useState<{from:Date;to:Date}|null>(null)
  const range=useMemo(()=>computeRange(period,customRange),[period,customRange])
  // Curva ABC abre em 30 dias (ABC de 1 dia não faz sentido), mas isso NÃO deve
  // vazar para as outras abas: guardamos o período anterior e restauramos ao sair.
  const prePeriodRef=useRef<{period:string;custom:{from:Date;to:Date}|null}|null>(null)
  /* ── NAVEGAÇÃO EM DOIS NÍVEIS ───────────────────────────────────────────────
     O grupo é DERIVADO da tela aberta — não existe estado "grupo ativo". Dois
     estados pra dizer a mesma coisa dessincronizam, e a barra passaria a mentir
     em que lugar o cliente está. Mesma regra que vale pro dinheiro daqui.

     `ultimaDoGrupoRef` guarda só a memória de navegação: quem estava mexendo em
     Ads, foi conferir um pedido e voltou pro Resultado cai de volta no Ads, não
     no Resumo. É preferência de uso, não número — pode viver num ref. */
  const grupo = grupoDaTab(tab)
  const ultimaDoGrupoRef = useRef<Record<string,string>>({})
  /* ⚠️ TELAS QUE NÃO FAZEM SENTIDO EM 1 DIA.
     A Curva ABC de "Hoje" classifica a conta inteira por uma manhã de vendas.
     Repasses é pior: a Amazon liquida com ~6 dias de atraso, então em "Hoje" o
     espelho traz os pedidos de hoje e NENHUM deles foi pago ainda — a tela
     mostrava 199 pedidos e 199 "sem comparação", zero conciliados, e parecia
     defeito quando era só a janela errada. Ambas entram em 30 dias e devolvem o
     período de antes ao sair: o filtro do cliente não se perde. */
  const MIN_30_DIAS = new Set(['abc','repasse'])
  function goTab(id:string){
    const entrando = MIN_30_DIAS.has(id) && !MIN_30_DIAS.has(tab)
    const saindo   = MIN_30_DIAS.has(tab) && !MIN_30_DIAS.has(id)
    if(entrando){
      prePeriodRef.current={period,custom:customRange}
      if(period==='hoje'||period==='ontem'){ setPeriod('30d'); setCustomRange(null) }
    } else if(saindo && prePeriodRef.current){
      setPeriod(prePeriodRef.current.period)
      setCustomRange(prePeriodRef.current.custom)
      prePeriodRef.current=null
    }
    ultimaDoGrupoRef.current[grupoDaTab(id)]=id
    setTab(id)
  }
  function goGrupo(gid:string){
    if(gid===grupo) return                       // já está aqui: clique não sacode a tela
    goTab(telaAoEntrarNoGrupo(gid,ultimaDoGrupoRef.current))
  }
  useEffect(()=>{
    let alive=true
    // 23/12: três estados. Erro deixa `null` + aviso com "Tentar de novo"; só a resposta do servidor diz "não conectado".
    setAmazonErro(false)
    lerConexao('/api/amazon/status').then(v=>{ if(!alive) return; if(v===null) setAmazonErro(true); else setAmazonConnected(v) })
    return ()=>{ alive=false }
  },[vezConexao])
  useEffect(()=>{
    if(!amazonConnected) return
    let alive=true, tries=0
    setRealDre(null); setDreErro(false)
    const load=()=>{
      fetch(`/api/amazon/finance?from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`).then(r=>r.json()).then(f=>{
        if(!alive) return
        if(!f||!f.linhas){ setDreErro(true); return }
        // venda sem faturamento = falha transitória na estimativa de preço (Pending) → retenta 1x
        if((f.vendas||0)>0 && (f.faturamento||0)<=0 && tries++<2){ setTimeout(load,4000); return }
        setRealDre(f)
        // 29/09: número guardado ainda VELHO (stale) — mostra "atualizando" e busca de novo a cada 5s
        // (até ~2 min) em vez de trocar calado no próximo acesso ("o valor muda toda hora").
        agendar(f)
      }).catch(()=>{ if(alive) setDreErro(true) })
    }
    let staleTries=0, parciais=0
    // 23/12: extrato ainda incompleto (extrasParciais) também busca de novo, a cada 30 s por até 4 min.
    const agendar=(x:any)=>{ if(x.stale){ if(staleTries++<48) setTimeout(recarregarVelho,5000) } else if(x.extrasParciais&&parciais++<8) setTimeout(recarregarVelho,30000) }
    const recarregarVelho=()=>{ if(!alive) return; const r=computeRange(period,customRange); fetch(`/api/amazon/finance?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}`).then(x=>x.json()).then(n=>{ if(!alive||!n||!n.linhas) return; setRealDre(n); agendar(n) }).catch(()=>{}) }
    load()
    return ()=>{ alive=false }
  },[amazonConnected,range.from,range.to])
  // ── AUTO-REFRESH da DRE (fim do "só atualiza no F5") ───────────────────────
  // Só em período ABERTO (que inclui agora); Ontem/mês passado não mudam mais.
  // ⚠️ Recalcula o range a cada tick: em 'hoje' o `to` é o instante em que a tela
  // abriu — repetir a MESMA janela deixaria a venda nova FORA dela pra sempre.
  // Não zera o estado: a tela nunca pisca, o número só troca quando o novo chega.
  useEffect(()=>{
    if(!amazonConnected) return
    const aberto=PERIODOS_ABERTOS.has(period)||(period==='custom'&&!!customRange&&sameDay(customRange.to,new Date()))
    if(!aberto) return
    let alive=true
    const silentLoad=()=>{
      if(typeof document!=='undefined'&&document.visibilityState==='hidden') return  // aba escondida não gasta chamada
      const r=computeRange(period,customRange)
      fetch(`/api/amazon/finance?from=${encodeURIComponent(r.from)}&to=${encodeURIComponent(r.to)}`)
        .then(x=>x.json()).then(f=>{ if(alive&&f&&f.linhas) setRealDre(f) }).catch(()=>{})
    }
    const timer=setInterval(silentLoad,90000)   // 90s (23/09, era 30s): cada revalidação pagina a Finances na Amazon; a venda nova já chega pelo espelho (3 min)
    // Voltar pro app recarrega na hora — é o caminho de quem tocou no push da venda.
    const onVis=()=>{ if(document.visibilityState==='visible') silentLoad() }
    document.addEventListener('visibilitychange',onVis)
    window.addEventListener('focus',onVis)
    return ()=>{ alive=false; clearInterval(timer); document.removeEventListener('visibilitychange',onVis); window.removeEventListener('focus',onVis) }
  },[amazonConnected,period,customRange])
  // Estoque FBA (Inventory API) — carrega uma vez ao conectar (cache 30min no backend)
  const [inventory,setInventory]=useState<any>(null)
  useEffect(()=>{
    if(!amazonConnected) return
    let alive=true
    fetch('/api/amazon/inventory').then(r=>r.json()).then(d=>{ if(!alive) return; setInventory(Array.isArray(d?.inventario)?d:{inventario:[],error:d?.error||'indisponível'}) }).catch(()=>{ if(alive) setInventory({inventario:[],error:'indisponível'}) })
    return ()=>{ alive=false }
  },[amazonConnected])
  // Série fixa de 30 dias para o gráfico (não muda com o filtro de período — igual ao Gestor)
  const [dre30,setDre30]=useState<any>(null)
  useEffect(()=>{
    if(!amazonConnected) return
    let alive=true
    const now=new Date(); const d30=new Date(now.getTime()-30*86400000); const from=new Date(d30.getFullYear(),d30.getMonth(),d30.getDate()).toISOString(); const to=now.toISOString()
    fetch(`/api/amazon/finance?daily=1&from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`).then(r=>r.json()).then(f=>{ if(alive&&f&&f.daily) setDre30(f) }).catch(()=>{})
    return ()=>{ alive=false }
  },[amazonConnected])
  // ── Ads (Advertising API) — cacheado no backend; lê na hora e, se estiver gerando, faz polling ──
  const [adsConnected,setAdsConnected]=useState<boolean|null>(null)
  const [adsData,setAdsData]=useState<any>(null)      // {spend,sales,acos,roas,byCampaign,stale,updatedAt}
  const [adsLoading,setAdsLoading]=useState(false)
  useEffect(()=>{
    let alive=true
    setAdsErro(false)
    lerConexao('/api/ads/status').then(v=>{ if(!alive) return; if(v===null) setAdsErro(true); else setAdsConnected(v) })
    return ()=>{ alive=false }
  },[vezConexao])
  useEffect(()=>{
    if(!adsConnected) return
    let alive=true, tries=0
    let timer:ReturnType<typeof setTimeout>|null=null   // captura pra limpar no cleanup (evita timer órfão)
    const win=adsWindow(period)
    // Manda também o from/to exato do período: a conta demo usa isso p/ o Ads bater com
    // o dia/intervalo escolhido (inclusive "custom"/calendário). Backend real usa a janela.
    const qs=`window=${win}&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
    setAdsData(null); setAdsLoading(true)
    const tick=()=>{
      fetch(`/api/ads/report?${qs}`).then(r=>r.json()).then(d=>{
        if(!alive) return
        if(d && d.ready){ setAdsData(d); setAdsLoading(false) }
        // Ads parou de sincronizar (07/12, caso Maikel): o backend avisa em vez de somar dias faltando como zero.
        else if(d && d.desatualizado){ setAdsData(d); setAdsLoading(false) }
        // Jitter (12-15s) pra 100 clientes não baterem no MESMO tick e virarem
        // rajada sincronizada no backend/Ads API. 1ª geração leva ~10min.
        else if(d && d.generating && tries++<70){ timer=setTimeout(tick,12000+Math.floor(Math.random()*3000)) }
        else setAdsLoading(false)
      }).catch(()=>{ if(alive) setAdsLoading(false) })
    }
    tick()
    return ()=>{ alive=false; if(timer) clearTimeout(timer) }
  },[adsConnected,period,range.from,range.to])
  const adsSpend = adsData?.ready ? Number(adsData.spend)||0 : null
  // Custo (CMV) por SKU — informado pelo seller, salvo no metadata do usuário
  // 23/12: custos, extras, lançamentos e imposto passam por lib/usePreferencia.ts — grava item por item (o servidor
  // mescla), trava a edição se a leitura falhou e só diz "salvo" com confirmação.
  const custosS=useMapaSalvo('gestao_cmv')
  // CUSTOS EXTRAS por unidade — prep center, etiquetagem, embalagem, frete de
  // entrada. Fica separado do CMV na tela (o seller precisa enxergar quanto do
  // custo é o produto e quanto é a operação), mas soma junto em TODO cálculo:
  // é custo por unidade vendida igual ao CMV.
  const extrasS=useMapaSalvo('gestao_extras')
  // ── LANÇAMENTOS AVULSOS POR PEDIDO (crédito extra / custo eventual) ──────────
  // ⚠️ Guardados FORA do custo unitário de propósito: são daquele pedido, não do
  // SKU. Se virassem CMV, valeriam pras próximas vendas todas e distorceriam a
  // margem de tudo que vem depois. Entram na conta como linha própria.
  const ajustesS=useListaSalva<AjustePedido>('gestao_ajustes',{campoId:'id'})
  // Alíquota de imposto (%) — informada pelo seller (default 0 → não deduz nada).
  const impostoS=useValorSalvo<number>('gestao_imposto',0,v=>{ const n=Number(v); return isFinite(n)&&n>0?n:undefined })
  const salvosDaConta=[custosS,extrasS,ajustesS,impostoS]
  // Lucro só com TUDO lido: faltando uma parte, os custos vão vazios e a tela mostra "—" (nunca meia conta).
  const custosProntos=salvosDaConta.every(x=>x.pronto)
  const costs=useMemo(()=>custosProntos?custosS.valor:{},[custosProntos,custosS.valor])
  const extras=useMemo(()=>custosProntos?extrasS.valor:{},[custosProntos,extrasS.valor])
  const ajustes=useMemo(()=>custosProntos?ajustesS.valor:[],[custosProntos,ajustesS.valor])
  const imposto=custosProntos?impostoS.valor:0
  const addAjuste=(a:Omit<AjustePedido,'id'>)=>{
    // id sem depender de lib: pedido+sku+timestamp já é único o bastante aqui.
    if(!ajustesS.adicionar({...a,id:`${a.orderId}-${a.sku}-${Date.now()}`})) alert('Seus lançamentos ainda não carregaram, então não dá para salvar agora. Nada foi apagado.')
  }
  const removeAjuste=(id:string)=>{ if(!ajustesS.remover(id)) alert('Seus lançamentos ainda não carregaram, então não dá para salvar agora. Nada foi apagado.') }
  const situacaoCustos=(()=>{
    const xs=[custosS,extrasS,impostoS]
    if(xs.some(x=>x.erroSalvar)) return 'Não salvou'
    if(xs.some(x=>x.salvando)) return 'Salvando…'
    return xs.some(x=>x.salvou)?'Salvo':'Salva sozinho quando você digita'
  })()

  // ⚠️ FONTE ÚNICA do custo unitário pro resto do painel. Todas as abas recebem
  // ESTE mapa no lugar do `costs` cru — assim custo extra entra em lucro,
  // margem, ROI, MPA, Curva ABC e capital em estoque sem tocar em cada cálculo.
  // Só a aba Gerenciamento recebe os dois mapas separados, pra editar cada um.
  const custoUnit = useMemo(()=>{
    const out:Record<string,number>={}
    for(const sku of new Set([...Object.keys(costs),...Object.keys(extras)])){
      const soma=(costs[sku]||0)+(extras[sku]||0)
      if(soma>0) out[sku]=soma
    }
    return out
  },[costs,extras])
  // Produto selecionado para o modal de detalhamento (lupinha).
  const [detail,setDetail]=useState<{sku:string;name:string;image?:string;asin?:string}|null>(null)
  // ⚠️ Somado PRODUTO A PRODUTO com a mesma conta do modal. Antes era
  // `Σ units × custo` com unidade BRUTA — cobrava o custo do que foi DEVOLVIDO,
  // enquanto o detalhe já usava unidade líquida. Capa e detalhe discordavam.
  const totais = useMemo(
    ()=>totaisDoPeriodo(realDre?.linhas||{},realDre?.produtos||[],realDre?.reembolsos,custoUnit,imposto,
      ajustes,{from:realDre?.period?.from,to:realDre?.period?.to}),
    [realDre,custoUnit,imposto,ajustes],
  )
  const cmv = totais.cmv
  // Margem ANTES de ads = a régua pra julgar ACOS (ACOS acima dela é prejuízo).
  // ⚠️ null quando o CMV não foi cadastrado: sem custo o "lucro" fica inflado e a
  // margem sairia otimista (~85%), calando o NEO justamente em quem mais precisa.
  // Melhor assumir que não sei e pedir o custo do que dar régua errada.
  // ⚠️ Esta régua decide o NEO mandar PAUSAR campanha. Era uma QUARTA fórmula, à
  // parte da fonte única: sem imposto (margem alta demais), cobrando armazenagem e
  // assinatura do período (que não são custo de produto) e dividindo por receita
  // BRUTA. Três desvios empilhados numa régua que manda mexer em gasto real.
  const margemRef = useMemo(()=>{
    const L=realDre?.linhas||{}
    const base=(L.receitaLiquida ?? L.receitaBruta) || 0
    if(!(cmv>0)||!(base>0)) return null
    const liqSemFixos=(realDre?.liqMarketplace||0)+custosFixosDoPeriodo(L)
    // Crédito/custo eventual entram aqui pelo mesmo motivo que entram na capa: a
    // régua tem que ser a mesma margem que o produto exibe, senão o NEO julga o
    // ACOS contra um número que a tela não mostra.
    return (liqSemFixos-cmv-totais.imposto+totais.credito-totais.custoEventual)/base*100
  },[realDre,cmv,totais])
  const realM = realDre?.produtos ? realProductMetrics(realDre,custoUnit,imposto,adsData) : null
  // Produtos que VENDERAM no período mas estão sem custo informado — sem isso o
  // Oráculo não tem como calcular lucro/margem/ROI/MPA (mostra "—").
  const prodsComVenda = (realDre?.produtos||[]).filter((p:any)=>(p.units||0)>0).length
  const semCusto = !custosProntos ? [] : (realDre?.produtos||[]).filter((p:any)=>(p.units||0)>0 && !((custoUnit[p.sku]||0)>0))

  /* ── SELO DE MATURIDADE + DIÁRIO ────────────────────────────────────────────
     A Gestão mistura o relógio da operação (data da compra, provisório) com o do
     repasse (data do lançamento, final, ~6 dias depois). Número que se mexe é
     física do dado — o defeito era não dizer qual relógio está na tela nem o que
     mudou desde a última visita. Congelar seria preferir o número velho ao certo;
     a cura é narrar. */
  const selo = useMemo(()=>maturidadeDoPeriodo(realDre?.period),[realDre?.period?.from,realDre?.period?.to])
  const [diario,setDiario]=useState<Diario|null>(null)
  const [recon,setRecon]=useState<Reconciliacao|null>(null)
  const snapsRef=useRef<Record<string,MarcosPeriodo>|null>(null)
  const narradoRef=useRef<string>('')
  // 23/12: leitura falhou → fica null e nada é gravado por cima do histórico.
  useEffect(()=>{ lerPreferencia('gestao_snapshots').then(r=>{ if(r.ok) snapsRef.current = normalizarMarcos(r.valor as Parameters<typeof normalizarMarcos>[0]) }) },[])
  useEffect(()=>{
    if(!realDre || snapsRef.current===null || !custosProntos) return
    const L=realDre.linhas||{}
    const chave=chaveDoPeriodo(realDre.period)
    // Um período só se narra uma vez por visita: sem isto, cada revalidação de 90s
    // reescreveria a referência e o diário nunca teria o que contar.
    if(narradoRef.current===chave) return
    // TODAS as parcelas do lucro, porque a reconciliação decompõe a diferença nelas
    // — parcela que falta é diferença atribuída ao motivo errado.
    const atual=snapshotDoPeriodo(realDre.period,{
      receitaBruta:L.receitaBruta||0, devolucoes:L.devolucoes||0,
      /* ⚠️ `?? null`, nunca `|| 0`: payload anterior à decomposição não tem estas
         parcelas, e gravar 0 afirmaria que o anúncio pedia R$0,00 — o diário
         então "explicaria" a receita inteira como desconto. Ausente é ausente. */
      precoTabela:L.precoTabela ?? null, desconto:L.promocoes ?? null,
      comissao:L.comissao||0, fba:L.fba||0, taxaPrograma:L.taxaPrograma||0,
      armazenagem:L.armazenagem||0, assinatura:L.assinatura||0, outrasTaxas:L.outrasTaxas||0,
      cmv, imposto:totais.imposto, credito:totais.credito, custoEventual:totais.custoEventual,
      unidades:realDre.unidades||0,
      lucro:cmv>0?lucroDoPeriodo(realDre.liqMarketplace||0,{cmv,imposto:totais.imposto,credito:totais.credito,custoEventual:totais.custoEventual}):null,
    },selo.nivel)
    const marcos=snapsRef.current[chave]||null
    const d=narrarMudancas(marcos?.ultimo,atual)
    // A reconciliação usa o marco MAIS ANTIGO — a promessa que a ferramenta fez
    // enquanto o período ainda estava aberto. Comparar com a última visita
    // responderia "mudou desde ontem", que é o diário, não o fechamento.
    const r=reconciliar(marcos?.primeiro,atual)
    narradoRef.current=chave
    setDiario(d); setRecon(r)
    // Só move a régua quando há novidade: um F5 dois minutos depois não pode
    // apagar o ponto de comparação e deixar o seller sem a explicação.
    if(marcos && !d) return
    // ⚠️ `primeiro` NUNCA é sobrescrito: é a estimativa original. Sobrescrever
    // apagaria justamente a promessa contra a qual o fechamento se compara.
    const novo={...snapsRef.current,[chave]:{primeiro:marcos?.primeiro||atual,ultimo:atual}}
    // Guarda os 20 períodos mais recentes — o metadata não é lugar de histórico.
    const chaves=Object.keys(novo).sort((a,b)=>Date.parse(novo[b].ultimo.visto)-Date.parse(novo[a].ultimo.visto)).slice(0,20)
    const podado:Record<string,MarcosPeriodo>={}; for(const k of chaves) podado[k]=novo[k]
    snapsRef.current=podado
    void salvarPreferencia('gestao_snapshots',podado)
  },[realDre,cmv,totais,selo.nivel,custosProntos])

  const realAbcData = realM ? realAbc(realM) : null
  useEffect(()=>{
    let s = (typeof document!=='undefined' && document.documentElement.getAttribute('data-theme')) || ''
    if(!s) try{ s = localStorage.getItem(THEME_KEY)||'' }catch{}
    if(s && THEMES[s]) setThemeKey(s)
  },[])
  // Sincroniza com o tema global controlado pelo topbar do painel (fonte única de verdade)
  useEffect(()=>{
    if(theme && THEMES[theme]) setThemeKey(theme)
  },[theme])
  // Visual novo: liberado pra todos em 06/10/2026 (paleta ouro no escuro, ouroClaro no claro).
  const ouro=true
  const t=ouro ? (themeKey==='light' ? THEMES.ouroClaro : THEMES.ouro) : (THEMES[themeKey]||THEMES.dark)

  // Sem resposta (conexão ou DRE): o aviso com "Tentar de novo" fica no lugar do conteúdo — nada de "carregando" eterno.
  const semResposta = ['resumo','vendas','abc','analit','gerenc','relat','fulfil'].includes(tab)
    && ((amazonErro&&amazonConnected===null) || (dreErro&&!realDre&&tab!=='fulfil'))
    || (tab==='ads'&&adsErro&&adsConnected===null)
  const d=useMemo(()=>getFinanceData(),[])
  const m=useMemo(()=>productMetrics(d),[d])
  const abc=useMemo(()=>abcCurve(d),[d])

  return(
    <ThemeCtx.Provider value={t}>
      {/* Rodapé com 92px: a bolinha do Suporte é fixed no canto inferior direito e
          ocupa ~80px — com os 28px de antes ela cobria a última linha de conteúdo
          de qualquer aba (foi o que escondeu o botão da sonda de Ads). */}
      <div style={{background:t.dark?'transparent':t.pageBg,borderRadius:t.dark?0:16,border:t.dark?'none':`1px solid ${t.line}`,padding:t.dark?'2px 0 92px':'18px 20px 92px',minHeight:'calc(100vh - 80px)'}}>
        <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;600;700&display=swap"/>
        <link rel="stylesheet" precedence="default" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&family=Roboto:wght@400;500;700&display=swap"/>
        <link rel="stylesheet" precedence="default" href="https://cdn.jsdelivr.net/npm/@tabler/icons-webfont@3.24.0/dist/tabler-icons.min.css"/>

        {/* Header — visual novo (só admin) */}
        {ehOuro(t) && (
          <CabecalhoOuro grupo={soAds?'Ads · Amazon':'Gestão · Amazon'} titulo={soAds?'NEO no comando dos':'O lucro real da'} destaque={soAds?'anúncios':'sua operação'}
            sub={<><span style={{display:'inline-flex',alignItems:'center',gap:7}}><span style={{width:7,height:7,borderRadius:'50%',background:realDre&&!realDre.stale?t.grn:t.gold,boxShadow:`0 0 10px ${realDre&&!realDre.stale?t.grn:t.gold}`}}/>{realDre?(realDre.stale?'atualizando os números…':'dados reais da Amazon'):amazonConnected===null?(amazonErro?'sem resposta da Amazon agora':'verificando sua conexão…'):amazonConnected?'carregando dados reais…':(soAds?'conecte sua conta para começar':'conecte sua conta para ver seus dados')}</span></>}
            acoes={<>
              <button onClick={()=>setHide(v=>!v)} title="Ocultar valores" style={{background:'rgba(255,255,255,.03)',border:'1px solid rgba(243,238,226,.12)',borderRadius:999,width:44,height:44,color:t.t2,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}>
                <i className={`ti ti-${hide?'eye-off':'eye'}`} style={{fontSize:19}} aria-hidden="true"/>
              </button>
              <PeriodPicker value={period} custom={customRange} onChange={(k,r)=>{ setPeriod(k); setCustomRange(r) }}/>
            </>}/>
        )}
        {!ehOuro(t) && <div style={{display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap' as const,marginBottom:14}}>
          <div>
            <h2 style={{fontFamily:FG,fontSize:21,fontWeight:600,color:t.t1,letterSpacing:'-0.02em'}}>{soAds?'Ads · Amazon':'Gestão'}</h2>
            <p style={{fontSize:12,color:t.t2,marginTop:1}}>{soAds
              ? <>O NEO no comando dos seus anúncios · <span style={{color:realDre&&!realDre.stale?t.grn:t.goldText,fontWeight:500}}>{realDre?(realDre.stale?'atualizando os números…':'dados reais da Amazon'):amazonConnected===null?(amazonErro?'sem resposta da Amazon agora':'verificando sua conexão…'):amazonConnected?'carregando dados reais…':'conecte sua conta para começar'}</span></>
              : <>Visão financeira da sua operação Amazon · <span style={{color:realDre&&!realDre.stale?t.grn:t.goldText,fontWeight:500}}>{realDre?(realDre.stale?'atualizando os números…':'dados reais da Amazon'):amazonConnected===null?(amazonErro?'sem resposta da Amazon agora':'verificando sua conexão…'):amazonConnected?'carregando dados reais…':'conecte sua conta para ver seus dados'}</span></>}</p>
          </div>
          <div style={{display:'flex',alignItems:'center',gap:8}}>
            <button onClick={()=>setHide(v=>!v)} title="Ocultar valores"
              style={{background:t.card,border:`1px solid ${t.line}`,borderRadius:9,width:34,height:34,color:t.t2,cursor:'pointer',display:'flex',alignItems:'center',justifyContent:'center'}}>
              <i className={`ti ti-${hide?'eye-off':'eye'}`} style={{fontSize:18}} aria-hidden="true"/>
            </button>
            <PeriodPicker value={period} custom={customRange} onChange={(k,r)=>{ setPeriod(k); setCustomRange(r) }}/>
          </div>
        </div>}

        {/* Conexão Amazon */}
        {amazonErro && amazonConnected===null && (
          <AvisoErro onAcao={()=>setVezConexao(v=>v+1)}><b style={{color:t.t1}}>Não consegui falar com a Amazon agora.</b> Sua conexão não mudou. Não precisa conectar de novo.</AvisoErro>
        )}
        {adsErro && adsConnected===null && !amazonErro && (tab==='ads'||tab==='resumo') && (
          <AvisoErro onAcao={()=>setVezConexao(v=>v+1)}><b style={{color:t.t1}}>Não consegui falar com o Amazon Ads agora.</b> Sua conexão não mudou. Os valores de anúncio ficam em branco até responder.</AvisoErro>
        )}
        {amazonConnected===false && (
          <div style={{background:t.card,border:`1px solid ${t.gold}`,borderRadius:12,padding:'14px 16px',marginBottom:16,display:'flex',alignItems:'center',justifyContent:'space-between',gap:12,flexWrap:'wrap' as const}}>
            <div style={{display:'flex',alignItems:'center',gap:11}}>
              <i className="ti ti-plug" style={{fontSize:22,color:t.gold}} aria-hidden="true"/>
              <div>
                <div style={{fontSize:13,fontWeight:600,color:t.t1}}>Conecte sua conta Amazon</div>
                <div style={{fontSize:11.5,color:t.t2}}>Veja sua DRE real e automática, sem subir planilha.</div>
              </div>
            </div>
            <a href="/api/amazon/connect" style={{background:t.gold,color:t.dark?'#1c1606':'#3a2a05',fontWeight:600,fontSize:12.5,padding:'10px 16px',borderRadius:9,textDecoration:'none',whiteSpace:'nowrap' as const}}>Conectar conta Amazon</a>
          </div>
        )}
        {amazonConnected===true && (
          <div style={{display:'flex',alignItems:'center',gap:10,marginBottom:16,flexWrap:'wrap' as const}}>
            <span style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11.5,fontWeight:600,color:t.grn,background:t.pillGrn[0],padding:'5px 11px',borderRadius:20}}>
              <i className="ti ti-circle-check" style={{fontSize:14}} aria-hidden="true"/>Conta Amazon conectada
            </span>
            <button onClick={()=>{ if (!confirm('Desconectar apaga do Oráculo os pedidos e o financeiro desta loja, e ao reconectar tudo é baixado de novo (pode levar horas). Use só se for trocar de loja. Desconectar mesmo?')) return; fetch('/api/amazon/disconnect',{method:'POST'}).then(()=>location.reload()) }} style={{background:'none',border:'none',color:t.t3,fontSize:11,cursor:'pointer',fontFamily:'inherit',textDecoration:'underline'}}>desconectar</button>
            {adsConnected===true && (<>
              <span style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11.5,fontWeight:600,color:t.grn,background:t.pillGrn[0],padding:'5px 11px',borderRadius:20}}>
                <i className="ti ti-speakerphone" style={{fontSize:13}} aria-hidden="true"/>Ads conectado
              </span>
              {adsData?.desatualizado && (
                <a href="/api/ads/connect" title="O Ads parou de sincronizar (a Amazon costuma pedir nova autorização). Reconectar não apaga nada." style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11.5,fontWeight:600,color:t.red,background:t.dark?'rgba(239,68,68,.12)':'#fdecec',padding:'5px 11px',borderRadius:20,textDecoration:'none'}}>
                  <i className="ti ti-alert-triangle" style={{fontSize:13}} aria-hidden="true"/>Ads sem atualizar{adsData?.atualizadoAte?` desde ${String(adsData.atualizadoAte).split('-').reverse().slice(0,2).join('/')}`:''} · Reconectar
                </a>
              )}
              <button onClick={()=>{ if(confirm('Desconectar apenas o Ads? Sua conta Amazon (SP-API) continua conectada. Você poderá reconectar o Ads com a conta certa.')) fetch('/api/ads/disconnect',{method:'POST'}).then(()=>location.reload()) }} style={{background:'none',border:'none',color:t.t3,fontSize:11,cursor:'pointer',fontFamily:'inherit',textDecoration:'underline'}}>desconectar Ads</button>
            </>)}
            {adsConnected===false && (
              <a href="/api/ads/connect" style={{display:'inline-flex',alignItems:'center',gap:6,fontSize:11.5,fontWeight:600,color:t.dark?'#1c1606':'#3a2a05',background:t.gold,padding:'6px 12px',borderRadius:20,textDecoration:'none'}}>
                <i className="ti ti-speakerphone" style={{fontSize:13}} aria-hidden="true"/>Conectar Ads
              </a>
            )}
          </div>
        )}

        {!soAds && <BarraGestao grupo={grupo} tab={tab} semCusto={semCusto.length} onGrupo={goGrupo} onTab={goTab}/>}

        {/* O AVISO DA TARIFA FBA SAIU EM 01/08/2026, no dia da virada.
            Ele existiu pra dar tempo de rever preço ANTES da mudança; a partir
            do dia em que ela vale, repetir "vai mudar" só ocupa o topo da tela.
            A regra nova (R$6 fixos a partir de R$79) já entra sozinha pela
            VIGÊNCIA em calc.ts — `fbaPromoInfo` decide pela data, então a conta
            de tarifa nem soube que este banner existia.
            ⚠️ `lib/tarifaFbaAgo26.ts` FICA, com os testes: a campanha morre em
            31/01/2027 e o aviso da próxima virada nasce dele. */}

        <AvisoSalvo dados={salvosDaConta} oQue="seus custos, imposto e lançamentos" consequencia="Lucro e margem ficam em branco e a edição fica travada até carregar."/>

        {/* 23/12: o aviso morava num cartão que não é renderizado (RealDRECard). */}
        {!soAds && realDre?.extrasParciais && ['resumo','vendas','abc','analit','relat'].includes(tab) && (
          <div role="status" style={{display:'flex',gap:9,alignItems:'flex-start',background:t.dark?'rgba(255,183,3,0.06)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(255,183,3,0.22)':'#FDE68A'}`,borderRadius:11,padding:'10px 13px',marginBottom:16}}>
            <i className="ti ti-clock-exclamation" style={{fontSize:14,color:t.gold,marginTop:1}} aria-hidden="true"/>
            <span style={{fontSize:11.5,color:t.t2,lineHeight:1.45}}><b style={{color:t.t1}}>Extrato deste período ainda incompleto.</b> Devoluções, armazenagem e taxas podem estar faltando, então o lucro pode estar maior do que o real. Estou buscando o resto.</span>
          </div>
        )}

        {/* ⚠️ Produtos vendidos SEM custo informado → Lucro/Margem/ROI/Lucro pós
            ADS/MPA aparecem como "—". Era a dúvida nº1 dos clientes ("os números
            não aparecem"): a Amazon informa o que você VENDEU, não o que PAGOU. */}
        {!soAds && semCusto.length>0 && tab!=='gerenc' && (
          <div style={{display:'flex',alignItems:'flex-start',gap:12,flexWrap:'wrap' as const,background:t.dark?'rgba(240,180,41,0.07)':'#FFFBEB',border:`1px solid ${t.dark?'rgba(240,180,41,0.3)':'#FDE68A'}`,borderRadius:12,padding:'13px 15px',marginBottom:16}}>
            <i className="ti ti-alert-triangle" style={{fontSize:17,color:t.gold,marginTop:1,flexShrink:0}} aria-hidden="true"/>
            <div style={{flex:1,minWidth:200}}>
              <div style={{fontSize:12.5,fontWeight:600,color:t.t1,marginBottom:3}}>
                {semCusto.length===prodsComVenda ? 'Você ainda não informou o custo dos seus produtos' : `${semCusto.length} de ${prodsComVenda} produtos estão sem custo cadastrado`}
              </div>
              <div style={{fontSize:11.5,color:t.t2,lineHeight:1.55}}>
                <b>Lucro, Margem, ROI, Lucro pós ADS e MPA</b> só aparecem depois que você informa quanto paga por cada produto — a Amazon envia o que você <i>vendeu</i>, nunca o que você <i>pagou</i>.
              </div>
            </div>
            <button onClick={()=>goTab('gerenc')}
              style={{flexShrink:0,background:t.gold,color:t.dark?'#1c1606':'#3a2a05',border:'none',borderRadius:9,padding:'9px 14px',fontSize:12,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>
              Informar custos
            </button>
          </div>
        )}

        {/* 30/09: número guardado nunca passa por "o de agora" — barra de progresso em destaque e números
            apagados até o cálculo novo chegar (pedido do João). */}
        {amazonConnected && !soAds && (['resumo','vendas','abc','analit','relat'].includes(tab) || (dreErro&&!realDre&&tab==='gerenc')) && (
          !realDre && dreErro
            ? <div role="alert" style={{display:'flex',gap:9,alignItems:'center',background:t.card,border:`1px solid ${t.line}`,borderRadius:12,padding:'12px 15px',marginBottom:14,fontSize:12.5,color:t.t2}}>
                <i className="ti ti-cloud-off" style={{fontSize:16,color:t.t3}} aria-hidden="true"/>
                <span>Não consegui buscar seus dados da Amazon agora. <b style={{color:t.t1}}>Nenhum número foi mostrado pra não te mostrar algo errado</b> — tente de novo em instantes.</span>
                <button onClick={()=>window.location.reload()} style={{marginLeft:'auto',background:t.gold,color:t.dark?'#1c1606':'#3a2a05',border:'none',borderRadius:8,padding:'7px 12px',fontSize:12,fontWeight:700,cursor:'pointer',fontFamily:'inherit'}}>Tentar de novo</button>
              </div>
          : !realDre
            ? <CarregandoDados modo="inicial" cores={{gold:t.gold,t1:t.t1,t2:t.t2,t3:t.t3,card:t.card,line:t.line}}/>
            : realDre.stale
              ? <CarregandoDados modo="atualizando" previsaoSeg={realDre.previsaoSeg} jaSeg={realDre.recalculandoHaSeg}
                  horaDoNumero={realDre._computedAt?new Date(realDre._computedAt):null} cores={{gold:t.gold,t1:t.t1,t2:t.t2,t3:t.t3,card:t.card,line:t.line}}/>
              : null
        )}
        {/* Conteúdo */}
        <div style={{display:semResposta?'none':undefined,opacity:realDre?.stale&&['resumo','vendas','abc','analit','relat'].includes(tab)?0.4:1,transition:'opacity .3s'}}>
        {tab==='resumo' && <Resumo hide={hide} realDre={realDre} selo={selo} diario={diario} recon={recon} cmv={cmv} impostoTotal={totais.imposto} credito={totais.credito} custoEventual={totais.custoEventual} armazenagemMedida={totais.armazenagem} semCusto={custosProntos?totais.semCusto:0} receitaSemCusto={totais.receitaSemCusto} adsReal={adsData} costs={custoUnit} chart30={dre30} connected={amazonConnected} adsConnected={adsConnected} imposto={imposto} onDetail={setDetail}/>}
        {tab==='vendas' && <Vendas realDre={realDre} costs={costs} extras={extras} imposto={imposto} connected={amazonConnected} hide={hide} adsReal={adsData} onDetail={setDetail} ajustes={ajustes} onAddAjuste={addAjuste} onRemoverAjuste={removeAjuste}/>}
        {tab==='abc'    && <CurvaABC realDre={realDre} costs={custoUnit} adsReal={adsData} inv={inventory} connected={amazonConnected} mockD={abc} hide={hide} imposto={imposto} ajustes={ajustes} onDetail={setDetail}/>}
        {tab==='ads'    && <Ads m={m} hide={hide} adsReal={adsData} adsConnected={adsConnected} adsLoading={adsLoading} isAdmin={isAdmin} margemAds={margemRef} realDre={realDre} inv={inventory}/>}
        {tab==='analit' && <Analitico realDre={realDre} hide={hide} connected={amazonConnected} mockM={m} costs={custoUnit} imposto={imposto} adsReal={adsData}/>}
        {tab==='gerenc' && <Gerenciamento realDre={realDre} inv={inventory} costs={costs} extras={extras} onCost={custosS.definir} onExtra={extrasS.definir} custosProntos={custosProntos} impostoPronto={custosProntos} situacao={situacaoCustos} mockM={m} hide={hide} connected={amazonConnected} imposto={imposto} onImposto={impostoS.definir} isAdmin={isAdmin}/>}
        {tab==='avaliac' && <Avaliacoes t={{card:t.card,line:t.line,t1:t.t1,t2:t.t2,t3:t.t3,gold:t.gold,grn:t.grn,red:t.red,dark:!!t.dark}}/>}
        {tab==='fulfil' && <Fulfillment inv={inventory} realDre={realDre} connected={amazonConnected} mockM={m} costs={custoUnit} hide={hide}/>}
        {tab==='relat'  && !custosProntos && !salvosDaConta.some(x=>x.erroLeitura) && <LoadingBox/>}
        {tab==='relat'  && custosProntos && <Relatorio realDre={realDre} inv={inventory} costs={custoUnit} adsReal={adsData} cmv={costs} extras={extras} imposto={imposto}/>}
        </div>
        {tab==='repasse'&& <RepassesHub connected={amazonConnected} range={range} hide={hide}/>}
        {tab==='dre'    && <div style={{marginTop:-8}}><FinanceiroPanel promoActive={promoActive} promoType={promoType}/></div>}

        {/* Modal de detalhamento (lupinha) — sobre qualquer aba */}
        {detail && realDre && <ProdutoDetalhe produto={detail} realDre={realDre} adsReal={adsData} costs={custoUnit} imposto={imposto} hide={hide} onClose={()=>setDetail(null)} ajustes={ajustes}/>}
      </div>
    </ThemeCtx.Provider>
  )
}
