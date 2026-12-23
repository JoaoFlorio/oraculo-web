'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'

/* 23/12: RADAR DE PRODUTOS — o que VÁRIOS clientes acharam nos catálogos, na ordem do João: demanda, avaliação e margem.
   Só agregado: aparece com 2+ clientes e nunca mostra quem subiu, o fornecedor ou o custo. */
type Nivel = 'forte' | 'atencao' | 'conferir'
interface Produto {
  asin: string; titulo: string; foto: string | null; link: string; contas: number; vendasMes: number | null; vendasMedida: boolean
  nota: number | null; avaliacoes: number | null; preco: number; precoDias: number; margemFaixa: string; pontos: number
  nivel: Nivel; motivos: string[]; clienteVende: boolean
}
interface Dados { em: string; analisados: number; contas: number; total: number; resumo: Record<Nivel, number>; produtos: Produto[] }

const NIVEIS: { id: Nivel; nome: string; cor: string; ajuda: string }[] = [
  { id: 'forte', nome: 'Fortes', cor: '#3DDC97', ajuda: '100+ vendas por mês, nota 4 ou mais com 20+ avaliações e margem de 20% ou mais.' },
  { id: 'atencao', nome: 'Atenção', cor: '#FFC83D', ajuda: 'Bons, mas com um ponto fraco: nota de 3 a 3,9, menos vendas ou margem menor.' },
  { id: 'conferir', nome: 'Conferir', cor: '#9AA4B2', ajuda: 'Falta um dado: avaliação que ninguém leu ainda ou preço com mais de 45 dias.' },
]
const reais = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const inteiro = (n: number) => n.toLocaleString('pt-BR')

export default function RadarProdutos({ C, card }: { C: any; card: any }) {
  const [d, setD] = useState<Dados | null>(null)
  const [erro, setErro] = useState('')
  const [nivel, setNivel] = useState<Nivel>('forte')
  const [busca, setBusca] = useState('')
  const [semCliente, setSemCliente] = useState(false)
  const carregar = useCallback(() => {
    setErro('')
    fetch('/api/admin/radar').then(async r => { const j = await r.json(); if (!r.ok || !j.produtos) throw new Error(); setD(j) }).catch(() => setErro('Não consegui montar o radar agora.'))
  }, [])
  useEffect(() => { const t = setTimeout(carregar, 0); return () => clearTimeout(t) }, [carregar])
  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase()
    return (d?.produtos || []).filter(p => p.nivel === nivel && (!semCliente || !p.clienteVende) && (!t || p.titulo.toLowerCase().includes(t)))
  }, [d, nivel, busca, semCliente])
  const atual = NIVEIS.find(n => n.id === nivel)!
  const dado = (rotulo: string, valor: string, sub: string) => (
    <div style={{ minWidth: 0 }}>
      <div style={{ fontSize: 10.5, color: C.t3 }}>{rotulo}</div>
      <div style={{ fontSize: 15, fontWeight: 700, color: C.t1, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>{valor}</div>
      <div style={{ fontSize: 10.5, color: C.t3 }}>{sub}</div>
    </div>
  )
  return (
    <section>
      <div style={{ fontSize: 13, color: C.t2, maxWidth: 720, lineHeight: 1.55, marginBottom: 14 }}>
        Produtos que <b style={{ color: C.t1 }}>dois ou mais clientes</b> acharam nos catálogos, na sua ordem: demanda, avaliação e margem. Não mostra quem subiu, o fornecedor nem o custo.
      </div>
      {erro && <div role="alert" style={{ ...card, padding: 14, marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', color: C.t1 }}>{erro}
        <button onClick={carregar} style={{ minHeight: 40, padding: '0 16px', borderRadius: 9, border: `1px solid ${C.gold}55`, background: 'transparent', color: C.gold, cursor: 'pointer', fontFamily: 'inherit' }}>Tentar de novo</button></div>}
      {!d && !erro && <div style={{ color: C.t3, fontSize: 13 }}>Montando o radar…</div>}
      {d && <>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
          {NIVEIS.map(n => (
            <button key={n.id} onClick={() => setNivel(n.id)} aria-pressed={nivel === n.id} style={{ minHeight: 42, padding: '0 16px', borderRadius: 999, cursor: 'pointer', fontFamily: 'inherit', fontSize: 13, fontWeight: 700,
              border: `1px solid ${nivel === n.id ? n.cor : C.line}`, background: nivel === n.id ? `${n.cor}1c` : 'transparent', color: nivel === n.id ? n.cor : C.t2 }}>{n.nome} <span style={{ fontVariantNumeric: 'tabular-nums' }}>{inteiro(d.resumo[n.id])}</span></button>
          ))}
          <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" style={{ flex: '1 1 180px', minWidth: 0, minHeight: 42, padding: '0 14px', borderRadius: 10, border: `1px solid ${C.line}`, background: 'rgba(255,255,255,0.03)', color: C.t1, fontFamily: 'inherit', fontSize: 16 }} />
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 42, fontSize: 12.5, color: C.t2, cursor: 'pointer' }}><input type="checkbox" checked={semCliente} onChange={e => setSemCliente(e.target.checked)} /> Esconder o que cliente já vende</label>
        </div>
        <div style={{ fontSize: 12, color: C.t3, marginBottom: 14 }}>{atual.ajuda} {inteiro(d.analisados)} anúncios de {inteiro(d.contas)} contas, montado às {new Date(d.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.</div>
        {!lista.length && <div style={{ ...card, padding: 18, fontSize: 13, color: C.t2 }}>Nenhum produto com esses filtros.</div>}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 330px), 1fr))', gap: 12 }}>
          {lista.map(p => (
            <a key={p.asin} href={p.link} target="_blank" rel="noopener noreferrer" style={{ ...card, padding: 14, display: 'flex', flexDirection: 'column', gap: 12, textDecoration: 'none', color: C.t1 }}>
              <div style={{ display: 'flex', gap: 12 }}>
                <div style={{ width: 76, height: 76, borderRadius: 10, background: '#fff', flex: 'none', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {p.foto ? <img src={p.foto} alt="" loading="lazy" style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} /> : <span style={{ fontSize: 10, color: '#667' }}>sem foto</span>}
                </div>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.35, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{p.titulo}</div>
                  <div style={{ fontSize: 11.5, color: C.t3, marginTop: 4 }}>{p.contas} clientes acharam{p.clienteVende ? ' · cliente já vende' : ''}</div>
                </div>
                <div style={{ flex: 'none', textAlign: 'right' }}><div style={{ fontSize: 22, fontWeight: 800, color: atual.cor, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{p.pontos}</div><div style={{ fontSize: 10.5, color: C.t3 }}>pontos</div></div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: '10px 14px', borderTop: `1px solid ${C.line}`, paddingTop: 12 }}>
                {dado('Vendas por mês', p.vendasMes ? `${inteiro(p.vendasMes)}${p.vendasMedida ? '+' : ''}` : 'sem dado', p.vendasMedida ? 'selo da Amazon' : 'estimativa pelo ranking')}
                {dado('Avaliação', p.nota != null ? `${p.nota.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} ★` : 'sem dado', p.avaliacoes != null ? `${inteiro(p.avaliacoes)} avaliações` : 'ninguém leu ainda')}
                {dado('Margem', p.margemFaixa, 'antes do imposto')}
                {dado('Preço', reais(p.preco), p.precoDias === 0 ? 'lido hoje' : `lido há ${p.precoDias} ${p.precoDias === 1 ? 'dia' : 'dias'}`)}
              </div>
              {p.motivos.length > 0 && <div style={{ fontSize: 11.5, color: atual.cor, lineHeight: 1.45 }}>{p.motivos.join(' · ')}</div>}
            </a>
          ))}
        </div>
      </>}
    </section>
  )
}
