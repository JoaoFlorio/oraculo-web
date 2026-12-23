'use client'
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

/** 23/12: toda janela do painel sai DAQUI. Quem rola no painel é o <main>, e a entrada da aba tem animação com
 *  transform — uma janela "fixed" lá dentro prende na PÁGINA, não na tela (o João clicava num produto lá embaixo e a
 *  análise abria 1.140 px acima). O portal vai pro .ora-visual (e não pro body) pra manter cores e fontes do visual novo. */
export function PortalJanela({ children }: { children: React.ReactNode }) {
  if (typeof document === 'undefined') return null
  return createPortal(children, document.querySelector('.ora-visual') || document.body)
}

/** Acima da lateral, da bolinha "?" (96) e do banner do app (1180). */
export const Z_JANELA = 1300

/** Trava a rolagem do fundo: quem rola é o <main>, não o body. */
export function useTravaRolagem() {
  useEffect(() => {
    const main = document.querySelector<HTMLElement>('.ora-app main')
    const antes = main?.style.overflowY ?? ''
    if (main) main.style.overflowY = 'hidden'
    return () => { if (main) main.style.overflowY = antes }
  }, [])
}

/** Trava o fundo e fecha no Esc. Roda UMA vez por janela: `onClose` inline não re-executa nada. */
export function useJanela(onClose: () => void) {
  useTravaRolagem()
  const fechar = useRef(onClose)
  useEffect(() => { fechar.current = onClose })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') fechar.current() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])
}
