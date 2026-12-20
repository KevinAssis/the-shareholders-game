import { companhiasComCompraDireta, type AcaoPartida, type Titulo } from "@core";
import { creditar, extrato, podeFinanciarCompra, saldoDisponivel, tributo, valorValido } from "../partida/carteira.ts";
import { exigir, subtipo, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { taxaImposto } from "./economia.ts";
import { contextoPara } from "./transacoes.ts";

function limparOrdensDeServico(ctx: ContextoPartida, tituloId: number): void {
  ctx.jogo.ordens = ctx.jogo.ordens?.filter((ordem) => ordem.lado !== "VENDA" || ordem.companhiaId !== tituloId);
}

export function proporOperacao(ctx: ContextoPartida, acao: Extract<AcaoPartida, { tipo: "PROPOR_OPERACAO" }>): void {
  const { jogo, jogador } = ctx;
  const titulo = tituloPorId(jogo, acao.tituloId);
  exigir(jogo.configuracao?.contratosOperacao && titulo.jogadorId === jogador.id && titulo.operadorId === undefined &&
    companhiasComCompraDireta.has(subtipo(titulo)!), "companhia indisponível para contrato de operação");
  exigir(acao.operadorId !== jogador.id && jogo.jogadores.some(({ id }) => id === acao.operadorId), "operador inválido");
  exigir(Number.isInteger(acao.rodadas) && acao.rodadas >= 1 && acao.rodadas <= 100 &&
    (acao.valorCentavos === 0 || valorValido(acao.valorCentavos)) &&
    Number.isFinite(acao.comissao) && acao.comissao >= 0 && acao.comissao <= 100, "condições do contrato inválidas");
  jogo.contratosOperacao = (jogo.contratosOperacao ?? []).filter(({ tituloId }) => tituloId !== titulo.id);
  const id = jogo.proximoRegistro ?? 1;
  jogo.proximoRegistro = id + 1;
  jogo.contratosOperacao.push({ id, tituloId: titulo.id, donoId: jogador.id, operadorId: acao.operadorId,
    rodadas: acao.rodadas, valorCentavos: acao.valorCentavos, comissao: acao.comissao });
}

export function responderOperacao(ctx: ContextoPartida, contratoId: number, aceitar: boolean): void {
  const { jogo, jogador } = ctx;
  const contrato = jogo.contratosOperacao?.find(({ id }) => id === contratoId);
  exigir(jogo.configuracao?.contratosOperacao && contrato && !contrato.terminaAntesDaRodada && typeof aceitar === "boolean" &&
    (contrato.operadorId === jogador.id || (!aceitar && contrato.donoId === jogador.id)), "proposta indisponível");
  if (!aceitar) {
    jogo.contratosOperacao = jogo.contratosOperacao?.filter(({ id }) => id !== contratoId);
    return;
  }
  const titulo = tituloPorId(jogo, contrato.tituloId);
  exigir(titulo.jogadorId === contrato.donoId && titulo.operadorId === undefined, "o controle da companhia mudou");
  const valor = contrato.valorCentavos;
  const imposto = Math.round(valor * taxaImposto(jogo, "OPERACAO", titulo));
  exigir(valor <= saldoDisponivel(ctx) && podeFinanciarCompra(ctx, valor + imposto), "saldo insuficiente para o contrato e o imposto");
  if (valor) {
    ctx.carteira.saldoCentavos -= valor;
    extrato(ctx.carteira, { tipo: "TRANSFERENCIA", data: ctx.agora, contraparte: contrato.donoId,
      valorCentavos: valor, motivo: "Contrato de operação" });
    creditar(contextoPara(ctx, contrato.donoId), valor, "Contrato de operação", jogador.id);
    tributo(ctx, imposto, "Contrato de operação");
  }
  contrato.terminaAntesDaRodada = jogo.turno!.rodada + contrato.rodadas;
  titulo.operadorId = jogador.id;
  titulo.comissaoOperador = contrato.comissao / 100;
  limparOrdensDeServico(ctx, titulo.id);
}

export function atualizarOperacoes(ctx: ContextoPartida, rodada: number): void {
  const { jogo } = ctx;
  if (!jogo.contratosOperacao?.length) return;
  const presentes = new Set(jogo.jogadores.map(({ id }) => id));
  jogo.contratosOperacao = jogo.contratosOperacao.filter((contrato) => {
    const titulo = jogo.titulos.find(({ id }) => id === contrato.tituloId);
    if (titulo?.jogadorId === contrato.donoId && presentes.has(contrato.operadorId) &&
      (contrato.terminaAntesDaRodada ?? Infinity) > rodada) return true;
    if (titulo?.operadorId === contrato.operadorId) {
      delete titulo.operadorId;
      delete titulo.comissaoOperador;
      limparOrdensDeServico(ctx, titulo.id);
    }
    return false;
  });
}
