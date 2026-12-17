import { validarConfiguracao } from "../../lib/avancado/configuracao.ts";
import { gerarGrades } from "../../lib/avancado/grade.ts";
import { AcaoInvalida } from "../../lib/partida/estado.ts";
import { Router } from "express";
import { precosNovos } from "@core";
import type { JogoRecord } from "../../types.ts";
import { gerarPropostas } from "../../lib/tabuleiro.ts";
import { configuracaoPadraoDoServidor, saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function configuracaoNova(ctx: RouteContext, entrada?: object) {
  const definidos = (dados: object | undefined) =>
    Object.fromEntries(Object.entries(dados ?? {}).filter(([, valor]) => valor !== undefined));
  return validarConfiguracao({
    ...precosNovos, ...definidos(configuracaoPadraoDoServidor(ctx.state)), ...definidos(entrada),
  }, 0);
}

// POST /api/jogos?nome=... — cria um jogo e responde com o id gerado.
export function criarJogoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/", (req, res) => {
    const nome = typeof req.query.nome === "string" ? req.query.nome.trim() : "";
    if (!nome) {
      res.status(400).json({ erro: "nome ausente ou vazio" });
      return;
    }

    let configuracao;
    try {
      if (req.body?.usarPadrao === true) {
        configuracao = configuracaoNova(ctx, req.body.configuracao);
      } else if (req.body?.configuracao !== undefined) {
        configuracao = validarConfiguracao({ ...precosNovos, ...req.body.configuracao }, 0);
      }
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      return void res.status(400).json({ erro: error.message });
    }
    const id = ctx.state.nextId;
    const jogo: JogoRecord = {
      id, nome, dataCriacao: new Date().toISOString(), ativo: false,
      edicaoCoordenada: req.body?.usarPadrao === true || undefined, jogadores: [], titulos: [], propostas: configuracao ? [] : gerarPropostas(), configuracao,
      grades: configuracao ? gerarGrades(configuracao).map((grade) => ({ ...grade,
        configuracaoDaProposta: req.body?.usarPadrao === true ? configuracao : undefined })) : undefined,
    };
    saveJogo(ctx.state, jogo, id + 1);
    ctx.broadcast({ tipo: "jogo-criado", id, idJogo: id, nome: jogo.nome });
    res.json(id);
  });
  return router;
}
