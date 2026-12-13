import test from 'node:test'
import assert from 'node:assert/strict'
import { lerComTeto, tamanhoDeclarado } from '../lib/corpoComTeto.ts'
import { TetoJanela } from '../lib/tetoJanela.ts'

/* 13/12 (varredura 3): upload de catálogo e /api/client-error liam o corpo inteiro antes de conferir o tamanho. */
function stream(pedacos: number[], contador?: { lidos: number }): ReadableStream<Uint8Array> {
  let i = 0
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i >= pedacos.length) return c.close()
      if (contador) contador.lidos++
      c.enqueue(new Uint8Array(pedacos[i++]).fill(65))
    },
  })
}

test('tamanhoDeclarado aceita só inteiro', () => {
  assert.equal(tamanhoDeclarado('1024'), 1024)
  assert.equal(tamanhoDeclarado(' 7 '), 7)
  assert.equal(tamanhoDeclarado(null), null)
  assert.equal(tamanhoDeclarado('-1'), null)
  assert.equal(tamanhoDeclarado('1e9'), null)
  assert.equal(tamanhoDeclarado('99999999999999999999'), null)
})

test('lê corpo dentro do teto (com e sem tamanho previsto)', async () => {
  const a = await lerComTeto(stream([3, 4, 3]), 10)
  assert.equal(a?.length, 10)
  const b = await lerComTeto(stream([3, 4, 3]), 10, 10)
  assert.equal(b?.toString(), 'A'.repeat(10))
  const c = await lerComTeto(stream([3, 4]), 10, 5)   // veio mais que o previsto, mas cabe no teto
  assert.equal(c?.length, 7)
  const d = await lerComTeto(stream([3]), 10, 9)      // veio menos que o previsto
  assert.equal(d?.length, 3)
  assert.equal((await lerComTeto(null, 10))?.length, 0)
})

test('passou do teto: para de ler na hora e devolve null', async () => {
  const contador = { lidos: 0 }
  const r = await lerComTeto(stream([6, 6, 6, 6, 6, 6, 6, 6], contador), 10)
  assert.equal(r, null)
  assert.ok(contador.lidos <= 3, `leu ${contador.lidos} pedaços`)
})

test('TetoJanela descarta o excesso e libera na janela seguinte', () => {
  const t = new TetoJanela(3, 60_000)
  const ok = [0, 1, 2, 3, 4].map(i => t.permite(1000 + i))
  assert.deepEqual(ok, [true, true, true, false, false])
  assert.equal(t.permite(1000 + 60_000), true)
})
