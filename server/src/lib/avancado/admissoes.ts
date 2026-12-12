import { randomInt } from "node:crypto";
import { indiceCasa, type Admissao } from "@core";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { comJurosPendentes } from "../partida/carteira.ts";
import { exigir, jogoDoJogador, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { cotas, economia, FRACOES } from "./economia.ts";
import { proximoRegistro } from "./mercado.ts";

export function admitir(jogo: JogoRecord, jogador: JogadorRecord, agora: number): void {
  const saldo = economia(comJurosPendentes(jogo, agora)).mediaCentavos;
  const inicio = jogo.titulos.findIndex((titulo) => subtipo(titulo) === "INICIO");
  const casa = jogo.titulos[inicio];
  jogador.partida = {
    ...jogoDoJogador(jogador), saldoCentavos: saldo,
    posicao: !casa ? 0 : jogo.dimensoes ? inicio : indiceCasa(casa.posX, casa.posY),
  };
  (jogo.admissoes ??= []).push({ jogadorId: jogador.id,
    eleitores: jogo.jogadores.filter(({ bot }) => !bot).map(({ id }) => id),
    participantesAnteriores: jogo.jogadores.map(({ id }) => id), saldoInicialCentavos: saldo });
  jogo.jogadores.push(jogador);
}

export function apurarDoacao(jogo: JogoRecord, admissao: Admissao): void {
  const voto = admissao.voto;
  if (voto?.situacao !== "ABERTO") return;
  if (voto.contra.length || !admissao.eleitores.length) {
    voto.situacao = "REJEITADO";
    return;
  }
  if (!admissao.eleitores.every((id) => voto.aFavor.includes(id))) return;

  const participantes = new Set(admissao.participantesAnteriores ?? admissao.eleitores);
  const elegiveis = jogo.titulos.filter((titulo) => titulo.jogadorId !== null && titulo.operadorId === undefined && participantes.has(titulo.jogadorId) &&
    Object.keys(cotas(titulo)).every((id) => Number(id) === admissao.jogadorId || participantes.has(Number(id))));
  const quantidade = Math.floor(elegiveis.length * voto.percentual / 100);
  const doados = new Set<number>();
  for (let i = 0; i < quantidade; i++) {
    const indice = randomInt(i, elegiveis.length);
    [elegiveis[i], elegiveis[indice]] = [elegiveis[indice], elegiveis[i]];
    const titulo = elegiveis[i];
    titulo.jogadorId = admissao.jogadorId;
    titulo.cotas = { [admissao.jogadorId]: FRACOES };
    doados.add(titulo.id);
  }
  jogo.ordens = jogo.ordens?.filter((ordem) =>
    !(ordem.lado === "VENDA" && doados.has(ordem.companhiaId ?? -1)) &&
    !(doados.has(ordem.tituloId ?? -1) && (ordem.produto !== "COTA" || ordem.lado === "VENDA")));
  voto.situacao = "APROVADO";
  voto.titulosDoados = quantidade;
}

export function proporDoacao(ctx: ContextoPartida, jogadorId: number, percentual: number): void {
  exigir(!ctx.jogador.bot && Number.isFinite(percentual) && percentual >= 0 && percentual <= 100, "informe um percentual entre 0 e 100");
  const admissao = ctx.jogo.admissoes?.find((item) => item.jogadorId === jogadorId);
  exigir(admissao?.eleitores.length && (!admissao.voto || admissao.voto.situacao === "REJEITADO"), "proposta indisponível para esse jogador");
  admissao.voto = { id: proximoRegistro(ctx.jogo), autorId: ctx.jogador.id, percentual, situacao: "ABERTO",
    aFavor: admissao.eleitores.includes(ctx.jogador.id) ? [ctx.jogador.id] : [], contra: [] };
  apurarDoacao(ctx.jogo, admissao);
}

export function votarDoacao(ctx: ContextoPartida, votoId: number, aFavor: boolean): void {
  const admissao = ctx.jogo.admissoes?.find((item) => item.voto?.id === votoId);
  const voto = admissao?.voto;
  exigir(admissao && admissao.eleitores.includes(ctx.jogador.id) && voto?.situacao === "ABERTO" &&
    !voto.aFavor.includes(ctx.jogador.id) && typeof aFavor === "boolean", "votação de doação indisponível");
  (aFavor ? voto.aFavor : voto.contra).push(ctx.jogador.id);
  apurarDoacao(ctx.jogo, admissao);
}
