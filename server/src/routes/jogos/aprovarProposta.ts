import { configuracaoDaGrade } from "../../lib/avancado/configuracao.ts";
import { AcaoInvalida } from "../../lib/partida/estado.ts";
import { selecionarTitulos, temBlocoInvalido } from "../../lib/avancado/grade.ts";
import { Router } from "express";
import { toPublicJogo } from "../../lib/public.ts";
import { percurso } from "@core";
import { catalogo } from "../../lib/catalogo.ts";
import { montarGrade } from "../../lib/tabuleiro.ts";
import { guardarMontagem } from "../../lib/montagem.ts";
import { saveJogo } from "../../storage.ts";
import { exigirEdicao, protegerEdicoes } from "./edicao.ts";
import type { RouteContext } from "../context.ts";

export function aprovarPropostaRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:id/aprovar-proposta", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    if (!jogo) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    if (jogo.ativo) {
      res.status(409).json({ erro: "o tabuleiro já foi aprovado" });
      return;
    }
    if (!exigirEdicao(ctx, jogo, req, res, "propostas") || !protegerEdicoes(ctx, id, res, true)) return;
    const { propostaId, ordem } = req.body ?? {};
    if (jogo.configuracao) {
      const grade = jogo.grades?.find((item) => item.id === propostaId);
      if (!grade || (jogo.titulos.length && req.body.substituirTitulos !== true)) {
        return void res.status(grade ? 409 : 400).json({ erro: grade
          ? "confirme a substituição dos títulos cadastrados no rascunho" : "proposta inválida para este jogo" });
      }
      if (!grade.editadaManualmente && temBlocoInvalido(grade.celulas)) {
        return void res.status(409).json({ erro: "recarregue as propostas para obter uma grade com quarteirões e vizinhança pelos lados" });
      }
      if (jogo.edicaoCoordenada && jogo.propostaAprovadaId === grade.id) return void res.json(toPublicJogo(jogo, true));
      const recuperado = jogo.mapasPorProposta?.[grade.id];
      const totalHumanos = jogo.jogadores.filter(({ bot }) => !bot).length;
      let configuracao;
      try {
        const especiaisNosBecos = req.body.especiaisNosBecos ?? grade.configuracaoDaProposta?.especiaisNosBecos ?? jogo.configuracao.especiaisNosBecos ?? "livre";
        configuracao = recuperado?.configuracao ?? configuracaoDaGrade({ ...(grade.configuracaoDaProposta ?? jogo.configuracao), especiaisNosBecos }, grade.celulas.length, totalHumanos);
      } catch (error) {
        if (!(error instanceof AcaoInvalida)) throw error;
        return void res.status(400).json({ erro: error.message });
      }
      const titulos = recuperado?.titulos ?? selecionarTitulos(configuracao, grade, id, ctx.state.nextId, totalHumanos);
      const mapasPorProposta = { ...jogo.mapasPorProposta };
      if (jogo.propostaAprovadaId !== undefined && jogo.configuracaoDoMapa) {
        mapasPorProposta[jogo.propostaAprovadaId] = { titulos: jogo.titulos,
          revisaoMapa: jogo.revisaoMapa, configuracao: jogo.configuracaoDoMapa };
      }
      delete mapasPorProposta[grade.id];
      const preparado = { ...jogo, preparado: true, configuracao: jogo.edicaoCoordenada ? jogo.configuracao : configuracao,
        propostaAprovadaId: grade.id, configuracaoDoMapa: configuracao, mapasPorProposta,
        titulos, revisaoMapa: recuperado?.revisaoMapa, dimensoes: { largura: grade.largura, altura: grade.altura } };
      saveJogo(ctx.state, preparado, ctx.state.nextId + (recuperado ? 0 : titulos.length));
      ctx.broadcast({ tipo: "tabuleiro-aprovado", idJogo: id });
      return void res.json(toPublicJogo(preparado, true));
    }
    const proposta = jogo.propostas.find((p) => p.id === propostaId);
    if (!proposta) {
      res.status(400).json({ erro: "proposta inválida para este jogo" });
      return;
    }
    if (proposta.tabuleiro.some((linha) => linha.some((casa) => catalogo.get(casa.tituloBaseId)?.tipo === "PAIS"))) {
      return void res.status(409).json({ erro: "recarregue as propostas para gerar um tabuleiro com cidades" });
    }
    const casas = proposta.tabuleiro.flat().map((_, indice) => {
      const { posX, posY } = percurso[indice];
      return proposta.tabuleiro[posY][posX];
    });
    if (ordem !== undefined && (
      !Array.isArray(ordem) || ordem.length !== casas.length || ordem[0] !== 0 ||
      new Set(ordem).size !== casas.length ||
      ordem.some((indice) => !Number.isInteger(indice) || indice < 0 || indice >= casas.length)
    )) {
      res.status(400).json({ erro: "a ordem deve usar todas as casas uma vez e manter a casa Início" });
      return;
    }
    if (jogo.titulos.length && req.body.substituirTitulos !== true) {
      res.status(409).json({ erro: "confirme a substituição dos títulos cadastrados no rascunho" });
      return;
    }
    const grade = ordem ? montarGrade(ordem.map((indice: number) => casas[indice])) : proposta.tabuleiro;
    let nextId = ctx.state.nextId;
    const titulos = grade.flat().map((casa) => ({
      ...casa, id: nextId++, jogoId: id, jogadorId: null, casas: 0, defesas: 0,
    }));
    const ativo = { ...jogo, ativo: true, titulos, propostas: [],
      montagemInicial: guardarMontagem({ ...jogo, titulos, preparado: true }) };
    saveJogo(ctx.state, ativo, nextId);
    ctx.broadcast({ tipo: "tabuleiro-aprovado", idJogo: id });
    res.json(toPublicJogo(ativo, true));
  });
  return router;
}
