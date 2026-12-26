import { calcularPedagio, adicionalPorIdadeDaDivida, configuracaoPadrao, limiteValorCentavos, saldoInicialDaPartida, valorLiquidacaoPeloCusto,
  type AcaoPartida, type Divida, type Economia, type Titulo } from "@core";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import { aluguel, cotas, FRACOES, patrimonioTitulo, taxaImposto } from "./economia.ts";
import type { PerfilBot } from "./estrategiasBots.ts";
import { patrimonios } from "./governo.ts";
import { direcoes } from "./movimento.ts";
import { ordemVisivel } from "./mercado.ts";

// A cobrança comum já reduziu o saldo disponível. Na quitação, sai do
// caixa e deixa de ser obrigação na mesma medida. Empréstimos são diferentes:
// o principal foi creditado e a parcela ainda não reservada consome saldo livre.
export function limitePagamentoBot(divida: Divida, caixa: number, livre: number) {
  const reservado = divida.valorCentavos - (divida.naoReservadoCentavos ?? 0);
  const orcamento = divida.jurosEmprestimoPercentual === undefined ? caixa : Math.min(caixa, livre);
  return Math.floor(Math.min(limiteValorCentavos, divida.valorCentavos, reservado + Math.max(0, orcamento)));
}

export function revisarOrdem(ctx: ContextoPartida) {
  const ids = ctx.jogador.revisarOrdensBot;
  if (!ids?.length) return;
  const antiga = ctx.jogo.ordens?.find(o => o.autorId === ctx.jogador.id && ids.includes(o.id));
  if (antiga) return { tipo: "CANCELAR_ORDEM", ordemId: antiga.id } as const;
}

export function liquidando({ jogo }: ContextoPartida) {
  return !!jogo.votos?.some(v => v.tipo === "LIQUIDAR" && v.situacao === "ABERTO");
}

export function fatorDeJuros({ jogo }: ContextoPartida, mercado: Economia, rodadas: number, divida?: Divida) {
  const config = jogo.configuracao;
  const rodada = jogo.turno?.rodada ?? 1;
  const periodos = mercado.periodicidadeJuros === "JOGADA" ? jogo.jogadores.length :
    mercado.periodicidadeJuros === "MINUTO" ? Math.max(1, (config?.segundosPorTurno || 60) * jogo.jogadores.length / 60) : 1;
  if (divida?.jurosEmprestimoPercentual !== undefined)
    return (1 + divida.jurosEmprestimoPercentual / 100) ** (rodadas * periodos);
  const intervalo = config?.intervaloJurosSazonais ?? 0;
  const adicional = (config?.adicionalJurosSazonais ?? configuracaoPadrao.adicionalJurosSazonais ?? 0) / 100;
  const sazonal = (r: number) => intervalo > 0 && r % intervalo === 0 ? adicional : 0;
  const base = mercado.juros - sazonal(rodada);
  const origem = divida ? divida.rodadaOrigem : config?.adicionalJurosAntigos ? rodada : undefined;
  let fator = 1;
  for (let i = 0; i < rodadas; i++) {
    const r = rodada + i;
    const taxa = Math.max(0, base + sazonal(r)) + adicionalPorIdadeDaDivida(config, r, origem);
    fator *= (1 + taxa) ** periodos;
  }
  return fator;
}

function jurosProjetados(valor: number, fator: number): number {
  return valor > 0 ? Math.min(valor * (fator - 1), Math.max(0, limiteValorCentavos - valor)) : 0;
}

export function quitacoesDoBot(ctx: ContextoPartida, mercado: Economia, caixa: number, prazo: number, minimo = 0) {
  const opcoes: { acao: Extract<AcaoPartida, { tipo: "PAGAR" }>; beneficio: number }[] = [];
  for (const d of ctx.carteira.dividas) {
    const reservado = d.valorCentavos - (d.naoReservadoCentavos ?? 0);
    const fator = fatorDeJuros(ctx, mercado, prazo, d);
    const orcamento = fator - 1 >= minimo ? caixa : 0;
    const valorCentavos = ctx.jogo.configuracao?.financiarAcimaDoCaixa
      ? Math.floor(Math.min(limiteValorCentavos, d.valorCentavos, reservado + Math.max(0, orcamento)))
      : limitePagamentoBot(d, fator - 1 >= minimo ? ctx.carteira.saldoCentavos : 0, orcamento);
    if (!valorCentavos) continue;
    const poupado = jurosProjetados(d.valorCentavos, fator) - jurosProjetados(d.valorCentavos - valorCentavos, fator);
    const beneficio = Math.max(0, poupado) + Math.min(reservado, valorCentavos) * .001;
    if (beneficio === 0) continue;
    opcoes.push({ acao: { tipo: "PAGAR", credorId: d.credorId, valorCentavos,
      priorizarTaxa: d.jurosEmprestimoPercentual ?? null, priorizarRodada: d.rodadaOrigem }, beneficio });
  }
  return opcoes.sort((a, b) => b.beneficio - a.beneficio);
}

export function custoDoFinanciamento(ctx: ContextoPartida, mercado: Economia, custo: number, rodadas: number) {
  if (!ctx.jogo.configuracao?.financiarAcimaDoCaixa) return 0;
  const comprometido = ctx.carteira.dividas.reduce((soma, d) => soma + (d.naoReservadoCentavos ?? 0), 0);
  const caixaLivre = Math.max(0, saldoDisponivel(ctx) - comprometido);
  if (custo <= caixaLivre) return 0;
  return jurosProjetados(custo - caixaLivre, fatorDeJuros(ctx, mercado, rodadas));
}

export function orcamentoDeInvestimento(ctx: ContextoPartida, mercado: Economia, reserva: number, prazo = 4, anteciparPatrimonio = true) {
  const { jogo, jogador, carteira } = ctx;
  const saldo = saldoDisponivel(ctx);
  if (!jogo.configuracao?.financiarAcimaDoCaixa) return Math.max(0, saldo - reserva);
  const rodada = jogo.turno?.rodada ?? 1;
  const dividas = carteira.dividas.reduce((soma, d) => soma + (d.naoReservadoCentavos ?? 0), 0);
  if (liquidando(ctx)) return Math.max(0, saldo - dividas - reserva);
  const rodadas = Math.min(6, Math.max(1, prazo));
  const fator = fatorDeJuros(ctx, mercado, rodadas);
  let capital = 0, renda = 0;
  for (const titulo of jogo.titulos) {
    const parte = (cotas(titulo)[jogador.id] ?? 0) / FRACOES;
    if (!parte) continue;
    const valor = jogo.configuracao?.liquidarObrasPorCusto
      ? valorLiquidacaoPeloCusto(titulo, mercado.indice, jogo.configuracao) : patrimonioTitulo(titulo, mercado);
    capital += valor * parte;
    if (geografico(titulo) && titulo.jogadorId !== null) {
      const chegadas = (titulo.historico?.chegadas ?? 0) - (titulo.historico?.visitantes?.[jogador.id] ?? 0);
      renda += aluguel(jogo, titulo, mercado) * parte * Math.max(0, chegadas) / (rodada + 5);
    }
  }
  let recebiveis = 0;
  for (const outro of jogo.jogadores) {
    if (outro.id === jogador.id || !outro.partida) continue;
    const aReceber = outro.partida.dividas.reduce((soma, d) => soma + (d.credorId === jogador.id ? d.valorCentavos : 0), 0);
    recebiveis += .5 * Math.min(aReceber, Math.max(0, outro.partida.saldoCentavos));
  }
  // Parte dos ativos pode sustentar dívida até a liquidação, mesmo com caixa líquido negativo.
  const garantia = anteciparPatrimonio
    ? Math.min(capital * .12, saldoInicialDaPartida(jogo.configuracao) * .5 + renda * rodadas) : 0;
  // Patrimônio só se torna caixa na venda. Juros mais altos reduzem
  // a parcela que vale antecipar com base numa liquidação futura.
  const financiamento = (garantia / (fator * fator) + Math.min(capital * .25, renda * rodadas) * .7 + recebiveis) / fator;
  const encargos = carteira.dividas.reduce((soma, d) =>
    soma + jurosProjetados(d.valorCentavos, fatorDeJuros(ctx, mercado, rodadas, d)), 0);
  return Math.max(0, saldo - reserva + financiamento - dividas - encargos);
}

// Projeta despesas em trajetórias independentes do gerador de dados da partida.
// O mesmo conjunto de trajetórias permite comparar dois gastos sem ruído de sorteio.
export function cenariosDeCaixa(ctx: ContextoPartida, mercado: Economia, rodadas: number) {
  const { jogo, carteira, jogador } = ctx;
  const custos = new Map<number, number>();
  const pedagios = new Map<number, number>();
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
        if (!pedagios.has(pos)) {
          const t = jogo.titulos[pos];
          const parte = (cotas(t)[jogador.id] ?? 0) / FRACOES;
          pedagios.set(pos, subtipo(t) === "TRANSPORTE" ?
            calcularPedagio(t.taxaCentavos, mercado.indice, jogo.configuracao) * (1 - parte) * (1 + taxaImposto(jogo, "PEDAGIO", t)) : 0);
        }
        perda += pedagios.get(pos)!;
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

export function disputaComLiderAlavancado(ctx: ContextoPartida, mercado: Economia) {
  const { jogo, jogador, carteira } = ctx;
  if (!jogo.configuracao?.financiarAcimaDoCaixa || (jogo.turno?.rodada ?? 0) < 4 || liquidando(ctx) ||
    fatorDeJuros(ctx, mercado, 4) > 1.08) return false;
  const inicial = saldoInicialDaPartida(jogo.configuracao);
  const saldoLiquido = carteira.saldoCentavos - carteira.dividas.reduce((s, d) => s + (d.naoReservadoCentavos ?? 0), 0);
  if (saldoLiquido < inicial * .25) return false;
  const placar = patrimonios(jogo);
  const proprio = placar.find(p => p.jogadorId === jogador.id);
  const lider = placar.reduce((a, b) => a.patrimonioCentavos > b.patrimonioCentavos ? a : b);
  const rival = jogo.jogadores.find(p => p.id === lider.jogadorId)?.partida;
  return !!proprio && !!rival && lider.jogadorId !== jogador.id &&
    lider.patrimonioCentavos - proprio.patrimonioCentavos >= inicial * .5 &&
    rival.dividas.reduce((s, d) => s + (d.naoReservadoCentavos ?? 0), 0) - rival.saldoCentavos >= inicial * .5 &&
    jogo.titulos.some(t => t.jogadorId === lider.jogadorId && t.casas > 0 && aluguel(jogo, t, mercado) > carteira.saldoCentavos);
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
  const disputarInvestimento = !!base.retorno && disputaComLiderAlavancado(ctx, mercado);
  return { ...base, reserva, lance, limiteCompra: fim ? Math.min(.98, base.limiteCompra) : base.limiteCompra,
    retorno: base.retorno || fim ? { ...base.retorno, horizonte: disputarInvestimento ? horizonte + 3 : horizonte,
      ...(disputarInvestimento && { lotes: [...new Set([...(base.retorno?.lotes ?? [1]), 8, 12, 20])] }) } : undefined };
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
  const outro = jogo.jogadores.find(p => p.id === id);
  const conservador = !!outro?.partida && saldoDisponivel({ ...ctx, jogador: outro, carteira: outro.partida }) >
    saldoInicialDaPartida(jogo.configuracao) * .6 && !agressivo && titulos.length < 3;
  // Um parceiro que negocia cotas em dinheiro não necessariamente aceita escambo.
  // Duas observações neutras puxam amostras pequenas para o ponto de partida.
  let respostas = 0, saldo = 0;
  for (const n of negocios) {
    if (n.tipo !== "ACEITE" && n.tipo !== "RECUSA") continue;
    const peso = 1 - (jogo.turno!.rodada - n.rodada) / 13;
    respostas += peso;
    saldo += n.tipo === "ACEITE" ? peso : -peso;
  }
  const afinidadeTroca = 1 + saldo / (2 + respostas);
  const procura = new Set(ofertas.filter(o => o.produto === "COTA" && o.lado === "COMPRA").map(o => o.tituloId));
  return { agressivo, acumulador, negocia, conservador, negocios, afinidadeTroca, procura };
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
