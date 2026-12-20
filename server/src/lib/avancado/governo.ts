import { duracaoTroca } from "@core";
import { saldoInicialDaPartida, valorLiquidacaoPeloCusto, type MudancaRegra, type Patrimonio, type Voto } from "@core";
import type { JogoRecord } from "../../types.ts";
import { creditar, extrato, aplicarJurosDaPartida, jurosPorMinuto, valorArrecadavelDoBanco } from "../partida/carteira.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "../partida/estado.ts";
import { pagarAlugueisVinculados, registrarVenda } from "./historicoTitulos.ts";
import { arrecadarNoTesouroSocial, cotas, economia, FRACOES, patrimonioTitulo } from "./economia.ts";
import { aplicarMultas } from "./antimonopolio.ts";
import { lembrarExpiracao, proximoRegistro } from "./mercado.ts";
import { novoTurno } from "./prazo.ts";
import { turnoDe } from "./movimento.ts";
import { acoesDaVisita } from "./visita.ts";
import { abrirLeilao, fecharLeilao } from "./leiloes.ts";
import { atualizarOperacoes } from "./operacao.ts";
import { abrirOlimpiadas } from "./olimpiadas.ts";
import { aplicarRegra, chaveRegra, regraAnterior, validarRegra } from "./regras.ts";
import { contextoPara } from "./transacoes.ts";

export function patrimonios(jogo: JogoRecord): Patrimonio[] {
  const mercado = economia(jogo);
  const saldoInicial = saldoInicialDaPartida(jogo.configuracao);
  const pessoas = new Map(jogo.jogadores.map((jogador) => {
    const carteira = jogador.partida;
    const saldoCentavos = carteira?.saldoCentavos ?? saldoInicial;
    const dividas = carteira?.dividas ?? [];
    return [jogador.id, {
      jogadorId: jogador.id, saldoCentavos,
      dividasCentavos: dividas.reduce((total, item) => total + item.valorCentavos, 0),
      patrimonioCentavos: saldoCentavos - dividas.reduce((total, item) => total + (item.naoReservadoCentavos ?? 0), 0),
      casas: 0,
    }];
  }));
  for (const jogador of jogo.jogadores) {
    for (const divida of jogador.partida?.dividas ?? []) {
      const credor = pessoas.get(divida.credorId ?? 0);
      if (credor) credor.patrimonioCentavos += divida.valorCentavos;
    }
  }
  for (const titulo of jogo.titulos) {
    const valor = patrimonioTitulo(titulo, mercado);
    for (const [id, quantidade] of Object.entries(cotas(titulo))) {
      const pessoa = pessoas.get(+id);
      if (pessoa) pessoa.patrimonioCentavos += Math.round(valor * quantidade / FRACOES);
    }
    const dono = pessoas.get(titulo.jogadorId ?? 0);
    if (dono) dono.casas += titulo.casas;
  }
  return [...pessoas.values()];
}

export function encerrarTurno(ctx: ContextoPartida): void {
  const turno = turnoDe(ctx, "ENCERRAR");
  const indice = ctx.jogo.jogadores.findIndex((jogador) => jogador.id === turno.jogadorId);
  const proximo = (indice + 1) % ctx.jogo.jogadores.length;
  const visita = acoesDaVisita(ctx);
  avancarTurno(ctx, ctx.jogo.jogadores[proximo].id, proximo === 0);
  if (ctx.jogador.bot === "HIBRIDO" && ctx.jogo.turno!.jogadorId !== ctx.jogador.id) {
    ctx.jogo.turno!.janelaBotId = ctx.jogador.id;
  }
  if (visita && ctx.jogo.jogadores[proximo].id !== ctx.jogador.id) {
    ctx.jogo.turno!.visitaAnterior = { jogadorId: ctx.jogador.id, tituloId: visita.tituloId };
  }
}

export function avancarTurno(ctx: ContextoPartida, jogadorId: number, fimDaRodada: boolean): void {
  const turno = ctx.jogo.turno!;
  const mercado = economia(ctx.jogo);
  if (mercado.periodicidadeJuros !== "RODADA" || fimDaRodada) {
    aplicarJurosDaPartida(ctx.jogo, ctx.agora, mercado);
  }
  if (fimDaRodada) {
    const medidas = economia(ctx.jogo);
    const media = medidas.mediaMonetariaCentavos ?? medidas.mediaCentavos;
    const janela = ctx.jogo.configuracao?.janelaBonusInicio ?? 0;
    if (janela) ctx.jogo.mediasBonusInicio = [...(ctx.jogo.mediasBonusInicio ?? []), media].slice(-janela);
    const saldoInicial = saldoInicialDaPartida(ctx.jogo.configuracao);
    const mediaAnterior = ctx.jogo.mediaAnterior ?? saldoInicial;
    ctx.jogo.inflacao = 100 * (media - mediaAnterior) / Math.max(1, saldoInicial * .01, Math.abs(mediaAnterior));
    ctx.jogo.mediaAnterior = media;
    if (ctx.jogo.ordens) ctx.jogo.ordens = ctx.jogo.ordens.filter(o => {
      if (!o.troca || turno.rodada + 1 - o.rodadaPublicacao! < duracaoTroca) return true;
      lembrarExpiracao(ctx, o);
      return false;
    });
    aplicarMultas(ctx, turno.rodada);
    fecharLeilao(ctx);
    abrirOlimpiadas(ctx.jogo, turno.rodada + 1, ctx);
    abrirLeilao(ctx.jogo, turno.rodada + 1);
    atualizarOperacoes(ctx, turno.rodada + 1);
  }
  ctx.jogo.turno = novoTurno(ctx.jogo.configuracao, jogadorId, turno.rodada + Number(fimDaRodada), ctx.agora);
}

export function liquidar(ctx: ContextoPartida): void {
  const mercado = economia(ctx.jogo);
  for (const jogador of ctx.jogo.jogadores) {
    if (jogador.partida) jurosPorMinuto(ctx.jogo, jogador.partida, ctx.agora, mercado.juros);
  }
  for (const titulo of ctx.jogo.titulos) {
    const preco = ctx.jogo.configuracao?.liquidarObrasPorCusto
      ? valorLiquidacaoPeloCusto(titulo, mercado.indice, ctx.jogo.configuracao)
      : patrimonioTitulo(titulo, mercado);
    for (const [id, partes] of Object.entries(cotas(titulo))) {
      const cotista = contextoPara(ctx, +id);
      const valor = Math.round(preco * partes / FRACOES);
      creditar(cotista, valor, "Venda ao banco na liquidação");
      registrarVenda(cotista, titulo, valor);
    }
    titulo.jogadorId = null;
    titulo.cotas = {};
    titulo.casas = 0;
    titulo.casasPorNivel = undefined;
    delete titulo.custoObrasPorNivel;
    delete titulo.operadorId;
    delete titulo.comissaoOperador;
    titulo.defesas = 0;
    titulo.defesasPorNivel = undefined;
  }
  const pagamentosBanco = new Map<number, { total: number; reservados: number; livres: number; legado: number }>();
  for (const jogador of ctx.jogo.jogadores) {
    const carteira = jogoDoJogador(jogador);
    for (const divida of carteira.dividas) {
      carteira.saldoCentavos -= divida.naoReservadoCentavos ?? 0;
      if (divida.credorId === null) {
        const pagamento = pagamentosBanco.get(jogador.id) ?? { total: 0, reservados: 0, livres: 0, legado: 0 };
        const naoReservado = divida.naoReservadoCentavos ?? 0;
        pagamento.total += divida.valorCentavos;
        pagamento.reservados += divida.valorCentavos - naoReservado;
        pagamento.livres += naoReservado;
        pagamento.legado += divida.valorCentavos - valorArrecadavelDoBanco(divida, divida.valorCentavos);
        pagamentosBanco.set(jogador.id, pagamento);
      } else {
        pagarAlugueisVinculados(ctx, divida, divida.valorCentavos);
        creditar(contextoPara(ctx, divida.credorId), divida.valorCentavos, "Dívida recebida na liquidação", jogador.id);
      }
      extrato(carteira, { tipo: "TRANSFERENCIA", data: ctx.agora, contraparte: divida.credorId,
        saldoDebitadoCentavos: divida.naoReservadoCentavos ?? 0,
        valorCentavos: divida.valorCentavos, motivo: "Quitação na liquidação" });
    }
    carteira.dividas = [];
  }
  for (const jogador of ctx.jogo.jogadores) {
    const pagamento = pagamentosBanco.get(jogador.id);
    if (!pagamento) continue;
    const recebido = pagamento.reservados + Math.min(pagamento.livres,
      Math.max(0, jogoDoJogador(jogador).saldoCentavos + pagamento.livres));
    arrecadarNoTesouroSocial(ctx.jogo, recebido - Math.round(recebido * pagamento.legado / pagamento.total));
  }
  ctx.jogo.placar = patrimonios(ctx.jogo).map((item) => ({
    ...item, nome: ctx.jogo.jogadores.find((jogador) => jogador.id === item.jogadorId)!.nome,
  })).sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos || a.jogadorId - b.jogadorId);
  ctx.jogo.ordens = [];
  ctx.jogo.leilao = undefined;
  ctx.jogo.candidaturasOlimpicas = undefined;
  ctx.jogo.contratosOperacao = undefined;
  ctx.jogo.seguros = [];
  ctx.jogo.encerrado = true;
  for (const proposta of ctx.jogo.votos ?? []) {
    if (proposta.situacao === "ABERTO") proposta.situacao = "REJEITADO";
  }
}

function apurar(ctx: ContextoPartida, voto: Voto): void {
  const total = ctx.jogo.jogadores.filter(({ bot }) => !bot).length;
  const minimo = voto.tipo === "LIQUIDAR" ? Math.floor(total * .6) + 1 : Math.ceil(total * .6);
  if (voto.aFavor.length >= minimo) {
    voto.situacao = "APROVADO";
    if (voto.tipo === "MULTA") ctx.jogo.multa = voto.multiplicador;
    else if (voto.tipo === "REGRA" && voto.regra) aplicarRegra(ctx, voto.regra);
    else if (voto.tipo === "LIQUIDAR") liquidar(ctx);
  } else if (total - voto.contra.length < minimo) {
    voto.situacao = "REJEITADO";
  }
}

export function proporVoto(ctx: ContextoPartida, tipo: Voto["tipo"], multiplicador?: number, mudanca?: MudancaRegra): void {
  exigir(!ctx.jogador.bot, "votação reservada aos jogadores humanos");
  exigir(tipo === "LIQUIDAR" || tipo === "MULTA" || tipo === "REGRA", "tipo de votação inválido");
  exigir(tipo !== "MULTA" || (typeof multiplicador === "number" && Number.isFinite(multiplicador)),
    "informe um multiplicador decimal");
  const regra = tipo === "REGRA" ? validarRegra(ctx.jogo, mudanca) : undefined;
  exigir(!ctx.jogo.votos?.some((voto) => voto.tipo === tipo && voto.situacao === "ABERTO" &&
    (!regra || (voto.regra && chaveRegra(voto.regra) === chaveRegra(regra)))), "já existe proposta aberta para essa regra");
  const anterior = regra && regraAnterior(ctx.jogo, regra);
  const voto: Voto = { id: proximoRegistro(ctx.jogo), autorId: ctx.jogador.id, tipo,
    multiplicador, regra, anterior,
    aFavor: [ctx.jogador.id], contra: [], situacao: "ABERTO" };
  (ctx.jogo.votos ??= []).push(voto);
  apurar(ctx, voto);
}

export function votar(ctx: ContextoPartida, votoId: number, aFavor: boolean): void {
  const voto = ctx.jogo.votos?.find((item) => item.id === votoId);
  exigir(!ctx.jogador.bot && voto?.situacao === "ABERTO" && typeof aFavor === "boolean" && voto.autorId !== ctx.jogador.id, "votação indisponível");
  voto.aFavor = voto.aFavor.filter((id) => id !== ctx.jogador.id);
  voto.contra = voto.contra.filter((id) => id !== ctx.jogador.id);
  (aFavor ? voto.aFavor : voto.contra).push(ctx.jogador.id);
  apurar(ctx, voto);
}
