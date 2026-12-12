import { Router } from "express";
import type { RouteContext } from "../context.ts";

export function listarTitulosRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/", (req, res) => {
    if (req.query.jogoId === undefined) {
      res.json([...ctx.state.jogos.values()].flatMap((jogo) => jogo.titulos));
      return;
    }
    const jogo = ctx.state.jogos.get(Number(req.query.jogoId));
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    res.json(jogo.titulos);
  });
  return router;
}
