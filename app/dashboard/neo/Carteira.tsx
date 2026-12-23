'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useVisualNovo } from '../ouro/useVisualNovo'
import o from './NeoChat.ouro.module.css'
import { PortalJanela, useJanela } from '../Janela'

// CARTEIRA DE CRÉDITOS DO NEO — saldo no topo da aba + recarga por PIX.
//
// ⚠️ Enquanto o backend responder `ativa: false` (flag NEO_CARTEIRA_ATIVA
// desligada), este componente não renderiza NADA. Mostrar "saldo: 0" pra quem
// nem sabe que existe carteira só gera dúvida e chamado de suporte.

const OURO = '#f0b429'

interface Evento { id: number; tipo: string; creditos: number; motivo: string; created_at: string }
interface Pacote { valor: number; creditos: number }
interface Franquia { usados: number; limite: number; restante: number; renovaEm?: string }
// 29/10: a franquia renova no DIA DA ASSINATURA (não mais dia 1º) — o backend manda a data (AAAA-MM-DD).
const ddmm = (iso?: string) => iso ? iso.split('-').reverse().slice(0, 2).join('/') : ''
interface Status {
  ativa: boolean
  saldo: number
  // Franquia mensal inclusa (renova todo mês no dia da assinatura). O chip soma com `saldo`.
  franquia?: Franquia
  extrato: Evento[]
  // Pacotes com desconto por volume (os botões). O "outro valor" usa a taxa base.
  pacotes: Pacote[]
  creditosPorReal: number
  valores: number[]
  recargaMin: number
  recargaMax: number
  custos: { anuncio: number; imagem: number }
  precisaCadastro: boolean
  pagamentoConfigurado: boolean
  teste?: boolean   // 05/10: no teste grátis não tem recarga (só depois de assinar)
}

const brl = (n: number) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', minimumFractionDigits: n % 1 ? 2 : 0 })

export default function Carteira() {
  const [st, setSt] = useState<Status | null>(null)
  const [aberto, setAberto] = useState(false)
  // Visual novo (só admin, em validação): troca só a apresentação do chip.
  const novo = useVisualNovo()

  const carregar = useCallback(async () => {
    try {
      const r = await fetch('/api/carteira/status', { cache: 'no-store' })
      const d = await r.json()
      if (d && typeof d.saldo === 'number') setSt(d)
    } catch { /* silencioso: carteira é acessório, não pode quebrar a aba do NEO */ }
  }, [])

  useEffect(() => { carregar() }, [carregar])

  // Tempo real: quando o NEO gera/ajusta uma imagem (consome crédito), ele
  // dispara este evento e o chip recarrega na hora — antes só atualizava ao
  // sair e voltar pra aba.
  useEffect(() => {
    const onMudou = () => carregar()
    window.addEventListener('neo:creditos-mudou', onMudou)
    return () => window.removeEventListener('neo:creditos-mudou', onMudou)
  }, [carregar])

  if (!st?.ativa) return null

  // O que o seller pode gastar AGORA = franquia do mês + créditos comprados.
  // (Antes o chip mostrava só o comprado, aparecendo "0" pra quem tinha os 150.)
  const disponivel = (st.franquia?.restante ?? 0) + st.saldo
  // Chama atenção (dourado) só quando não dá mais pra um anúncio — quando de fato importa.
  const acabando = disponivel < st.custos.anuncio

  if (novo) {
    return (
      <>
        <div className={o.carteira}>
          <div className={o.carteiraLinha}>
            <span className={`${o.carteiraPilula}${acabando ? ` ${o.carteiraBaixa}` : ''}`}>
              <span className={o.carteiraIc} aria-hidden="true">◈</span>
              <b>{disponivel.toLocaleString('pt-BR')}</b>
              <span>crédito{disponivel === 1 ? '' : 's'}</span>
            </span>
            <button data-venda="1" className={o.botaoSec} onClick={() => setAberto(true)}>Recarregar</button>
          </div>
          {st.franquia && st.franquia.limite > 0 && (
            <div className={o.carteiraRenova}>{st.franquia.limite.toLocaleString('pt-BR')} créditos renovados {st.franquia.renovaEm ? `em ${ddmm(st.franquia.renovaEm)}` : 'todo mês'}</div>
          )}
        </div>

        {aberto && (
          <ModalRecarga
            status={st}
            onFechar={() => { setAberto(false); carregar() }}
            onCreditou={carregar}
          />
        )}
      </>
    )
  }

  return (
    <>
      <div className="neoWalletWrap">
        <div className={`neoWallet${acabando ? ' low' : ''}`}>
          <span className="wSpark" aria-hidden>◈</span>
          <span className="wNum">{disponivel.toLocaleString('pt-BR')}</span>
          <span className="wLbl">crédito{disponivel === 1 ? '' : 's'}</span>
          <button data-venda="1" className="wBtn" onClick={() => setAberto(true)}>Recarregar</button>
        </div>
        {st.franquia && st.franquia.limite > 0 && (
          <div className="wRenova">{st.franquia.limite.toLocaleString('pt-BR')} créditos renovados {st.franquia.renovaEm ? `em ${ddmm(st.franquia.renovaEm)}` : 'todo mês'}</div>
        )}
      </div>

      {aberto && (
        <ModalRecarga
          status={st}
          onFechar={() => { setAberto(false); carregar() }}
          onCreditou={carregar}
        />
      )}

      <style jsx>{`
        .neoWalletWrap{
          display:flex; flex-direction:column; align-items:flex-end; gap:3px;
          margin:0 0 12px auto; width:fit-content;
        }
        .neoWallet{
          display:flex; align-items:center; gap:8px;
          width:fit-content; padding:7px 8px 7px 13px; border-radius:999px;
          background:rgba(255,255,255,.03); border:1px solid rgba(255,255,255,.07);
          font-size:12.5px; color:rgba(245,239,223,.65); transition:border-color .3s, background .3s;
        }
        /* discreto de propósito — informa sem competir com o saldo */
        .wRenova{ font-size:9.5px; color:rgba(245,239,223,.32); letter-spacing:.02em; padding-right:7px; }
        .neoWallet.low{ border-color:rgba(240,180,41,.4); background:rgba(240,180,41,.07); color:#f5efdf; }
        .wSpark{ color:${OURO}; font-size:11px; opacity:.85; }
        .low .wSpark{ opacity:1; text-shadow:0 0 10px rgba(240,180,41,.6); }
        .wNum{ font-family:'IBM Plex Mono', monospace; font-weight:700; color:#f5efdf; font-size:13px; }
        .wLbl{ opacity:.5; }
        .wSub{ opacity:.35; }
        .wBtn{
          margin-left:4px; font-family:'IBM Plex Mono', monospace; font-size:10.5px; letter-spacing:.1em;
          text-transform:uppercase; color:#1a1204; background:${OURO}; border:none; border-radius:999px;
          padding:6px 13px; cursor:pointer; font-weight:700; transition:transform .15s, box-shadow .2s;
        }
        .wBtn:hover{ transform:translateY(-1px); box-shadow:0 6px 18px rgba(240,180,41,.3); }
        @media (prefers-reduced-motion: reduce){ .wBtn:hover{ transform:none; } }
      `}</style>
    </>
  )
}

function ModalRecarga({ status, onFechar, onCreditou }: {
  status: Status; onFechar: () => void; onCreditou: () => void
}) {
  // Seleção inicial vem dos PACOTES (não de `valores`, que pode estar defasado):
  // o do meio, ou o primeiro. Assim o botão pré-marcado é sempre um que existe.
  const [valorSel, setValorSel] = useState<number | null>(
    status.pacotes[1]?.valor ?? status.pacotes[0]?.valor ?? null,
  )
  const [custom, setCustom] = useState('')     // string do campo "outro valor"
  const [nome, setNome] = useState('')
  const [cpf, setCpf] = useState('')
  const [erro, setErro] = useState<string | null>(null)
  const [gerando, setGerando] = useState(false)
  const [pix, setPix] = useState<{ qrImagem: string | null; qrCopiaECola: string | null; invoiceUrl: string; creditos: number } | null>(null)
  const [pago, setPago] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const saldoInicial = useRef(status.saldo)
  useJanela(onFechar)

  // O valor livre, quando digitado, vence a seleção dos botões.
  const custoNum = custom ? Math.round(parseFloat(custom.replace(',', '.')) * 100) / 100 : NaN
  const usandoCustom = custom.trim() !== '' && !Number.isNaN(custoNum)
  const valor = usandoCustom ? custoNum : valorSel
  // Espelha o backend (creditosDeValor): pacote exato leva o bônus de volume; outro valor leva a taxa do MAIOR pacote
  // que ele alcança (28/10: antes caía na taxa base e R$ 150 rendia menos que o pacote de R$ 120). Número exibido = cobrado.
  const creditosDe = (v: number) => {
    const p = status.pacotes.find(pk => pk.valor === v)
    if (p) return p.creditos
    const taxa = Math.max(status.creditosPorReal, ...status.pacotes.filter(pk => pk.valor <= v).map(pk => pk.creditos / pk.valor))
    return Math.floor(v * taxa + 1e-9)
  }
  const creditos = valor && valor > 0 ? creditosDe(valor) : 0

  const foraDaFaixa = usandoCustom && (custoNum < status.recargaMin || custoNum > status.recargaMax)
  const podeGerar = !!valor && valor >= status.recargaMin && valor <= status.recargaMax && !gerando

  // Depois de gerar o PIX, fica de olho no saldo: quando o webhook creditar, a
  // tela muda sozinha. Para em 10 min pra não pollar pra sempre numa aba esquecida.
  useEffect(() => {
    if (!pix || pago) return
    let vivo = true
    const fim = Date.now() + 10 * 60_000
    const tick = async () => {
      if (!vivo || Date.now() > fim) return
      try {
        const r = await fetch('/api/carteira/status', { cache: 'no-store' })
        const d = await r.json()
        if (vivo && typeof d?.saldo === 'number' && d.saldo > saldoInicial.current) {
          setPago(true); onCreditou(); return
        }
      } catch { /* rede instável não é motivo pra parar de esperar */ }
      if (vivo) setTimeout(tick, 5000)
    }
    const t = setTimeout(tick, 4000)
    return () => { vivo = false; clearTimeout(t) }
  }, [pix, pago, onCreditou])

  async function gerar() {
    if (!valor) return
    setErro(null); setGerando(true)
    try {
      const r = await fetch('/api/carteira/recarga', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ valor, nome, cpfCnpj: cpf }),
      })
      const d = await r.json()
      if (!r.ok) { setErro(d?.error || 'Não consegui gerar a cobrança.'); return }
      setPix({ qrImagem: d.qrImagem, qrCopiaECola: d.qrCopiaECola, invoiceUrl: d.invoiceUrl, creditos: d.creditos })
    } catch {
      setErro('Erro de conexão. Tente de novo.')
    } finally { setGerando(false) }
  }

  return (
    // 23/12: fora do cabeçalho do NEO — ele tem backdrop-filter, que prendia a janela dentro dele (abria cortada em cima)
    <PortalJanela>
    <div className="rcOverlay" onClick={onFechar} role="dialog" aria-modal="true" aria-label="Recarregar créditos">
      <div className="rcCard" onClick={e => e.stopPropagation()}>
        <button type="button" className="rcFechar" onClick={onFechar} aria-label="Fechar">✕</button>
        {pago ? (
          <div className="rcDone">
            <div className="rcCheck">✓</div>
            <h3>Créditos na conta</h3>
            <p>Seus <strong>{pix?.creditos}</strong> créditos já estão disponíveis. Pode voltar a criar anúncios.</p>
            <button className="rcPrimary" onClick={onFechar}>Voltar ao NEO</button>
          </div>
        ) : pix ? (
          <>
            <div className="rcHead"><span className="rcEyebrow">Pagamento PIX</span><h3>{pix.creditos} créditos a caminho</h3></div>
            <p className="rcLead">Assim que o pagamento cair, os créditos entram sozinhos — esta tela avisa.</p>
            {pix.qrImagem && (
              // eslint-disable-next-line @next/next/no-img-element
              <img className="rcQr" src={`data:image/png;base64,${pix.qrImagem}`} alt="QR Code do PIX" />
            )}
            {pix.qrCopiaECola && (
              <button className="rcCopy" onClick={() => {
                navigator.clipboard?.writeText(pix.qrCopiaECola!).then(() => {
                  setCopiado(true); setTimeout(() => setCopiado(false), 2200)
                })
              }}>{copiado ? '✓ Código copiado' : 'Copiar código PIX'}</button>
            )}
            <a className="rcInvoice" href={pix.invoiceUrl} target="_blank" rel="noopener noreferrer">Abrir a página de pagamento</a>
            <div className="rcWaiting"><span className="rcDot" />Aguardando o pagamento…</div>
          </>
        ) : status.teste ? (
          <>
            <div className="rcHead"><span className="rcEyebrow">Teste grátis</span><h3>Recarga liberada ao assinar</h3></div>
            <p className="rcLead">
              No teste grátis você usa os créditos do teste{status.franquia ? <> — restam <strong>{status.franquia.restante.toLocaleString('pt-BR')}</strong> de {status.franquia.limite.toLocaleString('pt-BR')}</> : ''}.
              Para recarregar créditos, escolha um plano.
            </p>
            <a className="rcPrimary" href="/dashboard?nav=planos" style={{ display: 'inline-block', textAlign: 'center', textDecoration: 'none' }}>Ver os planos</a>
          </>
        ) : (
          <>
            <div className="rcHead"><span className="rcEyebrow">Carteira do NEO</span><h3>Recarregar créditos</h3></div>
            <p className="rcLead">
              Um anúncio completo custa {status.custos.anuncio} créditos; um ajuste de imagem, {status.custos.imagem}.
            </p>
            {status.franquia && (
              <p className="rcSaldo">
                Você tem <strong>{status.franquia.restante.toLocaleString('pt-BR')}</strong> créditos do plano
                <span className="rcSaldoDim"> ({status.franquia.renovaEm ? `renovam em ${ddmm(status.franquia.renovaEm)}` : 'renovam todo mês'})</span>
                {status.saldo > 0 && <> + <strong>{status.saldo.toLocaleString('pt-BR')}</strong> comprados</>}.
                {' '}Recarregar adiciona créditos que <strong>não expiram</strong>.
              </p>
            )}

            <div className="rcGrid">
              {status.pacotes.map(p => {
                const sel = !usandoCustom && valorSel === p.valor
                return (
                  <button key={p.valor} className={`rcAmount${sel ? ' on' : ''}`}
                    onClick={() => { setCustom(''); setValorSel(p.valor) }}>
                    <span className="rcValor">{brl(p.valor)}</span>
                    <span className="rcCred">{p.creditos.toLocaleString('pt-BR')} créditos</span>
                  </button>
                )
              })}
            </div>

            <div className={`rcCustom${usandoCustom ? ' on' : ''}`}>
              <label className="rcCustomLbl">Outro valor</label>
              <div className="rcCustomIn">
                <span className="rcPrefix">R$</span>
                <input
                  inputMode="decimal" placeholder="75" value={custom}
                  onChange={e => setCustom(e.target.value.replace(/[^\d.,]/g, ''))}
                />
                {usandoCustom && !foraDaFaixa && (
                  <span className="rcCustomCred">→ {creditos.toLocaleString('pt-BR')} créditos</span>
                )}
              </div>
              {foraDaFaixa && (
                <span className="rcHint">Entre {brl(status.recargaMin)} e {brl(status.recargaMax)}.</span>
              )}
            </div>

            {status.precisaCadastro && (
              <div className="rcCadastro">
                <p>Só na primeira recarga — é o que a operadora de pagamento exige pra emitir a cobrança.</p>
                <input placeholder="Seu nome completo" value={nome} onChange={e => setNome(e.target.value)} />
                <input placeholder="CPF ou CNPJ" value={cpf} onChange={e => setCpf(e.target.value)} inputMode="numeric" />
              </div>
            )}

            {erro && <div className="rcErro">{erro}</div>}

            <div className="rcActions">
              <button className="rcGhost" onClick={onFechar}>Cancelar</button>
              <button className="rcPrimary rcGen" onClick={gerar} disabled={!podeGerar}>
                {gerando ? 'Gerando…' : valor ? `Pagar ${brl(valor)} · ${creditos} créditos` : 'Escolha um valor'}
              </button>
            </div>
          </>
        )}
      </div>

      <style jsx>{`
        .rcOverlay{ position:fixed; inset:0; background:rgba(4,3,8,.78); backdrop-filter:blur(3px);
          z-index:1300; display:flex; align-items:center; justify-content:center; padding:16px;
          animation:rcFade .2s ease; }
        .rcCard{ position:relative; width:100%; max-width:460px; max-height:92vh; max-height:92dvh; overflow-y:auto;
          color:#f5efdf; padding:26px; border-radius:20px;
          background:radial-gradient(120% 100% at 50% 0, rgba(240,180,41,.09), rgba(13,13,18,.98) 55%), #0b0b10;
          border:1px solid rgba(240,180,41,.22); box-shadow:0 30px 80px rgba(0,0,0,.6);
          animation:rcUp .28s cubic-bezier(.2,.8,.2,1); }
        @keyframes rcFade{ from{ opacity:0 } }
        @keyframes rcUp{ from{ opacity:0; transform:translateY(14px) scale(.98) } }

        .rcFechar{ position:absolute; top:12px; right:12px; width:40px; height:40px; border-radius:50%; cursor:pointer;
          background:transparent; border:1px solid rgba(240,180,41,.22); color:rgba(245,239,223,.7); font-size:14px; }
        .rcFechar:hover{ color:#fff; border-color:rgba(240,180,41,.55); }
        .rcHead{ margin-bottom:4px; padding-right:48px; }
        .rcEyebrow{ font-family:'IBM Plex Mono', monospace; font-size:10px; letter-spacing:.28em;
          text-transform:uppercase; color:${OURO}; opacity:.85; }
        .rcCard h3{ margin:6px 0 0; font-size:22px; font-weight:700; letter-spacing:-.01em; color:#fff; }
        .rcLead{ margin:8px 0 0; font-size:13px; line-height:1.5; color:rgba(245,239,223,.55); }
        .rcSaldo{ margin:10px 0 0; padding:9px 12px; border-radius:10px; font-size:12.5px; line-height:1.5;
          color:rgba(245,239,223,.7); background:rgba(240,180,41,.06); border:1px solid rgba(240,180,41,.15); }
        .rcSaldo strong{ color:#f5efdf; }
        .rcSaldoDim{ opacity:.55; }

        .rcGrid{ display:grid; grid-template-columns:1fr 1fr; gap:10px; margin:18px 0 10px; }
        .rcAmount{ display:flex; flex-direction:column; align-items:flex-start; gap:2px;
          padding:14px 15px; border-radius:14px; cursor:pointer; text-align:left;
          background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.09);
          transition:border-color .18s, background .18s, transform .1s; }
        .rcAmount:hover{ border-color:rgba(240,180,41,.4); }
        .rcAmount:active{ transform:scale(.98); }
        .rcAmount.on{ border-color:${OURO}; background:linear-gradient(160deg, rgba(240,180,41,.16), rgba(240,180,41,.04));
          box-shadow:0 0 0 1px rgba(240,180,41,.5), 0 8px 24px rgba(240,180,41,.14); }
        .rcValor{ font-family:'IBM Plex Mono', monospace; font-size:20px; font-weight:700; color:#fff; }
        .rcAmount.on .rcValor{ color:${OURO}; }
        .rcCred{ font-size:12.5px; color:${OURO}; opacity:.9; }
        .rcAnun{ font-size:11px; color:rgba(245,239,223,.4); }

        .rcCustom{ margin-bottom:16px; padding:12px 14px; border-radius:14px;
          background:rgba(255,255,255,.025); border:1px dashed rgba(255,255,255,.14); transition:border-color .18s, background .18s; }
        .rcCustom.on{ border-style:solid; border-color:${OURO}; background:linear-gradient(160deg, rgba(240,180,41,.12), rgba(240,180,41,.03)); }
        .rcCustomLbl{ font-size:11px; letter-spacing:.04em; text-transform:uppercase; color:rgba(245,239,223,.45); }
        .rcCustomIn{ display:flex; align-items:center; gap:6px; margin-top:6px; }
        .rcPrefix{ font-family:'IBM Plex Mono', monospace; font-size:17px; color:rgba(245,239,223,.6); }
        .rcCustomIn input{ width:78px; background:transparent; border:none; outline:none;
          font-family:'IBM Plex Mono', monospace; font-size:20px; font-weight:700; color:#fff; }
        .rcCustomIn input::placeholder{ color:rgba(245,239,223,.25); }
        .rcCustomCred{ margin-left:auto; font-size:13px; color:${OURO}; font-weight:600; }
        .rcHint{ display:block; margin-top:6px; font-size:11.5px; color:#ff9b9b; }

        .rcCadastro{ margin-bottom:14px; }
        .rcCadastro p{ font-size:12px; color:rgba(245,239,223,.5); margin:0 0 8px; }
        .rcCadastro input, .rcCustomIn input{ font-family:inherit; }
        .rcCadastro input{ width:100%; box-sizing:border-box; background:rgba(255,255,255,.05);
          border:1px solid rgba(255,255,255,.13); border-radius:9px; color:#fff; padding:11px 12px;
          font-size:14px; margin-bottom:8px; outline:none; }
        .rcCadastro input:focus{ border-color:rgba(240,180,41,.5); }

        .rcErro{ background:rgba(255,90,90,.1); border:1px solid rgba(255,90,90,.3); border-radius:9px;
          padding:10px 12px; font-size:13px; margin-bottom:12px; color:#ffb3b3; }

        .rcActions{ display:flex; gap:9px; }
        .rcGhost{ flex:0 0 auto; background:transparent; color:rgba(245,239,223,.75);
          border:1px solid rgba(255,255,255,.16); border-radius:11px; padding:12px 16px; cursor:pointer;
          font-size:14px; transition:border-color .18s; }
        .rcGhost:hover{ border-color:rgba(255,255,255,.32); }
        .rcPrimary{ background:${OURO}; color:#1a1204; border:none; border-radius:11px; padding:12px 18px;
          font-weight:700; font-size:14px; cursor:pointer; transition:transform .12s, box-shadow .2s, opacity .2s; }
        .rcPrimary:hover:not(:disabled){ transform:translateY(-1px); box-shadow:0 10px 28px rgba(240,180,41,.32); }
        .rcGen{ flex:1; }
        .rcPrimary:disabled{ opacity:.4; cursor:default; }

        .rcQr{ width:100%; max-width:230px; display:block; margin:16px auto; border-radius:12px; background:#fff; padding:10px; }
        .rcCopy{ width:100%; background:rgba(255,255,255,.07); color:#fff; border:1px solid rgba(255,255,255,.18);
          border-radius:11px; padding:12px; font-size:13.5px; cursor:pointer; transition:border-color .18s; }
        .rcCopy:hover{ border-color:rgba(240,180,41,.4); }
        .rcInvoice{ display:block; text-align:center; margin-top:11px; font-size:12.5px; color:${OURO}; opacity:.8; }
        .rcWaiting{ display:flex; align-items:center; justify-content:center; gap:8px; margin-top:16px;
          font-size:12.5px; color:rgba(245,239,223,.5); }
        .rcDot{ width:7px; height:7px; border-radius:50%; background:${OURO}; animation:rcPulse 1.3s ease-in-out infinite; }
        @keyframes rcPulse{ 0%,100%{ opacity:.3 } 50%{ opacity:1; box-shadow:0 0 10px ${OURO} } }

        .rcDone{ text-align:center; padding:14px 0; }
        .rcCheck{ width:56px; height:56px; margin:0 auto 14px; border-radius:50%;
          display:flex; align-items:center; justify-content:center; font-size:28px; color:#1a1204;
          background:${OURO}; box-shadow:0 0 30px rgba(240,180,41,.5); }
        .rcDone h3{ color:${OURO}; margin:0 0 6px; font-size:20px; }
        .rcDone p{ font-size:13.5px; color:rgba(245,239,223,.7); margin:0 0 18px; }

        @media (prefers-reduced-motion: reduce){
          .rcCard,.rcOverlay{ animation:none; } .rcDot{ animation:none; }
          .rcPrimary:hover:not(:disabled){ transform:none; }
        }
      `}</style>
    </div>
    </PortalJanela>
  )
}
