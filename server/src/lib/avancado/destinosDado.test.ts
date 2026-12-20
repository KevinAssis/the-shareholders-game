import { describe, expect, it } from "vitest";
import { preverDestinosDado } from "../../../../core/src/destinosDado.ts";
import type { Titulo } from "../../../../core/src/types.ts";

const titulo = (posX: number, posY: number, jogadorId = 0): Titulo => ({
  id: posX * 100 + posY, jogoId: 1, posX, posY, tituloBaseId: 1, jogadorId,
  casas: 0, defesas: 0, defesasPorNivel: [0, 0, 0, 0, 0], valorCentavos: 0, cor: null,
});
const total = (itens: { probabilidade: number }[]) => itens.reduce((s, x) => s + x.probabilidade, 0);

describe("previsão dos dados", () => {
  it("conserva a probabilidade e consolida destinos após escolhas", () => {
    const grade = Array.from({ length: 25 }, (_, i) => titulo(i % 5, Math.floor(i / 5), 1));
    const resultado = preverDestinosDado(grade, 12, undefined, 1, 6);
    expect(total(resultado.destinos)).toBeCloseTo(1);
    expect(total(resultado.destinosAposEscolhas)).toBeCloseTo(1);
    expect(resultado.hipoteseEscolhaIgual).toBe(true);
    expect(new Set(resultado.destinosAposEscolhas.map(x => `${x.posicao}:${x.passosParaEscolher ?? 0}`)).size).toBe(resultado.destinosAposEscolhas.length);
  });
  it("preserva a probabilidade da terceira dupla e o estado detido", () => {
    const grade = [titulo(0, 0), { ...titulo(1, 0), tituloBaseId: 10 }];
    const bases = [{ id: 10, nome: "Detenção", tipo: "ESPECIAL", subtipo: "DETENCAO" }] as Parameters<typeof preverDestinosDado>[6] extends { bases?: infer B } ? B : never;
    const resultado = preverDestinosDado(grade, 0, undefined, 1, 6, 0, { bases, duplas: 2 });
    expect(resultado.probabilidadeDeDupla).toBeCloseTo(1 / 6);
    expect(total(resultado.destinos)).toBeCloseTo(1);
    expect(resultado.probabilidadeDeDetencao).toBeGreaterThanOrEqual(1 / 6);
    expect(preverDestinosDado(grade, 0, undefined, 1, 6, 0, { detido: true }).destinos).toEqual([{ posicao: 0, probabilidade: 1, detencao: true }]);
  });
});
