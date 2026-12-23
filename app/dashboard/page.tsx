import { redirect } from 'next/navigation'
import { getSessionOrExpired } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { TERMS_VERSION } from '@/lib/terms'
import DashboardClient from './DashboardClient'
import TermsGate from './TermsGate'
import Paywall from './Paywall'
import AppInstall from './AppInstall'
import AppSplash from './AppSplash'
import VersionGuard from './VersionGuard'
import AssistenteFab from './AssistenteFab'
import VisualNovo from './VisualNovo'
import CaraNova from './CaraNova'
import PedidoParceiro from './PedidoParceiro'
import { listarParceiros } from '@/lib/parceiros'
import { classeFontesPainel } from './fontesPainel'

// 06/10/2026 ~meio-dia (BRT): visual novo liberado pra todos. Conta criada depois disso já nasce nele.
const LIBERACAO_VISUAL_NOVO = Date.parse('2026-10-06T12:00:00-03:00')

export default async function DashboardPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  // Vencido ENTRA (pra ver o overlay "venceu + pagar") em vez de ir pro /login;
  // sem conta/inativo/sem plano → login. As APIs seguem barrando o vencido (401).
  const { user, motivo } = await getSessionOrExpired()
  // 18/11: o app da loja abre em /dashboard?app=android|ios — sem login, a marca segue pro /login (senão o revisor
  // da Apple/Google via "Teste grátis" e "planos" na 1ª tela). Ver lib/appLoja.ts.
  if (!user) {
    const app = (await searchParams)?.app
    redirect(app === 'android' || app === 'ios' ? `/login?app=${app}` : '/login')
  }
  // 01/10: sem acesso pago (vencido, bloqueado, sem plano) → SÓ a tela de pagamento. Nada do painel é renderizado
  // (nem termos, nem app, nem assistente) — "se não pagar, não acessa nada".
  if (motivo) {
    // 05/10: quem terminou o TESTE GRÁTIS vê "seu teste terminou" (não "seu plano venceu").
    const m = (await prisma.user.findUnique({ where: { id: user.id }, select: { metadata: true } }).catch(() => null))?.metadata as Record<string, any> | null
    const foiTeste = motivo === 'expired' && !!m?.teste?.ate
    // 08/10: pedido de reembolso aberto na Greenn (o backend marca metadata.reclamacao e suspende) → aviso próprio.
    const reembolsoPedidoEm = motivo === 'inactive' && typeof m?.reclamacao?.aberta_em === 'string' ? m.reclamacao.aberta_em : null
    // 08/11 (PIX fantasma): vencido com assinatura recorrente ainda aberta na Greenn → a tela manda pagar o PIX da
    // renovação (mesma assinatura). Comprar de novo abre um contrato novo e o antigo segue gerando 1 PIX por dia
    // (Alarico e Diovana, nov/2026). Só até 15 dias depois de vencer. Tabela do backend (lib/greennAssinaturas.ts); se falhar, a tela segue como antes.
    let renovacaoPendente = false
    const vencidoHa = user.expiresAt ? Date.now() - new Date(user.expiresAt).getTime() : Infinity
    if (motivo === 'expired' && !foiTeste && vencidoHa < 15 * 86_400_000) {   // a Greenn recobra por ~10 dias
      const r = await prisma.$queryRaw<{ n: number }[]>`SELECT count(*)::int AS n FROM greenn_assinaturas
        WHERE lower(email) = lower(${user.email}) AND status = 'ativa' AND plan IN ('monthly', 'biannual', 'annual')`.catch(() => [])
      renovacaoPendente = (r[0]?.n ?? 0) > 0
    }
    // 06/10: com o visual do painel (variáveis --ou-* e fontes) — o menu aparece inteiro, travado com cadeado.
    return (
      <div className={`ora-visual ${classeFontesPainel}`} style={{ display: 'contents' }}>
        <VersionGuard v={process.env.RAILWAY_GIT_COMMIT_SHA || process.env.RAILWAY_DEPLOYMENT_ID || 'dev'} />
        <Paywall email={user.email} nome={user.name ?? null} plan={user.plan ?? null} expiresAt={user.expiresAt ? new Date(user.expiresAt).toISOString() : null} motivo={motivo} foiTeste={foiTeste} reembolsoPedidoEm={reembolsoPedidoEm} renovacaoPendente={renovacaoPendente} />
      </div>
    )
  }
  // Gate da Gestão: LIBERADO PARA TODOS (19/07/2026). O gate existia enquanto o
  // app SP-API estava em Draft; com as aprovações da Amazon saídas e sem plano
  // grátis no produto (quem não pagou nem chega aqui — ver accessDenied), todo
  // cliente tem direito à Gestão. O mecanismo fica no lugar caso precise
  // restringir de novo: basta trocar o '*' por uma lista de e-mails.
  // ⚠️ Se GESTAO_ALLOWLIST estiver setado no Railway, ele VENCE este default
  // (env > código) — pra liberar geral, ela precisa estar ausente ou valer '*'.
  const DEFAULT_ALLOW = '*'
  const allow = (process.env.GESTAO_ALLOWLIST || DEFAULT_ALLOW)
    .split(',').map(s => s.trim().toLowerCase()).filter(Boolean)
  // Conta demo sempre vê a Gestão (é o ponto dela — apresentar a Gestão fake).
  const gestaoEnabled = user.role === 'demo' || allow.includes('*') || allow.includes(String(user.email || '').toLowerCase())

  // Aceite dos Termos de Uso: cliente precisa ter aceitado a VERSÃO vigente (registrado
  // em metadata.terms via /api/user/accept-terms). Admin/staff/demo são isentos (equipe
  // e conta de apresentação — não são consumidores do contrato de adesão).
  let needsTerms = false
  let jaNasceuNoNovo = false   // conta criada depois da troca de visual: não precisa do aviso "cara nova"
  let teste: { ate: string; creditos: number; origem?: string } | null = null   // teste grátis de 7 dias (05/10: origem 'oraculo' = sem cartão)
  let pedidosParceiro: { id: string; nome: string; entraNoPainel: boolean }[] = []   // 13/12: Sellion/Mentoria pedindo acesso
  if (!user.role || user.role === 'client') {
    const u = await prisma.user.findUnique({ where: { id: user.id }, select: { metadata: true, createdAt: true } })
    if (u?.createdAt && u.createdAt.getTime() >= LIBERACAO_VISUAL_NOVO) jaNasceuNoNovo = true
    const meta = (u?.metadata ?? {}) as Record<string, any>
    // 23/12: termos e pedido de parceiro são decisão do dono; quem entrou como parceiro receberia 403 e ficaria preso.
    needsTerms = !user.parceiro && meta.terms?.version !== TERMS_VERSION
    if (!user.parceiro) pedidosParceiro = listarParceiros(meta).filter(p => p.estado === 'pendente').map(({ id, nome, entraNoPainel }) => ({ id, nome, entraNoPainel }))
    if (meta.teste?.ate && Date.parse(meta.teste.ate) > Date.now()) teste = { ate: String(meta.teste.ate), creditos: Number(meta.teste.creditos) || 10, ...(meta.teste.origem ? { origem: String(meta.teste.origem) } : {}) }
  }

  // 06/10/2026: VISUAL NOVO liberado pra todos (validado pelo João como admin em 05–06/10).
  const visualNovo = true

  return (
    <div className={visualNovo ? `ora-visual ${classeFontesPainel}` : undefined} style={{ display: 'contents' }}>
      {visualNovo && <VisualNovo />}
      {/* Aviso único "estamos de cara nova" — só pra quem já usava o painel antigo */}
      {visualNovo && !needsTerms && !jaNasceuNoNovo && <CaraNova />}
      {/* Abertura animada — só no app instalado, 1x por sessão */}
      <AppSplash />
      {/* Recarrega sozinho quando há build novo (PWA guarda HTML em cache) */}
      <VersionGuard v={process.env.RAILWAY_GIT_COMMIT_SHA || process.env.RAILWAY_DEPLOYMENT_ID || 'dev'} />
      <DashboardClient user={user} gestaoEnabled={gestaoEnabled} teste={teste} />
      {/* isAdmin libera o simulador de venda no guia do app (o servidor também
          exige admin — o cliente nunca deve receber um "💰 Nova venda!" falso). */}
      <AppInstall isAdmin={user.role === 'admin'} />
      {gestaoEnabled && <AssistenteFab />}
      {needsTerms && <TermsGate />}
      {/* 13/12 (varredura 3): parceiro pediu acesso aos números — o cliente autoriza ou recusa (depois dos termos) */}
      {!needsTerms && pedidosParceiro.length > 0 && <PedidoParceiro pedidos={pedidosParceiro} />}
    </div>
  )
}
