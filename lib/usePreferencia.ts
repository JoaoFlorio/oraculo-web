'use client'
// 23/12: estado de tela para o que o cliente digita e fica guardado na conta (custos, imposto, salvos…).
// Enquanto a leitura não dá certo, `pronto` é false: a tela trava a edição e oferece "Tentar de novo".
import { useCallback, useEffect, useRef, useState } from 'react'
import { criarFila, lerPreferencia, salvarItens, salvarPreferencia, type EstadoFila, type MotivoFalha } from './preferencias'
import type { Itens, OpcoesLista } from './mesclaMetadata'

export interface Salvo<T> {
  valor: T
  /** A leitura deu certo: pode editar e pode usar nas contas. */
  pronto: boolean
  /** Motivo de a leitura ter falhado (null = lendo ou ok). */
  erroLeitura: MotivoFalha | null
  salvando: boolean
  erroSalvar: MotivoFalha | null
  /** Já gravou alguma coisa nesta visita, com confirmação do servidor. */
  salvou: boolean
  recarregar: () => void
  salvarDeNovo: () => void
}

function useBase<T>(chave: string, inicial: T, ler: (v: unknown) => T | undefined, enviar: (itens: Itens) => Promise<{ ok: true } | { ok: false; motivo: MotivoFalha }>, atrasoMs: number) {
  const [valor, setValor] = useState<T>(inicial)
  const [pronto, setPronto] = useState(false)
  const [erroLeitura, setErroLeitura] = useState<MotivoFalha | null>(null)
  const [fila, setFila] = useState<EstadoFila>({ salvando: false, erro: null })
  const [salvou, setSalvou] = useState(false)
  const [vez, setVez] = useState(0)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const refFila = useRef<ReturnType<typeof criarFila> | null>(null)
  const prontoRef = useRef(false)
  const refLer = useRef(ler), refEnviar = useRef(enviar)
  useEffect(() => { refLer.current = ler; refEnviar.current = enviar })

  useEffect(() => {
    let vivo = true
    lerPreferencia(chave).then(r => {
      if (!vivo) return
      if (!r.ok) { setErroLeitura(r.motivo); return }
      const v = r.valor === null || r.valor === undefined ? undefined : refLer.current(r.valor)
      if (v !== undefined) setValor(v)
      prontoRef.current = true
      setErroLeitura(null); setPronto(true)
    })
    return () => { vivo = false }
  }, [chave, vez])

  const pegarFila = useCallback(() => {
    refFila.current ??= criarFila(i => refEnviar.current(i), e => { setFila(e); if (!e.salvando && !e.erro) setSalvou(true) })
    return refFila.current
  }, [])
  /** Marca para gravar. Só vale depois da leitura; devolve false se ainda não pode. */
  const marcar = useCallback((id: string, v: unknown): boolean => {
    if (!prontoRef.current) return false
    const f = pegarFila()
    f.por(id, v)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => { void f.descarregar() }, atrasoMs)   // não cancela ao sair da tela: o que foi digitado ainda grava
    return true
  }, [pegarFila, atrasoMs])

  const base: Salvo<T> = {
    valor, pronto, erroLeitura, salvando: fila.salvando, erroSalvar: fila.erro, salvou: salvou && !fila.erro,
    recarregar: useCallback(() => { setErroLeitura(null); setVez(n => n + 1) }, []),
    salvarDeNovo: useCallback(() => { void pegarFila().descarregar() }, [pegarFila]),
  }
  return { base, setValor, marcar }
}

const lerMapa = (v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? v as Record<string, number> : undefined)

/** Mapa { sku: número }. Zero ou vazio remove o item (é o mesmo que "não informado"). */
export function useMapaSalvo(chave: string, atrasoMs = 1200) {
  const { base, setValor, marcar } = useBase<Record<string, number>>(chave, {}, lerMapa, itens => salvarItens(chave, itens), atrasoMs)
  const definir = useCallback((id: string, v: number | null) => {
    const limpo = v !== null && isFinite(v) && v > 0 ? v : null
    if (!marcar(id, limpo)) return
    setValor(prev => {
      const novo = { ...prev }
      if (limpo === null) delete novo[id]; else novo[id] = limpo
      return novo
    })
  }, [marcar, setValor])
  return { ...base, definir }
}

/** Um valor único (alíquota de imposto, por exemplo). */
export function useValorSalvo<T>(chave: string, inicial: T, ler: (v: unknown) => T | undefined, atrasoMs = 1200) {
  const { base, setValor, marcar } = useBase<T>(chave, inicial, ler, itens => salvarPreferencia(chave, itens.valor), atrasoMs)
  const definir = useCallback((v: T) => { if (marcar('valor', v)) setValor(v) }, [marcar, setValor])
  return { ...base, definir }
}

/** Lista de objetos com id (lançamentos, produtos salvos). */
export function useListaSalva<T extends object>(chave: string, op: OpcoesLista, atrasoMs = 300) {
  const { campoId, inicio, limite } = op
  const { base, setValor, marcar } = useBase<T[]>(chave, [], v => (Array.isArray(v) ? v as T[] : undefined),
    itens => salvarItens(chave, itens, { campoId, inicio, limite }), atrasoMs)
  const idDe = useCallback((x: T) => String((x as Record<string, unknown>)[campoId]), [campoId])
  const adicionar = useCallback((x: T) => {
    if (!marcar(idDe(x), x)) return false
    setValor(prev => {
      const resto = prev.filter(p => idDe(p) !== idDe(x))
      const novo = inicio ? [x, ...resto] : [...resto, x]
      return !limite ? novo : inicio ? novo.slice(0, limite) : novo.slice(-limite)
    })
    return true
  }, [marcar, setValor, idDe, inicio, limite])
  const remover = useCallback((id: string) => {
    if (!marcar(id, null)) return false
    setValor(prev => prev.filter(p => idDe(p) !== id))
    return true
  }, [marcar, setValor, idDe])
  return { ...base, adicionar, remover }
}
