import { adicionalConstrucao, contagemCasas, type AcaoPartida, type Economia, type NivelBot, type OfertaMercado,
  type Ordem, type Titulo } from "@core";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { preverMulta } from "./antimonopolio.ts";
import { aluguel, cotas, FRACOES, taxaImposto } from "./economia.ts";
import { ordemVisivel, podeNegociar, precoOrdem, referenciaOrdem } from "./mercado.ts";
import type { ParametrosRetorno } from "./retornoBot.ts";

export type PerfilBot = {
  reserva: number;
  lote: number;
  limiteCompra: number;
  toleranciaMulta: number;
  obras: number;
  lance: number;
  retorno?: ParametrosRetorno;
  rotaEconomica?: boolean;
  viagens?: boolean;
  limiteFianca?: number;
  taticas?: boolean;
  obrasPorTurno?: number;
  priorizarTitulos?: boolean;
  reterCotas?: boolean;
  jurosMinimosPagamento?: number;
  comprarAntesDeRolar?: boolean;
  priorizarCidades?: boolean;
};

const planejador: PerfilBot = {
  reserva: .10, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.25,
  retorno: { lotes: [1, 2, 3, 5], horizonte: 10, valorDivida: .06 }, rotaEconomica: true, limiteFianca: .09,
};

export const perfisBots: Partial<Record<NivelBot, PerfilBot>> = {
  INVESTIDOR: { reserva: .18, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.18 },
  NEGOCIADOR: { reserva: .32, lote: 200, limiteCompra: 1.02, toleranciaMulta: .02, obras: 3, lance: 1.05 },
  PRUDENTE: { reserva: .52, lote: 80, limiteCompra: .96, toleranciaMulta: .006, obras: 3, lance: 1.01 },
  EXPANSAO: { reserva: .08, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 9, lance: 1.28 },
  OBRAS: { reserva: .18, lote: 60, limiteCompra: .94, toleranciaMulta: .045, obras: 14, lance: 1.12 },
  RETORNO: { reserva: .15, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.18 },
  PLANEJADOR: planejador,
  FOCO_TITULOS: { ...planejador, priorizarTitulos: true, obrasPorTurno: 2, comprarAntesDeRolar: true },
};

export function multaComCompra(ctx: ContextoPartida, titulo: Titulo, quantidade: number, mercado: Economia): number {
  const { jogo, jogador } = ctx;
  const anterior = preverMulta(jogo, jogador.id, mercado.indice).valorCentavos;
  const atuais = cotas(titulo);
  const partes = { ...atuais, [jogador.id]: (atuais[jogador.id] ?? 0) + quantidade };
  const totais = Object.entries(atuais).filter(([id]) => +id !== jogador.id);
  // A compra de cotas transfere cotas já emitidas. A compra de um título livre emite todas.
  if (titulo.jogadorId !== null) {
    let restantes = quantidade;
    for (const [id, cotasTitular] of totais) {
      const retiradas = Math.min(restantes, cotasTitular);
      partes[+id] -= retiradas;
      restantes -= retiradas;
      if (!restantes) break;
    }
  }
  const simulado = { ...jogo, titulos: jogo.titulos.map((item) => item.id === titulo.id
    ? { ...titulo, jogadorId: titulo.jogadorId ?? jogador.id, cotas: partes } : item) };
  return Math.max(0, preverMulta(simulado, jogador.id, mercado.indice).valorCentavos - anterior);
}

export function ofertaAntimonopolio(ctx: ContextoPartida, mercado: Economia): OfertaMercado | undefined {
  const { jogo, jogador } = ctx;
  const rodada = jogo.turno!.rodada;
  const elegivelNa = rodada + (jogo.configuracao?.carenciaOfertaMulta ?? 1);
  const risco = preverMulta(jogo, jogador.id, mercado.indice, elegivelNa);
  if (!risco.valorCentavos) return;
  const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
  let melhor: { oferta: OfertaMercado; reducao: number } | undefined;
  for (const id of risco.titulos.slice(0, 6)) {
    const titulo = titulos.get(id)!;
    const ofertadas = (jogo.ordens ?? []).filter((ordem) => ordem.autorId === jogador.id &&
      ordem.produto === "COTA" && ordem.lado === "VENDA" && ordem.tituloId === id).reduce((soma, ordem) => soma + ordem.quantidade, 0);
    const livres = (cotas(titulo)[jogador.id] ?? 0) - ofertadas;
    if (livres <= 0) continue;
    const base = { produto: "COTA", lado: "VENDA", tituloId: id, acompanharReferencia: true } as const;
    const referencia = referenciaOrdem(jogo, { ...base, quantidade: 1, precoCentavos: 1 }, mercado, titulos);
    if (!referencia) continue;
    const simulada: Ordem = { ...base, id: -1, autorId: jogador.id, precoCentavos: referencia, quantidade: livres,
      rodadaPublicacao: rodada, proporcaoReferencia: 1 };
    const hipotetico = { ...jogo, ordens: [...(jogo.ordens ?? []), simulada] };
    const multa = () => preverMulta(hipotetico, jogador.id, mercado.indice, elegivelNa).valorCentavos;
    const objetivo = multa();
    const reducao = risco.valorCentavos - objetivo;
    if (reducao <= (melhor?.reducao ?? 0)) continue;
    let min = 1;
    let max = livres;
    while (min < max) {
      simulada.quantidade = Math.floor((min + max) / 2);
      if (multa() <= objetivo) max = simulada.quantidade;
      else min = simulada.quantidade + 1;
    }
    melhor = { reducao, oferta: { ...base, quantidade: min, precoCentavos: referencia } };
  }
  return melhor?.oferta;
}

export function comercioDoBot(ctx: ContextoPartida, mercado: Economia, perfil: PerfilBot, disponivel: number,
  controlarMulta: boolean): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
  const ordens = jogo.ordens ?? [];
  const ofertas = (perfil.priorizarTitulos ? [] : ordens).flatMap((ordem) => {
    if (ordem.produto !== "COTA" || ordem.lado !== "VENDA" || ordem.autorId === jogador.id || !ordemVisivel(ordem, jogador.id)) return [];
    const preco = precoOrdem(jogo, ordem, mercado, titulos);
    const ref = referenciaOrdem(jogo, ordem, mercado, titulos);
    if (!ref || !preco || preco > ref * perfil.limiteCompra) return [];
    const titulo = titulos.get(ordem.tituloId!);
    if (!titulo) return [];
    const quantidade = Math.min(perfil.lote, ordem.quantidade, Math.floor(disponivel / (preco * (1 + taxaImposto(jogo, "COTAS", titulo)))));
    return quantidade >= 1 ? [{ ordem, titulo, quantidade, preco, valor: preco / ref }] : [];
  }).sort((a, b) => a.valor - b.valor);
  for (const { ordem, titulo, quantidade, preco } of ofertas.slice(0, 5)) {
    if (controlarMulta && multaComCompra(ctx, titulo, quantidade, mercado) > preco * quantidade * perfil.toleranciaMulta) continue;
    if (podeNegociar(ctx, ordem, [], mercado, titulos)) return { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade };
  }
  const minhas = ordens.filter((ordem) => ordem.autorId === jogador.id && ordem.produto === "COTA");
  if (!perfil.priorizarTitulos && minhas.filter(({ lado }) => lado === "COMPRA").length < 2) {
    const alvo = jogo.titulos.filter((titulo) => titulo.jogadorId !== null && titulo.jogadorId !== jogador.id &&
      (cotas(titulo)[jogador.id] ?? 0) < perfil.lote && !minhas.some((ordem) => ordem.tituloId === titulo.id))
      .sort((a, b) => (b.historico?.chegadas ?? 0) - (a.historico?.chegadas ?? 0)).slice(0, 4);
    for (const titulo of alvo) {
      const oferta = { produto: "COTA", lado: "COMPRA", tituloId: titulo.id, quantidade: perfil.lote, precoCentavos: 1 } as const;
      const ref = referenciaOrdem(jogo, oferta, mercado, titulos);
      if (!ref) continue;
      const precoCentavos = ref * perfil.limiteCompra;
      if (precoCentavos * perfil.lote * 1.1 > disponivel ||
        (controlarMulta && multaComCompra(ctx, titulo, perfil.lote, mercado) > precoCentavos * perfil.lote * perfil.toleranciaMulta)) continue;
      return { tipo: "ORDEM", oferta: { ...oferta, precoCentavos, acompanharReferencia: true } };
    }
  }
  if (!perfil.reterCotas && minhas.filter(({ lado }) => lado === "VENDA").length < 2) {
    const titulo = jogo.titulos.find((item) => (cotas(item)[jogador.id] ?? 0) >= Math.max(800, perfil.lote) &&
      !minhas.some((ordem) => ordem.tituloId === item.id));
    if (titulo) {
      const oferta = { produto: "COTA", lado: "VENDA", tituloId: titulo.id, quantidade: perfil.lote, precoCentavos: 1 } as const;
      const ref = referenciaOrdem(jogo, oferta, mercado, titulos);
      if (ref) return { tipo: "ORDEM", oferta: { ...oferta, precoCentavos: ref * .99, acompanharReferencia: true } };
    }
  }
}

export function obraDoBot(ctx: ContextoPartida, mercado: Economia, perfil: PerfilBot, disponivel: number): Titulo | undefined {
  const { jogo, jogador } = ctx;
  if (!perfil.obras) return;
  const construtora = jogo.titulos.find((titulo) => subtipo(titulo) === "CONSTRUCAO" && titulo.nivel === 1 && titulo.jogadorId !== null)
    ?? jogo.titulos.find((titulo) => subtipo(titulo) === "CONSTRUCAO" && titulo.nivel === 1);
  const tarifa = construtora?.taxaCentavos ?? 5_000;
  return jogo.titulos.filter((item) => item.jogadorId === jogador.id && geografico(item) &&
    (cotas(item)[jogador.id] ?? 0) >= 500 && contagemCasas(item)[0] < perfil.obras &&
    (tarifa + adicionalConstrucao(item.valorCentavos, 1)) * mercado.indice * 1.2 < disponivel)
    .sort((a, b) => ((b.historico?.chegadas ?? 0) + 1) * aluguel(jogo, b, mercado) / (b.casas + 1) -
      ((a.historico?.chegadas ?? 0) + 1) * aluguel(jogo, a, mercado) / (a.casas + 1))[0];
}
