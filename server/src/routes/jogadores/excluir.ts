import { Router } from "express";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

// DELETE /api/jogadores/:id — apaga jogador; retorna false se inexistente.
export function excluirJogadorRouter(ctx: RouteContext): Router {
  const router = Router();
  router.delete("/:id", (req, res) => {
    const id = Number(req.params.id);
    const jogo = [...ctx.state.jogos.values()].find((item) => item.jogadores.some((j) => j.id === id && !j.bot));
    if (!jogo) {
      res.json(false);
      return;
    }
    const jogador = jogo.jogadores.find(item => item.id === id)!;
    if (jogador.contaId && lerSessao(req.get("authorization"), jogo.id) !== id) {
      return void res.sendStatus(401);
    }
    if (jogo.ativo || jogo.titulos.some((titulo) => titulo.jogadorId === id)) {
      res.status(409).json({ erro: "jogador vinculado ao tabuleiro" });
      return;
    }
    saveJogo(ctx.state, { ...jogo, jogadores: jogo.jogadores.filter((j) => j.id !== id) });
    ctx.broadcast({ tipo: "jogador-deletado", id, idJogo: jogo.id });
    res.json(true);
  });
  return router;
}
