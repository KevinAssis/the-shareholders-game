import { Router } from "express";
import { criarBot, dadosDoBot, humanos, validarResponsavelBot } from "../../lib/avancado/participacaoBots.ts";
import { AcaoInvalida } from "../../lib/partida/estado.ts";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function botsRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:id/bots", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    res.json(jogo.jogadores.filter(({ bot }) => bot).map(({ id, nome, bot, responsavelBotId }) => ({ id, nome, bot, responsavelBotId })));
  });
  router.get("/:id/bots/responsaveis", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    const id = lerSessao(req.get("authorization"), jogo.id);
    const jogadores = humanos(jogo);
    if (!jogadores.some((jogador) => jogador.id === id)) return void res.status(401).json({ erro: "entre no jogo novamente" });
    res.json(jogadores.map(({ id, nome }) => ({ id, nome })));
  });
  router.post("/:id/bots", (req, res) => {
    const atual = ctx.state.jogos.get(Number(req.params.id));
    if (!atual) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (atual.ativo || atual.encerrado) return void res.status(409).json({ erro: "durante a partida, proponha a entrada por votação" });
    try {
      const { nome, bot } = dadosDoBot(atual, req.body?.nome, req.body?.bot);
      const jogo = { ...atual };
      if (req.body?.responsavelBotId !== undefined &&
          !humanos(jogo).some(({ id }) => id === lerSessao(req.get("authorization"), jogo.id))) {
        return void res.status(401).json({ erro: "entre no jogo para escolher um responsável" });
      }
      const responsavelBotId = validarResponsavelBot(jogo, req.body?.responsavelBotId);
      const jogador = criarBot(jogo, nome, bot, responsavelBotId);
      saveJogo(ctx.state, { ...jogo, jogadores: [...jogo.jogadores, jogador] });
      ctx.broadcast({ tipo: "jogador-criado", id: jogador.id, idJogo: jogo.id, nome });
      res.status(201).json({ id: jogador.id, nome, bot, responsavelBotId });
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida)) throw erro;
      res.status(400).json({ erro: erro.message });
    }
  });
  router.delete("/:id/bots/:idBot", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (jogo.ativo || jogo.encerrado) return void res.status(409).json({ erro: "durante a partida, proponha a saída por votação" });
    const idBot = Number(req.params.idBot);
    if (!jogo.jogadores.some(({ id, bot }) => id === idBot && bot)) return void res.status(404).json({ erro: "bot não encontrado" });
    saveJogo(ctx.state, { ...jogo, jogadores: jogo.jogadores.filter(({ id }) => id !== idBot) });
    ctx.broadcast({ tipo: "partida-atualizada", idJogo: jogo.id });
    res.json(true);
  });
  return router;
}
