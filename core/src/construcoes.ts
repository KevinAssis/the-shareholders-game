export const niveisCasas = [1, 2, 3, 4, 5] as const;
export type NivelCasa = typeof niveisCasas[number];
export type QuantidadesPorNivel = [number, number, number, number, number];
export type CasasPorNivel = QuantidadesPorNivel;

interface Construcoes {
  casas?: number;
  casasPorNivel?: CasasPorNivel;
}

export function ehNivelCasa(valor: unknown): valor is NivelCasa {
  return niveisCasas.some((nivel) => nivel === valor);
}

export function contagemCasas(titulo: Construcoes): CasasPorNivel {
  if (titulo.casasPorNivel) return titulo.casasPorNivel;
  const antigas = titulo.casas ?? 0;
  // As partidas anteriores liberavam um nível de cada vez, começando pelo N1.
  return [Number(antigas >= 1) + Math.max(0, antigas - 5), Number(antigas >= 2), Number(antigas >= 3),
    Number(antigas >= 4), Number(antigas >= 5)];
}

export function pesoCasas(titulo: Construcoes): number {
  return contagemCasas(titulo).reduce((peso, quantidade, i) => peso + quantidade * niveisCasas[i], 0);
}

export function contagemDefesas(titulo: { defesas?: number; defesasPorNivel?: QuantidadesPorNivel }): QuantidadesPorNivel {
  return titulo.defesasPorNivel ?? [titulo.defesas ?? 0, 0, 0, 0, 0];
}

export function adicionalConstrucao(valorImovel: number, nivel: NivelCasa): number {
  return valorImovel * .05 * nivel;
}
