import type { Jogada, Movimento } from "@core";
import type { ContextoPartida } from "./estado.ts";

export function registrarMovimento(ctx: ContextoPartida, origem: number, jogada?: Jogada, acao?: string): void {
  const { jogo, jogador } = ctx;
  const movimentos = jogo.movimentos ??= [];
  const anterior = movimentos.at(-1);
  const rodada = jogo.turno?.rodada;
  // Os cruzamentos e a decisão de ajuste completam o mesmo lançamento.
  if (jogada && anterior?.tipo === "DADO" && anterior.jogadorId === jogador.id && anterior.rodada === rodada &&
      (acao === "DIRECAO" || acao === "ROLETA" || acao === "DECIDIR_AJUSTE")) {
    anterior.percurso.push(...jogada.percurso);
    return;
  }
  const movimento: Movimento = {
    id: (anterior?.id ?? 0) + 1, jogadorId: jogador.id, nome: jogador.nome, rodada, origem,
    tipo: jogada?.tipo ?? "TEMPO", percurso: [...(jogada?.percurso ?? [])], dados: jogada?.dados, resultado: jogada?.resultado,
  };
  movimentos.push(movimento);
  if (movimentos.length > 20) movimentos.shift();
}
