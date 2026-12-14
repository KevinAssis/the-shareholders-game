import { Router } from "express";
import { lerAviso } from "../lib/sessao.ts";
import type { RouteContext } from "./context.ts";

export function avisosRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/avisos", (req, res) => {
    const tokens: unknown[] = req.body?.tokens;
    if (!Array.isArray(tokens) || !tokens.length || tokens.length > 50) return void res.sendStatus(400);
    const agora = Date.now();
    const partidas = tokens.flatMap((token) => {
      const aviso = lerAviso(token);
      if (!aviso) return [];
      const jogo = ctx.state.jogos.get(aviso.jogoId);
      if (!jogo?.jogadores.some((p) => p.id === aviso.jogadorId && !p.bot)) return [];
      const turno = jogo.turno;
      const minhaVez = jogo.ativo && !jogo.encerrado && turno?.jogadorId === aviso.jogadorId &&
        (!turno.expiraEm || turno.expiraEm > agora);
      return [{ id: String(jogo.id), nome: jogo.nome, rodada: minhaVez ? turno.rodada : null,
        expiraEm: minhaVez ? turno.expiraEm : undefined }];
    });
    res.set("Cache-Control", "no-store").json({ agora, partidas });
  });
  return router;
}
