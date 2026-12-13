'use client'
// AVISO DE COOKIES (13/12/2026 — varredura de segurança 3, LGPD). Só informativo: o app usa apenas cookies
// essenciais (sessão e login com Amazon/ML), sem pixel nem analytics, então não há o que aceitar ou recusar.
// No dia em que entrar pixel/analytics, isto tem que virar consentimento de verdade (pixel só depois do aceite).
// "Entendi" fica guardado no localStorage. Canto esquerdo para não cobrir o selo flutuante da landing (direita).
import { useEffect, useState } from 'react'

const CHAVE = 'ora_aviso_cookies'
const POLITICA = 'https://central.oraculojf.com.br/privacy'

export default function AvisoCookies() {
  const [mostrar, setMostrar] = useState(false)

  useEffect(() => {
    try { if (!localStorage.getItem(CHAVE)) setMostrar(true) } catch { /* sem storage: não incomoda */ }
  }, [])

  if (!mostrar) return null

  function entendi() {
    try { localStorage.setItem(CHAVE, '1') } catch { /* segue sem lembrar */ }
    setMostrar(false)
  }

  return (
    <div
      role="region"
      aria-label="Aviso de cookies"
      style={{
        position: 'fixed', left: 16, bottom: 16, zIndex: 40,
        maxWidth: 'min(360px, calc(100vw - 108px))',
        display: 'flex', alignItems: 'center', gap: 12,
        padding: '10px 12px 10px 14px', borderRadius: 12,
        background: 'rgba(9, 9, 16, 0.92)', border: '1px solid rgba(240, 194, 98, 0.22)',
        boxShadow: '0 14px 36px -14px rgba(0, 0, 0, 0.9)', backdropFilter: 'blur(10px)',
        fontFamily: 'inherit', fontSize: 12, lineHeight: 1.45, color: '#B9B3A6',
      }}
    >
      <span>
        Usamos só cookies essenciais para manter você conectado.{' '}
        <a href={POLITICA} target="_blank" rel="noopener noreferrer" style={{ color: '#F0C262', textDecoration: 'underline', textUnderlineOffset: 2 }}>
          Política de Privacidade
        </a>
      </span>
      <button
        type="button"
        onClick={entendi}
        style={{
          flexShrink: 0, cursor: 'pointer', borderRadius: 8, padding: '6px 10px',
          border: '1px solid rgba(240, 194, 98, 0.4)', background: 'rgba(240, 194, 98, 0.1)',
          color: '#F3EEE2', fontSize: 12, fontWeight: 600, fontFamily: 'inherit',
        }}
      >
        Entendi
      </button>
    </div>
  )
}
