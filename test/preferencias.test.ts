import test from 'node:test'
import assert from 'node:assert/strict'
import { criarFila, lerPreferencia, salvarItens, type Gravacao } from '../lib/preferencias.ts'

type Resp = { status: number; corpo?: unknown } | 'rede'
async function comFetch<T>(respostas: Resp[], f: (chamadas: { url: string; init?: RequestInit }[]) => Promise<T>): Promise<T> {
  const original = globalThis.fetch
  const chamadas: { url: string; init?: RequestInit }[] = []
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    chamadas.push({ url: String(url), init })
    const r = respostas[Math.min(chamadas.length - 1, respostas.length - 1)]
    if (r === 'rede') throw new Error('rede')
    return new Response(r.corpo === undefined ? 'x' : JSON.stringify(r.corpo), { status: r.status })
  }) as typeof fetch
  try { return await f(chamadas) } finally { globalThis.fetch = original }
}

test('leitura que falhou nunca vira vazio', async () => {
  for (const [resp, motivo, n] of [['rede', 'falha', 3], [{ status: 502, corpo: { error: 'x' } }, 'falha', 3], [{ status: 401, corpo: { error: 'x' } }, 'sessao', 1], [{ status: 200, corpo: { error: 'x' } }, 'falha', 1]] as [Resp, string, number][]) {
    await comFetch([resp], async ch => {
      assert.deepEqual(await lerPreferencia('gestao_cmv', 0), { ok: false, motivo })
      assert.equal(ch.length, n)
    })
  }
})

test('chave que nunca foi salva é leitura ok, com valor null', async () => {
  await comFetch([{ status: 200, corpo: { value: null } }], async () => {
    assert.deepEqual(await lerPreferencia('gestao_cmv', 0), { ok: true, valor: null })
  })
})

test('oscilação: tenta de novo e lê', async () => {
  await comFetch(['rede', { status: 200, corpo: { value: { A: 1 } } }], async () => {
    assert.deepEqual(await lerPreferencia('gestao_cmv', 0), { ok: true, valor: { A: 1 } })
  })
})

test('gravação por item usa PATCH e devolve o motivo do erro', async () => {
  await comFetch([{ status: 413, corpo: {} }], async ch => {
    assert.deepEqual(await salvarItens('gestao_cmv', { A: 1 }, undefined, 0), { ok: false, motivo: 'limite' })
    assert.equal(ch[0].init?.method, 'PATCH')
    assert.deepEqual(JSON.parse(String(ch[0].init?.body)), { key: 'gestao_cmv', itens: { A: 1 } })
  })
})

test('fila: falhou guarda o lote, e o último valor digitado vence', async () => {
  const lotes: unknown[] = []
  const respostas: Gravacao[] = [{ ok: false, motivo: 'falha' }, { ok: true }]
  const estados: string[] = []
  const f = criarFila(async i => { lotes.push({ ...i }); return respostas.shift()! }, e => estados.push(`${e.salvando}/${e.erro}`))
  f.por('A', 1); f.por('B', 2)
  await f.descarregar()
  assert.equal(f.temPendente(), true)
  f.por('A', 9)
  await f.descarregar()
  assert.deepEqual(lotes, [{ A: 1, B: 2 }, { A: 9, B: 2 }])
  assert.equal(f.temPendente(), false)
  assert.deepEqual(estados, ['true/null', 'false/falha', 'true/null', 'false/null'])
})

test('fila: o que muda durante o envio vai no lote seguinte, em ordem', async () => {
  const lotes: unknown[] = []
  let primeira = true
  const f = criarFila(async i => { lotes.push({ ...i }); if (primeira) { primeira = false; f.por('A', 2); void f.descarregar() } return { ok: true } }, () => {})
  f.por('A', 1)
  await f.descarregar()
  assert.deepEqual(lotes, [{ A: 1 }, { A: 2 }])
})
