import { saldoInicialDaPartida, podeComprarDaCompanhia, type Titulo, type TransacaoTributavel } from "@core";
import { cobrar, creditar, podeFinanciarCompra, tributo, valorValido } from "../partida/carteira.ts";
import { jogoDoJogador, exigir, type ContextoPartida } from "../partida/estado.ts";
import { vincularAluguel, registrarAluguelPago, registrarReceitaTitulo } from "./historicoTitulos.ts";
import { cotas, FRACOES, taxaImposto } from "./economia.ts";

export function contextoPara(ctx: ContextoPartida, id: number, somenteLeitura = false): ContextoPartida {
  const jogador = ctx.jogo.jogadores.find((item) => item.id === id);
  exigir(jogador, "jogador fora desta partida");
  const carteira = jogoDoJogador(somenteLeitura ? { ...jogador } : jogador, saldoInicialDaPartida(ctx.jogo.configuracao));
  return { ...ctx, jogador, carteira };
}

export function* parcelasDosCotistas(titulo: Titulo | undefined, valor: number): Generator<[number, number]> {
  const partes = Object.entries(titulo ? cotas(titulo) : {}).sort((a, b) => Number(a[0]) - Number(b[0]));
  let distribuido = 0;
  let acumulado = 0;
  for (const [id, quant] of partes) {
    acumulado += quant;
    const total = Math.round(valor * acumulado / FRACOES);
    yield [Number(id), total - distribuido];
    distribuido = total;
  }
}

export function parcelasDaReceita(titulo: Titulo | undefined, valor: number): Map<number | null, number> {
  const operador = titulo?.operadorId;
  const comissao = operador === undefined ? 0 : Math.round(valor * (titulo?.comissaoOperador ?? 0));
  const partes = new Map<number | null, number>(parcelasDosCotistas(titulo, valor - comissao));
  if (operador !== undefined && comissao) partes.set(operador, (partes.get(operador) ?? 0) + comissao);
  const distribuido = [...partes.values()].reduce((total, parcela) => total + parcela, 0);
  if (valor !== distribuido) partes.set(null, valor - distribuido);
  return partes;
}

function prepararReceita(ctx: ContextoPartida, titulo: Titulo | undefined, valor: number, motivo: string) {
  const parcelas = [...parcelasDaReceita(titulo, valor)];
  const proprio = parcelas.find(([id]) => id === ctx.jogador.id)?.[1] ?? 0;
  return { parcelas, base: valor - proprio, motivo, titulo };
}

interface OpcoesReceita {
  exigirSaldo?: boolean;
  simular?: boolean;
}

function cobrarReceitas(ctx: ContextoPartida, receitas: ReturnType<typeof prepararReceita>[], imposto: number, motivo: string,
  { exigirSaldo, simular }: OpcoesReceita): void {
  const total = receitas.reduce((soma, { base }) => soma + base, imposto);
  exigir(Number.isSafeInteger(total) && total >= 0, "valor com impostos inválido");
  if (exigirSaldo) exigir(podeFinanciarCompra(ctx, total), "saldo insuficiente para o valor com impostos");
  if (simular) return;
  for (const receita of receitas) {
    for (const [id, parcela] of receita.parcelas) {
      cobrar(ctx, id, parcela, receita.motivo, false);
      if (receita.titulo && id !== null && id !== ctx.jogador.id) {
        const aluguel = receita.motivo === "Aluguel" || receita.motivo === "Cobertura de aluguel";
        registrarReceitaTitulo(ctx, receita.titulo, id, parcela, aluguel);
        if (aluguel) vincularAluguel(ctx, receita.titulo, id, parcela);
      }
    }
  }
  tributo(ctx, imposto, motivo);
}

export function receita(ctx: ContextoPartida, titulo: Titulo | undefined, valor: number, motivo: string, transacao: TransacaoTributavel,
  opcoes: OpcoesReceita = {}): void {
  const cobranca = prepararReceita(ctx, titulo, valor, motivo);
  const imposto = Math.round(cobranca.base * taxaImposto(ctx.jogo, transacao, titulo));
  cobrarReceitas(ctx, [cobranca], imposto, motivo, opcoes);
}

export function cobrarBanco(ctx: ContextoPartida, companhia: Titulo, valor: number, motivo: string, transacao: TransacaoTributavel,
  simular = false): void {
  exigir(valor === 0 || valorValido(valor), "valor da compra inválido");
  const imposto = Math.round(valor * taxaImposto(ctx.jogo, transacao, companhia));
  exigir(valor + imposto === 0 || valorValido(valor + imposto), "valor com impostos inválido");
  exigir(podeFinanciarCompra(ctx, valor + imposto), "saldo insuficiente para o valor com impostos");
  if (!simular) cobrar(ctx, null, valor, motivo, transacao, companhia);
}

export function compraPropriaVaiAoBanco(companhia: Titulo, compradorId: number): boolean {
  return podeComprarDaCompanhia(companhia, compradorId) &&
    !Object.entries(cotas(companhia)).some(([id, quantidade]) => Number(id) !== compradorId && quantidade > 0);
}

export function cobrarNoBalcao(ctx: ContextoPartida, companhia: Titulo, valor: number, motivo: string, transacao: TransacaoTributavel,
  exigirSaldo = false): void {
  if (compraPropriaVaiAoBanco(companhia, ctx.jogador.id)) cobrarBanco(ctx, companhia, valor, `${motivo} · Banco`, transacao);
  else receita(ctx, companhia, valor, motivo, transacao, { exigirSaldo });
}

export function aluguelComCobertura(ctx: ContextoPartida, titulo: Titulo, seguradora: Titulo | undefined, valor: number, cobertura: number): void {
  const credores: [number | null, number][] = [...parcelasDosCotistas(titulo, valor)];
  const parcelaDoBanco = valor - credores.reduce((total, [, parcela]) => total + parcela, 0);
  if (parcelaDoBanco) credores.push([null, parcelaDoBanco]);
  const pagadores: [number | null, number][] = seguradora ? [...parcelasDosCotistas(seguradora, cobertura)] : [[null, cobertura]];
  pagadores.push([ctx.jogador.id, valor - cobertura]);
  let saldo = valor;

  // Cada pagamento usa os créditos restantes para preservar os totais dos dois rateios.
  for (const [indice, [id, parcela]] of pagadores.entries()) {
    if (!parcela) continue;
    const coberto = indice < pagadores.length - 1;
    const motivo = coberto ? "Cobertura de aluguel" : "Aluguel";
    const pagador = id === null ? undefined : contextoPara(ctx, id);
    let acumulado = 0;
    let distribuido = 0;
    let base = 0;
    for (const credor of credores) {
      acumulado += credor[1];
      const total = Math.round(parcela * (acumulado / saldo));
      const pagamento = total - distribuido;
      if (pagador) cobrar(pagador, credor[0], pagamento, motivo, false);
      else if (credor[0] !== null && pagamento) creditar(contextoPara(ctx, credor[0]), pagamento, "Cobertura de aluguel pelo banco");
      if (credor[0] !== id) {
        base += pagamento;
        if (credor[0] !== null) {
          registrarReceitaTitulo(ctx, titulo, credor[0], pagamento, true);
          if (pagador) vincularAluguel(pagador, titulo, credor[0], pagamento);
          else if (ctx.jogo.configuracao?.acompanharTitulos) registrarAluguelPago(ctx, titulo.id, credor[0], pagamento);
        }
      }
      credor[1] -= pagamento;
      distribuido = total;
    }
    saldo -= parcela;
    const imposto = coberto ? taxaImposto(ctx.jogo, "COBERTURA_SEGURO", seguradora) : taxaImposto(ctx.jogo, "ALUGUEL", titulo);
    if (pagador) tributo(pagador, Math.round(base * imposto), motivo);
  }
}

export function orcarFornecedor(ctx: ContextoPartida, companhia: Titulo | undefined, valor: number, motivo: string,
  transacao: TransacaoTributavel) {
  const material = ctx.jogo.titulos.find((item) => item.id === companhia?.materialId);
  const repasse = Math.round(valor * (companhia?.repasse ?? 0));
  const fornecimento = prepararReceita(ctx, companhia, valor - repasse, motivo);
  const materiais = prepararReceita(ctx, material, repasse, `Materiais · ${motivo}`);
  const imposto = fornecimento.base * taxaImposto(ctx.jogo, transacao, companhia) +
    materiais.base * taxaImposto(ctx.jogo, transacao, material, companhia);
  return { receitas: [fornecimento, materiais], imposto: Math.round(imposto),
    custo: fornecimento.base + materiais.base + Math.round(imposto) };
}

export function pagarFornecedor(ctx: ContextoPartida, companhia: Titulo | undefined, valor: number, motivo: string,
  transacao: TransacaoTributavel, opcoes: OpcoesReceita = {}): void {
  const { receitas, imposto } = orcarFornecedor(ctx, companhia, valor, motivo, transacao);
  cobrarReceitas(ctx, receitas, imposto, motivo, opcoes);
}
