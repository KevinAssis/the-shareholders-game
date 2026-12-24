import { contagemCasas, ehNivelCasa, precoServicoCompanhia, podeComprarDaCompanhia, quemOpera, valorLoteMercado, type Economia, type ServicoCompanhia, type Titulo,
  type TransacaoTributavel } from "@core";
import { adicionarDefesas, alterarCasas, validarAumentoCasas, validarAumentoDefesas } from "../construcoes.ts";
import { creditar, valorValido } from "../partida/carteira.ts";
import { exigir, geografico, type ContextoPartida } from "../partida/estado.ts";
import { ajustarCustoDasObras, registrarInvestimento, registrarObra, registrarVenda } from "./historicoTitulos.ts";
import { observarEconomia } from "./auditoria.ts";
import { aluguel, FRACOES } from "./economia.ts";
import { cobrarBanco, compraPropriaVaiAoBanco, pagarFornecedor, receita } from "./transacoes.ts";

const transacoes = {
  CASA: "CONSTRUCAO_MERCADO", DEMOLICAO: "DEMOLICAO", DEFESA: "DEFESA", ATAQUE: "ATAQUE",
} as const satisfies Record<ServicoCompanhia, TransacaoTributavel>;

interface PedidoServico {
  produto: ServicoCompanhia;
  companhia: Titulo;
  imovel?: Titulo;
  quantidade: number;
  tarifaAtual: number;
  mercado: Economia;
  balcao: boolean;
}

function validarServico(ctx: ContextoPartida, pedido: PedidoServico) {
  const { produto, companhia, imovel, quantidade, tarifaAtual, mercado, balcao } = pedido;
  exigir(Number.isSafeInteger(quantidade) && quantidade >= 1 &&
    (produto !== "ATAQUE" || quantidade <= FRACOES), "quantidade inválida");
  const nivel = companhia.nivel ?? 1;
  exigir(ehNivelCasa(nivel) && (companhia.nivel !== undefined || produto === "ATAQUE" || produto === "DEFESA"),
    "nível da companhia inválido");
  if (produto !== "ATAQUE") {
    exigir(imovel && geografico(imovel) && imovel.jogadorId === ctx.jogador.id, "selecione uma propriedade sua");
    if (produto === "CASA") validarAumentoCasas(imovel, quantidade);
    if (produto === "DEFESA") validarAumentoDefesas(imovel, quantidade);
    if (produto === "DEMOLICAO") exigir(contagemCasas(imovel)[nivel - 1] >= quantidade, "quantidade de casas desse nível indisponível");
  }
  const { precoUnitario, revendaUnitaria } = precoServicoCompanhia(produto, tarifaAtual, mercado.indice,
    nivel, imovel?.valorCentavos ?? 0, balcao, ctx.jogo.configuracao);
  const valor = valorLoteMercado(precoUnitario, quantidade);
  const custoRegistrado = imovel?.custoObrasPorNivel?.[nivel - 1];
  const quantidadeExistente = imovel && contagemCasas(imovel)[nivel - 1];
  const revenda = produto === "DEMOLICAO" && custoRegistrado !== undefined && quantidadeExistente
    ? Math.min(revendaUnitaria * quantidade, Math.round(custoRegistrado / quantidadeExistente * quantidade * .8 * mercado.indice))
    : revendaUnitaria * quantidade;
  if (produto === "DEMOLICAO") {
    exigir(valorValido(revenda) && valor <= Math.floor(revenda * .2), "a tarifa de demolição pode consumir até 20% da revenda");
  }
  exigir(valorValido(valor) || (balcao && valor === 0), "valor inválido");
  return { nivel, valor, revenda };
}

export function prestarServico(ctx: ContextoPartida, pedido: PedidoServico, simular = false): void {
  const { produto, companhia, imovel, quantidade, balcao } = pedido;
  const { nivel, valor, revenda } = validarServico(ctx, pedido);
  const banco = balcao && compraPropriaVaiAoBanco(companhia, ctx.jogador.id);
  const motivo = `${banco ? "Banco" : balcao ? "Balcão" : "Mercado"} · ${produto}`;
  const transacao = balcao && produto === "CASA" ? "CONSTRUCAO_BALCAO" : transacoes[produto];
  const registrar = simular ? undefined : observarEconomia(ctx, pedido.mercado);
  const mudaCasas = !!imovel && (produto === "CASA" || produto === "DEMOLICAO");
  const casasAntes = mudaCasas ? imovel.casas : undefined;
  const aluguelAntesCentavos = registrar && mudaCasas ? aluguel(ctx.jogo, imovel, pedido.mercado) : undefined;
  const opcoes = { exigirSaldo: true, simular };
  if (banco) cobrarBanco(ctx, companhia, valor, motivo, transacao, simular);
  else if (produto === "DEMOLICAO") receita(ctx, companhia, valor, motivo, transacao, opcoes);
  else pagarFornecedor(ctx, companhia, valor, motivo, transacao, opcoes);
  if (simular) return;

  switch (produto) {
    case "CASA":
      alterarCasas(imovel!, nivel, quantidade);
      registrarObra(ctx, imovel!, nivel, quantidade, valor, pedido.mercado.indice);
      break;
    case "DEMOLICAO": {
      const antes = contagemCasas(imovel!).slice();
      alterarCasas(imovel!, nivel, -quantidade);
      ajustarCustoDasObras(imovel!, antes);
      registrarVenda(ctx, imovel!, revenda);

      creditar(ctx, revenda, "Revenda de casa usada");
      break;
    }
    case "DEFESA":
      adicionarDefesas(imovel!, nivel, quantidade);
      registrarInvestimento(ctx, imovel!, valor);
      break;
    case "ATAQUE":
      (ctx.carteira.ataques ??= []).push(...Array.from({ length: quantidade }, () => ({ vendedorId: balcao && podeComprarDaCompanhia(companhia, ctx.jogador.id) ? null : quemOpera(companhia), nivel })));
      break;
  }
  registrar?.({ tipo: "SERVICO", produto, via: banco ? "BANCO" : balcao ? "BALCAO" : "MERCADO",
    companhiaId: companhia.id, tituloId: imovel?.id, nivel, quantidade, precoBrutoCentavos: valor,
    revendaCentavos: produto === "DEMOLICAO" ? revenda : undefined, casasAntes, casasDepois: mudaCasas ? imovel.casas : undefined,
    aluguelAntesCentavos, aluguelDepoisCentavos: mudaCasas ? aluguel(ctx.jogo, imovel, pedido.mercado) : undefined });
}
