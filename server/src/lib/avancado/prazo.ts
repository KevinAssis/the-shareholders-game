import type { Configuracao, Turno } from "@core";

export function novoTurno(config: Configuracao | undefined, jogadorId: number, rodada: number, agora: number): Turno {
  const turno: Turno = { jogadorId, rodada, fase: "DADO", duplas: 0 };
  if (config?.segundosPorTurno) turno.expiraEm = agora + config.segundosPorTurno * 1000;
  return turno;
}
