'use client'
// 23/12: avisos padrão de "não consegui ler" e "não salvou", iguais em todas as telas do painel.
import type { CSSProperties, ReactNode } from 'react'
import { textoNaoSalvou, type MotivoFalha } from './preferencias'

const BOTAO: CSSProperties = { flexShrink: 0, background: 'var(--goldG)', color: '#1c1606', border: 'none', borderRadius: 9, padding: '8px 14px', fontSize: 12, fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'none' }

/** Caixa de erro com um botão. Texto simples: o que houve e o que fazer. */
export function AvisoErro({ children, acao = 'Tentar de novo', onAcao, href, style }: { children: ReactNode; acao?: string; onAcao?: () => void; href?: string; style?: CSSProperties }) {
  return (
    <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', background: 'var(--card)', border: '1px solid rgba(239,68,68,.45)', borderRadius: 12, padding: '12px 15px', marginBottom: 14, fontSize: 12.5, lineHeight: 1.5, color: 'var(--t2)', ...style }}>
      <div style={{ flex: 1, minWidth: 200 }}>{children}</div>
      {href ? <a href={href} style={BOTAO}>{acao}</a> : onAcao && <button type="button" onClick={onAcao} style={BOTAO}>{acao}</button>}
    </div>
  )
}

interface Situacao { erroLeitura: MotivoFalha | null; erroSalvar: MotivoFalha | null; recarregar: () => void; salvarDeNovo: () => void }

/** Junta a situação de um ou mais dados salvos num aviso só. `oQue` completa a frase: "seus custos". */
export function AvisoSalvo({ dados, oQue, consequencia, style }: { dados: Situacao[]; oQue: string; consequencia?: string; style?: CSSProperties }) {
  const semLer = dados.filter(d => d.erroLeitura)
  const semSalvar = dados.filter(d => d.erroSalvar)
  if (semLer.length) {
    const sessao = semLer.some(d => d.erroLeitura === 'sessao')
    return (
      <AvisoErro style={style} acao={sessao ? 'Entrar de novo' : undefined} href={sessao ? '/login' : undefined} onAcao={() => semLer.forEach(d => d.recarregar())}>
        <b style={{ color: 'var(--t1)' }}>{sessao ? 'Sua sessão terminou.' : `Não consegui carregar ${oQue}.`}</b> Nada foi apagado. {consequencia}
      </AvisoErro>
    )
  }
  if (semSalvar.length) {
    const motivo = semSalvar[0].erroSalvar as MotivoFalha
    return (
      <AvisoErro style={style} acao={motivo === 'sessao' ? 'Entrar de novo' : undefined} href={motivo === 'sessao' ? '/login' : undefined} onAcao={() => semSalvar.forEach(d => d.salvarDeNovo())}>
        <b style={{ color: 'var(--t1)' }}>{textoNaoSalvou(motivo)}</b>
      </AvisoErro>
    )
  }
  return null
}
