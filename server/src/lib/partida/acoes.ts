import { registrarMovimento } from "./trilha.ts";
import { desistir } from "../avancado/desistencia.ts";
import { proporDoacao, votarDoacao } from "../avancado/admissoes.ts";
import { economia } from "../avancado/economia.ts";
import { executarAvancado } from "../avancado/acoes.ts";
import { cruzarOrdensPendentes } from "../avancado/mercado.ts";
import { saldoInicialDaPartida, type AcaoPartida } from "@core";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { aplicarJurosDaPartida, jurosPorMinuto, pagar } from "./carteira.ts";
import { alugarDado, atacar, comprarAtaque, comprarTitulo, construir, defender } from "./companhias.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "./estado.ts";
import { girarRoleta, lancarDado, voar } from "./movimento.ts";
import { responderSeguro } from "./seguro.ts";

export function executarAcao(jogo: JogoRecord, jogador: JogadorRecord, acao: AcaoPartida, agora = Date.now(), auditarPartida = true): void {
  const carteira = jogoDoJogador(jogador, saldoInicialDaPartida(jogo.configuracao));
  const ctx = { jogo, jogador, carteira, agora, auditarPartida };
  const origem = carteira.posicao;
  const anterior = carteira.jogada;
  exigir(!jogo.encerrado, "partida encerrada");
  jurosPorMinuto(jogo, carteira, agora);
  if (acao?.tipo === "DESISTIR") desistir(ctx, acao.confirmado);
  else if (acao?.tipo === "PROPOR_DOACAO") proporDoacao(ctx, acao.jogadorId, acao.percentual);
  else if (acao?.tipo === "VOTAR_DOACAO") votarDoacao(ctx, acao.votoId, acao.aFavor);
  else if (jogo.turno) executarAvancado(ctx, acao);
  else executarClassico(ctx, acao);
  const jogada = carteira.jogada;
  if (jogada && jogada !== anterior) registrarMovimento(ctx, origem, jogada, acao.tipo);
  if (jogo.turno && !jogo.encerrado && acao.tipo !== "ORDEM") cruzarOrdensPendentes(ctx);
}

function executarClassico(ctx: ContextoPartida, acao: AcaoPartida): void {
  const { jogo, jogador, agora } = ctx;
  switch (acao?.tipo) {
    case "DADO": {
      lancarDado(ctx, acao.dadoAlugado);
      // Nas partidas antigas, cada jogador precisa rolar uma vez para fechar a rodada.
      const jogaram = new Set(jogo.jogaramNaRodada);
      jogaram.add(jogador.id);
      if (jogo.jogadores.every((item) => jogaram.has(item.id))) {
        aplicarJurosDaPartida(jogo, agora, economia(jogo));
        jogo.jogaramNaRodada = [];
      } else {
        jogo.jogaramNaRodada = [...jogaram];
      }
      return;
    }
    case "ROLETA": return girarRoleta(ctx);
    case "COMPRAR_TITULO": return comprarTitulo(ctx);
    case "ALUGAR_DADO": return alugarDado(ctx);
    case "COMPRAR_ATAQUE": return comprarAtaque(ctx);
    case "VOAR": return voar(ctx, acao.tituloId);
    case "CONSTRUIR": return construir(ctx, acao.tituloId, acao.nivel, acao.quantidade);
    case "DEFENDER": return defender(ctx, acao.tituloId, acao.companhiaId);
    case "ATACAR": return atacar(ctx, acao.tituloId, acao.permissao, acao.vendedorId, acao.nivel);
    case "PAGAR": return pagar(ctx, acao.credorId, acao.valorCentavos, acao.priorizarTaxa);
    case "ACEITAR_SEGURO": return responderSeguro(ctx, acao.ofertaId, true);
    case "RECUSAR_SEGURO": return responderSeguro(ctx, acao.ofertaId, false);
    default: exigir(false, "ação desconhecida");
  }
}
