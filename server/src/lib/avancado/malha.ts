import { randomInt } from "node:crypto";
import { medirMalha, type Celula, type PreferenciasMalha } from "@core";

export function sortearMalha(largura: number, altura: number, quantidade: number, preferencias: PreferenciasMalha): Celula[] {
  // A moldura vazia simplifica as consultas aos vizinhos das casas nas bordas.
  const passo = largura + 2;
  const ocupadas = new Uint8Array(passo * (altura + 2));
  const indices = new Int32Array(ocupadas.length).fill(-1);
  const fronteira: number[] = [];
  const celulas: Celula[] = [];

  function podeAdicionar(i: number): boolean {
    const esquerda = ocupadas[i - 1], direita = ocupadas[i + 1];
    const cima = ocupadas[i - passo], baixo = ocupadas[i + passo];
    return i === inicio || (esquerda + direita + cima + baixo > 0 &&
      (!ocupadas[i - passo - 1] || esquerda !== cima) && (!ocupadas[i - passo + 1] || direita !== cima) &&
      (!ocupadas[i + passo - 1] || esquerda !== baixo) && (!ocupadas[i + passo + 1] || direita !== baixo));
  }

  function atualizar(i: number) {
    const indice = indices[i];
    if (!ocupadas[i] && podeAdicionar(i)) {
      if (indice < 0) {
        indices[i] = fronteira.length;
        fronteira.push(i);
      }
    } else if (indice >= 0) {
      const ultima = fronteira.pop()!;
      if (indice < fronteira.length) {
        fronteira[indice] = ultima;
        indices[ultima] = indice;
      }
      indices[i] = -1;
    }
  }

  const inicio = (1 + randomInt(altura)) * passo + 1 + randomInt(largura);
  atualizar(inicio);
  const direcoes = [-1, 1, -passo, passo];
  const pesoLigacoes = .25 * preferencias.quarteiroes + .15 * preferencias.cruzamentos - .22 * preferencias.semSaida;
  while (fronteira.length && celulas.length < quantidade) {
    let melhor = fronteira[0];
    let pontuacao = -Infinity;
    for (let j = 0; j < Math.min(5, fronteira.length); j++) {
      const i = fronteira[randomInt(fronteira.length)];
      let pontos = Math.random();
      for (const direcao of direcoes) {
        if (!ocupadas[i + direcao]) continue;
        pontos += pesoLigacoes + (Math.abs(direcao) === 1 ? 1 : -1) * preferencias.orientacao * .14;
        if (ocupadas[i + 2 * direcao]) pontos += .24 * preferencias.comprimentoRuas;
      }
      if (pontos > pontuacao) {
        melhor = i;
        pontuacao = pontos;
      }
    }

    const x = melhor % passo;
    const y = Math.floor(melhor / passo);
    ocupadas[melhor] = 1;
    celulas.push({ posX: x - 1, posY: y - 1 });
    for (let linha = Math.max(1, y - 1); linha <= Math.min(altura, y + 1); linha++) {
      for (let coluna = Math.max(1, x - 1); coluna <= Math.min(largura, x + 1); coluna++) atualizar(linha * passo + coluna);
    }
  }
  return celulas;
}

export function escolherMalha(largura: number, altura: number, candidatas: Celula[][], preferencias: PreferenciasMalha): Celula[] {
  const pesos = [preferencias.quarteiroes, preferencias.semSaida, preferencias.comprimentoRuas,
    preferencias.cruzamentos, preferencias.orientacao, preferencias.bordas === "preferir" ? .7 : 0];
  const medidas = candidatas.map((celulas) => {
    const { quarteiroes, semSaida, cruzamentos, comprimentoRuas, horizontais, verticais, titulosNaBorda } =
      medirMalha({ largura, altura, celulas });
    return [quarteiroes, semSaida, comprimentoRuas, cruzamentos, horizontais - verticais, titulosNaBorda];
  });
  const escalas = pesos.map((peso, i) => {
    const valores = medidas.map((m) => m[i]);
    const variacao = Math.max(...valores) - Math.min(...valores);
    return variacao ? peso / variacao : 0;
  });

  let escolhida = 0;
  let maior = -Infinity;
  for (const [i, medida] of medidas.entries()) {
    const pontos = medida.reduce((soma, valor, eixo) => soma + valor * escalas[eixo], Math.random() * .12);
    if (pontos > maior) {
      escolhida = i;
      maior = pontos;
    }
  }
  return candidatas[escolhida];
}
