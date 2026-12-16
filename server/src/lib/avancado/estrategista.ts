import { cenariosDeCaixa, liquidando as emLiquidacao } from "./adaptacaoBot.ts";
import { adicionalPorIdadeDaDivida, limiteValorCentavos, saldoInicialDaPartida, type AcaoPartida, type Economia } from "@core";
import { saldoDisponivel } from "../partida/carteira.ts";
import { geografico, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, economia, FRACOES, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { comercioDoBot, custoLance, lanceDoBot, multaComCompra, ofertaAntimonopolio, type PerfilBot } from "./estrategiasBots.ts";
import { patrimonios } from "./governo.ts";
import { precoOrdem } from "./mercado.ts";
import { anunciarServico, melhorObraMercado } from "./precosBot.ts";
import { avaliarObras } from "./retornoBot.ts";
import { avaliarTatica } from "./taticaBot.ts";
import { trocaDoBot } from "./trocasBot.ts";
import { acoesDaVisita } from "./visita.ts";

export interface Pesos {
  reserva: number;
  horizonte: number;
  tetoLance: number;
  custoObra: number;
  obras: number;
  agressividade: number;
}

export const pesosIniciais: Pesos = {
  reserva: .1, horizonte: 10, tetoLance: 1.4, custoObra: 1.1, obras: 2, agressividade: .5,
};

export function perfilAtual(ctx: ContextoPartida, base: PerfilBot, mercado: Economia) {
  const p = base.pesos ?? pesosIniciais;
  const { jogo, jogador } = ctx;
  const caixa = saldoInicialDaPartida(jogo.configuracao);
  const riscos = jogo.titulos.filter(t => t.jogadorId !== null && t.jogadorId !== jogador.id && t.casas > 0)
    .map(t => aluguel(jogo, t, mercado)).sort((a, b) => b - a);
  const risco = (riscos[0] ?? 0) / Math.max(1, caixa);
  const reserva = Math.min(.35, p.reserva + Math.min(.15, risco * .15) + mercado.juros);
  const liquidando = emLiquidacao(ctx);
  const periodos = mercado.periodicidadeJuros === "JOGADA" ? jogo.jogadores.length : 1;
  const horizonte = liquidando ? 2 : Math.max(3, Math.round(p.horizonte / (1 + mercado.juros * periodos * 4)));
  const anteriores = (jogo.leiloesAnteriores ?? []).filter(l => l.vencedor !== jogador.id).slice(-6);
  const peso = anteriores.reduce((s, _, i) => s + i + 1, 0);
  const esperado = anteriores.reduce((s, l, i) => s + Math.min(2, l.proporcao) * (i + 1), 0);
  const lance = Math.min(p.tetoLance, (base.lance * 2 + esperado) / (2 + peso) + .015);
  return { ...base, pesos: p, reserva, lance, retorno: { ...base.retorno, horizonte, multiplicadorCusto: p.custoObra } };
}

export function liderRival(ctx: ContextoPartida) {
  const placar = patrimonios(ctx.jogo).sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos);
  const primeiro = placar[0];
  if (primeiro.jogadorId === ctx.jogador.id || placar.length < 2) return;
  const vantagem = primeiro.patrimonioCentavos - placar[1].patrimonioCentavos;
  return vantagem > Math.max(1, Math.abs(placar[1].patrimonioCentavos) * .08) ? primeiro.jogadorId : undefined;
}

// Os dois bits inferiores contam obras. Cada outra decisão só pode ocorrer uma vez por turno.
const titulo = 4, leilao = 8, pagar = 16, mercadoCotas = 32, servico = 64, atacar = 128,
  multa = 256, trocar = 512, anunciar = 1024;

export function* planejar(ctx: ContextoPartida, perfil: PerfilBot, controlarMulta: boolean) {
  const { jogo, jogador, carteira } = ctx;
  const etapa = jogo.turno!.etapaBot ?? 0;
  const mercado = economia(jogo);
  const horizonte = perfil.retorno!.horizonte!;
  const pesos = perfil.pesos!;
  const lider = liderRival(ctx);
  const saldo = saldoDisponivel(ctx) - custoLance(ctx);
  const fim = emLiquidacao(ctx);
  const inicial = saldoInicialDaPartida(jogo.configuracao);
  const reserva = inicial * perfil.reserva;
  let livre = Math.max(0, saldo - reserva);
  if (livre && jogo.titulos.some(t => t.casas && t.jogadorId !== jogador.id)) {
    const cenarios = cenariosDeCaixa(ctx, mercado, Math.min(3, horizonte));
    // Se gastar até a reserva produzir déficit em mais de 1/6 dos cenários, guardar o percentil 83.
    if (cenarios.risco(reserva) > 1 / 6) livre = Math.max(0, saldo - Math.min(inicial * .6, cenarios.perdas[19]));
  }
  const opcoes: { acao: AcaoPartida; etapa: number; ganho: number }[] = [];
  function adicionar(acao: AcaoPartida | undefined, grupo: number, ganho: number) {
    if (acao && ganho > 0) opcoes.push({ acao, etapa: etapa + grupo, ganho });
  }

  if (!(etapa & titulo)) {
    const visita = acoesDaVisita(ctx);
    const local = jogo.titulos[jogador.partida!.posicao];
    const preco = visita?.precoTituloCentavos;
    if (!fim && preco && preco * (1 + taxaImposto(jogo, "COMPRA_TITULO", local)) <= livre &&
        (!controlarMulta || multaComCompra(ctx, local, FRACOES, mercado) <= preco * perfil.toleranciaMulta)) {
      const visitas = ((local.historico?.chegadas ?? 0) + 1) / (jogo.turno!.rodada + 8);
      const renda = aluguel(jogo, local, mercado) * visitas * horizonte;
      adicionar({ tipo: "COMPRAR_TITULO", tituloId: local.id }, titulo, renda + preco * (geografico(local) ? .35 : .1));
    }
  }
  if (!fim && !(etapa & leilao)) {
    const lance = lanceDoBot(ctx, mercado, perfil, livre, controlarMulta);
    if (lance?.tipo === "LANCE_LEILAO") {
      const alvo = jogo.titulos.find(t => t.id === lance.tituloId)!;
      const retorno = patrimonioTitulo(alvo, mercado) * (geografico(alvo) ? 1.5 : 1.25);
      adicionar(lance, leilao, retorno - lance.valorCentavos * (1 + taxaImposto(jogo, "COMPRA_TITULO", alvo)));
    }
  }
  if (!(etapa & pagar)) for (const d of carteira.dividas) {
    const reservado = d.valorCentavos - (d.naoReservadoCentavos ?? 0);
    const valorCentavos = Math.floor(Math.min(limiteValorCentavos, d.valorCentavos, reservado + livre));
    if (!valorCentavos) continue;
    const periodos = mercado.periodicidadeJuros === "JOGADA" ? jogo.jogadores.length : 1;
    let fator = 1;
    for (let i = 0; i < horizonte; i++) {
      const taxa = d.jurosEmprestimoPercentual === undefined ?
        (i && mercado.avisoJuros ? mercado.avisoJuros.taxaProjetada : mercado.juros) +
          adicionalPorIdadeDaDivida(jogo.configuracao, jogo.turno!.rodada + i, d.rodadaOrigem) : d.jurosEmprestimoPercentual / 100;
      fator *= (1 + taxa) ** periodos;
    }
    adicionar({ tipo: "PAGAR", credorId: d.credorId, valorCentavos, priorizarTaxa: d.jurosEmprestimoPercentual ?? null,
      priorizarRodada: d.rodadaOrigem }, pagar, valorCentavos * Math.min(5, fator - 1) + reservado * .001);
  }
  if (!(etapa & multa) && controlarMulta) {
    const oferta = ofertaAntimonopolio(ctx, mercado);
    if (oferta) adicionar({ tipo: "ORDEM", oferta }, multa, limiteValorCentavos);
  }
  if ((etapa & 3) < pesos.obras && livre > 0) {
    const obra = avaliarObras(ctx, mercado, livre, perfil.retorno)[0];
    if (obra) adicionar(obra.acao, 1, obra.beneficio);
    const compra = melhorObraMercado(ctx, mercado, livre);
    if (compra?.acao) adicionar(compra.acao, 1, compra.lucro);
  }
  if (!(etapa & mercadoCotas)) {
    const acao = comercioDoBot(ctx, mercado, perfil, livre, controlarMulta);
    if (acao?.tipo === "NEGOCIAR") {
      const ordem = jogo.ordens!.find(o => o.id === acao.ordemId)!;
      const alvo = jogo.titulos.find(t => t.id === ordem.tituloId)!;
      const custo = precoOrdem(jogo, ordem, mercado) * (1 + taxaImposto(jogo, "COTAS", alvo));
      const renda = aluguel(jogo, alvo, mercado) * horizonte * ((alvo.historico?.chegadas ?? 0) + 1) / (8 + jogo.turno!.rodada);
      const valor = (patrimonioTitulo(alvo, mercado) + renda) / FRACOES;
      if (ordem.lado === "COMPRA") {
        const receita = precoOrdem(jogo, ordem, mercado);
        if (ordem.autorId !== lider && (receita >= valor || livre < inicial * .15))
          adicionar(acao, mercadoCotas, Math.max(1, receita - valor) * (acao.quantidade ?? 1));
      } else adicionar(acao, mercadoCotas, (valor - custo * (ordem.autorId === lider ? 1.15 : 1)) * (acao.quantidade ?? 1));
    } else if (acao?.tipo === "ORDEM") {
      const oferta = acao.oferta;
      const alvo = jogo.titulos.find(t => t.id === oferta.tituloId)!;
      const compra = oferta.lado === "COMPRA";
      const aceita = jogador.negociacoesBot?.slice().reverse().find(n => n.tipo === oferta.lado &&
        n.tituloId === alvo.id && jogo.turno!.rodada - n.rodada <= 10);
      if (aceita) oferta.precoCentavos = patrimonioTitulo(alvo, mercado) / FRACOES *
        Math.max(.95, Math.min(1.05, aceita.proporcao * (compra ? .99 : 1.01)));
      if (compra) oferta.precoCentavos = Math.min(oferta.precoCentavos, livre / (oferta.quantidade * (1 + taxaImposto(jogo, "COTAS", alvo))));
      if (!compra || (!fim && alvo.jogadorId !== lider)) adicionar(acao, mercadoCotas, 1);
    }
  }
  for (const [grupo, comprar] of [[atacar, false], [servico, true]] as const) {
    if (etapa & grupo) continue;
    const tatica = avaliarTatica(ctx, mercado, livre, comprar, lider);
    if (tatica) adicionar(tatica.acao, grupo, tatica.ganho * pesos.agressividade);
  }
  // As alternativas são reavaliadas no próximo passo com o caixa e o tabuleiro resultantes.
  yield* opcoes.sort((a, b) => b.ganho - a.ganho);
  if (!(etapa & trocar)) {
    const acao = trocaDoBot(ctx, mercado, livre, lider);
    if (acao) yield { acao, etapa: etapa + trocar };
  }
  if (!(etapa & anunciar)) {
    const acao = anunciarServico(ctx, mercado);
    if (acao) yield { acao, etapa: etapa + anunciar };
  }
  yield { acao: { tipo: "ENCERRAR_TURNO" } as const };
}
