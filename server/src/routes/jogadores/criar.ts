import { Router } from "express";
import { admitir } from "../../lib/avancado/admissoes.ts";
import { notificacao, registrar } from "../../lib/avancado/sincronizacao.ts";
import { hashPassword } from "../../passwords.ts";
import { saveJogo } from "../../storage.ts";
import type { JogadorRecord, JogoRecord } from "../../types.ts";
import type { RouteContext } from "../context.ts";

export function adicionarJogador(ctx: RouteContext, jogo: JogoRecord, dados: Omit<JogadorRecord, "id" | "jogoId">) {
  const id = ctx.state.nextId;
  const jogador = { ...dados, id, jogoId: jogo.id };
  if (jogo.ativo) {
    const atualizado = structuredClone(jogo);
    admitir(atualizado, jogador, Date.now());
    if (atualizado.turno) registrar(atualizado, "ENTRADA");
    saveJogo(ctx.state, atualizado, id + 1);
    ctx.broadcast(notificacao(atualizado));
  } else {
    saveJogo(ctx.state, { ...jogo, jogadores: [...jogo.jogadores, jogador] }, id + 1);
    ctx.broadcast({ tipo: "jogador-criado", id, idJogo: jogo.id, nome: jogador.nome });
  }
  return jogador;
}

// POST /api/jogadores — cria jogador; 400 se nome/senha ausentes, jogo inexistente
// ou nome duplicado no jogo. Retorna 201 + id criado.
export function criarJogadorRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/", (req, res) => {
    const body = (req.body ?? {}) as { nome?: string; senha?: string; idJogo?: number };
    const nome = typeof body.nome === "string" ? body.nome.trim() : "";
    const senha = typeof body.senha === "string" ? body.senha : "";
    const idJogo = typeof body.idJogo === "number" ? body.idJogo : NaN;

    if (!nome || !senha) {
      res.status(400).json({ erro: "nome e senha são obrigatórios" });
      return;
    }
    const jogo = ctx.state.jogos.get(idJogo);
    if (!jogo) {
      res.status(400).json({ erro: "idJogo inexistente" });
      return;
    }
    if (jogo.encerrado) {
      return void res.status(409).json({ erro: "cadastro encerrado para esta partida" });
    }
    // Nome é único por jogo (o login é o nome do jogador).
    const nomeDuplicado = jogo.jogadores.some((j) => j.nome === nome);
    if (nomeDuplicado) {
      res.status(400).json({ erro: "nome já existe neste jogo" });
      return;
    }

    const jogador = adicionarJogador(ctx, jogo, { nome, ...hashPassword(senha) });
    res.status(201).json(jogador.id);
  });
  return router;
}
