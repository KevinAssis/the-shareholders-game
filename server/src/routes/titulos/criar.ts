import { Router } from "express";
import { catalogo } from "../../lib/catalogo.ts";
import { COLUNAS, LINHAS, niveisCasas, type CasasPorNivel } from "@core";
import { saveJogo } from "../../storage.ts";
import type { TituloRecord } from "../../types.ts";
import type { RouteContext } from "../context.ts";

function inteiro(valor: unknown, minimo: number, maximo = Number.MAX_SAFE_INTEGER): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor >= minimo && valor <= maximo;
}

export function criarTituloRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/", (req, res) => {
    const { jogoId, tituloBaseId, jogadorId = null, valorCentavos, cor = null,
      casas, casasPorNivel, defesas = 0, posX, posY, nivel } = req.body ?? {};
    const jogo = ctx.state.jogos.get(jogoId);
    const base = catalogo.get(tituloBaseId);
    if (!jogo || !base || (jogadorId !== null && !jogo.jogadores.some((j) => j.id === jogadorId))) {
      res.status(400).json({ erro: "jogo, título base ou jogador inválido" });
      return;
    }
    if (jogo.ativo) {
      res.status(409).json({ erro: "o tabuleiro já foi aprovado" });
      return;
    }
    const geografico = base.tipo === "CIDADE" || base.tipo === "PAIS";
    if (casasPorNivel !== undefined && (!Array.isArray(casasPorNivel) || casasPorNivel.length !== niveisCasas.length ||
      !casasPorNivel.every((quantidade) => inteiro(quantidade, 0)))) {
      return void res.status(400).json({ erro: "quantidades por nível inválidas" });
    }
    const niveis = casasPorNivel as CasasPorNivel | undefined;
    const total = niveis?.reduce((soma, quantidade) => soma + quantidade, 0) ?? casas ?? 0;
    if (!inteiro(valorCentavos, 0) || !inteiro(total, 0) || (casas !== undefined && casas !== total) || !inteiro(defesas, 0) ||
        !inteiro(posX, 0, COLUNAS - 1) || !inteiro(posY, 0, LINHAS - 1) ||
        (cor !== null && (!geografico || typeof cor !== "string" || !/^[\da-f]{6}$/i.test(cor))) ||
        (nivel !== undefined && !inteiro(nivel, 1, 5))) {
      res.status(400).json({ erro: "campos do título inválidos" });
      return;
    }
    if (jogo.titulos.some((t) => (t.posX === posX && t.posY === posY) || t.tituloBaseId === tituloBaseId)) {
      res.status(409).json({ erro: "posição ou título base já usado neste rascunho" });
      return;
    }
    const titulo: TituloRecord = {
      id: ctx.state.nextId, jogoId, tituloBaseId, jogadorId, valorCentavos,
      cor, casas: total, casasPorNivel: niveis, defesas, posX, posY, nivel,
    };
    saveJogo(ctx.state, { ...jogo, titulos: [...jogo.titulos, titulo] }, titulo.id + 1);
    ctx.broadcast({ tipo: "titulos-atualizados", idJogo: jogoId });
    res.status(201).json(titulo);
  });
  return router;
}
