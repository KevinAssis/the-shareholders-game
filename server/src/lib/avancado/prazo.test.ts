import { describe, expect, it } from "vitest";
import { configuracaoPadrao, pausaAtual, tempoAtivoRestante } from "@core";
import { validarPausaTurno } from "./configuracao.ts";
import { novoTurno } from "./prazo.ts";

const pausa = { inicio: 23 * 60, fim: 8 * 60 };
const data = (iso: string) => Date.parse(`2026-12-${iso}:00-03:00`);

describe("pausa diária do relógio", () => {
  it("congela às 23h, atravessa a meia-noite e retoma com o mesmo saldo", () => {
    const turno = novoTurno({ ...configuracaoPadrao, segundosPorTurno: 3600, pausaTurno: pausa }, 1, 1, data("22T22:30"));
    expect(turno.expiraEm).toBe(data("23T08:30"));
    for (const hora of ["22T23:00", "23T00:30", "23T08:00"]) {
      expect(tempoAtivoRestante(data(hora), turno.expiraEm!, turno.pausaTurno)).toBe(30 * 60_000);
    }
    expect(tempoAtivoRestante(data("23T08:15"), turno.expiraEm!, turno.pausaTurno)).toBe(15 * 60_000);
  });

  it("preserva o prazo inteiro quando o turno começa durante a pausa e atravessa mais de uma noite", () => {
    const agora = data("22T23:30");
    const turno = novoTurno({ ...configuracaoPadrao, segundosPorTurno: 36 * 3600, pausaTurno: pausa }, 1, 1, agora);
    expect(turno.expiraEm).toBe(data("25T14:00"));
    expect(tempoAtivoRestante(agora, turno.expiraEm!, turno.pausaTurno)).toBe(36 * 3600_000);
    expect(novoTurno(configuracaoPadrao, 1, 1, agora).expiraEm).toBeUndefined();
  });

  it("aceita uma pausa que começa e termina no mesmo dia", () => {
    const janela = { inicio: 12 * 60, fim: 13 * 60 };
    expect(pausaAtual(data("22T12:30"), janela)?.fim).toBe(data("22T13:00"));
    expect(() => validarPausaTurno({ inicio: 10, fim: 10 })).toThrow();
  });
});
