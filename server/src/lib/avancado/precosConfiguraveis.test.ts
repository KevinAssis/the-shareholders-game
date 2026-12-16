import { describe, expect, it } from "vitest";
import { configuracaoPadrao, precoServicoCompanhia } from "@core";
import { validarConfiguracao } from "./configuracao.ts";

describe("preços configuráveis", () => {
  it("proporciona casa e defesa ao imóvel e ataque apenas ao nível no balcão", () => {
    const config = { ...configuracaoPadrao, percentualCasa: 4, percentualDefesa: 2, precoAtaquePorNivelCentavos: 700 };
    for (const produto of ["CASA", "DEFESA"] as const) {
      const preco = (valor: number) => precoServicoCompanhia(produto, 9000, 1, 3, valor, true, config).precoUnitario;
      expect(preco(40000)).toBe(preco(20000) * 2);
    }
    const ataque = (valor: number) => precoServicoCompanhia("ATAQUE", 9000, 1, 3, valor, true, config).precoUnitario;
    expect(ataque(20000)).toBe(2100);
    expect(ataque(40000)).toBe(2100);
    expect(precoServicoCompanhia("DEFESA", 800, 1, 3, 20000, false, config).precoUnitario).toBe(800);
  });
  it("preserva o cálculo antigo e valida os novos parâmetros", () => {
    expect(precoServicoCompanhia("DEFESA", 3000, 1, 1, 20000, true).precoUnitario).toBe(3000);
    const config = validarConfiguracao({ ...configuracaoPadrao, percentualAluguel: 25, percentualCasa: 7.5, percentualDefesa: 3, precoAtaquePorNivelCentavos: 1000 }, 0);
    expect(config).toMatchObject({ percentualAluguel: 25, percentualCasa: 7.5, percentualDefesa: 3, precoAtaquePorNivelCentavos: 1000 });
    expect(() => validarConfiguracao({ ...configuracaoPadrao, percentualCasa: -1 }, 0)).toThrow();
  });
});

it("atualiza patrimônio e cotação de obras conforme a regra vigente", async () => {
  const { economia, patrimonioTitulo } = await import("./economia.ts");
  const { referenciaOrdem } = await import("./mercado.ts");
  const { validarRegra, aplicarRegra } = await import("./regras.ts");
  const titulo = { id: 1, jogoId: 1, posX: 0, posY: 0, tituloBaseId: 1001, jogadorId: 1,
    casas: 0, defesas: 2, defesasPorNivel: [1, 1, 0, 0, 0] as [number, number, number, number, number], valorCentavos: 20000, cor: null };
  const companhia = { ...titulo, id: 2, tituloBaseId: 4, nivel: 2 as const, defesas: 0 };
  const jogador = { id: 1, nome: "Ana", senhaHash: "", salt: "", jogoId: 1 };
  const jogo = { id: 1, nome: "Teste", dataCriacao: "", ativo: true, propostas: [], jogadores: [jogador], titulos: [titulo, companhia], configuracao: { ...configuracaoPadrao }, turno: { jogadorId: 1, fase: "DADO" as const, rodada: 1, duplas: 0 } };
  const mercado = economia(jogo);
  expect(patrimonioTitulo(titulo, mercado)).toBe(23000);
  const regra = validarRegra(jogo, { tipo: "NUMERO", campo: "percentualDefesa", valor: 20 });
  aplicarRegra({ jogo, jogador, carteira: {} as never, agora: 0 }, regra);
  expect(patrimonioTitulo(titulo, economia(jogo))).toBe(26000);
  const casa = { produto: "CASA" as const, lado: "VENDA" as const, companhiaId: 2, tituloId: 1, precoCentavos: 1, quantidade: 1 };
  aplicarRegra({ jogo, jogador, carteira: {} as never, agora: 0 }, validarRegra(jogo, { tipo: "NUMERO", campo: "percentualCasa", valor: 25 }));
  expect(referenciaOrdem(jogo, casa)).toBe(10000);
});

it("compara preços médios N3 inclusive valores zero e configuração legada", async () => {
  const { compararAtaqueDefesaNivel3, precosNovos } = await import("@core");
  const configuracao = { ...configuracaoPadrao, ...precosNovos };
  expect(compararAtaqueDefesaNivel3(configuracao)).toEqual({ valorTituloCentavos: 25000, ataqueCentavos: 21000, defesaCentavos: 18750 });
  expect(compararAtaqueDefesaNivel3({ ...configuracao, percentualDefesa: 0, precoAtaquePorNivelCentavos: 0 })).toMatchObject({ ataqueCentavos: 0, defesaCentavos: 0 });
  expect(compararAtaqueDefesaNivel3(configuracaoPadrao)).toMatchObject({ ataqueCentavos: 4000, defesaCentavos: 3000 });
  expect(compararAtaqueDefesaNivel3({ ...configuracao, valor: { ...configuracao.valor, media: 100000000 } }).defesaCentavos).toBe(75000000);
});

it("calcula aluguel com peso dos níveis, teto e porcentagem zero", async () => {
  const { calcularAluguel, pesoCasas, limiteValorCentavos } = await import("@core");
  const peso = pesoCasas({ casas: 2, casasPorNivel: [1, 0, 1, 0, 0] });
  expect(peso).toBe(4);
  const config = { ...configuracaoPadrao, aluguel: "EXPONENCIAL" as const, percentualAluguel: 20 };
  expect(calcularAluguel(20000, peso, config)).toBe(Math.round(4000 * 1.75 ** 4));
  expect(calcularAluguel(20000, 100000, config)).toBe(limiteValorCentavos);
  expect(calcularAluguel(20000, 100000, { ...config, percentualAluguel: 0 })).toBe(0);
});

it("permite alterar bases e ponderação dos níveis sem alterar regras antigas", async () => {
  const { pesoNivelAluguel, pesoCasasAluguel, calcularAluguel } = await import("@core");
  const { validarRegra } = await import("./regras.ts");
  const antiga = { ...configuracaoPadrao, aluguel: "EXPONENCIAL" as const };
  const titulo = { casas: 2, casasPorNivel: [0, 0, 1, 0, 1] as [number, number, number, number, number] };
  expect(pesoCasasAluguel(titulo, antiga)).toBe(8);
  expect(pesoCasasAluguel(titulo, { multiplicadorNiveisAluguel: 2 })).toBe(20);
  expect(pesoNivelAluguel(4, { multiplicadorNiveisAluguel: 2 })).toBe(8);
  expect(calcularAluguel(1000, 2, { ...antiga, baseAluguelExponencial: 2.5 })).toBe(625);
  expect(calcularAluguel(1000, 3, { ...antiga, aluguel: "LOGARITMICO", baseAluguelLogaritmico: 2 })).toBe(500);
  const jogo = { configuracao: antiga } as never;
  expect(validarRegra(jogo, { tipo: "NUMERO", campo: "baseAluguelExponencial", valor: 2.5 }).valor).toBe(2.5);
  expect(() => validarRegra(jogo, { tipo: "NUMERO", campo: "baseAluguelLogaritmico", valor: 1 })).toThrow();
  expect(() => validarRegra(jogo, { tipo: "NUMERO", campo: "multiplicadorNiveisAluguel", valor: 11 })).toThrow();
});
