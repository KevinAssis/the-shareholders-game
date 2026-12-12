export const COLUNAS = 10;
export const LINHAS = 6;

export const percurso = [
  ...Array.from({ length: COLUNAS }, (_, posX) => ({ posX, posY: 0 })),
  ...Array.from({ length: LINHAS - 1 }, (_, linha) =>
    Array.from({ length: COLUNAS - 1 }, (_, coluna) => ({
      posX: linha % 2 ? coluna + 1 : COLUNAS - 1 - coluna,
      posY: linha + 1,
    }))).flat(),
  ...Array.from({ length: LINHAS - 1 }, (_, linha) => ({ posX: 0, posY: LINHAS - 1 - linha })),
];

export function indiceCasa(posX: number, posY: number): number {
  return percurso.findIndex((casa) => casa.posX === posX && casa.posY === posY);
}
