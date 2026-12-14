import { randomInt } from "node:crypto";
import type { RouteContext } from "../../routes/context.ts";
import { saveJogo } from "../../storage.ts";
import type { JogoRecord } from "../../types.ts";
import { executarAcao } from "../partida/acoes.ts";
import { jogoDoJogador } from "../partida/estado.ts";
import { registrarMovimento } from "../partida/trilha.ts";
import { direcoes } from "./movimento.ts";
import { notificacao, registrar } from "./sincronizacao.ts";

export function expirarTurno(ctx: RouteContext, atual: JogoRecord, agora = Date.now()): boolean {
  if (!atual.ativo || atual.encerrado || !atual.turno?.expiraEm || agora < atual.turno.expiraEm) return false;
  const jogo = structuredClone(atual);
  const turno = jogo.turno!;
  const jogador = jogo.jogadores.find(({ id }) => id === turno.jogadorId)!;
  const carteira = jogoDoJogador(jogador);
  const partida = { jogo, jogador, carteira, agora };
  // Um lançamento em curso ainda deve pagar pedágios e aluguel. Não iniciar outra jogada.
  if (turno.fase === "AJUSTE") executarAcao(jogo, jogador, { tipo: "DECIDIR_AJUSTE", usar: false }, agora);
  while (turno.fase === "CAMINHO") {
    const { manual, opcoes } = direcoes(partida, carteira.posicao, turno.anterior);
    executarAcao(jogo, jogador, manual
      ? { tipo: "DIRECAO", caminho: [opcoes[randomInt(opcoes.length)]] } : { tipo: "ROLETA" }, agora);
  }
  if (turno.fase === "DADO" && carteira.detido) executarAcao(jogo, jogador, { tipo: "DADO" }, agora);
  registrarMovimento(partida, carteira.posicao);
  turno.fase = "ENCERRAR";
  executarAcao(jogo, jogador, { tipo: "ENCERRAR_TURNO" }, agora);
  delete jogo.turno!.visitaAnterior;
  registrar(jogo, "TEMPO_ESGOTADO", agora);
  saveJogo(ctx.state, jogo);
  ctx.broadcast(notificacao(jogo, atual));
  return true;
}
