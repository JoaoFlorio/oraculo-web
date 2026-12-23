// 23/12: um só leitor de número digitado, para as calculadoras. O antigo tirava todo ponto: "49.90" virava 4990.
// Regra: com vírgula e ponto, o último separador é o decimal. Só com ponto, é milhar apenas em grupos de 3 ("1.234").

/** Texto digitado → número. Devolve null quando não há número. */
export function lerNumeroBR(texto: string | number | null | undefined): number | null {
  if (typeof texto === 'number') return isFinite(texto) ? texto : null
  let s = String(texto ?? '').replace(/[^\d.,-]/g, '')
  const negativo = s.startsWith('-')
  s = s.replace(/-/g, '')
  if (!/\d/.test(s)) return null
  const v = s.lastIndexOf(','), p = s.lastIndexOf('.')
  if (v >= 0 && p >= 0) {
    const [milhar, decimal] = v > p ? [/\./g, ','] : [/,/g, '.']
    s = s.replace(milhar, '')
    const i = s.lastIndexOf(decimal)
    s = s.slice(0, i).replace(/[.,]/g, '') + '.' + s.slice(i + 1)
  } else if (v >= 0) {
    const i = s.lastIndexOf(',')
    s = s.slice(0, i).replace(/,/g, '') + '.' + s.slice(i + 1)
  } else if (p >= 0) {
    if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
    else { const i = s.lastIndexOf('.'); s = s.slice(0, i).replace(/\./g, '') + '.' + s.slice(i + 1) }
  }
  const n = parseFloat(s)
  return isFinite(n) ? (negativo ? -n : n) : null
}
