import { desempacotarCelulas } from "@core";
import { Router } from "express";
import { configuracaoDaGrade } from "../../lib/avancado/configuracao.ts";
import { adjacencias } from "../../lib/avancado/grade.ts";
import { validarRegra } from "../../lib/avancado/regras.ts";
import { AcaoInvalida, subtipo } from "../../lib/partida/estado.ts";
import { toPublicJogo } from "../../lib/public.ts";
import { saveJogo } from "../../storage.ts";
import { exigirEdicao } from "./edicao.ts";
import type { RouteContext } from "../context.ts";

export function editarTabuleiroRouter(ctx: RouteContext): Router {
  const router = Router();
  router.put("/:id/propostas/:propostaId", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (jogo.ativo || jogo.encerrado) return void res.status(409).json({ erro: "a partida já começou" });
    if (!exigirEdicao(ctx, jogo, req, res, "propostas")) return;
    const grades = jogo.grades ?? [];
    const origemId = Number(req.params.propostaId);
    const origem = grades.find(({ id }) => id === origemId);
    const versoes = grades.filter((grade) => grade.propostaOrigemId === origemId);
    const grade = origem ?? versoes[0];
    if (!grade || !jogo.configuracao) return void res.status(409).json({ erro: "a proposta de origem foi substituída" });

    const tamanho = Math.ceil(grade.largura * grade.altura / 8);
    const ocupacao: unknown = req.body?.ocupacao;
    if (typeof ocupacao !== "string" || ocupacao.length !== Math.ceil(tamanho / 3) * 4 || !/^[\w+/]+={0,2}$/.test(ocupacao)) {
      return void res.status(400).json({ erro: "grade editada inválida" });
    }
    const bits = Buffer.from(ocupacao, "base64");
    if (bits.length !== tamanho) return void res.status(400).json({ erro: "grade editada inválida" });
    const celulas = desempacotarCelulas(grade.largura, grade.altura, bits);
    const existente = versoes.find((versao) => versao.celulas.length === celulas.length &&
      versao.celulas.every(({ posX, posY }, i) => posX === celulas[i].posX && posY === celulas[i].posY));
    if (existente) return void res.json(existente);
    if (!origem) return void res.status(409).json({ erro: "a proposta de origem foi substituída" });
    try {
      configuracaoDaGrade(grade.configuracaoDaProposta ?? jogo.configuracao, celulas.length, jogo.jogadores.filter(({ bot }) => !bot).length);
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      return void res.status(400).json({ erro: error.message });
    }
    const vizinhas = adjacencias(celulas);
    const visitadas = new Set([0]);
    for (const i of visitadas) for (const j of vizinhas[i]) visitadas.add(j);
    if (visitadas.size !== celulas.length) {
      return void res.status(400).json({ erro: "todas as casas precisam estar conectadas pelos lados" });
    }
    const id = 1 + grades.reduce((maior, item) => Math.max(maior, item.id), 0);
    const editada = { ...origem, configuracaoDaProposta: origem.configuracaoDaProposta ?? jogo.configuracao, id, celulas, editadaManualmente: true, propostaOrigemId: origemId };
    saveJogo(ctx.state, { ...jogo, grades: [...grades, editada] });
    ctx.broadcast({ tipo: "proposta-editada", idJogo: jogo.id });
    res.json(editada);
  });

  router.put("/:id/tabuleiro/trocar", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (!jogo.preparado || jogo.ativo || jogo.encerrado || !jogo.dimensoes) {
      return void res.status(409).json({ erro: "a troca vale para tabuleiros aprovados antes do início da partida" });
    }
    if (!exigirEdicao(ctx, jogo, req, res, "titulos")) return;
    const { primeiroId, segundoId, revisao } = req.body ?? {};
    if (revisao !== (jogo.revisaoMapa ?? jogo.titulos[0]?.id)) {
      return void res.status(409).json({ erro: "o tabuleiro mudou. Recarregue e selecione os títulos novamente" });
    }
    const primeiro = jogo.titulos.find(({ id }) => id === primeiroId);
    const segundo = jogo.titulos.find(({ id }) => id === segundoId);
    if (!primeiro || !segundo || primeiro === segundo) return void res.status(400).json({ erro: "escolha dois títulos distintos" });

    const titulos = jogo.titulos.map((titulo) => {
      const destino = titulo === primeiro ? segundo : titulo === segundo ? primeiro : null;
      return destino ? { ...titulo, posX: destino.posX, posY: destino.posY } : titulo;
    });
    const atualizado = { ...jogo, titulos, revisaoMapa: ctx.state.nextId };
    saveJogo(ctx.state, atualizado, ctx.state.nextId + 1);
    ctx.broadcast({ tipo: "tabuleiro-editado", idJogo: jogo.id });
    res.json(toPublicJogo(atualizado, true));
  });
  router.put("/:id/tabuleiro/beneficio-social/:tituloId", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (!jogo.preparado || jogo.ativo || jogo.encerrado) {
      return void res.status(409).json({ erro: "edite o benefício no tabuleiro aprovado antes de iniciar a partida" });
    }
    if (!exigirEdicao(ctx, jogo, req, res, "titulos")) return;
    const { revisao, valorCentavos, repasse } = req.body ?? {};
    if (revisao !== (jogo.revisaoMapa ?? jogo.titulos[0]?.id)) {
      return void res.status(409).json({ erro: "o tabuleiro mudou. Recarregue antes de editar o benefício" });
    }
    const tituloId = Number(req.params.tituloId);
    const companhia = jogo.titulos.find(({ id }) => id === tituloId);
    if (!companhia || subtipo(companhia) !== "BENEFICIO_SOCIAL") {
      return void res.status(400).json({ erro: "selecione um título de benefício social" });
    }
    try {
      validarRegra(jogo, { tipo: "TITULO", tituloId, campo: "taxaCentavos", valor: valorCentavos });
      validarRegra(jogo, { tipo: "TITULO", tituloId, campo: "repasse", valor: repasse });
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      return void res.status(400).json({ erro: error.message });
    }
    const titulos = jogo.titulos.map((titulo) =>
      titulo === companhia ? { ...titulo, taxaCentavos: valorCentavos, repasse: repasse / 100 } : titulo);
    const atualizado = { ...jogo, titulos, revisaoMapa: ctx.state.nextId };
    saveJogo(ctx.state, atualizado, ctx.state.nextId + 1);
    ctx.broadcast({ tipo: "tabuleiro-editado", idJogo: jogo.id });
    res.json(toPublicJogo(atualizado, true));
  });
  return router;
}
