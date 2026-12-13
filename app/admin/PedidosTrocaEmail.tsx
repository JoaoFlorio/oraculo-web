'use client'
// 🔒 13/12 (varredura 3, decisão do João): pedidos de TROCA DE E-MAIL abertos pelo suporte. O suporte não troca mais direto
// (com a senha nova indo para o endereço que ele digitasse, tomava a conta do cliente). O e-mail antigo já foi avisado.
// Aprovar = troca em todo o sistema + senha nova e acesso no e-mail NOVO. Recusar = nada muda. Some quando não há pedido.
import { useEffect, useState } from 'react'

type Pedido = { id: string; antigo: string; novo: string; pedido_por: string; criado_em: string; erro: string | null; aviso_enviado: boolean }

export default function PedidosTrocaEmail({ C }: { C: Record<string, string> }) {
  const [itens, setItens] = useState<Pedido[] | null>(null)
  const [erro, setErro] = useState('')
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [decidindo, setDecidindo] = useState('')
  const carregar = () => fetch('/api/admin/users?pedidosEmail=1', { cache: 'no-store' })
    .then(r => r.ok ? r.json() : Promise.reject(r.status)).then(d => { setItens(d.pedidos || []); setErro('') })
    .catch(e => setErro(`não consegui carregar os pedidos de troca de e-mail (${e})`))
  useEffect(() => { void carregar() }, [])

  const decidir = async (p: Pedido, decisao: 'aprovar' | 'recusar') => {
    const pergunta = decisao === 'aprovar'
      ? `Aprovar a troca de e-mail?\n\n${p.antigo}\n→ ${p.novo}\n\nPedido por ${p.pedido_por}. A conta passa para o e-mail novo e o acesso (senha nova) vai para lá. Confira com o cliente antes.`
      : `Recusar a troca de e-mail?\n\n${p.antigo}\n→ ${p.novo}\n\nNada muda na conta.`
    if (!confirm(pergunta)) return
    setDecidindo(p.id); setMsg(null)
    try {
      const r = await fetch('/api/admin/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pedidoId: p.id, decisao }) })
      const d = await r.json().catch(() => ({}))
      if (r.ok) setMsg({ text: decisao === 'aprovar' ? `E-mail trocado: ${p.antigo} → ${d.email || p.novo}. Acesso enviado para o e-mail novo.` : `Pedido recusado. ${p.antigo} continua igual.`, ok: true })
      else setMsg({ text: d.error || 'Erro ao decidir o pedido.', ok: false })
      await carregar()
    } catch { setMsg({ text: 'Falha de conexão.', ok: false }) }
    finally { setDecidindo('') }
  }

  if (itens && !itens.length && !msg) return null
  const card = { background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: '16px 18px' }
  return (
    <div style={{ ...card, marginBottom: 16 }}>
      <div style={{ fontSize: 15, fontWeight: 800, color: C.t1, marginBottom: 6 }}>✉️ Troca de e-mail pedida pelo suporte {itens && itens.length > 0 && <span style={{ color: C.gold }}>· {itens.length} pendente{itens.length > 1 ? 's' : ''}</span>}</div>
      <div style={{ fontSize: 12.5, color: C.t2, lineHeight: 1.6, marginBottom: 12 }}>
        A troca só vale quando você aprova. Aprovar passa a conta para o e-mail novo e manda o acesso (senha nova) para lá. O e-mail antigo já recebeu um aviso do pedido.
      </div>
      {msg && <div style={{ fontSize: 12.5, marginBottom: 10, color: msg.ok ? C.green : C.red }}>{msg.text}</div>}
      {erro && <div style={{ fontSize: 12.5, color: C.red }}>{erro}</div>}
      {!itens && !erro && <div style={{ fontSize: 12.5, color: C.t3 }}>Carregando…</div>}
      {itens && !itens.length && <div style={{ fontSize: 13, color: C.t3 }}>Nada pendente.</div>}
      {itens && itens.length > 0 && (
        <div style={{ display: 'grid', gap: 8 }}>
          {itens.map(p => (
            <div key={p.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', padding: '10px 12px', borderRadius: 10, border: `1px solid ${C.line}` }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 700, color: C.t1, wordBreak: 'break-all' }}>{p.antigo} → <span style={{ color: C.gold }}>{p.novo}</span></div>
                <div style={{ fontSize: 12, color: C.t2, marginTop: 2 }}>
                  Pedido por {p.pedido_por} · {new Date(p.criado_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                  {' · '}{p.aviso_enviado ? 'e-mail antigo avisado' : 'aviso ao e-mail antigo não saiu'}
                </div>
                {p.erro && <div style={{ fontSize: 12, color: C.red, marginTop: 2 }}>Última tentativa falhou: {p.erro}</div>}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button onClick={() => decidir(p, 'aprovar')} disabled={!!decidindo}
                  style={{ padding: '8px 14px', borderRadius: 9, border: 'none', background: C.gold, color: '#0b0b12', fontSize: 12.5, fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit', opacity: decidindo ? 0.6 : 1 }}>
                  {decidindo === p.id ? 'Salvando…' : 'Aprovar'}
                </button>
                <button onClick={() => decidir(p, 'recusar')} disabled={!!decidindo}
                  style={{ padding: '8px 14px', borderRadius: 9, border: `1px solid ${C.line}`, background: 'transparent', color: C.t2, fontSize: 12.5, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', opacity: decidindo ? 0.6 : 1 }}>
                  Recusar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
