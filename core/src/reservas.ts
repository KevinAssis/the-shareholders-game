export const companhiasPorNivel = {
  CONSTRUCAO: "Construção", MATERIAIS: "Materiais", DEFESA: "Defesa", ATAQUE: "Ataque",
} as const;

export const companhiasSemNivel = {
  SEGURO: "Seguro", TRANSPORTE: "Transporte", AVIACAO: "Aviação", BENEFICIO_SOCIAL: "Benefício social",
} as const;

export const niveisCompanhia = [1, 2, 3, 4, 5] as const;
export const dadosCompanhia = [8, 16, 32] as const;
export type CompanhiaComNivel = keyof typeof companhiasPorNivel;
export type CompanhiaSemNivel = keyof typeof companhiasSemNivel;
export type NivelCompanhia = typeof niveisCompanhia[number];
export type FacesCompanhia = typeof dadosCompanhia[number];

export interface ReservasCompanhias {
  niveis: Record<CompanhiaComNivel, NivelCompanhia[]>;
  tipos: CompanhiaSemNivel[];
  combustivel: FacesCompanhia[];
  completar: boolean;
}

export interface QuantidadesCompanhias {
  niveis?: Partial<Record<CompanhiaComNivel, Partial<Record<NivelCompanhia, number>>>>;
  tipos?: Partial<Record<CompanhiaSemNivel, number>>;
  combustivel?: Partial<Record<FacesCompanhia, number>>;
}

export interface ProibicoesCompanhias {
  niveis: NivelCompanhia[];
  tipos: Partial<Record<CompanhiaComNivel, NivelCompanhia[]>>;
}

export function companhiaPermitida(proibicoes: ProibicoesCompanhias | undefined, tipo: CompanhiaComNivel,
  nivel: NivelCompanhia): boolean {
  return !proibicoes?.niveis.includes(nivel) && !proibicoes?.tipos[tipo]?.includes(nivel) &&
    !proibicoes?.tipos.MATERIAIS?.includes(nivel);
}

export const reservasVazias: ReservasCompanhias = {
  niveis: { CONSTRUCAO: [], MATERIAIS: [], DEFESA: [], ATAQUE: [] },
  tipos: [], combustivel: [], completar: false,
};

export function niveisMateriais(reservas: ReservasCompanhias): NivelCompanhia[] {
  const { CONSTRUCAO, DEFESA, ATAQUE } = reservas.niveis;
  return [...new Set([...CONSTRUCAO, ...DEFESA, ...ATAQUE])];
}

interface CompanhiaReservada {
  subtipo: CompanhiaComNivel | CompanhiaSemNivel | "COMBUSTIVEL";
  nivel?: NivelCompanhia;
  faces?: FacesCompanhia;
}

export function companhiasReservadas(reservas: ReservasCompanhias): CompanhiaReservada[] {
  const selecionadas: CompanhiaReservada[] = reservas.tipos.flatMap<CompanhiaReservada>((subtipo) =>
    subtipo === "AVIACAO" ? [{ subtipo }, { subtipo }] : [{ subtipo }]);
  selecionadas.push(...reservas.combustivel.map((faces) => ({ subtipo: "COMBUSTIVEL" as const, faces })));
  const exigidos = niveisMateriais(reservas);
  for (const subtipo of Object.keys(companhiasPorNivel) as CompanhiaComNivel[]) {
    const niveis = subtipo === "MATERIAIS"
      ? new Set([...reservas.niveis.MATERIAIS, ...exigidos]) : reservas.niveis[subtipo];
    for (const nivel of niveis) selecionadas.push({ subtipo, nivel });
  }
  return selecionadas;
}

export function gruposDeCompanhias(quantidades: QuantidadesCompanhias): (CompanhiaReservada & { quantidade: number })[] {
  return [
    ...(Object.keys(companhiasPorNivel) as CompanhiaComNivel[]).flatMap((subtipo) =>
      niveisCompanhia.map((nivel) => ({ subtipo, nivel, quantidade: quantidades.niveis?.[subtipo]?.[nivel] ?? 0 }))),
    ...(Object.keys(companhiasSemNivel) as CompanhiaSemNivel[]).map((subtipo) =>
      ({ subtipo, quantidade: quantidades.tipos?.[subtipo] ?? 0 })),
    ...dadosCompanhia.map((faces) => ({ subtipo: "COMBUSTIVEL" as const, faces, quantidade: quantidades.combustivel?.[faces] ?? 0 })),
  ];
}

export function totalCompanhias(quantidades: QuantidadesCompanhias): number {
  return gruposDeCompanhias(quantidades).reduce((soma, grupo) => soma + grupo.quantidade, 0);
}

export function minimoDeTitulos(minimoPorCompanhia: boolean, reservas?: ReservasCompanhias, jogadores = 0,
  quantidades?: QuantidadesCompanhias): number {
  if (quantidades) return Math.max(4, totalCompanhias(quantidades) + Math.max(1, jogadores) + 2);
  if (!reservas) return minimoPorCompanhia ? Math.max(18, jogadores + 11) : Math.max(4, jogadores + 2);
  const companhias = companhiasReservadas(reservas).length;
  return Math.max(4, companhias * 2, companhias + Math.max(1, jogadores) + 2);
}

export function limiteCompanhias(quantidade: number, jogadores = 0): number {
  return Math.max(0, Math.min(Math.floor(quantidade / 2), quantidade - 2 - Math.max(1, jogadores)));
}

export function limiteGruposDeCidades(quantidade: number, reservas?: ReservasCompanhias, jogadores = 0,
  quantidades?: QuantidadesCompanhias): number {
  const companhias = quantidades ? totalCompanhias(quantidades) :
    reservas && !reservas.completar ? companhiasReservadas(reservas).length : limiteCompanhias(quantidade, jogadores);
  return Math.max(1, Math.min(50_000, quantidade - companhias - 2));
}
