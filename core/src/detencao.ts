export const turnosDeDetencao = 3;

export interface Detencao {
  turnosRestantes: number;
  fiancaIntegralCentavos?: number;
}

export function valorFianca(detencao?: Detencao): number | undefined {
  const integral = detencao?.fiancaIntegralCentavos;
  if (integral === undefined) return;
  if (detencao?.turnosRestantes === 2) return integral;
  if (detencao?.turnosRestantes === 1) return Math.round(integral / 2);
}
