import { Router, type Request, type Response } from "express";
import type { GrupoEdicao } from "@core";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo, type DataState } from "../../storage.ts";
import type { JogoRecord } from "../../types.ts";
import type { RouteContext } from "../context.ts";

const grupos: GrupoEdicao[] = ["configuracao", "propostas", "titulos"];
const duracao = 35_000;
type Reserva = { sessao: string; nome: string; expira: number; sujo: boolean; propostaId?: number; versao: number };
const servidores = new WeakMap<DataState, Map<number, Partial<Record<GrupoEdicao, Reserva>>>>();

function reservas(ctx: RouteContext, id: number) {
  let jogos = servidores.get(ctx.state);
  if (!jogos) servidores.set(ctx.state, jogos = new Map());
  let jogo = jogos.get(id);
  if (!jogo) jogos.set(id, jogo = {});
  for (const grupo of grupos) {
    if (jogo[grupo] && jogo[grupo].expira <= Date.now()) delete jogo[grupo];
  }
  return jogo;
}

function sessao(req: Request) {
  const valor = req.get("x-sessao-edicao");
  return valor && /^[a-f0-9-]{36}$/i.test(valor) ? valor : undefined;
}

export function exigirEdicao(ctx: RouteContext, jogo: JogoRecord, req: Request, res: Response, grupo: GrupoEdicao): boolean {
  if (!jogo.edicaoCoordenada) return true;
  const reserva = reservas(ctx, jogo.id)[grupo];
  if (reserva && reserva.sessao === sessao(req)) return true;
  res.status(409).json({ erro: reserva ? `${reserva.nome} está editando esta área` : "assuma a edição desta área primeiro" });
  return false;
}

export function propostaEmEdicao(ctx: RouteContext, id: number) {
  return reservas(ctx, id).propostas?.propostaId;
}

export function protegerEdicoes(ctx: RouteContext, id: number, res: Response, substituir = false) {
  const abertas = reservas(ctx, id);
  const pendencias = ctx.state.jogos.get(id)?.pendenciasEdicao;
  const pendente = substituir ? abertas.titulos?.nome ?? pendencias?.titulos :
    grupos.map((grupo) => pendencias?.[grupo]).find((nome) => nome !== undefined);
  if (!pendente) return true;
  res.status(409).json({ erro: substituir ? `${pendente} precisa liberar a edição dos títulos` :
    `${pendente} precisa salvar ou descartar sua edição antes de iniciar` });
  return false;
}

export function edicaoRouter(ctx: RouteContext) {
  const router = Router();

  router.get("/:id/edicao", (req, res) => {
    const id = Number(req.params.id);
    const jogo = ctx.state.jogos.get(id);
    if (!jogo) return void res.sendStatus(404);
    res.set("Cache-Control", "no-store");
    const abertas = reservas(ctx, id);
    res.json(Object.fromEntries(grupos.flatMap((grupo) => {
      const reserva = abertas[grupo];
      const pendencia = jogo.pendenciasEdicao?.[grupo];
      if (reserva) return [[grupo, { nome: reserva.nome, minha: reserva.sessao === sessao(req), sujo: reserva.sujo }]];
      if (pendencia) return [[grupo, { nome: pendencia, minha: false, sujo: true, livre: true }]];
      return [];
    })));
  });

  router.put("/:id/edicao/:grupo", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.sendStatus(404);
    if (jogo.ativo || jogo.encerrado) return void res.status(409).json({ erro: "a partida já começou" });
    const grupo = req.params.grupo as GrupoEdicao;
    const chave = sessao(req);
    const { operacao, sujo, propostaId, versao } = req.body ?? {};
    if (!chave || !grupos.includes(grupo) || !["assumir", "renovar", "liberar"].includes(operacao)) {
      return void res.status(400).json({ erro: "sessão ou área inválida" });
    }
    const abertas = reservas(ctx, jogo.id);
    const anterior = abertas[grupo];
    if ((anterior && anterior.sessao !== chave) || (!anterior && operacao !== "assumir")) {
      return void res.status(409).json({ erro: anterior ? `${anterior.nome} está editando esta área` : "a reserva de edição expirou" });
    }

    if (grupo === "propostas" && sujo === true && !jogo.grades?.some(({ id }) => id === propostaId)) {
      return void res.status(409).json({ erro: "a proposta foi substituída; escolha uma proposta disponível" });
    }
    const sujoAnterior = anterior?.sujo;
    if (operacao === "liberar") delete abertas[grupo];
    else {
      if (!jogo.edicaoCoordenada) {
        const grades = (jogo.grades ?? []).map((grade) =>
          ({ ...grade, configuracaoDaProposta: grade.configuracaoDaProposta ?? jogo.configuracao }));
        let propostaAprovadaId = jogo.propostaAprovadaId;
        if (propostaAprovadaId === undefined && jogo.preparado && jogo.dimensoes && jogo.configuracao) {
          const ocupadas = new Set(jogo.titulos.map(({ posX, posY }) => `${posX},${posY}`));
          const correspondentes = grades.filter((grade) => grade.largura === jogo.dimensoes!.largura &&
            grade.altura === jogo.dimensoes!.altura && grade.celulas.length === ocupadas.size &&
            grade.celulas.every(({ posX, posY }) => ocupadas.has(`${posX},${posY}`)));
          if (correspondentes.length === 1) propostaAprovadaId = correspondentes[0].id;
          else {
            propostaAprovadaId = 1 + grades.reduce((maior, grade) => Math.max(maior, grade.id), 0);
            grades.push({ ...jogo.dimensoes, id: propostaAprovadaId, editadaManualmente: true,
              celulas: jogo.titulos.map(({ posX, posY }) => ({ posX, posY })), configuracaoDaProposta: jogo.configuracao });
          }
        }
        saveJogo(ctx.state, { ...jogo, edicaoCoordenada: true, grades, propostaAprovadaId,
          configuracaoDoMapa: jogo.configuracaoDoMapa ?? (jogo.preparado ? jogo.configuracao : undefined) });
      }
      const jogadorId = lerSessao(req.get("authorization"), jogo.id);
      const nome = jogo.jogadores.find(({ id }) => id === jogadorId)?.nome ?? "Outra sessão";
      const nova = anterior ?? { sessao: chave, nome, expira: 0, sujo: !!jogo.pendenciasEdicao?.[grupo], versao: -1 };
      nova.expira = Date.now() + duracao;
      if (Number.isSafeInteger(versao) && versao >= nova.versao) {
        nova.versao = versao;
        if (typeof sujo === "boolean") nova.sujo = sujo;
        nova.propostaId = grupo === "propostas" && jogo.grades?.some(({ id }) => id === propostaId) ? propostaId : undefined;
      }
      abertas[grupo] = nova;
    }
    const pendencia = abertas[grupo]?.sujo ? abertas[grupo]?.nome : undefined;
    if (jogo.pendenciasEdicao?.[grupo] !== pendencia) {
      const atual = ctx.state.jogos.get(jogo.id)!;
      saveJogo(ctx.state, { ...atual, pendenciasEdicao: { ...atual.pendenciasEdicao, [grupo]: pendencia } });
    }
    if (operacao !== "renovar" || sujoAnterior !== abertas[grupo]?.sujo) {
      ctx.broadcast({ tipo: "edicao-alterada", idJogo: jogo.id });
    }
    res.sendStatus(204);
  });
  return router;
}
