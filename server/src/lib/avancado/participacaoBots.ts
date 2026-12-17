import { niveisBot, type NivelBot, type PropostaBot } from "@core";
import type { JogadorRecord, JogoRecord } from "../../types.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "../partida/estado.ts";
import { admitir } from "./admissoes.ts";
import { desistir } from "./desistencia.ts";
import { proximoRegistro } from "./mercado.ts";

export const humanos = (jogo: JogoRecord) => jogo.jogadores.filter(({ bot }) => !bot);

export function dadosDoBot(jogo: JogoRecord, nome: unknown, nivel: unknown): { nome: string; bot: NivelBot } {
  exigir(typeof nome === "string" && nome.trim().length <= 60, "informe um nome de até 60 caracteres");
  exigir(typeof nivel === "string" && Object.hasOwn(niveisBot, nivel), "nível de bot inválido");
  const bot = nivel as NivelBot;
  let escolhido = nome.trim();
  if (!escolhido) {
    const ocupados = new Set(jogo.jogadores.map((jogador) => jogador.nome));
    for (const voto of jogo.votacoesBots ?? []) {
      if (voto.tipo === "ENTRADA" && voto.situacao === "ABERTO") ocupados.add(voto.nome);
    }
    const base = niveisBot[bot];
    escolhido = base;
    for (let numero = 2; ocupados.has(escolhido); numero++) escolhido = `${base} ${numero}`;
  }
  return { nome: escolhido, bot };
}

export function validarResponsavelBot(jogo: JogoRecord, id: unknown): number | undefined {
  if (id === undefined) return;
  exigir(typeof id === "number" && humanos(jogo).some((jogador) => jogador.id === id), "responsável precisa ser um jogador humano desta partida");
  return id;
}

export function criarBot(jogo: JogoRecord, nome: string, bot: NivelBot, responsavelBotId?: number): JogadorRecord {
  exigir(!jogo.jogadores.some((jogador) => jogador.nome === nome), "nome já existe neste jogo");
  // IDs negativos, únicos nesta partida, não colidem com cadastros humanos.
  jogo.proximoIdBot = (jogo.proximoIdBot ?? 0) - 1;
  return { id: jogo.proximoIdBot, nome, bot, responsavelBotId, senhaHash: "", salt: "", jogoId: jogo.id, iconePeao: "robo" };
}

export function proporBot(ctx: ContextoPartida, proposta: PropostaBot): void {
  const { jogo, jogador } = ctx;
  exigir(!jogador.bot, "somente humanos podem propor a participação de bots");
  exigir(proposta && (proposta.tipo === "ENTRADA" || proposta.tipo === "SAIDA"), "proposta de bot inválida");
  const votacoes = jogo.votacoesBots ??= [];
  const dadosVoto = { eleitores: humanos(jogo).map(({ id }) => id), aFavor: [jogador.id], situacao: "ABERTO" as const };
  if (proposta.tipo === "ENTRADA") {
    const dados = dadosDoBot(jogo, proposta.nome, proposta.bot);
    exigir(!jogo.jogadores.some(({ nome }) => nome === dados.nome) &&
      !votacoes.some((voto) => voto.tipo === "ENTRADA" && voto.nome === dados.nome && voto.situacao === "ABERTO"), "nome de bot já em uso");
    const responsavelBotId = validarResponsavelBot(jogo, proposta.responsavelBotId);
    votacoes.push({ tipo: "ENTRADA", ...dados, ...dadosVoto, responsavelBotId, id: proximoRegistro(jogo) });
  } else {
    const bot = jogo.jogadores.find(({ id }) => id === proposta.jogadorId);
    exigir(bot?.bot &&
      !votacoes.some((voto) => voto.tipo === "SAIDA" && voto.jogadorId === proposta.jogadorId && voto.situacao === "ABERTO"), "bot indisponível para saída");
    votacoes.push({ ...proposta, nome: bot.nome, ...dadosVoto, id: proximoRegistro(jogo) });
  }
  apurarParticipacaoBots(ctx);
}

export function votarBot(ctx: ContextoPartida, votoId: number, aFavor: boolean): void {
  const voto = ctx.jogo.votacoesBots?.find(({ id }) => id === votoId);
  exigir(!ctx.jogador.bot && voto?.situacao === "ABERTO" && voto.eleitores.includes(ctx.jogador.id) &&
    !voto.aFavor.includes(ctx.jogador.id) && typeof aFavor === "boolean", "votação de bot indisponível");
  if (!aFavor) voto.situacao = "REJEITADO";
  else {
    voto.aFavor.push(ctx.jogador.id);
    apurarParticipacaoBots(ctx);
  }
}

export function apurarParticipacaoBots(ctx: ContextoPartida): void {
  const { jogo } = ctx;
  const presentes = new Set(humanos(jogo).map(({ id }) => id));
  for (const voto of jogo.votacoesBots ?? []) {
    if (voto.situacao !== "ABERTO") continue;
    voto.eleitores = voto.eleitores.filter((id) => presentes.has(id));
    if (!voto.eleitores.length) {
      voto.situacao = "REJEITADO";
      continue;
    }
    if (!voto.eleitores.every((id) => voto.aFavor.includes(id))) continue;
    if (voto.tipo === "ENTRADA") {
      if (jogo.jogadores.some(({ nome }) => nome === voto.nome)) {
        voto.situacao = "REJEITADO";
        continue;
      }
      voto.situacao = "APROVADO";
      const responsavel = presentes.has(voto.responsavelBotId ?? 0) ? voto.responsavelBotId : undefined;
      admitir(jogo, criarBot(jogo, voto.nome, voto.bot, responsavel), ctx.agora);
    } else {
      const bot = jogo.jogadores.find(({ id }) => id === voto.jogadorId);
      if (!bot?.bot || jogo.jogadores.length <= 1) {
        voto.situacao = "REJEITADO";
        continue;
      }
      voto.situacao = "APROVADO";
      desistir({ ...ctx, jogador: bot, carteira: jogoDoJogador(bot) }, true);
    }
  }
}
