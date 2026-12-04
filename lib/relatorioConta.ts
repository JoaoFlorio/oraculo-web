/* ⭐ RELATÓRIO COMPLETO DA CONTA (04/12/2026, ideia de cliente via Marli).
 *
 * "Quanto eu tenho investido, quanto eu tenho pra vender, quais produtos, quanto paguei em cada um, quanto gastei
 * com prep center" — tudo num arquivo só, para o seller baixar e abrir no Excel.
 *
 * Fontes (as MESMAS da aba Estoque FBA e da Gestão, nada novo):
 *   · unidades, preço do anúncio, comissão e tarifa FBA por unidade → /api/amazon/inventory;
 *   · custo do produto (gestao_cmv) e custo extra por unidade — prep center, etiqueta, embalagem, frete de
 *     entrada (gestao_extras) → o que o seller cadastrou na Gestão;
 *   · imposto (%) → gestao_imposto.
 *
 * ⚠️ Diferença para a aba Estoque: lá o valor é só do DISPONÍVEL (o que pode vender agora). Aqui a pergunta é
 * "quanto dinheiro meu está em mercadoria", então o investido conta TODAS as unidades da Amazon: disponível +
 * a caminho + reservado + indisponível. Já o VALOR PARA VENDER e o LUCRO POTENCIAL contam só o vendável
 * (disponível + a caminho): reservado é quase sempre pedido JÁ VENDIDO em separação (contaria a venda 2×) e
 * indisponível é avaria/retido — não sai pelo preço do anúncio.
 *
 * Regra de sempre: faltou dado = "não sei", nunca R$ 0,00. SKU sem custo fica FORA do investido e é contado;
 * SKU sem preço fica fora do valor de venda; lucro só existe com custo, preço e tarifa medidos. */

export type ItemConta = {
  sku: string
  asin?: string
  name?: string
  fulfillable?: number
  inbound?: number
  reserved?: number
  unavailable?: number
  total?: number
  preco?: number | null
  comissao?: number
  tarifaFba?: number
  velocidadeDia?: number
}

export type LinhaConta = {
  sku: string; asin: string; nome: string
  disponivel: number; aCaminho: number; reservado: number; indisponivel: number; unidades: number
  custoProduto: number | null; custoExtra: number; custoUnit: number | null
  investidoProduto: number | null; investidoExtra: number; investido: number | null
  preco: number | null; valorVenda: number | null
  comissao: number | null; tarifaFba: number | null; imposto: number | null
  lucroUnit: number | null; lucroPotencial: number | null; margemPct: number | null
  vendasDia: number; coberturaDias: number | null
  avisos: string[]
}

export type ResumoConta = {
  skus: number; skusComEstoque: number
  unidades: number; disponivel: number; aCaminho: number; reservado: number; indisponivel: number
  investidoProduto: number; investidoExtra: number; investido: number
  investidoDisponivel: number
  valorVenda: number; valorVendaDisponivel: number
  lucroPotencial: number | null
  semCusto: number; semPreco: number; semTarifa: number
}

const r2 = (n: number) => Math.round(n * 100) / 100
const n0 = (v: unknown) => { const x = Number(v); return isFinite(x) && x > 0 ? x : 0 }

export function relatorioDaConta(
  itens: ItemConta[],
  cmv: Record<string, number>,
  extras: Record<string, number>,
  aliquotaPct: number,
  taxasCompletas = true,
): { linhas: LinhaConta[]; resumo: ResumoConta } {
  const aliq = aliquotaPct > 0 ? aliquotaPct / 100 : 0
  const linhas: LinhaConta[] = []
  const R: ResumoConta = {
    skus: 0, skusComEstoque: 0, unidades: 0, disponivel: 0, aCaminho: 0, reservado: 0, indisponivel: 0,
    investidoProduto: 0, investidoExtra: 0, investido: 0, investidoDisponivel: 0,
    valorVenda: 0, valorVendaDisponivel: 0, lucroPotencial: 0, semCusto: 0, semPreco: 0, semTarifa: 0,
  }
  let lucroCompleto = true

  for (const it of itens || []) {
    if (!it?.sku) continue
    const disponivel = n0(it.fulfillable), aCaminho = n0(it.inbound), reservado = n0(it.reserved), indisponivel = n0(it.unavailable)
    const unidades = Math.max(n0(it.total), disponivel + aCaminho + reservado + indisponivel)
    const custoProduto = n0(cmv[it.sku]) || null
    const custoExtra = n0(extras[it.sku])
    const custoUnit = custoProduto != null ? custoProduto + custoExtra : null
    const preco = typeof it.preco === 'number' && it.preco > 0 ? it.preco : null
    // Tarifa só é "medida" quando a Amazon respondeu: com taxasCompletas=false o backend não garante nenhuma.
    const temTarifa = preco != null && taxasCompletas && typeof it.tarifaFba === 'number'
    const comissao = temTarifa ? n0(it.comissao) : null
    const tarifaFba = temTarifa ? n0(it.tarifaFba) : null
    const imposto = preco != null ? r2(preco * aliq) : null
    const lucroUnit = custoUnit != null && preco != null && comissao != null && tarifaFba != null
      ? r2(preco - comissao - tarifaFba - (imposto || 0) - custoUnit) : null
    const vendasDia = n0(it.velocidadeDia)
    const vendavel = disponivel + aCaminho

    const avisos: string[] = []
    if (unidades > 0 && custoProduto == null) avisos.push('sem custo cadastrado')
    if (unidades > 0 && preco == null) avisos.push('sem preço (anúncio inativo?)')
    if (unidades > 0 && preco != null && !temTarifa) avisos.push('tarifa não medida')

    const l: LinhaConta = {
      sku: it.sku, asin: it.asin || '', nome: it.name || it.sku,
      disponivel, aCaminho, reservado, indisponivel, unidades,
      custoProduto, custoExtra, custoUnit,
      investidoProduto: custoProduto != null ? r2(unidades * custoProduto) : null,
      investidoExtra: r2(unidades * custoExtra),
      investido: custoUnit != null ? r2(unidades * custoUnit) : null,
      preco, valorVenda: preco != null ? r2(vendavel * preco) : null,
      comissao, tarifaFba, imposto,
      lucroUnit, lucroPotencial: lucroUnit != null ? r2(vendavel * lucroUnit) : null,
      margemPct: lucroUnit != null && preco ? Math.round(lucroUnit / preco * 1000) / 10 : null,
      vendasDia, coberturaDias: vendasDia > 0 ? Math.round(disponivel / vendasDia) : null,
      avisos,
    }
    linhas.push(l)

    R.skus++
    if (unidades > 0) R.skusComEstoque++
    R.unidades += unidades; R.disponivel += disponivel; R.aCaminho += aCaminho; R.reservado += reservado; R.indisponivel += indisponivel
    if (custoProduto != null) {
      R.investidoProduto += unidades * custoProduto
      R.investido += unidades * (custoUnit as number)
      R.investidoDisponivel += disponivel * (custoUnit as number)
    } else {
      // Sem o custo da mercadoria, o extra (prep já pago) ainda é dinheiro que saiu do bolso: entra no total.
      R.investido += unidades * custoExtra
      if (unidades > 0) R.semCusto++
    }
    R.investidoExtra += unidades * custoExtra
    if (preco != null) { R.valorVenda += vendavel * preco; R.valorVendaDisponivel += disponivel * preco }
    else if (vendavel > 0) R.semPreco++
    if (unidades > 0 && preco != null && !temTarifa) R.semTarifa++
    if (vendavel > 0) { if (l.lucroPotencial != null) R.lucroPotencial = (R.lucroPotencial || 0) + l.lucroPotencial; else lucroCompleto = false }
  }

  // Maior investimento primeiro: é o que o seller procura no arquivo.
  linhas.sort((a, b) => (b.investido ?? -1) - (a.investido ?? -1) || b.unidades - a.unidades)
  for (const k of ['investidoProduto', 'investidoExtra', 'investido', 'investidoDisponivel', 'valorVenda', 'valorVendaDisponivel'] as const) R[k] = r2(R[k])
  // Lucro potencial é tudo ou nada: somar o de uns e ignorar o de outros parece medido e não é.
  R.lucroPotencial = lucroCompleto ? r2(R.lucroPotencial || 0) : null
  return { linhas, resumo: R }
}

/** Número em formato brasileiro para planilha (Excel BR lê "1234,56"). Vazio = não se sabe. */
export const numBR = (v: number | null | undefined, casas = 2): string =>
  v == null || !isFinite(v) ? '' : v.toFixed(casas).replace('.', ',')

/** Linhas da planilha: resumo no topo, linha em branco, tabela por produto. */
export function planilhaDaConta(rel: { linhas: LinhaConta[]; resumo: ResumoConta }, geradoEm: Date): (string | number)[][] {
  const R = rel.resumo
  const data = geradoEm.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })
  const out: (string | number)[][] = [
    ['RELATÓRIO COMPLETO DA CONTA — Oráculo', `gerado em ${data}`],
    [],
    ['RESUMO', ''],
    ['Produtos (SKUs) na Amazon', R.skus],
    ['Produtos com estoque', R.skusComEstoque],
    ['Unidades no total', R.unidades],
    ['   disponíveis para venda', R.disponivel],
    ['   a caminho do centro da Amazon', R.aCaminho],
    ['   reservadas (quase sempre pedidos já vendidos em separação)', R.reservado],
    ['   indisponíveis (avariadas/presas)', R.indisponivel],
    ['Investido em produto (R$)', numBR(R.investidoProduto)],
    ['Investido em custos extras: prep center, etiqueta, embalagem, frete (R$)', numBR(R.investidoExtra)],
    ['TOTAL INVESTIDO EM ESTOQUE (R$)', numBR(R.investido)],
    ['   só no que está disponível (R$)', numBR(R.investidoDisponivel)],
    ['VALOR PARA VENDER — disponível + a caminho, pelo preço de hoje (R$)', numBR(R.valorVenda)],
    ['   só no que está disponível (R$)', numBR(R.valorVendaDisponivel)],
    ['LUCRO POTENCIAL se vender o disponível + a caminho pelo preço de hoje (R$)', R.lucroPotencial == null ? 'falta dado (veja avisos)' : numBR(R.lucroPotencial)],
  ]
  if (R.semCusto) out.push(['⚠️ Produtos com estoque SEM custo cadastrado (fora do investido)', R.semCusto])
  if (R.semPreco) out.push(['⚠️ Produtos com estoque SEM preço ativo (fora do valor para vender)', R.semPreco])
  if (R.semTarifa) out.push(['⚠️ Produtos com tarifa da Amazon ainda não medida', R.semTarifa])
  out.push([], [
    'Produto', 'SKU', 'ASIN', 'Disponível', 'A caminho', 'Reservado', 'Indisponível', 'Total unidades',
    'Custo do produto (un.)', 'Custo extra/prep (un.)', 'Custo total (un.)',
    'Investido em produto (R$)', 'Investido em extras/prep (R$)', 'Investido total (R$)',
    'Preço de venda hoje (un.)', 'Valor para vender — disponível + a caminho (R$)',
    'Comissão Amazon (un.)', 'Tarifa FBA (un.)', 'Imposto (un.)', 'Lucro por unidade', 'Margem (%)', 'Lucro potencial — disponível + a caminho (R$)',
    'Vendas por dia (14d)', 'Cobertura (dias)', 'Avisos',
  ])
  for (const l of rel.linhas) out.push([
    l.nome, l.sku, l.asin, l.disponivel, l.aCaminho, l.reservado, l.indisponivel, l.unidades,
    numBR(l.custoProduto), numBR(l.custoExtra), numBR(l.custoUnit),
    numBR(l.investidoProduto), numBR(l.investidoExtra), numBR(l.investido),
    numBR(l.preco), numBR(l.valorVenda),
    numBR(l.comissao), numBR(l.tarifaFba), numBR(l.imposto), numBR(l.lucroUnit), numBR(l.margemPct, 1), numBR(l.lucroPotencial),
    numBR(l.vendasDia, 1), l.coberturaDias ?? '', l.avisos.join('; '),
  ])
  return out
}
