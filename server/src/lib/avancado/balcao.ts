import { direitosMovimento, podeAcessarBalcao, ehDireitoMovimento, tarifaDireitoMovimento, type DireitoMovimento, precoPassagem, seguroDoBanco, servicosDeCompanhia, tarifaPadraoAeroporto, tarifaPadraoDados,
  modalidadeSeguroValida, type AcaoPartida, type Bilhete, type ModalidadeSeguro, type Titulo } from "@core";
import { comJurosPendentes, podeFinanciarCompra, valorValido } from "../partida/carteira.ts";
import { exigir, subtipo, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, economia, taxaImposto } from "./economia.ts";
import { prestarServico } from "./servicos.ts";
import { cobrarNoBalcao, compraPropriaVaiAoBanco, parcelasDaReceita } from "./transacoes.ts";
import { acoesDaVisita } from "./visita.ts";

function tituloDoBalcao(ctx: ContextoPartida, companhiaId?: number): Titulo {
  const visita = acoesDaVisita(ctx);
  exigir(visita?.balcao && (companhiaId === undefined || visita.tituloId === companhiaId), "balcão indisponível nesta visita");
  return ctx.jogo.titulos[ctx.jogador.partida?.posicao ?? 0];
}

export function comprarServicoNoBalcao(ctx: ContextoPartida, acao: Extract<AcaoPartida, { tipo: "COMPRAR_SERVICO_BALCAO" }>): void {
  exigir(Number.isSafeInteger(acao.companhiaId), "serviço de balcão inválido");
  contratarServico(ctx, tituloDoBalcao(ctx, acao.companhiaId), acao);
}

function contratarServico(ctx: ContextoPartida, companhia: Titulo,
  acao: Pick<Extract<AcaoPartida, { tipo: "COMPRAR_SERVICO_BALCAO" }>, "produto" | "tituloId" | "quantidade">): void {
  exigir(Object.hasOwn(servicosDeCompanhia, acao.produto), "serviço de balcão inválido");
  const servico = servicosDeCompanhia[acao.produto];
  exigir(subtipo(companhia) === servico.companhia, "serviço indisponível nesta companhia");
  const imovel = acao.produto !== "ATAQUE" && acao.tituloId !== undefined ? tituloPorId(ctx.jogo, acao.tituloId) : undefined;
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  prestarServico(ctx, { produto: acao.produto, companhia, imovel, quantidade: acao.quantidade,
    tarifaAtual: corrigir(companhia.taxaCentavos ?? servico.tarifaPadrao, mercado), mercado, balcao: true });
}

export function comprarPassagemNoBalcao(ctx: ContextoPartida, acao: Extract<AcaoPartida, { tipo: "COMPRAR_PASSAGEM_BALCAO" }>): void {
  exigir(Number.isSafeInteger(acao.companhiaId), "passagem inválida");
  guardarPassagem(ctx, tituloDoBalcao(ctx, acao.companhiaId), acao.categoria);
}

export function cotacaoPassagemNoBalcao(ctx: ContextoPartida, companhia: Titulo, categoria: Bilhete["categoria"],
  mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora))) {
  const tarifa = corrigir(companhia.taxaCentavos ?? tarifaPadraoAeroporto, mercado);
  const precoCentavos = precoPassagem(tarifa, categoria, ctx.jogo.configuracao?.taxaVoo);
  const parcelaPropriaCentavos = compraPropriaVaiAoBanco(companhia, ctx.jogador.id) ? 0 :
    parcelasDaReceita(companhia, precoCentavos).get(ctx.jogador.id) ?? 0;
  const base = precoCentavos - parcelaPropriaCentavos;
  const impostoCentavos = Math.round(base * taxaImposto(ctx.jogo, "VOO_BALCAO", companhia));
  return { precoCentavos, parcelaPropriaCentavos, impostoCentavos, totalCentavos: base + impostoCentavos };
}

export function cobrarPassagemNoBalcao(ctx: ContextoPartida, companhia: Titulo, categoria: Bilhete["categoria"], motivo: string): void {
  const { precoCentavos, totalCentavos } = cotacaoPassagemNoBalcao(ctx, companhia, categoria);
  exigir(precoCentavos === 0 || valorValido(precoCentavos), "valor da passagem inválido");
  exigir(totalCentavos === 0 || valorValido(totalCentavos), "valor da passagem inválido");
  exigir(podeFinanciarCompra(ctx, totalCentavos), "saldo insuficiente para o valor com impostos");
  cobrarNoBalcao(ctx, companhia, precoCentavos, motivo, "VOO_BALCAO");
}

function guardarPassagem(ctx: ContextoPartida, companhia: Titulo, categoria: Bilhete["categoria"]): void {
  exigir([1, 2, 3].includes(categoria), "passagem inválida");
  exigir(subtipo(companhia) === "AVIACAO", "selecione um aeroporto");
  exigir(categoria !== 1 || ctx.jogo.titulos.some((outro) =>
    outro.id !== companhia.id && subtipo(outro) === "AVIACAO"), "a categoria 1 exige outro aeroporto como destino");
  cobrarPassagemNoBalcao(ctx, companhia, categoria, "Passagem aérea · Balcão");
  (ctx.carteira.bilhetes ??= []).push({ companhiaId: companhia.id, categoria });
}

export function alugarDadosNoBalcao(ctx: ContextoPartida, companhiaId?: number): void {
  exigir(!ctx.carteira.ofertasUsadas, "alugue dados uma vez por visita à distribuidora");
  guardarDados(ctx, tituloDoBalcao(ctx, companhiaId));
  ctx.carteira.ofertasUsadas = true;
}

function guardarDados(ctx: ContextoPartida, companhia: Titulo): void {
  exigir(subtipo(companhia) === "COMBUSTIVEL", "selecione uma distribuidora de combustível");
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const valor = corrigir(companhia.taxaCentavos ?? tarifaPadraoDados, mercado);
  cobrarNoBalcao(ctx, companhia, valor, "Aluguel direto de dois dados", "DADOS_BALCAO", true);
  (ctx.carteira.dadosAlugados ??= []).push(companhia.faces ?? 8);
}

export function comprarSeguroNoBalcao(ctx: ContextoPartida, companhiaId: number, modalidadeSeguro?: ModalidadeSeguro): void {
  exigir(Number.isSafeInteger(companhiaId), "seguradora inválida");
  guardarSeguro(ctx, tituloDoBalcao(ctx, companhiaId), modalidadeSeguro);
}

function guardarSeguro(ctx: ContextoPartida, companhia: Titulo, modalidadeSeguro?: ModalidadeSeguro): void {
  exigir(subtipo(companhia) === "SEGURO", "selecione uma seguradora");
  exigir(modalidadeSeguroValida(modalidadeSeguro), "modalidade de seguro inválida");
  exigir(!ctx.jogo.seguros?.some((oferta) => oferta.seguradoId === ctx.jogador.id && oferta.aceita), "já há seguro ativo");
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const seguro = seguroDoBanco(companhia.taxaCentavos, mercado.indice);
  exigir(valorValido(seguro.premioCentavos), "prêmio de seguro inválido");
  cobrarNoBalcao(ctx, companhia, seguro.premioCentavos, "Prêmio de seguro", "PREMIO_SEGURO", true);
  const id = ctx.jogo.proximoSeguro ?? 1;
  (ctx.jogo.seguros ??= []).push({ id, seguradoraId: null, seguradoId: ctx.jogador.id, aceita: true, modalidadeSeguro, ...seguro });
  ctx.jogo.proximoSeguro = id + 1;
}

export function comprarDireitoNoBalcao(ctx: ContextoPartida, companhiaId: number, produto: DireitoMovimento): void {
  exigir(Number.isSafeInteger(companhiaId), "selecione a distribuidora de combustível");
  const titulo = tituloDoBalcao(ctx, companhiaId);
  guardarDireito(ctx, titulo, produto);
}

function guardarDireito(ctx: ContextoPartida, companhia: Titulo, produto: DireitoMovimento): void {
  exigir(ctx.jogo.configuracao?.direitosMovimento && ehDireitoMovimento(produto) &&
    subtipo(companhia) === "COMBUSTIVEL", "direito de movimento indisponível");
  const valor = corrigir(tarifaDireitoMovimento(produto, ctx.jogo.configuracao), economia(comJurosPendentes(ctx.jogo, ctx.agora)));
  const motivo = `Direito de movimento · ${direitosMovimento[produto]}`;
  cobrarNoBalcao(ctx, companhia, valor, motivo, "DIREITO_MOVIMENTO", true);
  const direitos = ctx.carteira.direitosMovimento ??= {};
  direitos[produto] = (direitos[produto] ?? 0) + 1;
}

export function comprarDoBanco(ctx: ContextoPartida, acao: Extract<AcaoPartida, { tipo: "COMPRAR_DO_BANCO" }>): void {
  const companhia = tituloPorId(ctx.jogo, acao.companhiaId);
  exigir(podeAcessarBalcao(companhia, ctx.jogador.id, ctx.jogo.configuracao), "você precisa controlar, operar ou ter cotas suficientes desta companhia");
  switch (acao.produto) {
    case "MAIS_UM": case "MENOS_UM": return guardarDireito(ctx, companhia, acao.produto);
    case "DADO": return guardarDados(ctx, companhia);
    case "SEGURO": return guardarSeguro(ctx, companhia, acao.modalidadeSeguro);
    case "VOO": return guardarPassagem(ctx, companhia, acao.categoria);
    default: return contratarServico(ctx, companhia, acao);
  }
}
