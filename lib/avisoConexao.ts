// 23/12: volta da conexão (Amazon, Ads, Mercado Livre). Todo erro tem texto; antes só 5 motivos tinham e o resto ficava mudo.
const LOJA: Record<string, string> = { amazon: 'a Amazon', ads: 'o Amazon Ads', ml: 'o Mercado Livre' }

/** Recebe o `window.location.search` e devolve o aviso, ou null quando não houve erro. */
export function avisoConexao(busca: string): string | null {
  const p = new URLSearchParams(busca)
  const prov = Object.keys(LOJA).find(k => p.get(k) === 'error')
  const motivo = p.get('reason') || ''
  const loja = prov ? LOJA[prov] : 'a loja'
  const MSG: Record<string, string> = {
    'teste-vendedor': 'Essa conta de vendedor já usou o teste grátis ou está ligada a outro cadastro do Oráculo. Para conectá-la, escolha um plano.',
    navegador: 'A conexão não foi concluída porque a autorização foi aberta em outro navegador ou aparelho. Clique em "Conectar" de novo, neste mesmo navegador.',
    'outra-conta': 'A autorização foi iniciada por outra conta do Oráculo. Por segurança não conectamos. Se você recebeu esse link de alguém, não use — clique em "Conectar" dentro da sua própria conta.',
    expirou: 'A autorização demorou demais e expirou. Clique em "Conectar" de novo.',
    state: 'A autorização expirou ou foi aberta de um link antigo. Clique em "Conectar" de novo.',
    sessao: 'Sua sessão terminou no meio da conexão. Entre de novo e clique em "Conectar".',
    access_denied: `Você não autorizou o acesso, então não conectamos ${loja}. Se foi sem querer, clique em "Conectar" de novo e autorize.`,
    code: `A autorização voltou incompleta e não conectamos ${loja}. Clique em "Conectar" de novo.`,
    token: `Você autorizou, mas não conseguimos concluir a conexão com ${loja}. Espere um minuto e clique em "Conectar" de novo.`,
    exchange: `Você autorizou, mas não conseguimos concluir a conexão com ${loja}. Espere um minuto e clique em "Conectar" de novo.`,
  }
  if (Object.hasOwn(MSG, motivo)) return MSG[motivo]
  if (!prov && p.get('conexao') !== 'error') return null
  return `Não conseguimos conectar ${loja}. Clique em "Conectar" de novo. Se continuar, fale com o suporte.`
}
