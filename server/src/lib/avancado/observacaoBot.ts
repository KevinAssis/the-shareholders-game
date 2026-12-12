import { configuracaoPadrao, saldoInicialDaPartida } from "@core";
import type { ContextoPartida } from "../partida/estado.ts";
import { economia } from "./economia.ts";
import { patrimonios } from "./governo.ts";
import { ordemVisivel } from "./mercado.ts";
import { escala } from "./opcoesBot.ts";

export function vetorEstadoBot(ctx: ContextoPartida, vizinhos: number, economicas: number, horizonte?: number,
  foraDoTurno = false): number[] {
  const { jogo, jogador, carteira } = ctx;
  const config = jogo.configuracao ?? configuracaoPadrao;
  const base = saldoInicialDaPartida(config);
  const placar = patrimonios(jogo);
  const meu = placar.find(({ jogadorId }) => jogadorId === jogador.id)!;
  const outros = placar.filter(({ jogadorId }) => jogadorId !== jogador.id);
  const turno = jogo.turno!;
  const mercado = economia(jogo);
  return [escala(meu.saldoCentavos, base), escala(meu.dividasCentavos, base), escala(meu.patrimonioCentavos, base),
      escala(outros.length ? Math.max(...outros.map(({ patrimonioCentavos }) => patrimonioCentavos)) : 0, base),
      escala(outros.reduce((soma, item) => soma + item.patrimonioCentavos, 0) / Math.max(1, outros.length), base),
      turno.rodada / 32, (horizonte ?? Math.max(32, turno.rodada + 12)) / 32,
      economicas / 4, jogo.titulos.length / 60, jogo.jogadores.length / 6,
      Number(carteira.detido), Number(turno.fase === "DADO"), Number(turno.fase === "CAMINHO"),
      Number(turno.fase === "ENCERRAR"), (turno.restantes ?? 0) / 32,
      config.monopolio / 100, config.cidadesAdjacentes / 6, config.lucroJusto / 100,
      (config.carenciaOfertaMulta ?? 1) / 6, (config.intervaloLeiloes ?? 0) / 10,
      Number(config.aluguel === "EXPONENCIAL"), Number(config.bloquearCasasDoBancoPorCompanhia),
      Number(config.direitosMovimento), Number(config.liquidarObrasPorCusto),
      escala(mercado.indice, 1), mercado.juros, (config.impostos?.padrao ?? 0) / 100,
      Number(config.periodicidadeJuros === "MINUTO"), Number(config.periodicidadeJuros === "JOGADA"),
      (jogo.leilao?.lances.length ?? 0) / jogo.jogadores.length,
      (jogo.ordens ?? []).filter((ordem) => ordemVisivel(ordem, jogador.id)).length / 30,
      vizinhos / 4, Number(foraDoTurno)];
}
