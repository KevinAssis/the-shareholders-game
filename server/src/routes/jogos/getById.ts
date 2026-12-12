import { Router } from "express";
import { toPublicJogo } from "../../lib/public.ts";
import type { RouteContext } from "../context.ts";

// GET /api/jogos/:id — retorna o jogo pelo id; 404 se inexistente.
export function getJogoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:id", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    res.json(toPublicJogo(jogo, true));
  });
  return router;
}
