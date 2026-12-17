'use client'
import CancelarNaGreenn from './CancelarNaGreenn'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { sairDaConta } from '@/lib/sairDaConta'

// TELA DO SUPORTE — admin RESTRITO (role 'support'). Vê SÓ a lista de clientes e
// reenvia a senha (gera uma nova e manda SÓ pro e-mail do cliente — desde 28/10 o suporte não vê a senha). Não vê vendas,
// faturamento, equipe nem conta demo — e o backend recusa qualquer outra ação
// (ver getClientsSession / clientsLevel). Componente separado do AdminClient de
// propósito: isola o que essa pessoa pode tocar.

// 05/10/2026: visual novo — mesma linguagem do site/login (obsidiana + ouro, Archivo/Instrument Sans).
const C = {
  bg: '#05060A', card: '#0E0F0E', line: 'rgba(243,238,226,0.08)', line2: 'rgba(243,238,226,0.16)',
  t1: '#F3EEE2', t2: '#B9B3A6', t3: '#7E796E', gold: '#FFC83D',
  green: '#34D399', amber: '#FBBF24', red: '#F87171',
}
const GOLD_GRAD = 'linear-gradient(180deg,#FFE7A3 0%,#FFC83D 50%,#EBA31A 100%)'
const FUNDO = 'radial-gradient(70vmax 55vmax at -10% -20%, rgba(255,200,61,0.13), transparent 60%), radial-gradient(55vmax 45vmax at 115% 120%, rgba(255,170,40,0.08), transparent 60%), linear-gradient(rgba(255,255,255,0.018) 1px, transparent 1px) 0 0 / 64px 64px, linear-gradient(90deg, rgba(255,255,255,0.018) 1px, transparent 1px) 0 0 / 64px 64px, #05060A'
const DISPLAY = "var(--tg-display),'Archivo',sans-serif"
const PLAN_LABEL: Record<string, string> = { free: 'Gratuito', monthly: 'Mensal', biannual: 'Semestral', annual: 'Anual', lifetime: 'Vitalício' }
const SITE = 'https://app.oraculojf.com.br'

interface Cli { id: string; name: string; email: string; phone?: string | null; plan: string; active: boolean; expiresAt?: string | null; createdAt?: string; teste?: 'ativo' | 'encerrado' | null }

function statusOf(c: Cli): { label: string; color: string } {
  if (!c.active) return { label: 'Inativo', color: C.red }
  // 06/10: teste grátis não é pagante — status próprio
  if (c.teste === 'ativo') return { label: 'Em teste grátis', color: C.amber }
  if (c.teste === 'encerrado') return { label: 'Teste encerrado', color: C.red }
  if (c.plan === 'lifetime') return { label: 'Ativo', color: C.green }
  if (c.expiresAt && new Date(c.expiresAt).getTime() < Date.now()) return { label: 'Expirado', color: C.amber }
  return { label: 'Ativo', color: C.green }
}

export default function SupportClient({ name }: { name: string }) {
  const [clients, setClients] = useState<Cli[]>([])
  const [busca, setBusca] = useState('')
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null)
  const [enviando, setEnviando] = useState<string | null>(null)
  const [gerado, setGerado] = useState<{ email: string; password: string; licenseKey: string } | null>(null)
  const [copiado, setCopiado] = useState<string | null>(null)
  const [form, setForm] = useState({ email: '', name: '', phone: '', plan: 'monthly' })
  const [criando, setCriando] = useState(false)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const r = await fetch('/api/admin/users', { cache: 'no-store' })
      if (r.status === 401) { window.location.href = '/login'; return }
      const d = await r.json()
      setClients(Array.isArray(d.users) ? d.users : [])
    } catch { setMsg({ text: 'Falha ao carregar os clientes.', ok: false }) }
    setLoading(false)
  }, [])
  useEffect(() => { carregar() }, [carregar])

  async function logout() { await sairDaConta(); window.location.href = '/login' }

  async function reenviar(c: Cli) {
    if (!confirm(`Gerar uma NOVA senha para ${c.email} e reenviar o e-mail de acesso?\n\nA senha antiga deixa de funcionar.`)) return
    setEnviando(c.email); setMsg(null); setGerado(null)
    try {
      const r = await fetch('/api/admin/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: c.email }) })
      const d = await r.json()
      if (r.ok) { setGerado({ email: c.email, password: d.password || '', licenseKey: d.licenseKey || '—' }); setMsg({ text: `Senha nova enviada para o e-mail ${c.email}. ✓`, ok: true }) }
      else setMsg({ text: d.error || 'Erro ao reenviar.', ok: false })
    } catch { setMsg({ text: 'Falha de conexão.', ok: false }) }
    setEnviando(null)
  }

  // 11/11: cliente digitou o e-mail errado na compra. 16/12 (João): o suporte troca DIRETO de novo (teto diário, aviso ao
  // e-mail antigo e registro de quem trocou ficam no backend). Se o e-mail certo já tem conta (renovou com e-mail errado),
  // as duas contas são JUNTADAS e o cliente entra no e-mail certo com a senha de sempre.
  async function trocarEmail(c: Cli) {
    const novo = (prompt(`E-mail CERTO de ${c.name || c.email}:\n(atual: ${c.email})`) || '').trim().toLowerCase()
    if (!novo) return
    if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(novo)) { setMsg({ text: 'Esse e-mail não parece válido.', ok: false }); return }
    if (!confirm(`Trocar o e-mail da conta:\n\n${c.email}\n→ ${novo}\n\nO acesso (com senha nova) vai para o e-mail novo e o e-mail atual recebe um aviso. Se a conta tiver Amazon ou Mercado Livre conectado, a troca vai para o João aprovar. Se o e-mail novo já tiver conta (cliente renovou com o e-mail errado), as duas contas são juntadas. Confira letra por letra.`)) return
    setEnviando(c.email); setMsg(null); setGerado(null)
    try {
      const r = await fetch('/api/admin/users', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: c.email, novoEmail: novo }) })
      const d = await r.json()
      if (r.ok && d.pedido) setMsg({ text: `⏳ ${d.mensagem}`, ok: true })
      else if (r.ok) setMsg({ text: d.juntou ? `Contas juntadas: a compra de ${c.email} foi para ${d.email || novo}. O cliente entra no e-mail certo com a senha que já usava. ✓` : `E-mail trocado para ${d.email || novo}. O acesso com senha nova foi para o e-mail novo. ✓`, ok: true })
      else setMsg({ text: d.error || 'Erro ao trocar o e-mail.', ok: false })
    } catch { setMsg({ text: 'Falha de conexão.', ok: false }) }
    setEnviando(null)
  }

  // 01/12 (João): passar cliente existente para o VITALÍCIO (o João recebe um aviso a cada um). Conta bloqueada = só o admin.
  async function passarVitalicio(c: Cli) {
    if (!confirm(`Passar ${c.name || c.email} para o VITALÍCIO?\n\n${c.email}\nPlano atual: ${c.teste ? 'Teste grátis' : PLAN_LABEL[c.plan] || c.plan}\n\nO acesso fica liberado para sempre (site e extensão).`)) return
    setEnviando(c.email); setMsg(null); setGerado(null)
    try {
      const r = await fetch('/api/admin/users', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: c.email, plan: 'lifetime' }) })
      const d = await r.json().catch(() => ({}))
      if (r.ok) { setMsg({ text: `${c.email} agora é VITALÍCIO. ✓`, ok: true }); await carregar() }
      else setMsg({ text: d.error || 'Erro ao passar para o vitalício.', ok: false })
    } catch { setMsg({ text: 'Falha de conexão.', ok: false }) }
    setEnviando(null)
  }

  async function criarCliente(e: React.FormEvent) {
    e.preventDefault()
    if (!form.email.trim()) return
    setCriando(true); setMsg(null); setGerado(null)
    try {
      const r = await fetch('/api/admin/users', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form) })
      const d = await r.json()
      if (r.ok) {
        setGerado({ email: form.email, password: d.password || '', licenseKey: d.licenseKey || '—' })
        setMsg({
          text: d.action === 'updated'
            ? `Cliente já existia — plano atualizado para ${PLAN_LABEL[form.plan] || form.plan}.`
            : d.emailEnviado
              ? `Acesso criado e e-mail enviado para ${form.email}. ✓`
              : `Acesso criado — ⚠️ o e-mail pode não ter saído, confira/reenvie.`,
          ok: true,
        })
        setForm({ email: '', name: '', phone: '', plan: 'monthly' })
        carregar()
      } else setMsg({ text: d.error || 'Erro ao criar o acesso.', ok: false })
    } catch { setMsg({ text: 'Falha de conexão.', ok: false }) }
    setCriando(false)
  }

  function copiar(id: string, texto: string) {
    navigator.clipboard?.writeText(texto).then(() => { setCopiado(id); setTimeout(() => setCopiado(null), 1800) })
  }

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    if (!q) return clients
    return clients.filter(c => (c.name || '').toLowerCase().includes(q) || c.email.toLowerCase().includes(q) || (c.phone || '').includes(q))
  }, [clients, busca])

  const inputSt: React.CSSProperties = { background: 'rgba(255,255,255,0.035)', border: `1px solid ${C.line2}`, color: C.t1, fontSize: 13, padding: '10px 14px', borderRadius: 12, outline: 'none', fontFamily: 'inherit' }
  const th: React.CSSProperties = { fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.t3, textAlign: 'left', padding: '8px 12px', borderBottom: `1px solid ${C.line}` }
  const td: React.CSSProperties = { padding: '10px 12px', borderBottom: `1px solid ${C.line}` }

  // 28/10: o suporte não vê mais a senha — ela vai só para o e-mail do cliente; a mensagem do WhatsApp avisa onde olhar.
  const msgSend = gerado
    ? (gerado.password
      ? `Olá! Seu acesso ao ORÁCULO 🔮\n\nSite: ${SITE}/login\nE-mail: ${gerado.email}\nSenha: ${gerado.password}\nChave da extensão: ${gerado.licenseKey}`
      : `Olá! Seu acesso ao ORÁCULO 🔮 acabou de ser enviado para o seu e-mail (${gerado.email}).\n\nProcure por "Acesso ORÁCULO" na caixa de entrada e também no spam/promoções. Lá estão a sua senha e a chave da extensão.\n\nSite: ${SITE}/login`)
    : ''

  return (
    <div style={{ minHeight: '100vh', background: FUNDO, color: C.t1, fontFamily: "var(--tg-corpo),'Instrument Sans',system-ui,sans-serif", padding: '24px 22px', backgroundAttachment: 'fixed' }}>
      <div style={{ maxWidth: 1080, margin: '0 auto' }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <svg width="44" viewBox="0 0 1000 440" aria-hidden="true" style={{ filter: 'drop-shadow(0 0 10px rgba(255,200,61,0.45))', flexShrink: 0 }}><g fill="none" stroke="#FFC83D" strokeWidth="34" strokeLinejoin="round"><path d="M70 220Q500-90 930 220Q500 530 70 220Z" /><path d="M70 220Q500-20 930 220Q500 460 70 220Z" strokeWidth="26" /><circle cx="500" cy="220" r="105" strokeWidth="26" /></g><circle cx="500" cy="220" r="40" fill="#FFE7A3" /></svg>
            <div>
            <div style={{ fontFamily: DISPLAY, fontStretch: '125%', fontSize: 15, fontWeight: 600, letterSpacing: '0.3em' }}>ORÁCULO <span style={{ color: C.gold }}>SUPORTE</span></div>
            <div style={{ fontSize: 11, color: C.t3, marginTop: 2 }}>{name} · <span style={{ color: C.gold, textTransform: 'uppercase', fontWeight: 700 }}>suporte</span> · reenvio de senha</div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <a href="/dashboard" style={{ background: 'transparent', border: `1px solid ${C.gold}55`, color: C.gold, fontSize: 12, padding: '8px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none' }}>Painel do cliente ↗</a>
            <button onClick={logout} style={{ background: 'transparent', border: `1px solid ${C.line2}`, color: C.t2, fontSize: 12, padding: '8px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit' }}>Sair</button>
          </div>
        </div>

        {/* 27/09: assinaturas antigas pra cancelar na Greenn (troca de plano) — some quando não há nada */}
        <CancelarNaGreenn C={C} compacto />

        {msg && (
          <div style={{ marginBottom: 16, padding: '11px 14px', borderRadius: 10, fontSize: 13, background: msg.ok ? 'rgba(52,211,153,0.08)' : 'rgba(248,113,113,0.08)', border: `1px solid ${msg.ok ? 'rgba(52,211,153,0.3)' : 'rgba(248,113,113,0.3)'}`, color: msg.ok ? C.green : C.red }}>{msg.text}</div>
        )}

        {/* Card da senha gerada */}
        {gerado && (
          <div style={{ marginBottom: 20, background: 'linear-gradient(180deg,rgba(20,20,16,0.92),rgba(10,11,14,0.92))', border: '1px solid rgba(255,200,61,0.3)', borderRadius: 18, padding: '18px 20px' }}>
            <div style={{ fontFamily: DISPLAY, fontStretch: '106%', fontSize: 15, fontWeight: 700, letterSpacing: '-0.01em', color: C.gold, marginBottom: 4 }}>✓ Dados de acesso</div>
            <div style={{ fontSize: 12, color: C.t3, marginBottom: 14 }}>O e-mail já foi enviado para <strong style={{ color: C.t2 }}>{gerado.email}</strong>. {gerado.password ? 'Se preferir, copie e mande você mesmo:' : 'A senha vai só para o e-mail do cliente (segurança). Mande a mensagem pronta no WhatsApp avisando onde olhar:'}</div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
              {([['E-mail', gerado.email], ...(gerado.password ? [['Senha', gerado.password]] : []), ['Chave da extensão', gerado.licenseKey]] as string[][]).map(([lbl, val]) => (
                <div key={lbl} style={{ flex: '1 1 200px', background: '#0A0A0F', borderRadius: 8, padding: '10px 14px', border: `1px solid ${C.line}` }}>
                  <div style={{ fontSize: 9, color: C.t3, marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{lbl}</div>
                  <div style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700, color: lbl === 'Chave da extensão' ? C.gold : C.green, wordBreak: 'break-all' }}>{val}</div>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {gerado.password && <button onClick={() => copiar('senha', gerado.password)} style={{ background: 'rgba(240,180,41,0.1)', border: '1px solid rgba(240,180,41,0.35)', color: C.gold, fontSize: 11, fontWeight: 700, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>{copiado === 'senha' ? '✓ Copiado' : 'Copiar senha'}</button>}
              <button onClick={() => copiar('msg', msgSend)} style={{ background: GOLD_GRAD, border: 'none', color: '#1a1305', fontSize: 11, fontWeight: 800, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>{copiado === 'msg' ? '✓ Mensagem copiada' : 'Copiar mensagem pronta'}</button>
              <button onClick={() => setGerado(null)} style={{ background: 'transparent', border: `1px solid ${C.line2}`, color: C.t2, fontSize: 11, padding: '7px 14px', borderRadius: 8, cursor: 'pointer', fontFamily: 'inherit' }}>Fechar</button>
            </div>
          </div>
        )}

        {/* Novo cliente — a Marli cria igual o admin; o e-mail de acesso sai na hora */}
        <div style={{ marginBottom: 20, background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: '18px 20px' }}>
          <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 3 }}>Novo cliente</div>
          <div style={{ fontSize: 12, color: C.t3, marginBottom: 16 }}>Gera senha + chave da extensão e <strong style={{ color: C.t2 }}>envia o e-mail de acesso automaticamente</strong>.</div>
          <form onSubmit={criarCliente} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, alignItems: 'end' }}>
            <div>
              <label style={{ fontSize: 10, color: C.t3, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>E-mail *</label>
              <input required type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="cliente@email.com" style={{ ...inputSt, width: '100%', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ fontSize: 10, color: C.t3, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Nome</label>
              <input type="text" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Nome do cliente" style={{ ...inputSt, width: '100%', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ fontSize: 10, color: C.t3, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Telefone</label>
              <input type="text" value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="(11) 90000-0000" inputMode="tel" style={{ ...inputSt, width: '100%', boxSizing: 'border-box' }} />
            </div>
            <div>
              <label style={{ fontSize: 10, color: C.t3, fontWeight: 700, letterSpacing: '0.06em', textTransform: 'uppercase', display: 'block', marginBottom: 6 }}>Plano</label>
              <select value={form.plan} onChange={e => setForm({ ...form, plan: e.target.value })} style={{ ...inputSt, width: '100%', boxSizing: 'border-box' }}>
                {(['monthly', 'biannual', 'annual', 'lifetime'] as const).map(p =>  /* 01/12: suporte também dá vitalício (o João recebe aviso) */ <option key={p} value={p}>{PLAN_LABEL[p]}</option>)}
              </select>
            </div>
            <button type="submit" disabled={criando} style={{ background: GOLD_GRAD, color: '#1a1305', fontWeight: 800, fontSize: 13, padding: '11px 18px', borderRadius: 10, border: 'none', cursor: criando ? 'default' : 'pointer', fontFamily: 'inherit', opacity: criando ? 0.6 : 1, whiteSpace: 'nowrap' }}>{criando ? 'Criando…' : 'Criar acesso'}</button>
          </form>
        </div>

        {/* Lista de clientes */}
        <div style={{ background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: '16px 18px' }}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 16, alignItems: 'center', flexWrap: 'wrap' }}>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Buscar por nome, e-mail ou telefone…" style={{ ...inputSt, flex: '1 1 260px' }} />
            <button onClick={carregar} style={{ background: 'transparent', border: `1px solid ${C.line2}`, color: C.t2, fontSize: 12, padding: '9px 16px', borderRadius: 9, cursor: 'pointer', fontFamily: 'inherit' }}>Atualizar</button>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead><tr>{['Cliente', 'Contato', 'Plano', 'Status', 'Ações'].map(h => <th key={h} style={th}>{h}</th>)}</tr></thead>
              <tbody>
                {loading && <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: C.t3 }}>Carregando…</td></tr>}
                {!loading && filtrados.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: 40, color: C.t3 }}>Nenhum cliente encontrado.</td></tr>}
                {!loading && filtrados.map(c => {
                  const st = statusOf(c)
                  return (
                    <tr key={c.id}>
                      <td style={td}><div style={{ fontWeight: 600, color: C.t1 }}>{c.name || '—'}</div></td>
                      <td style={td}>
                        <div style={{ color: C.t2, fontSize: 11.5 }}>{c.email}</div>
                        <div style={{ color: C.t3, fontSize: 11, marginTop: 2 }}>{c.phone || 'sem telefone'}</div>
                      </td>
                      <td style={td}><span style={{ color: C.t2 }}>{c.teste ? 'Teste grátis' : PLAN_LABEL[c.plan] || c.plan}</span></td>
                      <td style={td}><span style={{ color: st.color, fontWeight: 700 }}>● {st.label}</span></td>
                      <td style={td}>
                        <button onClick={() => reenviar(c)} disabled={enviando === c.email}
                          style={{ background: 'rgba(240,180,41,0.08)', border: '1px solid rgba(240,180,41,0.3)', color: C.gold, fontSize: 11, padding: '5px 12px', borderRadius: 7, cursor: enviando === c.email ? 'default' : 'pointer', fontFamily: 'inherit', fontWeight: 600, opacity: enviando === c.email ? 0.5 : 1 }}>
                          {enviando === c.email ? 'Enviando…' : 'Reenviar senha'}
                        </button>
                        <button onClick={() => trocarEmail(c)} disabled={enviando === c.email} title="O cliente digitou o e-mail errado na compra. Troca na hora; se o e-mail certo já tiver conta, junta as duas."
                          style={{ marginLeft: 6, background: 'rgba(94,155,224,0.08)', border: '1px solid rgba(94,155,224,0.3)', color: '#5E9BE0', fontSize: 11, padding: '5px 12px', borderRadius: 7, cursor: enviando === c.email ? 'default' : 'pointer', fontFamily: 'inherit', fontWeight: 600, opacity: enviando === c.email ? 0.5 : 1 }}>
                          Pedir troca de e-mail
                        </button>
                        {c.plan !== 'lifetime' && c.active && (
                          <button onClick={() => passarVitalicio(c)} disabled={enviando === c.email} title="Libera o acesso para sempre"
                            style={{ marginLeft: 6, background: 'rgba(74,222,128,0.08)', border: '1px solid rgba(74,222,128,0.3)', color: C.green, fontSize: 11, padding: '5px 12px', borderRadius: 7, cursor: enviando === c.email ? 'default' : 'pointer', fontFamily: 'inherit', fontWeight: 600, opacity: enviando === c.email ? 0.5 : 1 }}>
                            Passar p/ vitalício
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
        <div style={{ fontSize: 11, color: C.t3, marginTop: 14, textAlign: 'center' }}>Você pode criar clientes, passar cliente para o vitalício, reenviar senha e corrigir e-mail digitado errado na compra. Vendas e faturamento ficam só com o admin.</div>
      </div>
    </div>
  )
}
