import { bloqueiaCasasDoBancoPorCompanhia, camposDeTitulo, configuracaoPadrao, periodosJuros, regrasDeTitulo, regrasMercadoPadrao, regrasNumericas, regrasBooleanas, modosNiveisAtaque, valorRegraDeTitulo,
  type Configuracao, type MudancaRegra } from "@core";
import type { JogoRecord } from "../../types.ts";
import { catalogo } from "../catalogo.ts";
import { jurosPorMinuto } from "../partida/carteira.ts";
import { exigir, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { validarImpostos, validarPausaTurno, validarRegrasMercado } from "./configuracao.ts";
import { rodadaParaCandidatura } from "./olimpiadas.ts";
import { economia } from "./economia.ts";

function conferirNumero(valor: number, minimo: number, maximo: number, inteiro: boolean): void {
  exigir(Number.isFinite(valor) && valor >= minimo && valor <= maximo && (!inteiro || Number.isInteger(valor)),
    Number.isFinite(maximo) ? `informe um valor ${inteiro ? "inteiro " : ""}entre ${minimo} e ${maximo}` :
      `informe um valor finito a partir de ${minimo}`);
}

export function validarRegra(jogo: JogoRecord, regra?: MudancaRegra): MudancaRegra {
  exigir(regra && typeof regra === "object", "selecione a regra a alterar");
  switch (regra.tipo) {
    case "NUMERO": {
      exigir(Object.hasOwn(regrasNumericas, regra.campo), "regra numérica inválida");
      const definicao = regrasNumericas[regra.campo];
      const config = jogo.configuracao ?? configuracaoPadrao;
      const minimo = regra.campo === "limiteInflacao" ? Math.max(0, config.metaInflacao) : definicao.minimo;
      const maximo = definicao.maximo ?? Infinity;
      conferirNumero(regra.valor, minimo, maximo, definicao.unidade !== "%" &&
        !["baseAluguelExponencial", "baseAluguelLogaritmico", "multiplicadorNiveisAluguel"].includes(regra.campo));
      return { tipo: "NUMERO", campo: regra.campo, valor: regra.valor };
    }
    case "OPCAO":
      exigir(Object.hasOwn(regrasBooleanas, regra.campo) && typeof regra.valor === "boolean", "opção inválida");
      return { tipo: "OPCAO", campo: regra.campo, valor: regra.valor };
    case "NIVEIS_ATAQUE":
      exigir(Object.hasOwn(modosNiveisAtaque, regra.valor), "regra de níveis de ataque inválida");
      return { tipo: "NIVEIS_ATAQUE", valor: regra.valor };
    case "ALUGUEL":
      exigir(regra.valor === "LOGARITMICO" || regra.valor === "EXPONENCIAL", "fórmula de aluguel inválida");
      return { tipo: "ALUGUEL", valor: regra.valor };
    case "PAUSA_TURNO": return { tipo: "PAUSA_TURNO", valor: validarPausaTurno(regra.valor) };
    case "PERIODICIDADE":
      exigir(Object.hasOwn(periodosJuros, regra.valor), "periodicidade de juros inválida");
      return { tipo: "PERIODICIDADE", valor: regra.valor };
    case "MERCADO": return { tipo: "MERCADO", valor: validarRegrasMercado(regra.valor) };
    case "CASAS_DO_BANCO":
      exigir(typeof regra.valor === "boolean", "selecione se a construção avulsa pelo banco nos níveis com dono deve ser bloqueada");
      return { tipo: "CASAS_DO_BANCO", valor: regra.valor };
    case "IMPOSTOS": {
      const impostos = validarImpostos(regra.valor);
      exigir(impostos, "informe as alíquotas de imposto");
      return { tipo: "IMPOSTOS", valor: impostos };
    }
    case "TITULO": {
      exigir(Number.isSafeInteger(regra.tituloId), "título inválido");
      const titulo = tituloPorId(jogo, regra.tituloId);
      exigir(camposDeTitulo(catalogo.get(titulo.tituloBaseId)).includes(regra.campo), "campo indisponível para este título");
      const definicao = regrasDeTitulo[regra.campo];
      conferirNumero(regra.valor, 0, definicao.maximo, definicao.unidade === "centavos");
      return { tipo: "TITULO", tituloId: titulo.id, campo: regra.campo, valor: regra.valor };
    }
    default: exigir(false, "regra indisponível durante a partida");
  }
}

export function chaveRegra(regra: MudancaRegra): string {
  if (regra.tipo === "TITULO") return `${regra.tipo}:${regra.tituloId}:${regra.campo}`;
  if (regra.tipo === "OPCAO") return regra.campo;
  if (regra.tipo !== "NUMERO") return regra.tipo;
  return regra.campo === "metaInflacao" || regra.campo === "limiteInflacao" ? "INFLACAO" : regra.campo;
}

export function regraAnterior(jogo: JogoRecord, regra: MudancaRegra): MudancaRegra | undefined {
  const config = jogo.configuracao ?? configuracaoPadrao;
  switch (regra.tipo) {
    case "NUMERO":
      return { ...regra, valor: config[regra.campo] ?? configuracaoPadrao[regra.campo] ?? 0 };
    case "OPCAO": return { ...regra, valor: config[regra.campo] ?? configuracaoPadrao[regra.campo] ?? false };
    case "NIVEIS_ATAQUE": return { ...regra, valor: config.regraNiveisAtaque ?? "IGNORAR" };
    case "ALUGUEL": return { ...regra, valor: config.aluguel };
    case "PAUSA_TURNO": return { ...regra, valor: config.pausaTurno ?? null };
    case "PERIODICIDADE": return { ...regra, valor: config.periodicidadeJuros ?? configuracaoPadrao.periodicidadeJuros };
    case "MERCADO": return { ...regra, valor: config.mercado ?? regrasMercadoPadrao };
    case "CASAS_DO_BANCO": return { ...regra, valor: bloqueiaCasasDoBancoPorCompanhia(config) };
    case "IMPOSTOS": return { ...regra, valor: config.impostos ?? {} };
    case "TITULO": {
      const titulo = tituloPorId(jogo, regra.tituloId);
      const anterior = valorRegraDeTitulo(titulo, regra.campo, catalogo.get(titulo.tituloBaseId));
      return anterior === undefined ? undefined : { ...regra, valor: anterior };
    }
  }
}

export function definirRegraDaConfiguracao(config: Configuracao, regra: Exclude<MudancaRegra, { tipo: "TITULO" }>): void {
  switch (regra.tipo) {
    case "NUMERO":
      config[regra.campo] = regra.valor;
      if (regra.campo === "metaInflacao") config.limiteInflacao = Math.max(config.limiteInflacao, regra.valor);
      break;
    case "OPCAO": config[regra.campo] = regra.valor; break;
    case "NIVEIS_ATAQUE": config.regraNiveisAtaque = regra.valor; break;
    case "ALUGUEL": config.aluguel = regra.valor; break;
    case "PAUSA_TURNO": config.pausaTurno = regra.valor; break;
    case "PERIODICIDADE": config.periodicidadeJuros = regra.valor; break;
    case "MERCADO": config.mercado = regra.valor; break;
    case "CASAS_DO_BANCO": config.bloquearCasasDoBancoPorCompanhia = regra.valor; break;
    case "IMPOSTOS": config.impostos = regra.valor; break;
  }
}

export function aplicarRegra(ctx: ContextoPartida, regra: MudancaRegra): void {
  const { jogo, agora } = ctx;
  if (["TITULO", "ALUGUEL", "NIVEIS_ATAQUE", "MERCADO", "CASAS_DO_BANCO", "IMPOSTOS", "PERIODICIDADE"].includes(regra.tipo) ||
      (regra.tipo === "NUMERO" && ["cotasParaBalcao", "fatorNiveisAtaque", "percentualPedagio", "percentualAluguel", "percentualCasa",
        "percentualDefesa", "precoAtaquePorNivelCentavos", "baseAluguelExponencial", "baseAluguelLogaritmico",
        "multiplicadorNiveisAluguel", "ajusteJurosPercentual"].includes(regra.campo))) {
    for (const bot of jogo.jogadores) {
      if (!bot.bot) continue;
      // Só o autor retira suas próprias ofertas no próximo passo. Ignora propostas recebidas.
      bot.revisarOrdensBot = (jogo.ordens ?? []).filter(o => o.autorId === bot.id &&
        (o.troca || (o.produto === "COTA" && o.lado === "COMPRA") ||
          ["CASA", "ATAQUE", "DEFESA", "DADO"].includes(o.produto))).map(o => o.id);
      delete bot.testesPrecoBot;
      if (bot.negociacoesBot) bot.negociacoesBot = bot.negociacoesBot.filter(n => n.tipo === "ACEITE" || n.tipo === "RECUSA");
    }
    delete jogo.precosBots;
  }
  if (regra.tipo === "TITULO") {
    tituloPorId(jogo, regra.tituloId)[regra.campo] = regra.campo === "repasse" ? regra.valor / 100 : regra.valor;
    if (regra.campo === "valorCentavos") jogo.revisaoMapa = (jogo.revisaoMapa ?? jogo.titulos[0]?.id ?? 0) + 1;
    return;
  }

  const config: Configuracao = { ...configuracaoPadrao, ...jogo.configuracao };
  const camposDeJuros = ["ajusteJurosPercentual", "intervaloJurosSazonais", "adicionalJurosSazonais", "carenciaJurosAntigos",
    "adicionalJurosAntigos", "tetoJurosAntigos"];
  if (regra.tipo === "PERIODICIDADE" || (regra.tipo === "NUMERO" &&
      (chaveRegra(regra) === "INFLACAO" || camposDeJuros.includes(regra.campo)))) {
    const { juros } = economia(jogo);
    for (const { partida } of jogo.jogadores) {
      if (!partida) continue;
      jurosPorMinuto(jogo, partida, agora, juros);
      if (regra.tipo === "PERIODICIDADE" && regra.valor === "MINUTO" && config.periodicidadeJuros !== "MINUTO") {
        for (const divida of partida.dividas) divida.atualizadoEm = agora;
      }
    }
  }
  if ((regra.tipo === "OPCAO" && regra.campo === "candidaturaOlimpiadas") ||
      (regra.tipo === "NUMERO" && regra.campo === "intervaloOlimpiadas")) {
    jogo.rodadaOlimpicaComprometida = rodadaParaCandidatura(jogo);
  }
  definirRegraDaConfiguracao(config, regra);
  if (regra.tipo === "NUMERO" && regra.campo === "janelaBonusInicio" && jogo.mediasBonusInicio) {
    jogo.mediasBonusInicio = regra.valor > 0 ? jogo.mediasBonusInicio.slice(-regra.valor) : undefined;
  }
  if (regra.tipo === "OPCAO" && regra.campo === "beneficioComArrecadacao" && regra.valor) {
    jogo.tesouroSocial ??= config.saldoInicialTesouroSocialCentavos ?? 0;
  }
  jogo.configuracao = config;
  if (regra.tipo === "OPCAO" && regra.campo === "indiceComReservas") {
    const medidas = economia(jogo);
    jogo.mediaAnterior = medidas.mediaMonetariaCentavos ?? medidas.mediaCentavos;
    jogo.mediasBonusInicio = undefined;
  }
}
