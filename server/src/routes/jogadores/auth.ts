import { Router } from "express";
import type { SessaoJogador } from "@core";
import { verifyPassword } from "../../passwords.ts";
import { criarAviso, criarSessao } from "../../lib/sessao.ts";
import type { RouteContext } from "../context.ts";

// POST /api/jogadores/:idJogo/auth — autentica; 401 se jogo/nome/senha inválidos.
// Não revela qual dado falhou — a resposta é sempre 401.
export function authJogadorRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:idJogo/auth", (req, res) => {
    const idJogo = Number(req.params.idJogo);
    const body = (req.body ?? {}) as { nome?: string; senha?: string };
    const nome = typeof body.nome === "string" ? body.nome : "";
    const senha = typeof body.senha === "string" ? body.senha : "";

    const jogador = ctx.state.jogos.get(idJogo)?.jogadores.find((j) => j.nome === nome);
    if (!jogador || jogador.bot || !verifyPassword(senha, jogador)) {
      res.status(401).json({ erro: "não autorizado" });
      return;
    }
    if (req.body?.avisos === true) {
      return void res.set("Cache-Control", "no-store").json({
        id: String(idJogo), name: jogador.nome, token: criarAviso(idJogo, jogador.id),
      });
    }
    const dto: SessaoJogador = { id: jogador.id, nome: jogador.nome, token: criarSessao(idJogo, jogador.id) };
    if (req.body?.incluirAvisos === true) {
      return void res.set("Cache-Control", "no-store").json({ ...dto, aviso: criarAviso(idJogo, jogador.id) });
    }
    res.json(dto);
  });
  return router;
}
