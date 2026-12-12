import { Router } from "express";
import { basesUsadas } from "../../lib/catalogo.ts";
import type { RouteContext } from "../context.ts";

export function basesTitulosRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/bases", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.query.jogoId));
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    res.json(basesUsadas(jogo.titulos.map((titulo) => titulo.tituloBaseId)));
  });
  return router;
}
