import { Router } from "express";
import { autenticarConta } from "../lib/conta.ts";
import { lerAviso } from "../lib/sessao.ts";
import type { JogoRecord } from "../types.ts";
import type { RouteContext } from "./context.ts";

function resumo(jogo: JogoRecord, jogadorId: number, agora: number) {
  const turno = jogo.turno;
  const minhaVez = jogo.ativo && !jogo.encerrado && turno?.jogadorId === jogadorId &&
    (!turno.expiraEm || turno.expiraEm > agora);
  return { id: String(jogo.id), nome: jogo.nome, rodada: minhaVez ? turno.rodada : null,
    expiraEm: minhaVez ? turno.expiraEm : undefined };
}

export function avisosRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/avisos", (req, res) => {
    res.set("Cache-Control", "no-store");
    const sessao = autenticarConta(ctx.state, req.get("Authorization"));
    if (!sessao) return void res.sendStatus(401);
    const agora = Date.now();
    const partidas = [...ctx.state.jogos.values()].flatMap(jogo => {
      const jogador = jogo.jogadores.find(p => p.contaId === sessao.conta.id && !p.bot);
      return jogador && !jogo.encerrado ? [resumo(jogo, jogador.id, agora)] : [];
    });
    res.json({ agora, partidas });
  });

  router.post("/avisos", (req, res) => {
    const tokens: unknown[] = req.body?.tokens;
    if (!Array.isArray(tokens) || !tokens.length || tokens.length > 50) return void res.sendStatus(400);
    const agora = Date.now();
    const partidas = tokens.flatMap((token) => {
      const aviso = lerAviso(token);
      if (!aviso) return [];
      const jogo = ctx.state.jogos.get(aviso.jogoId);
      if (!jogo?.jogadores.some((p) => p.id === aviso.jogadorId && !p.bot)) return [];
      return [resumo(jogo, aviso.jogadorId, agora)];
    });
    res.set("Cache-Control", "no-store").json({ agora, partidas });
  });
  return router;
}
