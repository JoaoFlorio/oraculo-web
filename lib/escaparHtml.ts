/** 23/12: texto vindo de pessoa (ex.: nome) dentro de HTML de e-mail — troca < > & e aspas. */
export function escaparHtml(t: unknown): string {
  const m: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
  return String(t ?? '').replace(/[&<>"']/g, c => m[c])
}
