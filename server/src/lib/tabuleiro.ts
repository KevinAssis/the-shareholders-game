import { randomInt } from "node:crypto";
import { percurso, LINHAS, COLUNAS, type CasaProposta, type Proposta, type SubtipoTitulo, type TituloBase } from "@core";
import { especiais, cidades } from "./catalogo.ts";

import { coresTitulos } from "./coresTitulos.ts";
const companhias: Partial<Record<SubtipoTitulo, number>> = {
  SEGURO: 3, TRANSPORTE: 10, COMBUSTIVEL: 3, CONSTRUCAO: 5, MATERIAIS: 5,
  DEFESA: 5, ATAQUE: 3, AVIACAO: 2, BENEFICIO_SOCIAL: 2,
};

function amostra<T>(opcoes: readonly T[], quantidade: number): T[] {
  const indices = new Set<number>();
  while (indices.size < quantidade) indices.add(randomInt(opcoes.length));
  return [...indices].map((indice) => opcoes[indice]);
}

function embaralhar<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function casa(base: TituloBase, nivel?: number): CasaProposta {
  const geografia = base.tipo === "PAIS" || base.tipo === "CIDADE";
  return {
    tituloBaseId: base.id,
    valorCentavos: geografia ? randomInt(10, 41) * 1_000 : base.tipo === "ESPECIAL" ? 0 : 15_000,
    cor: null,
    posX: 0, posY: 0, nivel,
  };
}

export function montarGrade(casas: CasaProposta[]): CasaProposta[][] {
  const grade: CasaProposta[][] = Array.from({ length: LINHAS }, () => []);
  casas.forEach((item, indice) => {
    const { posX, posY } = percurso[indice];
    grade[posY][posX] = { ...item, posX, posY };
  });
  return grade;
}

export function gerarPropostas(): Proposta[] {
  return Array.from({ length: 3 }, (_, indice) => {
    const avulsas: CasaProposta[] = [];
    let inicio: CasaProposta | undefined;
    for (const base of especiais) {
      if (base.tipo === "ESPECIAL") {
        if (base.subtipo === "INICIO") inicio = casa(base);
        else avulsas.push(casa(base));
      }
      if (base.tipo !== "COMPANHIA") continue;
      const quantidade = companhias[base.subtipo] ?? 1;
      for (let i = 0; i < quantidade; i++) {
        const temNivel = ["COMBUSTIVEL", "CONSTRUCAO", "MATERIAIS", "DEFESA", "ATAQUE"].includes(base.subtipo);
        avulsas.push(casa(base, temNivel ? i + 1 : undefined));
      }
    }
    if (!inicio) throw new Error("Título Início ausente");
    const vagas = LINHAS * COLUNAS - avulsas.length - 1;
    const cores = embaralhar(Array.from({ length: vagas }, (_, indice) => coresTitulos[indice % coresTitulos.length]));
    avulsas.push(...amostra(cidades, vagas).map((base, indice) => ({ ...casa(base), cor: cores[indice] })));
    return { id: indice + 1, tabuleiro: montarGrade([inicio, ...embaralhar(avulsas)]) };
  });
}
