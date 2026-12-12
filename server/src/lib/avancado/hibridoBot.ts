import { readFileSync } from "node:fs";
import { carregarHibrido, ordenarHibrido, type Titulo } from "@core";
import type { ContextoPartida } from "../partida/estado.ts";
import { adjacencias } from "./grade.ts";
import { vetorEstadoBot } from "./observacaoBot.ts";
import { descrever, opcoes, opcoesHibridas } from "./opcoesBot.ts";

const arquivo = readFileSync(new URL("./hibrido-pesos.bin", import.meta.url));
export const pontuarAcoesHibrido = carregarHibrido(new DataView(arquivo.buffer, arquivo.byteOffset, arquivo.byteLength));

export function prepararHibrido(ctx: ContextoPartida, economicas: number, foraDoTurno: boolean) {
  const lista = opcoes(ctx, economicas < 4 || foraDoTurno, foraDoTurno);
  const escolhas = foraDoTurno ? lista : opcoesHibridas(ctx, lista,
    { rotaEconomica: true, opcoesEmLote: true, variasOpcoes: true });
  const acoes = escolhas.map(({ acao }) => acao);
  if (escolhas.length <= 1) return { acoes };

  const { jogo, jogador } = ctx;
  const grafo = adjacencias(jogo.titulos);
  const vizinhos = new Map<number, Titulo[]>(jogo.titulos.map(({ id }, i) => [id, grafo[i].map((j) => jogo.titulos[j])]));
  return {
    acoes,
    hibrido: {
      estado: vetorEstadoBot(ctx, grafo[jogador.partida!.posicao]?.length ?? 0, economicas, undefined, foraDoTurno),
      acoes: descrever(ctx, escolhas, vizinhos),
      aleatoriedade: escolhas.map(() => Math.random()),
    },
  };
}

export function* candidatosHibrido(ctx: ContextoPartida, economicas: number, foraDoTurno = false) {
  const { acoes, hibrido } = prepararHibrido(ctx, economicas, foraDoTurno);
  if (!hibrido) {
    yield* acoes;
    return;
  }
  const pontos = pontuarAcoesHibrido(hibrido.estado, hibrido.acoes);
  for (const indice of ordenarHibrido(pontos, hibrido.aleatoriedade)) yield acoes[indice];
}
