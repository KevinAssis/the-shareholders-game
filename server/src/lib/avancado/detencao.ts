import { limiteValorCentavos, saldoInicialDaPartida, turnosDeDetencao, valorFianca, type Carteira } from "@core";
import { extrato } from "../partida/carteira.ts";
import { exigir, type ContextoPartida } from "../partida/estado.ts";
import { arrecadarNoTesouroSocial, economia } from "./economia.ts";

export function deter(carteira: Carteira): void {
  carteira.detido = true;
  carteira.detencao = { turnosRestantes: turnosDeDetencao };
}

function liberar(carteira: Carteira): void {
  carteira.detido = false;
  delete carteira.detencao;
}

export function cumprirDetencao(ctx: ContextoPartida): void {
  const carteira = ctx.carteira;
  const detencao = carteira.detencao ??= { turnosRestantes: turnosDeDetencao };
  detencao.turnosRestantes--;
  if (detencao.turnosRestantes === 0) {
    liberar(carteira);
  } else if (detencao.turnosRestantes === 2) {
    const { indice, inflacao, imposto } = economia(ctx.jogo);
    const fatorInflacao = Math.max(.1, 1 + inflacao / 100);
    const referencia = saldoInicialDaPartida(ctx.jogo.configuracao) * .10 * indice * fatorInflacao * (1 + imposto);
    detencao.fiancaIntegralCentavos = Math.min(limiteValorCentavos, Math.round(referencia));
  }
}

export function pagarFianca(ctx: ContextoPartida): void {
  const { carteira } = ctx;
  const valor = valorFianca(carteira.detencao);
  exigir(carteira.detido && valor !== undefined, "a fiança está disponível a partir do segundo turno de detenção");
  exigir(carteira.saldoCentavos >= valor, "saldo insuficiente para pagar a fiança");
  carteira.saldoCentavos -= valor;
  arrecadarNoTesouroSocial(ctx.jogo, valor);
  extrato(carteira, { tipo: "TRANSFERENCIA", data: ctx.agora, valorCentavos: valor, contraparte: null, motivo: "Fiança" });
  liberar(carteira);
}
