// 13/12 (varredura 3): ler o corpo de um pedido SEM carregar tudo antes de conferir o tamanho.
// Antes, o upload de catálogo fazia Buffer.from(await req.arrayBuffer()) e só depois comparava com 200 MB — um corpo de
// vários GB (ou dezenas de 200 MB em paralelo) estourava a memória do processo único do web e derrubava login e painel.

/** Content-Length declarado (número inteiro ≥ 0) ou null se ausente/inválido. */
export function tamanhoDeclarado(valor: string | null | undefined): number | null {
  const v = String(valor ?? '').trim()
  if (!/^\d+$/.test(v)) return null
  const n = Number(v)
  return Number.isSafeInteger(n) ? n : null
}

/** Lê o stream até `max` bytes. Passou do teto → para de ler (cancela o stream) e devolve null.
 *  `previsto` (Content-Length) evita a 2ª cópia: reserva o buffer uma vez só (PDF de 200 MB não vira 400 MB de pico). */
export async function lerComTeto(corpo: ReadableStream<Uint8Array> | null, max: number, previsto?: number | null): Promise<Buffer<ArrayBuffer> | null> {
  if (!corpo) return Buffer.alloc(0)
  const leitor = corpo.getReader()
  let buf = previsto && previsto > 0 && previsto <= max ? Buffer.allocUnsafe(previsto) : null
  const partes: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await leitor.read()
      if (done) break
      if (total + value.byteLength > max) { await leitor.cancel().catch(() => {}); return null }
      if (buf && total + value.byteLength <= buf.length) buf.set(value, total)
      else {
        if (buf) { partes.push(buf.subarray(0, total)); buf = null }   // veio mais que o previsto: segue em pedaços
        partes.push(value)
      }
      total += value.byteLength
    }
  } finally { try { leitor.releaseLock() } catch { /* já liberado */ } }
  if (buf) return buf.subarray(0, total)
  return Buffer.concat(partes, total)
}
