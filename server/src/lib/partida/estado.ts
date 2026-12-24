import { negocios } from "../avancado/consulta.ts";
import { cotasDoTitulo, saldoInicialDaPartida, saldoInicialPadraoCentavos, type Carteira, type EstadoPartida, type SubtipoTitulo, type Titulo } from "@core";
import { catalogo } from "../catalogo.ts";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { jurosPorMinuto } from "./carteira.ts";

export class AcaoInvalida extends Error {}

export function exigir(condicao: unknown, erro: string): asserts condicao {
  if (!condicao) throw new AcaoInvalida(erro);
}

export function jogoDoJogador(jogador: JogadorRecord, saldoInicial = saldoInicialPadraoCentavos): NonNullable<JogadorRecord["partida"]> {
  return jogador.partida ??= {
    saldoCentavos: saldoInicial, dividas: [], ataques: [],
    dado: 6, detido: false, ofertasUsadas: false, roletaDisponivel: false, multiplicador: 1,
    posicao: 0,
  };
}

export function consultarPartida(jogo: JogoRecord, jogador: JogadorRecord, desde?: number): EstadoPartida {
  const partida = structuredClone(jogoDoJogador({ ...jogador }, saldoInicialDaPartida(jogo.configuracao)));
  jurosPorMinuto(jogo, partida, Date.now());
  const { posicao: _posicao, posicaoAnterior: _anterior, jogada: _jogada, ...carteira } = partida;
  return {
    jogadores: jogo.jogadores.map(({ id, nome, iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone, bot, responsavelBotId, partida }) => ({
      id, nome, iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone, bot, responsavelBotId, posicao: partida?.posicao ?? 0, jogada: partida?.jogada,
    })),
    carteira, posicaoAnterior: _anterior,
    agora: Date.now(), movimentos: jogo.movimentos,
    admissoes: jogo.admissoes,
    votacoesBots: jogo.votacoesBots,
    ...(jogo.turno ? negocios(jogo, jogador, desde) : {}),
    seguros: (jogo.seguros ?? []).filter(({ seguradoId, seguradoraId, companhiaId }) => {
      if (jogador.id === seguradoId) return true;
      if (companhiaId === undefined) return jogador.id === seguradoraId;
      const companhia = jogo.titulos.find(({ id }) => id === companhiaId);
      return companhia && (cotasDoTitulo(companhia)[jogador.id] ?? 0) > 0;
    }),
  };
}

export function subtipo(titulo: Titulo): SubtipoTitulo | undefined {
  const base = catalogo.get(titulo.tituloBaseId);
  return base && "subtipo" in base ? base.subtipo : undefined;
}

export function geografico(titulo: Titulo): boolean {
  const tipo = catalogo.get(titulo.tituloBaseId)?.tipo;
  return tipo === "CIDADE" || tipo === "PAIS";
}

export function tituloPorId(jogo: JogoRecord, id: number): Titulo {
  const titulo = jogo.titulos.find((item) => item.id === id);
  exigir(titulo, "título fora deste jogo");
  return titulo;
}

export interface ContextoPartida {
  jogo: JogoRecord;
  jogador: JogadorRecord;
  carteira: Carteira;
  agora: number;
  auditarPartida?: boolean;
}
