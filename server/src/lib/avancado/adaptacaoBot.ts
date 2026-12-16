import { saldoInicialDaPartida, type Economia, type Titulo } from "@core";
import { geografico, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, cotas, FRACOES, taxaImposto } from "./economia.ts";
import type { PerfilBot } from "./estrategiasBots.ts";
import { direcoes } from "./movimento.ts";
import { ordemVisivel } from "./mercado.ts";

export function revisarOrdem(ctx: ContextoPartida) {
  const ids = ctx.jogador.revisarOrdensBot;
  if (!ids?.length) return;
  const antiga = ctx.jogo.ordens?.find(o => o.autorId === ctx.jogador.id && ids.includes(o.id));
  if (antiga) return { tipo: "CANCELAR_ORDEM", ordemId: antiga.id } as const;
}

export function liquidando({ jogo }: ContextoPartida) {
  return !!jogo.votos?.some(v => v.tipo === "LIQUIDAR" && v.situacao === "ABERTO");
}

// Projeta despesas em trajetórias independentes do gerador de dados da partida.
// O mesmo conjunto de trajetórias permite comparar dois gastos sem ruído de sorteio.
export function cenariosDeCaixa(ctx: ContextoPartida, mercado: Economia, rodadas: number) {
  const { jogo, carteira, jogador } = ctx;
  const custos = new Map<number, number>();
  let estado = Math.imul(jogador.id + 31 * jogo.turno!.rodada, 2654435761);
  function sortear(n: number) {
    estado = (Math.imul(estado, 1664525) + 1013904223) >>> 0;
    return Math.floor(estado * n / 4294967296);
  }
  const perdas = Array.from({ length: 24 }, () => {
    let pos = jogador.partida!.posicao, anterior = jogador.partida!.posicaoAnterior, perda = 0;
    for (let i = 0; i < rodadas; i++) {
      const faces = carteira.dadosAlugados?.[i] ?? carteira.dado;
      const passos = 2 + sortear(faces) + sortear(faces);
      for (let j = 0; j < passos; j++) {
        const { opcoes } = direcoes(ctx, pos, anterior);
        if (!opcoes.length) break;
        anterior = pos;
        pos = opcoes[sortear(opcoes.length)];
      }
      const t = jogo.titulos[pos];
      if (!custos.has(pos)) {
        const fracao = (cotas(t)[jogador.id] ?? 0) / FRACOES;
        custos.set(pos, t.jogadorId === null || !geografico(t) ? 0 :
          aluguel(jogo, t, mercado) * (1 - fracao) * (1 + taxaImposto(jogo, "ALUGUEL", t)));
      }
      perda += custos.get(pos)!;
    }
    return perda;
  }).sort((a, b) => a - b);
  return { perdas, risco: (saldo: number) => perdas.filter(p => p > saldo).length / perdas.length };
}

export function ajustarPerfil(ctx: ContextoPartida, base: PerfilBot, mercado: Economia): PerfilBot {
  const { jogo } = ctx;
  const fim = liquidando(ctx);
  const periodos = mercado.periodicidadeJuros === "JOGADA" ? jogo.jogadores.length : 1;
  const juros = (1 + mercado.juros) ** periodos - 1;
  const horizonte = fim ? 1 : Math.max(2, Math.round((base.retorno?.horizonte ?? 8) / (1 + 3 * juros)));
  const reserva = Math.min(.65, base.reserva + Math.min(.12, Math.max(0, juros - .02) * .5));
  const anteriores = jogo.leiloesAnteriores?.filter(l => l.vencedor !== ctx.jogador.id).slice(-4) ?? [];
  const media = anteriores.reduce((s, l) => s + Math.min(1.6, l.proporcao), 0) / Math.max(1, anteriores.length);
  const disputar = ctx.jogador.bot === "HIBRIDO" && !jogo.titulos.some(t => t.jogadorId === ctx.jogador.id);
  const lance = anteriores.length ? Math.max(1, Math.min(base.lance + (disputar ? .12 : .05),
    media + (disputar ? .025 : .005))) : base.lance;
  return { ...base, reserva, lance, limiteCompra: fim ? Math.min(.98, base.limiteCompra) : base.limiteCompra,
    retorno: base.retorno || fim ? { ...base.retorno, horizonte } : undefined };
}

// Usa só o tabuleiro, ofertas visíveis e negócios do próprio observador.
export function observarParceiro(ctx: ContextoPartida, id: number) {
  const { jogo, jogador } = ctx;
  const negocios = jogador.negociacoesBot?.filter(n => n.parceiro === id && jogo.turno!.rodada - n.rodada <= 12) ?? [];
  const ofertas = jogo.ordens?.filter(o => o.autorId === id && ordemVisivel(o, jogador.id)) ?? [];
  const titulos = jogo.titulos.filter(t => t.jogadorId === id);
  const arremates = jogo.leiloesAnteriores?.filter(l => l.vencedor === id && l.proporcao > 1.2).length ?? 0;
  const agressivo = arremates >= 2 || ofertas.some(o => o.produto === "ATAQUE" && o.lado === "COMPRA");
  const acumulador = titulos.length >= 3 && titulos.every(t => (cotas(t)[id] ?? 0) >= .9 * FRACOES);
  const negocia = negocios.some(n => n.tipo === "ACEITE") || ofertas.some(o => o.produto === "COTA");
  const conservador = (jogo.jogadores.find(p => p.id === id)?.partida?.saldoCentavos ?? 0) >
    saldoInicialDaPartida(jogo.configuracao) * .6 && !agressivo && titulos.length < 3;
  return { agressivo, acumulador, negocia, conservador, negocios };
}

export function precoAceitavel(ctx: ContextoPartida, parceiro: ReturnType<typeof observarParceiro>,
  titulo: Titulo, tarifa: number, indice: number) {
  const { negocios, conservador, agressivo } = parceiro;
  const testes = ctx.jogador.testesPrecoBot?.filter(t => t.tituloId === titulo.id && ctx.jogo.turno!.rodada - t.rodada <= 15);
  if (testes && testes.length >= 4) {
    const corte = testes.reduce((s, t) => s + t.tarifa, 0) / testes.length;
    const baixos = testes.filter(t => t.tarifa <= corte);
    const altos = testes.filter(t => t.tarifa > corte);
    const receita = (grupo: typeof testes) => grupo.reduce((s, t) => s + (t.vendeu ? t.tarifa : 0), 0) / grupo.length;
    if (altos.length >= 2 && baixos.length >= 2) tarifa *= receita(altos) > receita(baixos) ? 1.05 : .9;
  }
  const vendas = negocios.filter(n => n.tipo === "SERVICO" && n.tituloId === titulo.id).slice(-5);
  if (!vendas.length) return tarifa * (conservador ? .95 : agressivo ? 1.02 : 1);
  const ultima = vendas.at(-1)!.proporcao;
  const media = vendas.reduce((s, n) => s + n.proporcao, 0) / vendas.length;
  const crescimento = Math.max(-.1, Math.min(.1, ultima / Math.max(.01, media) - 1));
  return (tarifa + ultima * indice * (1.05 + crescimento)) / 2;
}
