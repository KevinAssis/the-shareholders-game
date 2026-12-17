import { randomInt } from "node:crypto";
import { Router } from "express";
import { configuracaoPadrao, saldoInicialDaPartida } from "@core";
import { novoTurno } from "../../lib/avancado/prazo.ts";
import { abrirLeilao } from "../../lib/avancado/leiloes.ts";
import { abrirOlimpiadas } from "../../lib/avancado/olimpiadas.ts";
import { catalogo } from "../../lib/catalogo.ts";
import { jogoDoJogador } from "../../lib/partida/estado.ts";
import { toPublicJogo } from "../../lib/public.ts";
import { salvarPadraoDoServidor, saveJogo } from "../../storage.ts";
import { protegerEdicoes } from "./edicao.ts";
import { guardarMontagem } from "../../lib/montagem.ts";
import type { RouteContext } from "../context.ts";

export function iniciarRouter(ctx: RouteContext): Router {
  const router = Router();
  router.post("/:id/iniciar", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.id));
    if (!jogo) return void res.status(404).json({ erro: "jogo não encontrado" });
    if (!jogo.preparado || jogo.ativo || jogo.encerrado) {
      return void res.status(409).json({ erro: "aprove um tabuleiro em uma partida ainda não iniciada" });
    }
    if (!jogo.jogadores.length || jogo.jogadores.filter(({ bot }) => !bot).length > jogo.titulos.filter((titulo) => catalogo.get(titulo.tituloBaseId)?.tipo === "CIDADE").length) {
      return void res.status(400).json({ erro: "cadastre ao menos um jogador e reserve uma cidade por jogador humano" });
    }
    if (!protegerEdicoes(ctx, jogo.id, res)) return;
    const preferencias = jogo.configuracao ?? configuracaoPadrao;
    const mapa = jogo.configuracaoDoMapa;
    const configuracao = mapa ? { ...preferencias, quantidade: mapa.quantidade, gruposCidades: mapa.gruposCidades,
      malha: mapa.malha, proporcao: mapa.proporcao, espacoExtra: mapa.espacoExtra, especiaisNosBecos: mapa.especiaisNosBecos,
      especiaisNosCruzamentos: mapa.especiaisNosCruzamentos, priorizarPassagemInicio: mapa.priorizarPassagemInicio,
      distribuicaoTitulos: mapa.distribuicaoTitulos, valor: mapa.valor, taxa: mapa.taxa, repasse: mapa.repasse, participacaoSocial: mapa.participacaoSocial,
      reservasCompanhias: mapa.reservasCompanhias, quantidadesCompanhias: mapa.quantidadesCompanhias,
      proibicoesCompanhias: mapa.proibicoesCompanhias, minimoPorCompanhia: mapa.minimoPorCompanhia } : preferencias;
    const saldoInicial = saldoInicialDaPartida(configuracao);
    const jogadores = jogo.jogadores.map((jogador) => {
      const participante = { ...jogador };
      jogoDoJogador(participante, saldoInicial);
      return participante;
    });
    if (configuracao.sortearTurnos !== false) {
      for (let i = jogadores.length - 1; i > 0; i--) {
        const sorteado = randomInt(i + 1);
        [jogadores[i], jogadores[sorteado]] = [jogadores[sorteado], jogadores[i]];
      }
    }
    const ativo = { ...jogo, montagemInicial: guardarMontagem(jogo), ativo: true, configuracao, jogadores,
      turno: novoTurno(configuracao, jogadores[0].id, 1, Date.now()),
      mediaAnterior: saldoInicial, inflacao: 0, versao: 1,
      tesouroSocial: configuracao.beneficioComArrecadacao ? configuracao.saldoInicialTesouroSocialCentavos ?? 0 : undefined,
      alteracoes: [{ versao: 1, tipo: "INICIO", data: Date.now() }] };
    abrirOlimpiadas(ativo, 1);
    abrirLeilao(ativo, 1);
    saveJogo(ctx.state, ativo);
    salvarPadraoDoServidor(ctx.state, preferencias);
    ctx.broadcast({ tipo: "partida-iniciada", idJogo: jogo.id, versao: 1 });
    res.json(toPublicJogo(ativo, true));
  });
  return router;
}
