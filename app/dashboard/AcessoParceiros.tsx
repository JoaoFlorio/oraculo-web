'use client'
// 13/12/2026 (varredura 3) — ACESSO DE PARCEIROS no Meu perfil: mostra quem (Sellion/Mentoria) vê os números do
// cliente e o botão "Revogar acesso de parceiros" (LGPD: revogar tem que ser tão fácil quanto autorizar).
// Grava a revogação com data, versão e IP (/api/user/parceiros).
import { useEffect, useState } from 'react'

type Parceiro = { id: string; nome: string; estado: 'autorizado' | 'pendente' | 'nao' }

export default function AcessoParceiros() {
  const [lista, setLista] = useState<Parceiro[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)

  const carregar = () => fetch('/api/user/parceiros', { cache: 'no-store' }).then(r => r.json())
    .then(j => setLista(Array.isArray(j?.parceiros) ? j.parceiros : [])).catch(() => setLista([]))
  useEffect(() => { void carregar() }, [])

  const ativos = (lista ?? []).filter(p => p.estado !== 'nao')

  async function revogar() {
    setMsg(null); setEnviando(true)
    try {
      const r = await fetch('/api/user/parceiros', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ acao: 'revogar' }) })
      if (!r.ok) { setMsg({ ok: false, text: 'Não consegui revogar agora. Tente de novo.' }); return }
      setMsg({ ok: true, text: 'Pronto: nenhum parceiro tem mais acesso aos seus números.' })
      await carregar()
    } catch { setMsg({ ok: false, text: 'Falha de conexão. Tente de novo.' }) }
    finally { setEnviando(false) }
  }

  return (
    <div className="ouro-cartao">
      <div className="ouro-cartao-cab"><h3>Acesso de parceiros</h3></div>
      <p style={{ margin: '-6px 0 14px', fontSize: 13, lineHeight: 1.6, color: 'var(--ou-t2)' }}>
        {lista === null ? 'Carregando…'
          : ativos.length === 0 ? 'Nenhum parceiro (Sellion, Mentoria) tem acesso aos números da sua conta.'
          : ativos.map(p => `${p.nome}: ${p.estado === 'autorizado' ? 'autorizado' : 'pediu acesso (aguardando você)'}`).join(' · ')}
      </p>
      {msg && <div style={{ fontSize: 12.5, fontWeight: 600, color: msg.ok ? 'var(--ou-verde)' : 'var(--ou-verm)', marginBottom: 10 }}>{msg.text}</div>}
      <button type="button" onClick={revogar} disabled={enviando || ativos.length === 0}
        style={{ width: '100%', padding: '10px 16px', borderRadius: 10, border: '1px solid var(--ou-verm, #F87171)', background: 'transparent', color: 'var(--ou-verm, #F87171)', fontWeight: 700, fontSize: 13.5, cursor: ativos.length ? 'pointer' : 'default', opacity: ativos.length ? 1 : 0.5, fontFamily: 'inherit' }}>
        {enviando ? 'Revogando…' : 'Revogar acesso de parceiros'}
      </button>
    </div>
  )
}
