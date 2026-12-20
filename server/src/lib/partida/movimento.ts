import { randomInt } from "node:crypto";
import { indiceCasa, limiteValorCentavos, percurso, pesoCasas, valorCobertoPeloSeguro, type Jogada, type Titulo } from "@core";
import { pagarBeneficioSocial } from "./beneficios.ts";
import { cobrar, podeFinanciarCompra } from "./carteira.ts";
import { exigir, geografico, jogoDoJogador, subtipo, tituloPorId, type ContextoPartida } from "./estado.ts";

export function tituloNaPosicao(ctx: ContextoPartida, posicao: number): Titulo {
  const { posX, posY } = percurso[posicao];
  const titulo = ctx.jogo.titulos.find((item) => item.posX === posX && item.posY === posY);
  exigir(titulo, "posição fora do tabuleiro");
  return titulo;
}

export function tituloAtual(ctx: ContextoPartida): Titulo {
  return tituloNaPosicao(ctx, jogoDoJogador(ctx.jogador).posicao);
}

function chegada(ctx: ContextoPartida, titulo: Titulo): void {
  const partida = jogoDoJogador(ctx.jogador);
  if (subtipo(titulo) === "DETENCAO") partida.detido = true;
  if (geografico(titulo) && titulo.jogadorId !== null && titulo.jogadorId !== ctx.jogador.id) {
    const aluguel = Math.min(limiteValorCentavos, Math.round(titulo.valorCentavos * 0.1 * (1 + pesoCasas(titulo)) * partida.multiplicador));
    const seguro = ctx.jogo.seguros?.find((oferta) => oferta.aceita && oferta.seguradoId === ctx.jogador.id);
    const seguradora = ctx.jogo.jogadores.find((jogador) => jogador.id === seguro?.seguradoraId);
    const cobertura = seguradora ? valorCobertoPeloSeguro(aluguel, seguro) : 0;
    if (seguro && seguradora) {
      cobrar({ ...ctx, jogador: seguradora, carteira: jogoDoJogador(seguradora) }, titulo.jogadorId, cobertura);
      ctx.jogo.seguros = ctx.jogo.seguros?.filter((item) => item !== seguro);
    }
    cobrar(ctx, titulo.jogadorId, aluguel - cobertura);
  }
  partida.multiplicador = 1;
}

function mover(ctx: ContextoPartida, tipo: Jogada["tipo"], percurso: number[], resultado?: number, faces?: number): void {
  const partida = jogoDoJogador(ctx.jogador);
  for (const posicao of percurso) {
    const titulo = tituloNaPosicao(ctx, posicao);
    switch (subtipo(titulo)) {
      case "INICIO": partida.saldoCentavos += 20_000; break;
      case "BENEFICIO_SOCIAL": pagarBeneficioSocial(ctx, titulo); break;
      case "TRANSPORTE": cobrar(ctx, titulo.jogadorId, 300); break;
    }
  }
  if (percurso.length) {
    partida.posicao = percurso[percurso.length - 1];
    chegada(ctx, tituloAtual(ctx));
  }
  partida.jogada = { numero: (partida.jogada?.numero ?? 0) + 1, tipo, percurso, resultado, faces };
  partida.ultimaRoleta = undefined;
  partida.ofertasUsadas = tipo !== "DADO";
  partida.roletaDisponivel = tipo === "DADO";
}

export function lancarDado(ctx: ContextoPartida, dadoAlugado?: number): void {
  const partida = jogoDoJogador(ctx.jogador);
  exigir(dadoAlugado === undefined || (Number.isInteger(dadoAlugado) && dadoAlugado >= -1 &&
    (dadoAlugado === -1 || dadoAlugado < (partida.dadosAlugados?.length ?? 0))), "dado selecionado indisponível");
  if (partida.detido) {
    partida.detido = false;
    mover(ctx, "DETENCAO", []);
    return;
  }
  const alugado = dadoAlugado === undefined || dadoAlugado === -1 ? undefined : partida.dadosAlugados?.splice(dadoAlugado, 1)[0];
  const faces = alugado ?? partida.dado;
  const resultado = randomInt(1, faces + 1);
  if (alugado === undefined) partida.dado = 6;
  const percurso = Array.from({ length: resultado }, (_, i) => (partida.posicao + i + 1) % ctx.jogo.titulos.length);
  mover(ctx, "DADO", percurso, resultado, faces);
}

export function girarRoleta(ctx: ContextoPartida): void {
  exigir(ctx.carteira.roletaDisponivel, "a roleta pode ser girada uma vez depois do dado");
  const opcoes = [0.5, 1, 1.5, 2];
  ctx.carteira.multiplicador = opcoes[randomInt(opcoes.length)];
  ctx.carteira.ultimaRoleta = ctx.carteira.multiplicador;
  ctx.carteira.roletaDisponivel = false;
}

export function voar(ctx: ContextoPartida, tituloId: number): void {
  const origem = tituloAtual(ctx);
  const destino = tituloPorId(ctx.jogo, tituloId);
  exigir(!ctx.carteira.ofertasUsadas && !ctx.carteira.detido && subtipo(origem) === "AVIACAO" &&
    subtipo(destino) === "AVIACAO" && origem.id !== destino.id, "o voo precisa ligar dois aeroportos");
  exigir(origem.jogadorId === ctx.jogador.id || podeFinanciarCompra(ctx, 2_500), "saldo insuficiente para o voo");
  cobrar(ctx, origem.jogadorId, 2_500);
  const posicao = indiceCasa(destino.posX, destino.posY);
  mover(ctx, "VOO", [posicao]);
}
