import { Router } from "express";
import { deleteJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

// DELETE /api/jogos/:id — apaga jogos ainda não iniciados ou encerrados.
export function excluirJogoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    if (!jogo) {
      res.json(false);
      return;
    }
    if (jogo.ativo && !jogo.encerrado) {
      res.status(409).json({ erro: "partidas em andamento não podem ser excluídas" });
      return;
    }
    deleteJogo(ctx.state, id);
    ctx.broadcast({ tipo: "jogo-deletado", id, idJogo: id });
    res.json(true);
  });
  return router;
}
