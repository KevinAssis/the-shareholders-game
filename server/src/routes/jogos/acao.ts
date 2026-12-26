import { expirarTurno } from "../../lib/avancado/tempo.ts";
import { notificacao, registrar } from "../../lib/avancado/sincronizacao.ts";
import { Router } from "express";
import { executarAcao } from "../../lib/partida/acoes.ts";
import { AcaoInvalida, consultarPartida } from "../../lib/partida/estado.ts";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function acaoRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:id/acoes", (req, res) => {
    const id = Number(req.params.id);
    let atual = ctx.state.jogos.get(id);
    if (!atual) {
      res.status(404).json({ erro: "jogo não encontrado" });
      return;
    }
    const jogadorId = lerSessao(req.get("authorization"), id);
    if (!atual.jogadores.some((j) => j.id === jogadorId)) {
      res.status(401).json({ erro: "entre no jogo novamente" });
      return;
    }
    if (!atual.ativo) {
      res.status(409).json({ erro: "aprove um tabuleiro primeiro" });
      return;
    }
    const tipoAcao = req.body?.tipo;
    const independenteDoTurno = ["ORDEM", "CANCELAR_ORDEM", "ACOMPANHAR_REFERENCIA", "ACEITAR_TROCA", "NEGOCIAR", "COMPRAR_DO_BANCO"].includes(tipoAcao);
    if (expirarTurno(ctx, atual)) {
      if (!independenteDoTurno) {
        return void res.status(409).json({ erro: "tempo esgotado. A vez passou para o próximo jogador" });
      }
      atual = ctx.state.jogos.get(id)!;
    }
    const jogo = structuredClone(atual);
    const jogador = jogo.jogadores.find((j) => j.id === jogadorId)!;
    if (req.body?.versao !== undefined && req.body.versao !== jogo.versao && !independenteDoTurno) {
      return void res.status(409).json({ erro: "a partida mudou. Confira o estado atualizado e tente novamente" });
    }
    if (tipoAcao === "NEGOCIAR" && (!Number.isFinite(req.body.precoUnitarioConfirmado) || req.body.precoUnitarioConfirmado < 0)) {
      return void res.status(400).json({ erro: "atualize o jogo e confira a cotação antes de negociar" });
    }
    try {
      executarAcao(jogo, jogador, req.body);
    } catch (error) {
      if (!(error instanceof AcaoInvalida)) throw error;
      res.status(400).json({ erro: error.message });
      return;
    }
    if (jogo.turno) {
      const tipo = ["ORDEM", "ACEITAR_TROCA", "NEGOCIAR", "CANCELAR_ORDEM", "ACOMPANHAR_REFERENCIA", "COMPRAR_DO_BANCO", "PAGAR",
        "ACEITAR_SEGURO", "RECUSAR_SEGURO"].includes(req.body.tipo) ? "TRANSACAO" : req.body.tipo;
      registrar(jogo, tipo);
    }
    saveJogo(ctx.state, jogo);
    ctx.broadcast(jogo.turno ? notificacao(jogo, atual) : { tipo: "partida-atualizada", idJogo: id });
    res.set("Cache-Control", "no-store").json(consultarPartida(jogo, jogador));
  });
  return router;
}
