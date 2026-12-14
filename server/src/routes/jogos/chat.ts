import { limiteTextoChat } from "@core";
import { Router } from "express";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function chatRouter(ctx: RouteContext): Router {
  const router = Router();
  router.all("/:id/chat", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    const jogadorId = lerSessao(req.get("authorization"), id);
    const jogador = jogo?.jogadores.find((p) => p.id === jogadorId && !p.bot);
    res.set("Cache-Control", "no-store");
    if (!jogo || !jogador) return void res.status(401).json({ erro: "entre no jogo novamente" });
    const mensagens = jogo.chat ?? [];
    if (req.method === "GET") return void res.json(mensagens);
    if (req.method !== "POST") return void res.sendStatus(405);
    const texto = typeof req.body?.texto === "string" ? req.body.texto.trim() : "";
    if (!texto || texto.length > limiteTextoChat) {
      return void res.status(400).json({ erro: `escreva de 1 a ${limiteTextoChat} caracteres` });
    }
    const mensagem = { id: (mensagens.at(-1)?.id ?? 0) + 1, jogadorId: jogador.id, nome: jogador.nome, texto, data: Date.now() };
    const chat = [...mensagens.slice(-199), mensagem];
    saveJogo(ctx.state, { ...jogo, chat });
    // O socket é público. Apenas o endpoint autenticado entrega o conteúdo.
    ctx.broadcast({ tipo: "chat", idJogo: id });
    res.status(201).json(chat);
  });
  return router;
}
