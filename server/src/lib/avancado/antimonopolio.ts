import { configuracaoPadrao, type SubtipoTitulo } from "@core";
import type { JogoRecord } from "../../types.ts";
import { cobrar, creditar } from "../partida/carteira.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { cotas, economia, FRACOES } from "./economia.ts";
import { adjacencias } from "./grade.ts";
import { precoJusto, precoOrdem, referenciaOrdem, rodadaElegivelMulta } from "./mercado.ts";
import { contextoPara } from "./transacoes.ts";

function prepararAnalise(jogo: JogoRecord, rodada: number) {
  const totais = new Map<SubtipoTitulo, number>();
  const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
  for (const titulo of jogo.titulos) {
    const categoria = subtipo(titulo);
    if (!categoria || categoria === "INICIO" || categoria === "DETENCAO") continue;
    const quantidade = Object.values(cotas(titulo)).reduce((soma, n) => soma + n, 0);
    totais.set(categoria, (totais.get(categoria) ?? 0) + quantidade);
  }
  const protegidas = new Map<number, Map<number, number>>();
  const mercado = economia(jogo);
  for (const ordem of jogo.ordens ?? []) {
    const elegivelDesde = rodadaElegivelMulta(jogo, ordem);
    if (elegivelDesde === undefined || rodada < elegivelDesde || ordem.tituloId === undefined) continue;
    const referencia = referenciaOrdem(jogo, ordem, mercado, titulos);
    if (!precoJusto(jogo, ordem, referencia, precoOrdem(jogo, ordem, mercado, titulos))) continue;
    const cedidas = protegidas.get(ordem.autorId) ?? new Map<number, number>();
    cedidas.set(ordem.tituloId, (cedidas.get(ordem.tituloId) ?? 0) + ordem.quantidade);
    protegidas.set(ordem.autorId, cedidas);
  }
  return { totais, protegidas, vizinhas: undefined as number[][] | undefined };
}

function* calcularIncidencias(jogo: JogoRecord, jogadorId: number, dados: ReturnType<typeof prepararAnalise>) {
  const config = jogo.configuracao ?? configuracaoPadrao;
  const porCompanhia = new Map<SubtipoTitulo, { quantidade: number; titulos: number[] }>();
  const cidades = new Map<number, number>();
  const cedidas = dados.protegidas.get(jogadorId);
  let cotasUrbanas = 0;
  for (const [i, titulo] of jogo.titulos.entries()) {
    const expostas = (cotas(titulo)[jogadorId] ?? 0) - (cedidas?.get(titulo.id) ?? 0);
    if (expostas <= 0) continue;
    const categoria = subtipo(titulo);
    if (categoria && dados.totais.has(categoria)) {
      const grupo = porCompanhia.get(categoria) ?? { quantidade: 0, titulos: [] };
      grupo.quantidade += expostas;
      grupo.titulos.push(titulo.id);
      porCompanhia.set(categoria, grupo);
    }
    if (geografico(titulo)) {
      cidades.set(i, expostas);
      cotasUrbanas += expostas;
    }
  }
  for (const [categoria, grupo] of porCompanhia) {
    const excesso = grupo.quantidade / dados.totais.get(categoria)! - config.monopolio / 100;
    if (excesso > 0) yield { titulos: grupo.titulos, base: 20_000 * excesso, motivo: `Multa antimonopólio · ${categoria}` };
  }
  if (cotasUrbanas <= config.cidadesAdjacentes * FRACOES) return;
  const vizinhas = dados.vizinhas ??= adjacencias(jogo.titulos);
  while (cidades.size) {
    const origem = cidades.keys().next().value!;
    const fila = [origem];
    let quantidade = cidades.get(origem)!;
    cidades.delete(origem);
    for (let i = 0; i < fila.length; i++) {
      for (const vizinha of vizinhas[fila[i]]) {
        const expostas = cidades.get(vizinha);
        if (expostas === undefined) continue;
        quantidade += expostas;
        cidades.delete(vizinha);
        fila.push(vizinha);
      }
    }
    const excesso = quantidade / FRACOES - config.cidadesAdjacentes;
    if (excesso > 0) yield { titulos: fila.map((i) => jogo.titulos[i].id), base: excesso * 2_500, motivo: "Multa antimonopólio · cidades adjacentes" };
  }
}

function valorDaMulta(jogo: JogoRecord, base: number, indice: number): number {
  const bruto = base * (jogo.multa ?? 1) * indice;
  return Math.round(Math.max(-1_000_000_000, Math.min(1_000_000_000, bruto)));
}

export function titulosEmRiscoDeMulta(jogo: JogoRecord, jogadorId: number, indice: number): number[] {
  return preverMulta(jogo, jogadorId, indice).titulos;
}

export function preverMulta(jogo: JogoRecord, jogadorId: number, indice: number, rodada = jogo.turno?.rodada) {
  if (rodada === undefined || jogo.encerrado || (jogo.multa ?? 1) <= 0) return { valorCentavos: 0, titulos: [] as number[] };
  const ids: number[] = [];
  let valorCentavos = 0;
  const dados = prepararAnalise(jogo, rodada);
  for (const { base, titulos } of calcularIncidencias(jogo, jogadorId, dados)) {
    const valor = valorDaMulta(jogo, base, indice);
    if (valor > 0) {
      ids.push(...titulos);
      valorCentavos += valor;
    }
  }
  return { valorCentavos, titulos: ids };
}

export function aplicarMultas(ctx: ContextoPartida, rodada: number): void {
  const { jogo } = ctx;
  const dados = prepararAnalise(jogo, rodada);
  for (const ordem of jogo.ordens ?? []) {
    // Ordens antigas começam a carência no primeiro fechamento com a regra em vigor.
    if (rodadaElegivelMulta(jogo, ordem) !== undefined) ordem.rodadaPublicacao ??= rodada;
  }
  for (const jogador of jogo.jogadores) {
    const alvo = contextoPara(ctx, jogador.id);
    for (const { base, motivo } of calcularIncidencias(jogo, jogador.id, dados)) {
      const valor = valorDaMulta(jogo, base, economia(jogo).indice);
      if (valor > 0) cobrar(alvo, null, valor, motivo, false);
      if (valor < 0) creditar(alvo, -valor, motivo);
    }
  }
}
