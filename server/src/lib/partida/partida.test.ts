import { describe, expect, it } from "vitest";
import { percurso, type Titulo } from "@core";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { atacar, comprarAtaque, construir, defender } from "./companhias.ts";
import { cobrar, aplicarJuros, pagar } from "./carteira.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "./estado.ts";
import { lancarDado } from "./movimento.ts";
import { responderSeguro } from "./seguro.ts";

function cenario() {
  const jogadores: JogadorRecord[] = ["Ana", "Bea", "Caio"].map((nome, i) => ({
    id: i + 2, nome, senhaHash: "", salt: "", jogoId: 1,
  }));
  const jogo: JogoRecord = {
    id: 1, nome: "teste", ativo: true, dataCriacao: "", propostas: [], jogadores, titulos: [],
  };
  const agora = Date.now();
  const contexto = (indice: number): ContextoPartida => ({
    jogo, jogador: jogadores[indice], carteira: jogoDoJogador(jogadores[indice]), agora,
  });
  function titulo(tituloBaseId: number, jogadorId: number | null, nivel?: number): Titulo {
    const item = { id: jogo.titulos.length + 10, tituloBaseId, jogoId: 1, jogadorId, nivel,
      valorCentavos: 10_000, casas: 0, defesas: 0, cor: null, ...percurso[jogo.titulos.length] };
    jogo.titulos.push(item);
    return item;
  }
  return { contexto, titulo };
}

describe("regras que alteram dinheiro e propriedades", () => {
  it("registra a obrigação e os juros e só debita o pagamento parcial", () => {
    const { contexto } = cenario();
    const ana = contexto(0);
    const bea = contexto(1);
    cobrar(ana, bea.jogador.id, 10_000);
    expect(ana.carteira.saldoCentavos).toBe(150_000);
    expect(bea.carteira.saldoCentavos).toBe(150_000);
    aplicarJuros(ana.carteira, ana.agora + 10 * 60_000, 0.0025, "MINUTO");
    const devido = Math.round(10_000 * 1.0025 ** 10);
    pagar(ana, bea.jogador.id, 4_000);
    expect(ana.carteira.saldoCentavos).toBe(146_000);
    expect(ana.carteira.dividas[0].valorCentavos).toBe(devido - 4_000);
    expect(bea.carteira.saldoCentavos).toBe(154_000);
    expect(ana.carteira.extrato?.map(({ saldoDebitadoCentavos }) => saldoDebitadoCentavos)).toEqual([0, 0, 4_000]);
  });

  it("divide a construção com materiais e permite comprar a defesa própria do banco mesmo com outra agência", () => {
    const { contexto, titulo } = cenario();
    const ana = contexto(0);
    const propriedade = titulo(1001, ana.jogador.id);
    const agencia = titulo(6, null, 1);
    titulo(4, 3, 1);
    titulo(5, 4, 1);
    construir(ana, propriedade.id);
    expect(propriedade.casas).toBe(1);
    expect(ana.carteira.dividas.map((d) => [d.credorId, d.valorCentavos])).toEqual([[3, 2500], [4, 2500]]);
    expect(() => defender(ana, propriedade.id, agencia.id)).toThrow("escolha uma agência de defesa com dono");
    agencia.jogadorId = ana.jogador.id;
    defender(ana, propriedade.id, agencia.id);
    expect(propriedade.defesas).toBe(1);
    expect(ana.carteira.dividas.at(-1)).toMatchObject({ credorId: null, valorCentavos: 3000 });
    const outraAgencia = titulo(6, 3, 2);
    defender(ana, propriedade.id, agencia.id);
    expect(propriedade.defesas).toBe(2);
    expect(ana.carteira.dividas.at(-1)).toMatchObject({ credorId: null, valorCentavos: 6000 });
    defender(ana, propriedade.id, outraAgencia.id);
    expect(ana.carteira.dividas.find(({ credorId }) => credorId === 3)).toMatchObject({ valorCentavos: 8500 });
  });

  it("impede atacar o vendedor e consome primeiro a defesa, depois a casa", () => {
    const { contexto, titulo } = cenario();
    const ana = contexto(0);
    const vendedor = contexto(1);
    titulo(7, vendedor.jogador.id, 1);
    const propriedadeVendedor = titulo(1001, vendedor.jogador.id);
    const alvo = titulo(1002, 4);
    Object.assign(alvo, { defesas: 1, casas: 2 });
    comprarAtaque(ana);
    expect(() => comprarAtaque(ana)).toThrow();
    expect(() => atacar(ana, propriedadeVendedor.id, 0, vendedor.jogador.id, 1)).toThrow();
    atacar(ana, alvo.id, 0, vendedor.jogador.id, 1);
    expect(alvo).toMatchObject({ defesas: 0, casas: 2 });
    ana.carteira.ofertasUsadas = false;
    comprarAtaque(ana);
    atacar(ana, alvo.id, 0, vendedor.jogador.id, 1);
    expect(alvo.casas).toBe(1);
  });

  it("ativa seguro mediante aceite e usa a cobertura no próximo aluguel", () => {
    const { contexto, titulo } = cenario();
    const segurado = contexto(0);
    const seguradora = contexto(1);
    titulo(11, null);
    titulo(1001, 4);
    segurado.jogo.seguros = [{ id: 1, seguradoId: segurado.jogador.id, seguradoraId: seguradora.jogador.id,
      premioCentavos: 200, coberturaCentavos: 600, aceita: false }];
    responderSeguro(segurado, 1, true);
    expect(segurado.carteira.dividas[0]).toMatchObject({ credorId: 3, valorCentavos: 200 });
    segurado.carteira.dado = 1; // Movimento determinístico até a propriedade.
    lancarDado(segurado);
    expect(segurado.carteira.dividas[1]).toMatchObject({ credorId: 4, valorCentavos: 400 });
    expect(seguradora.carteira.dividas[0]).toMatchObject({ credorId: 4, valorCentavos: 600 });
    exigir(segurado.jogo.seguros, "seguros ausentes");
    expect(segurado.jogo.seguros).toHaveLength(0);
  });
});
