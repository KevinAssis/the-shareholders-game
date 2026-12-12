import { cotasDoTitulo, cotasPorTitulo, saldoInicialDaPartida } from "@core";
import type { ContextoPartida } from "../lib/partida/estado.ts";
import { aluguel, economia } from "../lib/avancado/economia.ts";
import type { PerfilBot } from "../lib/avancado/estrategiasBots.ts";

export type AjusteTesouraria = "CAIXA" | "LEILOEIRO" | "ADAPTATIVO";

export function ajustarTesouraria(ctx: ContextoPartida, perfil: PerfilBot, ajuste: AjusteTesouraria): PerfilBot {
  const { jogo, jogador, carteira } = ctx;
  const financeiro = economia(jogo);
  const saldoInicial = saldoInicialDaPartida(jogo.configuracao);
  const rodada = jogo.turno!.rodada;
  const inicio = rodada <= 7;
  const meusTitulos = jogo.titulos.filter(({ jogadorId }) => jogadorId === jogador.id).length;
  let reserva = perfil.reserva;
  if (ajuste !== "LEILOEIRO") {
    const risco = jogo.titulos.reduce((total, titulo) => {
      if (titulo.jogadorId === null || titulo.jogadorId === jogador.id) return total;
      const parte = (cotasDoTitulo(titulo)[jogador.id] ?? 0) / cotasPorTitulo;
      return total + Math.min(saldoInicial * .25, aluguel(jogo, titulo, financeiro) * (1 - parte));
    }, 0) / jogo.titulos.length;
    const semReserva = carteira.dividas.reduce((total, divida) => total + (divida.naoReservadoCentavos ?? 0), 0);
    reserva = Math.min(.25, (inicio ? .06 : .085) + 2 * risco / saldoInicial + Math.min(.04, semReserva / (saldoInicial * 5)));
  }
  let lance = perfil.lance;
  if (ajuste !== "CAIXA" && jogo.leilao) {
    const alvo = jogo.titulos.find(({ id }) => id === jogo.leilao?.tituloId);
    const atividade = (alvo?.historico?.chegadas ?? 0) / Math.max(1, rodada);
    lance = (inicio || meusTitulos < 2 ? 1.34 : 1.18) + Math.min(.12, atividade / 2);
  }
  return { ...perfil, reserva, lance };
}
