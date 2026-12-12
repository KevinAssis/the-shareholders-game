import { Router } from "express";
import { consultarPartida } from "../../lib/partida/estado.ts";
import { lerSessao } from "../../lib/sessao.ts";
import type { RouteContext } from "../context.ts";

export function partidaRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:id/partida", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    const jogadorId = lerSessao(req.get("authorization"), id);
    const jogador = jogo.jogadores.find((j) => j.id === jogadorId);
    if (!jogador) {
      res.status(401).json({ erro: "entre no jogo novamente" });
      return;
    }
    if (!jogo.ativo) {
      res.status(409).json({ erro: "aprove um tabuleiro primeiro" });
      return;
    }
    res.set("Cache-Control", "no-store").json(consultarPartida(jogo, jogador, req.query.desde === undefined ? undefined : Number(req.query.desde)));
  });
  return router;
}
