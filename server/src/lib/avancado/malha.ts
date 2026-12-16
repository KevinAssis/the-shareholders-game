import { randomInt } from "node:crypto";
import { controlesDaMalha, medirMalha, medirVazios, type Celula, type PreferenciasMalha } from "@core";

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
  const controles = controlesDaMalha(preferencias);
  const quarteiroes = controles.preferirQuarteiroes ? preferencias.quarteiroes : 0;
  const becos = controles.preferirBecos ? preferencias.semSaida : 0;
  const pesoLigacoes = .25 * quarteiroes + .15 * preferencias.cruzamentos - .22 * becos;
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
  const controles = controlesDaMalha(preferencias);
  const pesos = [controles.preferirQuarteiroes ? preferencias.quarteiroes : 0,
    controles.preferirBecos ? preferencias.semSaida : 0, preferencias.comprimentoRuas,
    preferencias.cruzamentos, preferencias.orientacao, controles.bordas && preferencias.bordas === "preferir" ? .7 : 0];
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
  let melhorOcupacao = Infinity;
  for (const [i, medida] of medidas.entries()) {
    const [quarteiroes, becos, comprimento] = medida;
    const perfil = preferencias.modelo === "contorno";
    const metas = metasContorno(candidatas[i].length, preferencias);
    const alvoQuarteiroes = preferencias.modelo === "sinuoso" ? quarteiroesSinuosos(candidatas[i].length, preferencias) : metas.quarteiroes;
    const distanciaQuarteiroes = (perfil || preferencias.modelo === "sinuoso" || preferencias.metaQuarteiroes !== undefined)
      ? Math.abs(quarteiroes - alvoQuarteiroes) : 0;
    const distanciaBecos = preferencias.modelo !== "sinuoso" && (perfil || preferencias.metaBecos !== undefined) ? Math.abs(becos - metas.becos) : 0;
    const pontos = medida.reduce((soma, valor, eixo) => soma + valor * escalas[eixo], Math.random() * .12) +
      (perfil ? Math.min(comprimento, Math.sqrt(candidatas[i].length) * .72) : 0) - distanciaQuarteiroes * 2 - distanciaBecos;
    let ocupacao = 0;
    if (preferencias.ocuparTabuleiro) {
      const { maiorVazio, vazios2x2, maiorVazioNoCanto } = medirVazios({ largura, altura, celulas: candidatas[i] });
      ocupacao = vazios2x2 + maiorVazio ** 2 + 2 * maiorVazioNoCanto ** 2;
    }
    if (ocupacao < melhorOcupacao || (ocupacao === melhorOcupacao && pontos > maior)) {
      escolhida = i;
      melhorOcupacao = ocupacao;
      maior = pontos;
    }
  }
  return candidatas[escolhida];
}

function quarteiroesSinuosos(quantidade: number, preferencias: PreferenciasMalha): number {
  const minimo = preferencias.ocuparTabuleiro && quantidade % 2 ? 2 : 1;
  const maximo = 1 + Math.floor((preferencias.maximoCruzamentos ?? Infinity) / 2);
  return Math.min(maximo, Math.max(minimo, preferencias.metaQuarteiroes ?? Math.round(Math.sqrt(quantidade) / 4) +
    preferencias.quarteiroes + preferencias.cruzamentos));
}

function abrirCircuito(quantidade: number, preferencias: PreferenciasMalha): boolean {
  return quantidade % 2 === 1 && (preferencias.maximoCruzamentos ?? Infinity) < 2;
}

function ajustarParidade(quantidade: number, pares: number, ligacoes: number, compacto?: boolean) {
  if ((quantidade - ligacoes) % 2 === 0) return { vaoLargo: false, ponteLateral: false, casasExtras: ligacoes };
  // Uma ligação lateral usa duas casas entre a volta e a rua externa. Recuar a volta tira duas casas.
  const ponteLateral = !!compacto && pares > 1;
  return { vaoLargo: !ponteLateral, ponteLateral, casasExtras: ligacoes + (ponteLateral ? -1 : 3) };
}

export function dimensoesSinuosasCompactas(quantidade: number, proporcao: number, preferencias: PreferenciasMalha) {
  quantidade += Number(abrirCircuito(quantidade, preferencias));
  const alvo = quarteiroesSinuosos(quantidade, preferencias) - 1;
  const dimensoes = new Map<string, { largura: number; altura: number; ligacoes: number }>();
  for (let pares = 1; pares <= Math.ceil(Math.sqrt(quantidade) / 2) && 16 * pares <= quantidade; pares++) {
    for (let ligacoes = Math.min(alvo, 2 * pares - 1); ligacoes >= 0; ligacoes--) {
      const { vaoLargo, ponteLateral, casasExtras } = ajustarParidade(quantidade, pares, ligacoes, true);
      if (((vaoLargo || ponteLateral) && !ligacoes) || 16 * pares + casasExtras > quantidade) continue;
      const comprimento = Math.ceil((quantidade - casasExtras) / (2 * pares)) - 1;
      const profundidade = 4 * pares - 1 + Number(vaoLargo);
      const largura = Math.max(comprimento, profundidade);
      const altura = Math.max(Math.min(comprimento, profundidade), Math.ceil(largura / proporcao));
      const chave = `${largura}:${altura}`;
      if ((dimensoes.get(chave)?.ligacoes ?? -1) < ligacoes) dimensoes.set(chave, { largura, altura, ligacoes });
      break;
    }
  }
  const ordem = [...dimensoes.values()].sort((a, b) => a.largura * a.altura - b.largura * b.altura || b.ligacoes - a.ligacoes);
  if (!ordem.length) return ordem;
  const [melhor] = ordem;
  const area = melhor.largura * melhor.altura;
  // A meta de ligações desempata formatos próximos ao de menor área.
  const proximas = ordem.filter((item) => item.largura * item.altura <= area * 1.05);
  const maisLigacoes = Math.max(...proximas.map(({ ligacoes }) => ligacoes));
  return proximas.filter(({ ligacoes }) => ligacoes === maisLigacoes);
}

/** Dobra um circuito em pares de ruas e abre poucas ligações entre as dobras. */
export function sortearCircuitoSinuoso(
  largura: number, altura: number, quantidade: number, preferencias: PreferenciasMalha, favorecerInicio = false,
): Celula[] {
  if (largura < 7) return [];
  if (abrirCircuito(quantidade, preferencias)) {
    const circuito = sortearCircuitoSinuoso(largura, altura, quantidade + 1, preferencias, favorecerInicio);
    const ocupadas = new Set(circuito.map(({ posX, posY }) => posY * largura + posX));
    const retas = circuito.filter(({ posX, posY }) => {
      const i = posY * largura + posX;
      return (posX > 0 && posX < largura - 1 && ocupadas.has(i - 1) && ocupadas.has(i + 1)) ||
        (ocupadas.has(i - largura) && ocupadas.has(i + largura));
    });
    if (!retas.length) return [];
    const abertura = retas[randomInt(retas.length)];
    return circuito.filter((celula) => celula !== abertura);
  }
  const alvo = quarteiroesSinuosos(quantidade, preferencias) - 1;
  const opcoes: { pares: number; ligacoes: number; vaoLargo: boolean; ponteLateral: boolean; retirar: number }[] = [];
  for (let pares = 1; 4 * pares - 1 <= altura && 16 * pares <= quantidade; pares++) {
    for (let ligacoes = Math.min(alvo, 2 * pares - 1); ligacoes >= 0; ligacoes--) {
      const { vaoLargo, ponteLateral, casasExtras } = ajustarParidade(quantidade, pares, ligacoes, preferencias.ocuparTabuleiro);
      if (((vaoLargo || ponteLateral) && !ligacoes) || 4 * pares - 1 + Number(vaoLargo) > altura) continue;
      const retirar = (pares * (2 * largura + 2) + casasExtras - quantidade) / 2;
      if (retirar < 0 || retirar > pares * (largura - 7)) continue;
      opcoes.push({ pares, ligacoes, vaoLargo, ponteLateral, retirar });
      break;
    }
  }
  if (!opcoes.length) {
    // Um anel com uma ligação interna também funciona com poucas casas.
    const anel = [];
    for (let ladoX = 3; ladoX <= largura; ladoX++) {
      const ladoY = Math.floor(quantidade / 2) + 2 - ladoX;
      if (ladoY >= 3 && ladoY <= altura && (quantidade % 2 === 0 || Math.max(ladoX, ladoY) >= 5)) anel.push({ ladoX, ladoY });
    }
    if (!anel.length) return [];
    const { ladoX, ladoY } = anel[randomInt(anel.length)];
    const celulas: Celula[] = [];
    for (let y = 0; y < ladoY; y++) for (let x = 0; x < ladoX; x++) {
      if (!x || !y || x === ladoX - 1 || y === ladoY - 1) celulas.push({ posX: x, posY: y });
    }
    if (quantidade % 2) celulas.push(ladoY < 5 ? { posX: 2, posY: 1 } : { posX: 1, posY: 2 });
    return celulas;
  }
  const maximo = Math.max(...opcoes.map(({ ligacoes }) => ligacoes));
  const melhores = opcoes.filter(({ ligacoes }) => ligacoes === maximo);
  const { pares, ligacoes, vaoLargo, ponteLateral, retirar } = preferencias.ocuparTabuleiro
    ? melhores.reduce((a, b) => a.retirar <= b.retirar ? a : b) : melhores[randomInt(melhores.length)];
  const ultimaColuna = Array<number>(pares).fill(largura - 1);
  let excesso = retirar;
  const deslocarCortes = preferencias.ocuparTabuleiro ? randomInt(pares) : 0;
  for (let par = 0; par < pares; par++) {
    const corte = preferencias.ocuparTabuleiro ? Math.round(excesso / (pares - par))
      : randomInt(Math.max(0, excesso - (pares - par - 1) * (largura - 7)), Math.min(excesso, largura - 7) + 1);
    ultimaColuna[(par + deslocarCortes) % pares] -= corte;
    excesso -= corte;
  }
  const vaos = Array.from({ length: 2 * pares - 1 }, (_, i) => i);
  const lateral = ponteLateral
    ? 2 * (favorecerInicio ? (pares - 2) * randomInt(2) : randomInt(pares - 1)) + 1 : -1;
  if (ponteLateral) [vaos[0], vaos[lateral]] = [vaos[lateral], vaos[0]];
  for (let i = Number(ponteLateral); i < ligacoes; i++) {
    const j = randomInt(i, vaos.length);
    [vaos[i], vaos[j]] = [vaos[j], vaos[i]];
  }
  const conectados = new Set(vaos.slice(0, ligacoes));
  const desvio = vaoLargo ? vaos[0] : -1;
  const celulas: Celula[] = [];
  let y = 0;
  for (let rua = 0; rua < 2 * pares; rua++) {
    const ultima = rua === 2 * pares - 1;
    const direita = ultimaColuna[rua >> 1];
    const recuo = ponteLateral && (rua === lateral || rua === lateral + 1) ? 1 : 0;
    for (let x = rua === 0 || ultima ? 0 : 2 + recuo; x <= direita; x++) celulas.push({ posX: x, posY: y });
    if (ultima) break;
    const curva = rua % 2 ? 2 + recuo : direita;
    let ligacao;
    if (conectados.has(rua) && rua !== lateral) {
      const limite = Math.min(direita, ultimaColuna[(rua + 1) >> 1]) - 2;
      // Atalhos junto à volta deixam os trechos longos da rua principal intactos.
      ligacao = favorecerInicio ? (rua % 2 ? 4 : limite) : randomInt(4, limite + 1);
    }
    for (let linha = 1; linha <= 1 + Number(rua === desvio); linha++) {
      celulas.push({ posX: 0, posY: y + linha }, { posX: curva, posY: y + linha });
      if (ligacao !== undefined) celulas.push({ posX: ligacao, posY: y + linha });
    }
    if (rua === lateral) celulas.push({ posX: 1, posY: y + 1 }, { posX: 2, posY: y + 1 });
    y += 2 + Number(rua === desvio);
    if (rua < 2 * pares - 2) celulas.push({ posX: 0, posY: y });
  }
  const inverterX = randomInt(2);
  const inverterY = randomInt(2);
  const deslocarY = randomInt(altura - y);
  return celulas.map(({ posX, posY }) => ({
    posX: inverterX ? largura - 1 - posX : posX,
    posY: deslocarY + (inverterY ? y - posY : posY),
  }));
}

export function metasContorno(quantidade: number, preferencias: PreferenciasMalha) {
  return {
    quarteiroes: preferencias.metaQuarteiroes ?? Math.max(1, Math.round(quantidade * (.024 + .009 * preferencias.quarteiroes))),
    becos: preferencias.metaBecos ?? Math.round(quantidade * (.08 + .025 * preferencias.semSaida)),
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
