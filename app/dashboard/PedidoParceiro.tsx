'use client'
// 13/12/2026 (varredura 3) — PEDIDO DE ACESSO DE PARCEIRO. A Sellion/Mentoria pede (backend /api/partner/consent) e o
// CLIENTE decide aqui: Autorizar ou Recusar (grava data, versão do texto e IP — /api/user/parceiros). Enquanto não decide,
// o parceiro não lê nada (403 "aguardando autorização do cliente"). "Agora não" esconde só nesta sessão do navegador.
// Revogar depois: Meu perfil → Acesso de parceiros.
import { useEffect, useState } from 'react'

type Pedido = { id: string; nome: string; entraNoPainel: boolean }
const CHAVE = 'oraculo_pedido_parceiro_depois'

export default function PedidoParceiro({ pedidos }: { pedidos: Pedido[] }) {
  const [fila, setFila] = useState<Pedido[]>([])
  const [enviando, setEnviando] = useState(false)
  const [erro, setErro] = useState<string | null>(null)

  useEffect(() => {
    let depois = false
    try { depois = sessionStorage.getItem(CHAVE) === '1' } catch { /* sem storage: mostra */ }
    if (!depois) setFila(pedidos)
  }, [pedidos])

  const atual = fila[0]
  if (!atual) return null

  async function decidir(acao: 'autorizar' | 'recusar') {
    setErro(null); setEnviando(true)
    try {
      const r = await fetch('/api/user/parceiros', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ parceiro: atual.id, acao }) })
      if (!r.ok && r.status !== 409) { setErro('Não consegui salvar agora. Tente de novo.'); return }
      setFila(f => f.slice(1))
    } catch { setErro('Falha de conexão. Tente de novo.') }
    finally { setEnviando(false) }
  }
  const depois = () => { setFila([]); try { sessionStorage.setItem(CHAVE, '1') } catch { /* ok */ } }

  const botao = { padding: '10px 16px', borderRadius: 10, fontWeight: 700, fontSize: 13.5, cursor: 'pointer', fontFamily: 'inherit' } as const
  return (
    <div role="dialog" aria-labelledby="pp-titulo" style={{ position: 'fixed', right: 16, bottom: 16, zIndex: 900, width: 'min(380px, calc(100vw - 32px))', boxSizing: 'border-box',
      background: 'var(--ou-card, #10121B)', border: '1px solid var(--ou-ouro, #FFC83D)', borderRadius: 16, padding: 18, boxShadow: '0 24px 60px -24px rgba(0,0,0,.7)', color: 'var(--ou-t1, #F3F3FB)' }}>
      <h3 id="pp-titulo" style={{ margin: '0 0 8px', fontSize: 16 }}>A {atual.nome} pediu acesso aos seus números</h3>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: 'var(--ou-t2, #A3A8C3)' }}>
        Se você autorizar, a {atual.nome} passa a ver o faturamento, o lucro, os pedidos, o estoque e os anúncios da sua conta no Oráculo
        {atual.entraNoPainel ? ' e pode entrar no seu painel para ajudar na operação' : ''}.
        Você pode revogar quando quiser em Meu perfil.
      </p>
      {erro && <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ou-verm, #F87171)', marginTop: 10 }}>{erro}</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
        <button type="button" className="ouro-botao" disabled={enviando} onClick={() => decidir('autorizar')} style={{ height: 40, padding: '0 18px', fontSize: 14 }}>Autorizar</button>
        <button type="button" disabled={enviando} onClick={() => decidir('recusar')} style={{ ...botao, border: '1px solid var(--ou-linha, rgba(255,255,255,0.18))', background: 'transparent', color: 'var(--ou-t1, #F3F3FB)' }}>Recusar</button>
        <button type="button" disabled={enviando} onClick={depois} style={{ ...botao, border: 'none', background: 'transparent', color: 'var(--ou-t3, #6B7090)', marginLeft: 'auto' }}>Agora não</button>
      </div>
    </div>
  )
}
