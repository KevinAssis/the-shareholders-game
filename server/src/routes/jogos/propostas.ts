import { MAXIMO_TITULOS } from "../../lib/avancado/configuracao.ts";
import { renovarGrades, temBlocoInvalido } from "../../lib/avancado/grade.ts";
import { Router } from "express";
import type { OpcoesTabuleiro } from "@core";
import { basesUsadas, catalogo } from "../../lib/catalogo.ts";
import { gerarPropostas } from "../../lib/tabuleiro.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function propostasRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:id/propostas", (req, res) => {
    res.set("Cache-Control", "no-store");
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    if (jogo.ativo) {
      res.status(409).json({ erro: "o tabuleiro já foi aprovado" });
      return;
    }
    if (jogo.configuracao) {
      let grades = jogo.grades ?? [];
      if (!jogo.edicaoCoordenada && (!grades.length || grades.some((grade) => !grade.editadaManualmente && temBlocoInvalido(grade.celulas)))) {
        grades = renovarGrades(jogo.configuracao, grades);
        saveJogo(ctx.state, { ...jogo, grades });
      }
      return void res.json({ propostas: [], bases: [], grades,
        configuracao: jogo.configuracao, maximo: MAXIMO_TITULOS } satisfies OpcoesTabuleiro);
    }
    const precisaReposicao = !jogo.propostas.length || jogo.propostas.some((proposta) =>
      proposta.tabuleiro.some((linha) => linha.some((casa) => catalogo.get(casa.tituloBaseId)?.tipo === "PAIS")));
    const ultimoId = jogo.propostas.at(-1)?.id ?? 0;
    const propostas = precisaReposicao
      ? gerarPropostas().map((proposta) => ({ ...proposta, id: ultimoId + proposta.id }))
      : jogo.propostas;
    if (propostas !== jogo.propostas) saveJogo(ctx.state, { ...jogo, propostas });
    const bases = basesUsadas(propostas.flatMap((p) => p.tabuleiro.flat().map((casa) => casa.tituloBaseId)));
    const opcoes: OpcoesTabuleiro = { propostas, bases };
    res.json(opcoes);
  });
  return router;
}
