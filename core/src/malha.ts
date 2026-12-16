import type { Celula } from "./avancado";

export interface PreferenciasMalha {
  modelo?: "sorteio" | "contorno" | "sinuoso";
  ocuparTabuleiro?: boolean;
  metaQuarteiroes?: number;
  metaBecos?: number;
  maximoCruzamentos?: number;
  quarteiroes: number;
  semSaida: number;
  comprimentoRuas: number;
  cruzamentos: number;
  orientacao: number;
  bordas: "preferir" | "preservar" | "livre";
}

export const preferenciasMalhaPadrao: PreferenciasMalha = {
  quarteiroes: 0, semSaida: 0, comprimentoRuas: 0, cruzamentos: 0, orientacao: 0, bordas: "preferir",
};

export function controlesDaMalha(malha: PreferenciasMalha) {
  const permiteMetaBecos = malha.modelo !== "sinuoso";
  return {
    metaBecos: permiteMetaBecos,
    preferirBecos: permiteMetaBecos && malha.metaBecos === undefined,
    preferirQuarteiroes: malha.metaQuarteiroes === undefined,
    bordas: malha.modelo === undefined || malha.modelo === "sorteio",
  };
}

export function empacotarCelulas(largura: number, altura: number, celulas: readonly Celula[]): Uint8Array {
  const bits = new Uint8Array(Math.ceil(largura * altura / 8));
  for (const { posX, posY } of celulas) {
    const i = posY * largura + posX;
    bits[i >> 3] |= 1 << (i % 8);
  }
  return bits;
}

export function desempacotarCelulas(largura: number, altura: number, bits: Uint8Array): Celula[] {
  const celulas: Celula[] = [];
  for (let i = 0; i < largura * altura; i++) {
    if (bits[i >> 3] & (1 << (i % 8))) celulas.push({ posX: i % largura, posY: Math.floor(i / largura) });
  }
  return celulas;
}

export function medirVazios({ largura, altura, celulas }: { largura: number; altura: number; celulas: readonly Celula[] }) {
  const ocupadas = empacotarCelulas(largura, altura, celulas);
  const linhaAnterior = new Uint32Array(largura + 1);
  let maiorVazio = 0;
  let vazios2x2 = 0;
  let maiorVazioNoCanto = 0;
  for (let y = 1; y <= altura; y++) {
    let diagonal = 0;
    for (let x = 1; x <= largura; x++) {
      const acima = linhaAnterior[x];
      const i = (y - 1) * largura + x - 1;
      const lado = ocupadas[i >> 3] & (1 << (i % 8)) ? 0 : 1 + Math.min(acima, diagonal, linhaAnterior[x - 1]);
      linhaAnterior[x] = lado;
      diagonal = acima;
      maiorVazio = Math.max(maiorVazio, lado);
      if (lado >= 2) vazios2x2++;
      // O quadrado toca um canto quando alcança uma borda em cada eixo.
      if ((x === largura || x === lado) && (y === altura || y === lado)) {
        maiorVazioNoCanto = Math.max(maiorVazioNoCanto, lado);
      }
    }
  }
  return { maiorVazio, vazios2x2, maiorVazioNoCanto };
}

export function medirMalha({ largura, altura, celulas }: { largura: number; altura: number; celulas: readonly Celula[] }) {
  const passo = largura + 2;
  const ocupadas = new Uint8Array(passo * (altura + 2));
  const posicao = ({ posX, posY }: Celula) => (posY + 1) * passo + posX + 1;
  for (const celula of celulas) ocupadas[posicao(celula)] = 1;

  let semSaida = 0;
  let cruzamentos = 0;
  let horizontais = 0;
  let verticais = 0;
  let ruas = 0;
  let pontosNasRuas = 0;
  let ruaMaisLonga = 0;
  let titulosNaBorda = 0;
  for (const celula of celulas) {
    const { posX, posY } = celula;
    const i = posicao(celula);
    const vizinhos = ocupadas[i - 1] + ocupadas[i + 1] + ocupadas[i - passo] + ocupadas[i + passo];
    if (vizinhos === 1) semSaida++;
    if (vizinhos >= 3) cruzamentos++;
    if (posX === 0 || posY === 0 || posX === largura - 1 || posY === altura - 1) titulosNaBorda++;
    horizontais += ocupadas[i + 1];
    verticais += ocupadas[i + passo];
    for (const direcao of [1, passo]) {
      if (ocupadas[i - direcao] || !ocupadas[i + direcao]) continue;
      let tamanho = 2;
      while (ocupadas[i + tamanho * direcao]) tamanho++;
      ruas++;
      pontosNasRuas += tamanho;
      ruaMaisLonga = Math.max(ruaMaisLonga, tamanho);
    }
  }

  // Na malha planar conectada, ligações menos vértices mais um conta as faces fechadas.
  const quarteiroes = Math.max(0, horizontais + verticais - celulas.length + 1);
  return { quarteiroes, semSaida, cruzamentos, ruaMaisLonga, titulosNaBorda, horizontais, verticais,
    comprimentoRuas: ruas ? pontosNasRuas / ruas : 0 };
}
