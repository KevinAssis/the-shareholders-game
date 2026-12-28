import { beneficioSocialDoTitulo, valorLiquidacaoPeloCusto, type Economia, type Titulo } from "@core";
import type { JogoRecord } from "../../types.ts";
import { subtipo } from "../partida/estado.ts";
import { aluguel, FRACOES, patrimonioTitulo, saldoDoTesouroSocial, taxaImposto } from "./economia.ts";

export function valorNaLiquidacao(jogo: JogoRecord, titulo: Titulo, mercado: Economia) {
  return jogo.configuracao?.liquidarObrasPorCusto
    ? valorLiquidacaoPeloCusto(titulo, mercado.indice, jogo.configuracao)
    : patrimonioTitulo(titulo, mercado);
}

export function valorizacaoEsperada(jogo: JogoRecord, horizonte: number) {
  if (!jogo.turno || jogo.turno.rodada < 4 || horizonte <= 1) return 1;
  // Uma rodada de expansão monetária não basta para projetar inflação composta sem limite.
  const tendencia = Math.max(-.01, Math.min(.015, (jogo.inflacao ?? 0) / 400));
  return (1 + tendencia) ** Math.min(10, horizonte);
}

export function rendaAluguelPorCota(jogo: JogoRecord, mercado: Economia, titulo: Titulo, id: number, horizonte: number) {
  if (horizonte <= 1) return 0;
  const aluguelAtual = aluguel(jogo, titulo, mercado);
  if (!aluguelAtual) return 0;
  const participantes = jogo.jogadores.filter(p => p.id !== id && p.partida);
  const chegadasRivais = Math.max(0, (titulo.historico?.chegadas ?? 0) - (titulo.historico?.visitantes?.[id] ?? 0));
  const visitas = (chegadasRivais + 8 * participantes.length / jogo.titulos.length) / ((jogo.turno?.rodada ?? 1) + 8);
  const reserva = jogo.configuracao?.saldoInicialCentavos ?? 150_000;
  const recebivel = participantes.reduce((s, p) => {
    const carteira = p.partida!;
    const divida = carteira.dividas.reduce((total, d) => total + (d.naoReservadoCentavos ?? 0), 0);
    const caixa = Math.max(0, carteira.saldoCentavos - divida);
    return s + Math.min(caixa + reserva * .25, aluguelAtual);
  }, 0) / Math.max(1, participantes.length);
  return recebivel * visitas * horizonte / FRACOES;
}

export function valorCotaBot(jogo: JogoRecord, mercado: Economia, titulo: Titulo, id: number, horizonte: number) {
  const principal = valorNaLiquidacao(jogo, titulo, mercado) / FRACOES;
  const tipo = subtipo(titulo);
  let dividendos = 0;
  if (horizonte > 1 && tipo) {
    const rodada = jogo.turno?.rodada ?? 1;
    const observada = (titulo.historico?.receitasCentavos ?? 0) / (rodada + 6);
    if (tipo === "BENEFICIO_SOCIAL") {
      const { cotistasCentavos } = beneficioSocialDoTitulo(titulo, mercado.indice, saldoDoTesouroSocial(jogo),
        jogo.configuracao?.percentualTesouroPorBeneficio);
      const passagens = jogo.jogadores.length * 7 / jogo.titulos.length;
      const receita = cotistasCentavos * passagens;
      dividendos = Math.min(receita * 2, (observada + receita * 6 / (rodada + 6))) *
        (1 - taxaImposto(jogo, "BENEFICIO_SOCIAL", titulo));
    } else dividendos = observada * .65;
  }
  return principal * valorizacaoEsperada(jogo, horizonte) + rendaAluguelPorCota(jogo, mercado, titulo, id, horizonte) +
    Math.min(principal, dividendos * horizonte / FRACOES);
}
