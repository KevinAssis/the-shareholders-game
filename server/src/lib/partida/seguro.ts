import { cobrar, podeFinanciarCompra, valorValido } from "./carteira.ts";
import { exigir, type ContextoPartida } from "./estado.ts";

export function responderSeguro(ctx: ContextoPartida, ofertaId: number, aceita: boolean): void {
  const seguros = ctx.jogo.seguros ?? [];
  const oferta = seguros.find((item) => item.id === ofertaId && item.seguradoId === ctx.jogador.id && !item.aceita);
  exigir(oferta, "oferta de seguro indisponível");
  if (!aceita) {
    seguros.splice(seguros.indexOf(oferta), 1);
    return;
  }
  exigir(!seguros.some((item) => item.seguradoId === ctx.jogador.id && item.aceita), "já há seguro ativo");
  exigir(oferta.premioCentavos === 0 || valorValido(oferta.premioCentavos), "prêmio inválido");
  exigir(podeFinanciarCompra(ctx, oferta.premioCentavos), "saldo insuficiente para o prêmio");
  cobrar(ctx, oferta.seguradoraId, oferta.premioCentavos, "Prêmio de seguro", "PREMIO_SEGURO");
  oferta.aceita = true;
}
