import { Router } from "express";
import { copiarMontagem } from "../../lib/montagem.ts";
import { toPublicJogo } from "../../lib/public.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";
import { configuracaoNova } from "./criar.ts";

export function copiarJogoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:id/copiar", (req, res) => {
    const origem = ctx.state.jogos.get(Number(req.params.id));
    if (!origem) return void res.status(404).json({ erro: "jogo não encontrado" });
    const nome = typeof req.body?.nome === "string" ? req.body.nome.trim() : "";
    if (!nome) return void res.status(400).json({ erro: "nome ausente ou vazio" });

    const { jogo, nextId } = copiarMontagem(origem, ctx.state.nextId, nome, {
      configuracao: req.body.configuracao === true,
      tabuleiro: req.body.tabuleiro === true,
      bots: req.body.bots === true,
      jogadores: req.body.jogadores === true,
    }, () => configuracaoNova(ctx));
    saveJogo(ctx.state, jogo, nextId);
    ctx.broadcast({ tipo: "jogo-criado", id: jogo.id, idJogo: jogo.id, nome });
    res.status(201).json(toPublicJogo(jogo, true));
  });
  return router;
}
