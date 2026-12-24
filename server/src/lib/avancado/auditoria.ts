import type { Economia } from "@core";
import type { AuditoriaEconomica, CaixaAuditado, JogoRecord } from "../../types.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import type { ContextoPartida } from "../partida/estado.ts";
import { economia } from "./economia.ts";

export function caixaAuditado(ctx: ContextoPartida): CaixaAuditado {
  const { carteira } = ctx;
  return {
    saldoCentavos: carteira.saldoCentavos,
    disponivelCentavos: saldoDisponivel(ctx),
    dividaCentavos: carteira.dividas.reduce((total, item) => total + item.valorCentavos, 0),
    dividaNaoReservadaCentavos: carteira.dividas.reduce((total, item) => total + (item.naoReservadoCentavos ?? 0), 0),
  };
}

export function acrescentarAuditoria<T>(eventos: T[], evento: T) {
  eventos.push(evento);
  if (eventos.length > 2400) eventos.splice(0, eventos.length - 2400);
}

export function observarEconomia(ctx: ContextoPartida, mercado?: Economia) {
  const { jogo, jogador, agora } = ctx;
  if (!ctx.auditarPartida || !jogo.turno) return;
  const { rodada, fase } = jogo.turno;
  const { juros, periodicidadeJuros, indice } = mercado ?? economia(jogo);
  const antes = caixaAuditado(ctx);
  return (evento: AuditoriaEconomica["evento"], destino: JogoRecord = jogo) => {
    const carteira = destino.jogadores.find(j => j.id === jogador.id)?.partida ?? ctx.carteira;
    acrescentarAuditoria(destino.auditoriaEconomica ??= [], {
      data: agora, rodada, fase, jogadorId: jogador.id, bot: jogador.bot, antes,
      depois: caixaAuditado({ ...ctx, jogo: destino, carteira }),
      jurosBanco: juros, periodicidadeJuros, indicePrecos: indice, evento,
    });
  };
}
