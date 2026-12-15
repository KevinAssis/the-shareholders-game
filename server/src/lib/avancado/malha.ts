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
    const [quarteiroes, becos, comprimento] = medida;
    const perfil = preferencias.modelo === "contorno";
    const metas = metasContorno(candidatas[i].length, preferencias);
    const distanciaQuarteiroes = (perfil || preferencias.metaQuarteiroes !== undefined) ? Math.abs(quarteiroes - metas.quarteiroes) : 0;
    const distanciaBecos = (perfil || preferencias.metaBecos !== undefined) ? Math.abs(becos - metas.becos) : 0;
    const pontos = medida.reduce((soma, valor, eixo) => soma + valor * escalas[eixo], Math.random() * .12) +
      (perfil ? Math.min(comprimento, Math.sqrt(candidatas[i].length) * .72) : 0) - distanciaQuarteiroes * 2 - distanciaBecos;
    if (pontos > maior) {
      escolhida = i;
      maior = pontos;
    }
  }
  return candidatas[escolhida];
}

function metasContorno(quantidade: number, preferencias: PreferenciasMalha) {
  return {
    quarteiroes: preferencias.metaQuarteiroes ?? Math.max(1, Math.round(quantidade * .024)),
    becos: preferencias.metaBecos ?? Math.round(quantidade * .08),
  };
}

/** Cria o anel externo e encaixa trechos retos a partir de uma rua já existente. */
export function sortearContorno(largura: number, altura: number, quantidade: number, preferencias: PreferenciasMalha): Celula[] {
  const passo = largura + 2;
  const ocupadas = new Uint8Array(passo * (altura + 2));
  const casas: number[] = [];
  const direcoes = [-1, 1, -passo, passo];
  const metas = metasContorno(quantidade, preferencias);
  const dentro = (i: number) => i % passo >= 1 && i % passo <= largura && i >= passo && i < passo * (altura + 1);
  const grau = (i: number) => ocupadas[i - 1] + ocupadas[i + 1] + ocupadas[i - passo] + ocupadas[i + passo];
  const podeOcupar = (i: number) => {
    if (!dentro(i) || ocupadas[i]) return false;
    const e = ocupadas[i - 1], d = ocupadas[i + 1], c = ocupadas[i - passo], b = ocupadas[i + passo];
    return (!ocupadas[i - passo - 1] || e !== c) && (!ocupadas[i - passo + 1] || d !== c) &&
      (!ocupadas[i + passo - 1] || e !== b) && (!ocupadas[i + passo + 1] || d !== b);
  };
  if (largura < 4 || altura < 4 || 2 * (largura + altura - 2) > quantidade) {
    return sortearMalha(largura, altura, quantidade, preferencias);
  }
  for (let y = 1; y <= altura; y++) {
    for (let x = 1; x <= largura; x++) {
      if (x !== 1 && y !== 1 && x !== largura && y !== altura) continue;
      const i = y * passo + x;
      casas.push(i);
      ocupadas[i] = 1;
    }
  }

  let circuitos = 1;
  let becos = 0;
  while (casas.length < quantidade) {
    let melhor: number[] = [];
    let melhorPonto = -Infinity;
    let circuitosNovos = 0;
    let becosNovos = 0;
    const restante = quantidade - casas.length;
    const comprimentoIdeal = Math.max(3, Math.round(Math.sqrt(quantidade) * .61 + preferencias.comprimentoRuas * 1.5));
    const avaliar = (ancora: number, direcao: number) => {
      const trecho: number[] = [];
      let variacaoCircuitos = 0;
      let variacaoBecos = 0;
      const maximo = Math.min(restante, Math.max(3, comprimentoIdeal + randomInt(-4, 5)));
      for (let i = ancora + direcao; trecho.length < maximo && podeOcupar(i); i += direcao) {
        const ligacoes = grau(i);
        variacaoCircuitos += ligacoes - 1;
        variacaoBecos += Number(ligacoes === 1);
        for (const lado of direcoes) {
          if (ocupadas[i + lado] && grau(i + lado) === 1) variacaoBecos--;
        }
        ocupadas[i] = 1;
        trecho.push(i);
        // Um trecho que encontra outra rua já serve como ligação.
        if (ligacoes > 1) break;
      }
      for (const i of trecho) ocupadas[i] = 0;
      if (!trecho.length) return;
      const excedente = Math.max(0, circuitos + variacaoCircuitos - metas.quarteiroes);
      const conecta = circuitos < metas.quarteiroes ? variacaoCircuitos : -excedente;
      const distanciaBecos = Math.abs(becos - metas.becos) - Math.abs(becos + variacaoBecos - metas.becos);
      const orientacao = (Math.abs(direcao) === 1 ? 1 : -1) * preferencias.orientacao;
      const pontos = Math.min(trecho.length, comprimentoIdeal) - Math.max(0, trecho.length - comprimentoIdeal) * .5 +
        5 * conecta + 5 * distanciaBecos + .65 * orientacao + Math.random() * 4;
      if (pontos <= melhorPonto) return;
      melhorPonto = pontos;
      melhor = trecho;
      circuitosNovos = variacaoCircuitos;
      becosNovos = variacaoBecos;
    };
    for (let i = 0; i < (quantidade < 1600 ? 48 : 24); i++) {
      avaliar(casas[randomInt(casas.length)], direcoes[randomInt(direcoes.length)]);
    }
    if (!melhor.length) {
      for (const casa of casas) {
        for (const direcao of direcoes) avaliar(casa, direcao);
        if (melhor.length) break;
      }
    }
    if (!melhor.length) break;
    for (const i of melhor) {
      ocupadas[i] = 1;
      casas.push(i);
    }
    circuitos += circuitosNovos;
    becos += becosNovos;
  }
  return casas.map((i) => ({ posX: i % passo - 1, posY: Math.floor(i / passo) - 1 }));
}
