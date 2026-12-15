import { Router, type Request, type Response } from "express";
import { configuracaoPadrao } from "@core";
import { MAXIMO_TITULOS, validarConfiguracao } from "../../lib/avancado/configuracao.ts";
import { renovarGrades } from "../../lib/avancado/grade.ts";
import { AcaoInvalida } from "../../lib/partida/estado.ts";
import { configuracaoPadraoDoServidor, salvarPadraoDoServidor, saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";
import { exigirEdicao, propostaEmEdicao } from "./edicao.ts";

export function configuracaoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/configuracao-padrao", (_req, res) => {
    res.set("Cache-Control", "no-store").json(configuracaoPadraoDoServidor(ctx.state) ?? configuracaoPadrao);
  });

  function salvar(req: Request, res: Response, gerar: boolean) {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (jogo.ativo || jogo.encerrado) return void res.status(409).json({ erro: "a partida já começou" });
    if (!exigirEdicao(ctx, jogo, req, res, "configuracao")) return;
    try {
      const configuracao = validarConfiguracao(gerar ? req.body : req.body?.configuracao,
        jogo.jogadores.filter(({ bot }) => !bot).length);
      const grades = gerar ? renovarGrades(configuracao, jogo.grades ?? [], [
        propostaEmEdicao(ctx, jogo.id), jogo.propostaAprovadaId,
        ...Object.keys(jogo.mapasPorProposta ?? {}).map(Number),
      ], jogo.edicaoCoordenada) : jogo.grades;
      const atualizado = { ...jogo, configuracao, grades };
      if (gerar && !jogo.edicaoCoordenada) {
        atualizado.propostas = [];
        atualizado.preparado = false;
      }
      saveJogo(ctx.state, atualizado);
      if (gerar || req.body?.salvarPadrao === true) salvarPadraoDoServidor(ctx.state, configuracao);
      ctx.broadcast({ tipo: "configuracao-alterada", idJogo: jogo.id });
      res.json({ configuracao, grades, propostas: [], bases: [], maximo: MAXIMO_TITULOS });
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      res.status(400).json({ erro: error.message });
    }
  }
  router.put("/:id/configuracao", (req, res) => salvar(req, res, false));
  router.post("/:id/configuracao", (req, res) => salvar(req, res, true));
  return router;
}
