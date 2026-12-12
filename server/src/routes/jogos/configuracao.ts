import { Router } from "express";
import { MAXIMO_TITULOS, validarConfiguracao } from "../../lib/avancado/configuracao.ts";
import { renovarGrades } from "../../lib/avancado/grade.ts";
import { AcaoInvalida } from "../../lib/partida/estado.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function configuracaoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:id/configuracao", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (jogo.ativo || jogo.encerrado) return void res.status(409).json({ erro: "a partida já começou" });
    try {
      const configuracao = validarConfiguracao(req.body, jogo.jogadores.filter(({ bot }) => !bot).length);
      const grades = renovarGrades(configuracao, jogo.grades ?? []);
      saveJogo(ctx.state, { ...jogo, configuracao, grades, propostas: [], preparado: false });
      ctx.broadcast({ tipo: "configuracao-alterada", idJogo: jogo.id });
      res.json({ configuracao, grades, propostas: [], bases: [], maximo: MAXIMO_TITULOS });
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      res.status(400).json({ erro: error.message });
    }
  });
  return router;
}
