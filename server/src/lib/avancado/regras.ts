import { bloqueiaCasasDoBancoPorCompanhia, camposDeTitulo, configuracaoPadrao, periodosJuros, regrasDeTitulo, regrasMercadoPadrao, regrasNumericas, valorRegraDeTitulo,
  type Configuracao, type MudancaRegra } from "@core";
import type { JogoRecord } from "../../types.ts";
import { catalogo } from "../catalogo.ts";
import { jurosPorMinuto } from "../partida/carteira.ts";
import { exigir, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { validarImpostos, validarRegrasMercado } from "./configuracao.ts";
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
      const maximo = regra.campo === "metaInflacao" ? config.limiteInflacao : definicao.maximo ?? Infinity;
      conferirNumero(regra.valor, minimo, maximo, definicao.unidade !== "%");
      return { tipo: "NUMERO", campo: regra.campo, valor: regra.valor };
    }
    case "ALUGUEL":
      exigir(regra.valor === "LOGARITMICO" || regra.valor === "EXPONENCIAL", "fórmula de aluguel inválida");
      return { tipo: "ALUGUEL", valor: regra.valor };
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
  if (regra.tipo !== "NUMERO") return regra.tipo;
  return regra.campo === "metaInflacao" || regra.campo === "limiteInflacao" ? "INFLACAO" : regra.campo;
}

export function regraAnterior(jogo: JogoRecord, regra: MudancaRegra): MudancaRegra | undefined {
  const config = jogo.configuracao ?? configuracaoPadrao;
  switch (regra.tipo) {
    case "NUMERO":
      return { ...regra, valor: config[regra.campo] ?? configuracaoPadrao[regra.campo] ?? 0 };
    case "ALUGUEL": return { ...regra, valor: config.aluguel };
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

export function aplicarRegra(ctx: ContextoPartida, regra: MudancaRegra): void {
  const { jogo, agora } = ctx;
  if (regra.tipo === "TITULO") {
    tituloPorId(jogo, regra.tituloId)[regra.campo] = regra.campo === "repasse" ? regra.valor / 100 : regra.valor;
    if (regra.campo === "valorCentavos") jogo.revisaoMapa = (jogo.revisaoMapa ?? jogo.titulos[0]?.id ?? 0) + 1;
    return;
  }

  const config: Configuracao = { ...configuracaoPadrao, ...jogo.configuracao };
  if (regra.tipo === "PERIODICIDADE" || (regra.tipo === "NUMERO" && (chaveRegra(regra) === "INFLACAO" || regra.campo === "intervaloJurosSazonais" || regra.campo === "adicionalJurosSazonais"))) {
    const { juros } = economia(jogo);
    for (const { partida } of jogo.jogadores) {
      if (!partida) continue;
      jurosPorMinuto(jogo, partida, agora, juros);
      if (regra.tipo === "PERIODICIDADE" && regra.valor === "MINUTO" && config.periodicidadeJuros !== "MINUTO") {
        for (const divida of partida.dividas) divida.atualizadoEm = agora;
      }
    }
  }
  switch (regra.tipo) {
    case "NUMERO": config[regra.campo] = regra.valor; break;
    case "ALUGUEL": config.aluguel = regra.valor; break;
    case "PERIODICIDADE": config.periodicidadeJuros = regra.valor; break;
    case "MERCADO": config.mercado = regra.valor; break;
    case "CASAS_DO_BANCO": config.bloquearCasasDoBancoPorCompanhia = regra.valor; break;
    case "IMPOSTOS": config.impostos = regra.valor; break;
  }
  jogo.configuracao = config;
}
