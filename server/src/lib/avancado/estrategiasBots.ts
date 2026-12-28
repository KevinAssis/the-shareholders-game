import { adicionalConstrucao, contagemCasas, saldoInicialDaPartida, valorLoteMercado, type AcaoPartida, type Economia, type NivelBot, type OfertaMercado,
  type Ordem, type Titulo } from "@core";

import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { preverMulta } from "./antimonopolio.ts";
import { aluguel, cotas, FRACOES, taxaImposto } from "./economia.ts";
import { cotasAnunciadas, ordemVisivel, podeNegociar, precoOrdem, referenciaOrdem } from "./mercado.ts";
import { orcamentoDeInvestimento, liquidando } from "./adaptacaoBot.ts";
import { cotasParaAbrirBalcao, cotasParaManterBalcao, estimarAcessoBalcao } from "./balcaoBot.ts";
import { custoObraBot, orcamentosConstrucao, type ParametrosRetorno } from "./retornoBot.ts";
import { valorCotaBot } from "./investimentoBot.ts";
import { saldoDisponivel } from "../partida/carteira.ts";

export type PerfilBot = {
  pesos?: import("./estrategista.ts").Pesos;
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
  fracaoParaCotas?: number;
  reterCotas?: boolean;
  jurosMinimosPagamento?: number;
  comprarAntesDeRolar?: boolean;
  priorizarCidades?: boolean;
};

const planejador: PerfilBot = {
  taticas: true, reserva: .10, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.25,
  retorno: { lotes: [1, 2, 3, 5], horizonte: 10, valorDivida: .06 }, rotaEconomica: true, limiteFianca: .09,
};

export const perfisBots: Partial<Record<NivelBot, PerfilBot>> = {
  ESTRATEGISTA: { ...planejador, comprarAntesDeRolar: true },
  INVESTIDOR: { reserva: .18, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.18 },
  NEGOCIADOR: { ...planejador, reserva: .16, lote: 200, limiteCompra: 1.04, toleranciaMulta: .02, lance: 1.16, comprarAntesDeRolar: true },
  PRUDENTE: { reserva: .52, lote: 80, limiteCompra: .96, toleranciaMulta: .006, obras: 3, lance: 1.01 },
  EXPANSAO: { reserva: .08, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 9, lance: 1.28 },
  OBRAS: { reserva: .18, lote: 60, limiteCompra: .94, toleranciaMulta: .045, obras: 14, lance: 1.12 },
  RETORNO: { ...planejador, retorno: { lotes: [1, 2, 3, 5], horizonte: 8 }, obrasPorTurno: 2, reserva: .15, lote: 100, limiteCompra: 1.02, toleranciaMulta: .045, obras: 7, lance: 1.18 },
  PLANEJADOR: planejador,
  FOCO_TITULOS: { ...planejador, priorizarTitulos: true, fracaoParaCotas: .10, obrasPorTurno: 2, comprarAntesDeRolar: true },
};

export function custoLance(ctx: ContextoPartida) {
  const leilao = ctx.jogo.leilao;
  const valor = leilao?.lances.find(l => l.jogadorId === ctx.jogador.id)?.valorCentavos;
  if (!valor) return 0;
  const titulo = ctx.jogo.titulos.find(t => t.id === leilao?.tituloId);
  return valor + Math.round(valor * taxaImposto(ctx.jogo, "COMPRA_TITULO", titulo));
}

export function lanceDoBot(ctx: ContextoPartida, mercado: Economia, perfil: PerfilBot, disponivel: number,
  controlarMulta: boolean, cidadesPrimeiro = false): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const leilao = jogo.leilao;
  if (!leilao || leilao.rodada !== jogo.turno?.rodada || leilao.lances.some(l => l.jogadorId === jogador.id)) return;
  const titulo = jogo.titulos.find(t => t.id === leilao.tituloId);
  if (!titulo || titulo.jogadorId !== null || (cidadesPrimeiro && !geografico(titulo))) return;
  const taxa = taxaImposto(jogo, "COMPRA_TITULO", titulo);
  const teto = liquidando(ctx) ? 1 : geografico(titulo) ? 1.5 : 1.32;
  const valorCentavos = Math.min(Math.ceil(leilao.minimoCentavos * perfil.lance),
    Math.floor(leilao.minimoCentavos * teto / (1 + taxa)),
    Math.floor(disponivel / (1 + taxa)));
  if (valorCentavos < leilao.minimoCentavos ||
    (controlarMulta && multaComCompra(ctx, titulo, FRACOES, mercado) > valorCentavos * perfil.toleranciaMulta)) return;
  return { tipo: "LANCE_LEILAO", tituloId: titulo.id, valorCentavos };
}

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
    const ofertadas = cotasAnunciadas(jogo, id, jogador.id);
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
  const negociador = jogador.bot === "NEGOCIADOR";
  const hibrido = jogador.bot === "HIBRIDO";
  const horizonte = liquidando(ctx) ? 1 : perfil.retorno?.horizonte ?? 8;
  const valorDoBalcao = estimarAcessoBalcao(ctx, mercado, disponivel, horizonte);
  if (negociador || hibrido || perfil.priorizarTitulos) {
    const antiga = ordens.find(o => {
      if (o.autorId !== jogador.id || o.produto !== "COTA" || o.troca || (o.lado !== "COMPRA" && !o.destinatarios?.length)) return false;
      const alvo = titulos.get(o.tituloId!);
      const faltam = alvo && cotasParaAbrirBalcao(ctx, alvo);
      return (faltam !== undefined && faltam > o.quantidade) ||
        jogo.turno!.rodada - (o.rodadaPublicacao ?? 0) >= (faltam ? 5 : 3);
    });
    if (antiga) return { tipo: "CANCELAR_ORDEM", ordemId: antiga.id };
  }
  if (!perfil.reterCotas) {
    const inicial = saldoInicialDaPartida(jogo.configuracao);
    const caixaBaixo = disponivel < inicial * .15;
    const compras = ordens.flatMap(ordem => {
      if (ordem.produto !== "COTA" || ordem.lado !== "COMPRA" || !ordemVisivel(ordem, jogador.id) || ordem.autorId === jogador.id) return [];
      const titulo = titulos.get(ordem.tituloId!);
      if (!titulo) return [];
      const partes = cotas(titulo);
      const livres = (partes[jogador.id] ?? 0) - cotasAnunciadas(jogo, titulo.id, jogador.id);
      const manter = Math.max(titulo.jogadorId === jogador.id ? 600 : 100, cotasParaManterBalcao(ctx, titulo, jogador.id));
      if (livres <= manter) return [];
      const preco = precoOrdem(jogo, ordem, mercado, titulos);
      const ref = referenciaOrdem(jogo, ordem, mercado, titulos);
      const valor = valorCotaBot(jogo, mercado, titulo, jogador.id, horizonte);
      const piso = caixaBaixo && !titulo.casas ? .94 : .99;
      if (!ref || !preco || preco < ref * .85) return [];
      const pedido = Math.max(preco, ref * piso, caixaBaixo && !titulo.casas ? 0 : valor * (caixaBaixo ? .95 : 1));
      const comprador = jogo.jogadores.find(p => p.id === ordem.autorId);
      if (!comprador?.partida) return [];
      // Evita consumir a reserva de outro bot para atender a uma ordem antiga.
      const reserva = comprador.bot ? Math.max(.25, perfisBots[comprador.bot]?.reserva ?? 0) : 0;
      const saldo = orcamentoDeInvestimento({ ...ctx, jogador: comprador, carteira: comprador.partida }, mercado, Math.ceil(inicial * reserva), 4, false);
      const taxa = taxaImposto(jogo, "COTAS", titulo);
      let quantidade = Math.min(ordem.quantidade, livres - manter, Math.floor(saldo / (pedido * (1 + taxa))));
      while (quantidade > 0) {
        const lote = valorLoteMercado(pedido, quantidade);
        if (lote + Math.round(lote * taxa) <= saldo) break;
        quantidade--;
      }
      if (quantidade <= 0) return [];
      return [{ ordem, quantidade, preco, pedido, premio: preco / ref }];
    }).sort((a, b) => b.premio - a.premio || a.ordem.id - b.ordem.id);
    for (const { ordem, quantidade, preco, pedido } of compras) {
      if (!podeNegociar(ctx, ordem, [], mercado, titulos)) continue;
      if (preco >= pedido) return { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade };
      if ((negociador || hibrido) && !ordens.some(o => o.autorId === jogador.id && o.produto === "COTA" && o.lado === "VENDA" &&
        o.tituloId === ordem.tituloId)) {
        // Uma contraproposta acima do lance atual, com piso fixo e visível só ao comprador.
        return { tipo: "ORDEM", oferta: { produto: "COTA", lado: "VENDA", tituloId: ordem.tituloId,
          precoCentavos: pedido, quantidade, destinatarios: [ordem.autorId], contrapropostaDeId: ordem.id } };
      }
    }
  }
  const minhas = ordens.filter(ordem => ordem.autorId === jogador.id && ordem.produto === "COTA" && !ordem.troca);
  const comprasAbertas = minhas.filter(o => o.lado === "COMPRA");
  const baseCotas = perfil.priorizarTitulos
    ? Math.min(disponivel, saldoDisponivel(ctx) - saldoInicialDaPartida(jogo.configuracao) * perfil.reserva - custoLance(ctx))
    : disponivel;
  const verbaCotas = Math.max(0, baseCotas * (perfil.fracaoParaCotas ?? .35) - comprasAbertas.reduce((s, o) => {
    const alvo = titulos.get(o.tituloId!);
    return s + precoOrdem(jogo, o, mercado, titulos) * o.quantidade * (1 + taxaImposto(jogo, "COTAS", alvo));
  }, 0));
  const compraElegivel = (titulo: Titulo) => {
    const tipo = subtipo(titulo);
    return !perfil.priorizarTitulos || tipo === "CONSTRUCAO" || tipo === "COMBUSTIVEL";
  };
  const loteMaximo = negociador || hibrido ? 400 : Math.max(perfil.lote, 200);
  const ofertas = (verbaCotas > 0 ? ordens : []).flatMap((ordem) => {
    if (ordem.troca || ordem.produto !== "COTA" || ordem.lado !== "VENDA" || ordem.autorId === jogador.id || !ordemVisivel(ordem, jogador.id)) return [];
    const titulo = titulos.get(ordem.tituloId!);
    if (!titulo || !compraElegivel(titulo)) return [];
    const preco = precoOrdem(jogo, ordem, mercado, titulos);
    const ref = referenciaOrdem(jogo, ordem, mercado, titulos);
    if (!ref || preco <= 0) return [];
    const custo = preco * (1 + taxaImposto(jogo, "COTAS", titulo));
    const suficientes = cotasParaAbrirBalcao(ctx, titulo);
    const maximo = Math.min(ordem.quantidade, Math.max(loteMaximo, suficientes), Math.floor(verbaCotas / custo));
    const acesso = suficientes > 0 && suficientes <= maximo ? valorDoBalcao(titulo) : 0;
    if (perfil.priorizarTitulos && acesso <= 0) return [];
    const quantidade = acesso > 0 ? suficientes : maximo;
    if (quantidade < 1) return [];
    const valor = valorCotaBot(jogo, mercado, titulo, jogador.id, horizonte);
    const ganho = (Math.min(valor, ref * perfil.limiteCompra) - custo) * quantidade + acesso;
    if (ganho <= 0) return [];
    return [{ ordem, titulo, quantidade, preco, ganho }];
  }).sort((a, b) => b.ganho - a.ganho);
  for (const { ordem, titulo, quantidade, preco } of ofertas.slice(0, 5)) {
    if (controlarMulta && multaComCompra(ctx, titulo, quantidade, mercado) > preco * quantidade * perfil.toleranciaMulta) continue;
    if (podeNegociar(ctx, ordem, [], mercado, titulos)) return { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade };
  }
  if (horizonte > 1 && verbaCotas > 0 && comprasAbertas.length < (perfil.priorizarTitulos ? 1 : 2)) {
    const tentativas = new Map(jogador.negociacoesBot?.filter(n => n.tipo === "EXPIRADA" && n.parceiro === jogador.id &&
      jogo.turno!.rodada - n.rodada <= 10).map(n => [n.tituloId, n.proporcao]));
    const candidatos = jogo.titulos.flatMap(titulo => {
      const partes = cotas(titulo)[jogador.id] ?? 0;
      const faltam = cotasParaAbrirBalcao(ctx, titulo);
      if (titulo.jogadorId === null || titulo.jogadorId === jogador.id || (partes >= loteMaximo && !faltam) ||
          minhas.some(ordem => ordem.tituloId === titulo.id)) return [];
      if (perfil.priorizarTitulos && (!faltam || !compraElegivel(titulo))) return [];
      const oferta = { produto: "COTA", lado: "COMPRA", tituloId: titulo.id, quantidade: 1, precoCentavos: 1 } as const;
      const ref = referenciaOrdem(jogo, oferta, mercado, titulos);
      if (!ref) return [];
      const fator = 1 + taxaImposto(jogo, "COTAS", titulo);
      const valor = valorCotaBot(jogo, mercado, titulo, jogador.id, horizonte);
      const maximo = Math.min(FRACOES - partes, Math.max(loteMaximo - partes, faltam), Math.floor(verbaCotas / (ref * fator)));
      const acesso = faltam && faltam <= maximo ? valorDoBalcao(titulo) : 0;
      if (perfil.priorizarTitulos && !acesso) return [];
      if (!acesso && maximo < Math.min(perfil.lote, loteMaximo - partes)) return [];
      const lotes = acesso > 0 ? [faltam] : [maximo, Math.ceil(maximo / 2), perfil.lote];
      return [...new Set(lotes)].flatMap(quantidade => {
        if (quantidade < 1 || quantidade > maximo) return [];
        const bonus = acesso;
        const maxPreco = (valor + bonus / quantidade) / fator;
        const tentativa = tentativas.get(titulo.id);
        const proposta = Math.max(ref + Math.max(0, maxPreco - ref) * .4, ref * (tentativa === undefined ? 0 : tentativa + .03));
        const precoCentavos = Math.min(maxPreco * .995, ref * (bonus > 0 ? 1.25 : perfil.limiteCompra), proposta);
        const ganho = (maxPreco - precoCentavos) * quantidade;
        if (ganho <= 0 || precoCentavos * quantidade * fator > verbaCotas) return [];
        return [{ titulo, oferta: { ...oferta, quantidade, precoCentavos, acompanharReferencia: true }, ganho }];
      });
    }).sort((a, b) => b.ganho - a.ganho);
    for (const { titulo, oferta } of candidatos.slice(0, 8)) {
      if (controlarMulta && multaComCompra(ctx, titulo, oferta.quantidade, mercado) >
          oferta.precoCentavos * oferta.quantidade * perfil.toleranciaMulta) continue;
      return { tipo: "ORDEM", oferta };
    }
  }
  if (!perfil.reterCotas && minhas.filter(({ lado }) => lado === "VENDA").length < 2) {
    const titulo = jogo.titulos.find((item) => (cotas(item)[jogador.id] ?? 0) >= Math.max(800, perfil.lote) &&
      !minhas.some((ordem) => ordem.tituloId === item.id));
    if (titulo && disponivel < saldoInicialDaPartida(jogo.configuracao) * .25) {
      const oferta = { produto: "COTA", lado: "VENDA", tituloId: titulo.id, quantidade: perfil.lote, precoCentavos: 1 } as const;
      const ref = referenciaOrdem(jogo, oferta, mercado, titulos);
      const piso = valorCotaBot(jogo, mercado, titulo, jogador.id, horizonte) * .95;
      if (ref && piso <= ref * 1.1) return { tipo: "ORDEM", oferta: { ...oferta,
        precoCentavos: Math.max(ref * .99, piso), acompanharReferencia: true } };
    }
  }
}

export function obraDoBot(ctx: ContextoPartida, mercado: Economia, perfil: PerfilBot, disponivel: number): Titulo | undefined {
  const { jogo, jogador } = ctx;
  if (!perfil.obras) return;
  const construtora = jogo.titulos.find((titulo) => subtipo(titulo) === "CONSTRUCAO" && titulo.nivel === 1 && titulo.jogadorId !== null)
    ?? jogo.titulos.find((titulo) => subtipo(titulo) === "CONSTRUCAO" && titulo.nivel === 1);
  const tarifa = construtora?.taxaCentavos ?? 5_000;
  const opcao = jogo.configuracao?.percentualCasa === undefined ? undefined : orcamentosConstrucao(ctx).find(o => o.nivel === 1);
  if (!opcao && jogo.configuracao?.percentualCasa !== undefined) return;
  return jogo.titulos.filter((item) => item.jogadorId === jogador.id && geografico(item) &&
    (cotas(item)[jogador.id] ?? 0) >= 500 && contagemCasas(item)[0] < perfil.obras &&
    (opcao ? custoObraBot(ctx, mercado, opcao, item.valorCentavos, 1) :
      (tarifa + adicionalConstrucao(item.valorCentavos, 1)) * mercado.indice * 1.2) < disponivel)
    .sort((a, b) => ((b.historico?.chegadas ?? 0) + 1) * aluguel(jogo, b, mercado) / (b.casas + 1) -
      ((a.historico?.chegadas ?? 0) + 1) * aluguel(jogo, a, mercado) / (a.casas + 1))[0];
}
