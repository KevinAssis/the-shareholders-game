import { describe, expect, it } from "vitest";
import { alertaDePedagio, configuracaoPadrao, previaEconomica, type Titulo } from "@core";
import { catalogo } from "../catalogo.ts";

describe("prévia dos valores da partida", () => {
  it("calcula a progressão por quantidade e nível para cada fórmula de aluguel", () => {
    const config = { ...configuracaoPadrao, aluguel: "EXPONENCIAL" as const, baseAluguelExponencial: 2,
      percentualAluguel: 20, multiplicadorNiveisAluguel: 2,
      valor: { minimo: 100_000, media: 100_000, maximo: 100_000, desvio: 0 } };
    const exponencial = previaEconomica(config);
    const logaritmica = previaEconomica({ ...config, aluguel: "LOGARITMICO" }, { casas: 6 });
    expect(exponencial.quantidades).toEqual([1, 2, 3, 4, 5]);
    expect(exponencial.progressaoAluguel.find(linha => linha.nivel === 2)?.faixas.map(faixa => faixa.media))
      .toEqual([80_000, 320_000, 1_280_000, 5_120_000, 20_480_000]);
    expect(logaritmica.quantidades.at(-1)).toBe(6);
    expect(logaritmica.progressaoAluguel.find(linha => linha.nivel === 2)?.faixas.slice(0, 3).map(faixa => faixa.media))
      .toEqual([63_944, 84_378, 97_836]);
  });

  it("usa o percentual do pedágio e capta seu impacto no saldo inicial", () => {
    const config = { ...configuracaoPadrao, saldoInicialCentavos: 2_000_000,
      taxa: { minimo: 900_000, media: 1_000_000, maximo: 1_100_000, desvio: 90_000 } };
    expect(alertaDePedagio(config)?.fracaoMedia).toBeCloseTo(.5);
    expect(alertaDePedagio({ ...config, percentualPedagio: 10 })).toBeUndefined();
    expect(alertaDePedagio({ ...config, quantidadesCompanhias: { tipos: { TRANSPORTE: 0 } } })).toBeUndefined();
    const configComDesconto = { ...config, percentualPedagio: 25 };
    const previa = previaEconomica(configComDesconto);
    const pedagio = previa.linhas.find(linha => linha.id === "pedagio")!.faixa;
    expect(pedagio).toMatchObject({ minimo: 225_000, maximo: 275_000 });
    expect(pedagio.media).toBeCloseTo(250_000, 0);
  });

  it("projeta com o índice e caixa social atuais e detalha o título da votação", () => {
    const tituloBase = { jogoId: 1, posX: 0, posY: 0, jogadorId: null, cor: null,
      casas: 0, defesas: 0, valorCentavos: 15_000 };
    const via: Titulo = { ...tituloBase, id: 1, tituloBaseId: 2, taxaCentavos: 800 };
    const banco: Titulo = { ...tituloBase, id: 2, tituloBaseId: 9, taxaCentavos: 100_000, jogadorId: 7, repasse: .25 };
    const config = { ...configuracaoPadrao, percentualPedagio: 25,
      beneficioComArrecadacao: true, percentualTesouroPorBeneficio: 10 };
    const opcoes = { titulos: [via, banco], bases: catalogo, indice: 1.5, caixaSocial: 10_000 };
    const { linhas } = previaEconomica(config, { ...opcoes, tituloEmVotacao: banco.id });
    const valor = (id: string) => linhas.find(linha => linha.id === id)?.faixa.media;
    expect(valor("pedagio")).toBe(300);
    expect(valor("beneficio")).toBe(1_000);
    expect(valor("beneficioAlvo")).toBe(750);
    expect(valor("beneficioCotistas")).toBe(250);
    const outra = previaEconomica({ ...config, percentualPedagio: 0 }, { ...opcoes, tituloEmVotacao: via.id });
    expect(outra.linhas.find(linha => linha.id === "pedagioAlvo")?.faixa.media).toBe(0);
  });
});
