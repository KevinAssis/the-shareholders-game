import { Router } from "express";
import type { RouteContext } from "../context.ts";
import { toPublicJogo } from "../../lib/public.ts";

// GET /api/jogos — lista todos os jogos.
export function listarJogosRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/", (_req, res) => {
    res.json([...ctx.state.jogos.values()].map((jogo) => toPublicJogo(jogo)));
  });
  return router;
}
