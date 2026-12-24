import { fimDoTurno, type Configuracao, type Turno } from "@core";

export function novoTurno(config: Configuracao | undefined, jogadorId: number, rodada: number, agora: number): Turno {
  const turno: Turno = { jogadorId, rodada, fase: "DADO", duplas: 0 };
  if (config?.segundosPorTurno) {
    if (config.pausaTurno) turno.pausaTurno = config.pausaTurno;
    turno.expiraEm = fimDoTurno(agora, config.segundosPorTurno * 1000, turno.pausaTurno);
  }
  return turno;
}
