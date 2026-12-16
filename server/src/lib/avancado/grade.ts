import { randomInt } from "node:crypto";
import { companhiaPermitida, companhiasPorNivel, companhiasReservadas, configuracaoPadrao, gruposDeCompanhias, limiteCompanhias, medirMalha, niveisCompanhia,
  preferenciasMalhaPadrao, type Celula, type CompanhiaComNivel, type Configuracao, type GradeProposta, type ProibicoesCompanhias,
  type Titulo, type TituloBase } from "@core";
import { gerarCoresDeGrupos } from "../coresTitulos.ts";
import { cidades, especiais } from "../catalogo.ts";
import { sortear } from "./configuracao.ts";
import { espacarTitulos } from "./distribuicaoTitulos.ts";
import { dimensoesSinuosasCompactas, escolherMalha, sortearCircuitoSinuoso, sortearContorno, sortearMalha } from "./malha.ts";

export function amostra<T>(lista: readonly T[], n: number): T[] {
  const trocas = new Map<number, number>();
  return Array.from({ length: n }, (_, i) => {
    const sorteado = randomInt(i, lista.length);
    const escolhido = trocas.get(sorteado) ?? sorteado;
    trocas.set(sorteado, trocas.get(i) ?? i);
    return lista[escolhido];
  });
}

function capacidade(largura: number, altura: number): number {
  return largura * altura - Math.floor(largura / 2) * Math.floor(altura / 2);
}

export function renovarGrades(config: Configuracao, anteriores: readonly GradeProposta[], preservar: readonly (number | undefined)[] = [], guardarConfiguracao = false): GradeProposta[] {
  const ultimoId = anteriores.reduce((maior, grade) => Math.max(maior, grade.id), 0);
  return [...anteriores.filter((grade) => grade.editadaManualmente || preservar.includes(grade.id)),
    ...gerarGrades(config).map((grade) => ({ ...grade, id: grade.id + ultimoId, configuracaoDaProposta: guardarConfiguracao ? config : undefined }))];
}

export function gerarGrades(config: Configuracao): GradeProposta[] {
  const candidatas: { largura: number; altura: number; vagas: number }[] = [];
  const malha = config.malha ?? preferenciasMalhaPadrao;
  const contorno = malha.modelo === "contorno";
  const sinuoso = malha.modelo === "sinuoso";
  const tamanhoPerfil = sinuoso ? 190 : contorno ? 170 : 100;
  const percentualArea = malha.ocuparTabuleiro ? 100 : tamanhoPerfil + (config.espacoExtra ?? configuracaoPadrao.espacoExtra);
  const ladoMinimo = Math.max(Math.ceil(Math.sqrt(config.quantidade / 0.7)), Math.ceil(1 / (config.proporcao - 1)));
  const limite = Math.ceil((ladoMinimo + 1) * Math.sqrt(percentualArea / 100)) + 2;
  for (let altura = 3; altura <= limite; altura++) {
    for (let largura = altura; largura <= Math.min(limite, Math.floor(altura * config.proporcao)); largura++) {
      const vagas = capacidade(largura, altura);
      if (vagas >= config.quantidade) candidatas.push({ largura, altura, vagas });
    }
  }
  candidatas.sort((a, b) => a.largura * a.altura - b.largura * b.altura || a.vagas - b.vagas);
  const menorQuadrado = candidatas.find((item) => item.altura === item.largura)!;
  const menorRetangulo = candidatas.find((item) => item.altura !== item.largura)!;
  const comEspaco = candidatas.filter(({ largura, altura }) => {
    const menor = largura === altura ? menorQuadrado : menorRetangulo;
    return largura * altura * 100 >= menor.largura * menor.altura * percentualArea;
  });
  const quadrada = comEspaco.find((item) => item.altura === item.largura)!;
  const retangular = comEspaco.find((item) => item.altura !== item.largura)!;
  const maximoCompacto = Math.max(quadrada.largura * quadrada.altura, retangular.largura * retangular.altura) * 1.08;
  const opcoesBasicas = [quadrada, retangular, ...comEspaco.filter((item) =>
    item !== quadrada && item !== retangular && (!malha.ocuparTabuleiro || item.largura * item.altura <= maximoCompacto))];
  const compactas = sinuoso && malha.ocuparTabuleiro ? dimensoesSinuosasCompactas(config.quantidade, config.proporcao, malha) : [];
  const opcoes = compactas.length ? compactas : opcoesBasicas;
  const orientar = contorno || malha.ocuparTabuleiro || malha.metaQuarteiroes !== undefined || malha.metaBecos !== undefined || malha.bordas === "livre" || malha.quarteiroes || malha.semSaida || malha.comprimentoRuas || malha.cruzamentos || malha.orientacao;
  const tentativas = Math.min(14, Math.max(3, Math.floor(1_800_000 / (config.quantidade * config.propostas))));
  return Array.from({ length: config.propostas }, (_, i) => {
    let { largura, altura } = opcoes[i % opcoes.length];
    const { quantidade } = config;
    const alternativas: Celula[][] = [];
    if (sinuoso) {
      for (let j = 0; j < tentativas; j++) {
        const vertical = j % 2 === 1;
        const circuito = vertical ? sortearCircuitoSinuoso(altura, largura, quantidade, malha, config.priorizarPassagemInicio)
          .map(({ posX, posY }) => ({ posX: posY, posY: posX }))
          : sortearCircuitoSinuoso(largura, altura, quantidade, malha, config.priorizarPassagemInicio);
        if (circuito.length === quantidade && (malha.maximoCruzamentos === undefined ||
          medirMalha({ largura, altura, celulas: circuito }).cruzamentos <= malha.maximoCruzamentos)) alternativas.push(circuito);
      }
      if (!alternativas.length && malha.maximoCruzamentos !== undefined) {
        const trilha = trilhaSemCruzamentos(largura, altura, quantidade);
        ({ largura, altura } = trilha);
        alternativas.push(trilha.celulas);
      }
    } else {
      alternativas.push(preencherGrade(largura, altura, quantidade));
    }
    if (!sinuoso && orientar) {
      for (let j = 1; j < tentativas; j++) {
        if (contorno) {
          const livre = sortearContorno(largura, altura, quantidade, malha);
          if (livre.length === quantidade) alternativas.push(livre);
        } else if (malha.bordas !== "preservar" && j % 3 !== 0) {
          const livre = sortearMalha(largura, altura, quantidade, malha);
          if (livre.length === quantidade) alternativas.push(livre);
        } else if (j % 2 === 1) {
          alternativas.push(preencherGrade(altura, largura, quantidade, true).map(({ posX, posY }) => ({ posX: posY, posY: posX })));
        } else {
          alternativas.push(preencherGrade(largura, altura, quantidade, true));
        }
      }
    }
    const celulas = alternativas.length > 1 ? escolherMalha(largura, altura, alternativas, malha)
      : alternativas[0] ?? preencherGrade(largura, altura, quantidade);
    celulas.sort((a, b) => a.posY - b.posY || a.posX - b.posX);
    const grade = { id: i + 1, largura, altura, celulas };
    return malha.ocuparTabuleiro ? recortarMargens(grade, config.proporcao) : grade;
  });
}

function trilhaSemCruzamentos(largura: number, altura: number, quantidade: number) {
  // Linhas alternadas com uma única ligação nas voltas formam um caminho sem ramificações.
  while (Math.ceil(altura / 2) * largura + Math.floor(altura / 2) < quantidade) {
    largura++;
    altura++;
  }
  const celulas: Celula[] = [];
  for (let y = 0; celulas.length < quantidade; y++) {
    const inverter = Math.floor(y / 2) % 2 !== 0;
    const comprimento = y % 2 === 0 ? largura : 1;
    for (let x = 0; x < comprimento && celulas.length < quantidade; x++) {
      celulas.push({ posX: inverter !== (y % 2 === 1) ? largura - 1 - x : x, posY: y });
    }
  }
  return { largura, altura, celulas };
}

function recortarMargens(grade: GradeProposta, proporcao: number): GradeProposta {
  let esquerda = grade.largura, direita = 0, topo = grade.altura, base = 0;
  for (const { posX, posY } of grade.celulas) {
    esquerda = Math.min(esquerda, posX);
    direita = Math.max(direita, posX);
    topo = Math.min(topo, posY);
    base = Math.max(base, posY);
  }
  const larguraOcupada = direita - esquerda + 1;
  const alturaOcupada = base - topo + 1;
  const largura = Math.max(larguraOcupada, Math.ceil(alturaOcupada / proporcao));
  const altura = Math.max(alturaOcupada, Math.ceil(larguraOcupada / proporcao));
  const deslocarX = Math.floor((largura - larguraOcupada) / 2) - esquerda;
  const deslocarY = Math.floor((altura - alturaOcupada) / 2) - topo;
  return { ...grade, largura, altura, celulas: grade.celulas.map(({ posX, posY }) => ({ posX: posX + deslocarX, posY: posY + deslocarY })) };
}

function preencherGrade(largura: number, altura: number, quantidade: number, espalhar = false): Celula[] {
  // Cada área de 2 × 2 contém uma interseção de linha e coluna ímpares, inclusive nas bordas.
  const podeOcupar = (x: number, y: number) => x % 2 === 0 || y % 2 === 0;
  // Nas dimensões pares, a penúltima linha ou coluna liga os trechos da borda separados por quarteirões.
  const limiteX = largura - 1 - Number(largura % 2 === 0);
  const limiteY = altura - 1 - Number(altura % 2 === 0);
  const manterContorno = quantidade >= 2 * (limiteX + limiteY);
  const manterBordasIniciais = quantidade >= largura + altura - 1;
  const reservado = (x: number, y: number) => manterContorno
    ? x <= limiteX && y <= limiteY && (x === 0 || y === 0 || x === limiteX || y === limiteY)
    : manterBordasIniciais ? x === 0 || y === 0 : x === 0 && y === 0;
  const dependentes: number[][] = Array.from({ length: largura * altura }, () => []);
  const pendencias = new Uint8Array(dependentes.length);
  const celulas: Celula[] = [];
  const camadas: number[][] = Array.from({ length: Math.ceil(Math.min(largura, altura) / 2) }, () => []);
  let proximaCamada = camadas.length;

  function liberar(casa: number) {
    const x = casa % largura;
    const y = Math.floor(casa / largura);
    const camada = espalhar ? 0 : Math.min(x, y, largura - 1 - x, altura - 1 - y);
    camadas[camada].push(casa);
    proximaCamada = Math.min(proximaCamada, camada);
  }

  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      if (!podeOcupar(x, y)) continue;
      if (reservado(x, y)) {
        celulas.push({ posX: x, posY: y });
        continue;
      }
      const casa = y * largura + x;
      // A casa acima ou as laterais já ocupadas ligam qualquer encontro de canto por um lado.
      const apoios = y === 0 ? [casa - 1] : podeOcupar(x, y - 1)
        ? [casa - largura] : x === largura - 1 ? [casa - 1] : [casa - 1, casa + 1];
      for (const apoio of apoios) {
        if (reservado(apoio % largura, Math.floor(apoio / largura))) continue;
        pendencias[casa]++;
        dependentes[apoio].push(casa);
      }
      if (!pendencias[casa]) liberar(casa);
    }
  }

  while (celulas.length < quantidade) {
    while (!camadas[proximaCamada].length) proximaCamada++;
    const disponiveis = camadas[proximaCamada];
    const indice = randomInt(disponiveis.length);
    const casa = disponiveis[indice];
    disponiveis[indice] = disponiveis[disponiveis.length - 1];
    disponiveis.pop();
    celulas.push({ posX: casa % largura, posY: Math.floor(casa / largura) });
    for (const vizinha of dependentes[casa]) {
      if (--pendencias[vizinha] === 0) liberar(vizinha);
    }
  }
  return celulas;
}

export function temBlocoInvalido(celulas: readonly Celula[]): boolean {
  const ocupadas = new Set(celulas.map(({ posX, posY }) => `${posX},${posY}`));
  const tem = (x: number, y: number) => ocupadas.has(`${x},${y}`);
  return celulas.some(({ posX, posY }) => [-1, 1].some((lado) => {
    if (!tem(posX + lado, posY + 1)) return false;
    // Em cada par diagonal, exatamente uma das outras duas posições deve estar ocupada.
    return tem(posX + lado, posY) === tem(posX, posY + 1);
  }));
}

const sincronizadas: CompanhiaComNivel[] = ["MATERIAIS", "CONSTRUCAO", "ATAQUE", "DEFESA"];
const companhias = especiais.filter((base) => base.tipo === "COMPANHIA");
const inicio = especiais.find((base) => "subtipo" in base && base.subtipo === "INICIO")!;
const detencao = especiais.find((base) => "subtipo" in base && base.subtipo === "DETENCAO")!;
const bancoPrivado = companhia("BENEFICIO_SOCIAL");

interface Empresa { base: TituloBase; nivel?: number; faces?: number }

function companhia(subtipo: string): TituloBase {
  const base = companhias.find((item) => "subtipo" in item && item.subtipo === subtipo);
  if (!base) throw new Error(`Companhia ausente: ${subtipo}`);
  return base;
}

const niveis = sincronizadas.map(companhia);

function empresasAutomaticas(capacidade: number, proibicoes?: ProibicoesCompanhias): Empresa[] {
  const grupos = amostra(companhias.filter((b) => "subtipo" in b && !Object.hasOwn(companhiasPorNivel, b.subtipo)), companhias.length - niveis.length);

  const empresas: Empresa[] = [];
  const reservadas = Math.min(capacidade, grupos.length);
  for (const nivel of niveisCompanhia) {
    const grupo = niveis.filter((_, i) => companhiaPermitida(proibicoes, sincronizadas[i], nivel));
    if (grupo.length <= capacidade - reservadas - empresas.length) empresas.push(...grupo.map((base) => ({ base, nivel })));
  }
  const extras = capacidade - empresas.length;
  const formatos = amostra([8, 16, 32], 3);
  const prioridades = ["COMBUSTIVEL", "AVIACAO", "COMBUSTIVEL"];
  const tiposExtras = grupos.slice(0, extras);
  for (const prioridade of prioridades) {
    if (tiposExtras.length >= extras) break;
    const base = grupos.find((item) => "subtipo" in item && item.subtipo === prioridade)!;
    tiposExtras.push(base);
  }
  const contagem = new Map<TituloBase, number>();
  for (const base of tiposExtras) contagem.set(base, (contagem.get(base) ?? 0) + 1);
  while (tiposExtras.length < extras) {
    const base = grupos.reduce((menor, item) => (contagem.get(item) ?? 0) < (contagem.get(menor) ?? 0) ? item : menor);
    tiposExtras.push(base);
    contagem.set(base, (contagem.get(base) ?? 0) + 1);
  }
  let combustivel = 0;
  for (const base of tiposExtras) {
    const faces = "subtipo" in base && base.subtipo === "COMBUSTIVEL" ? formatos[combustivel++ % 3] : undefined;
    empresas.push({ base, faces });
  }
  return empresas;
}

function empresasDoJogo(config: Configuracao, capacidade: number): Empresa[] {
  if (config.quantidadesCompanhias) {
    return gruposDeCompanhias(config.quantidadesCompanhias).flatMap(({ subtipo, quantidade, ...detalhes }) =>
      Array.from({ length: quantidade }, () => ({ base: companhia(subtipo), ...detalhes })));
  }
  const reservas = config.reservasCompanhias;
  const proibicoes = config.proibicoesCompanhias;
  if (!reservas) return empresasAutomaticas(capacidade, proibicoes);
  const empresas: Empresa[] = companhiasReservadas(reservas).map(({ subtipo, ...detalhes }) =>
    ({ base: companhia(subtipo), ...detalhes }));
  if (!reservas.completar || empresas.length >= capacidade) return empresas;

  const materiais = niveis[0];
  const aeroporto = companhia("AVIACAO");
  for (const empresa of empresasAutomaticas(capacidade, proibicoes)) {
    if (empresas.length >= capacidade) break;
    const { base, nivel } = empresa;
    if (nivel !== undefined) {
      if (empresas.some((item) => item.base === base && item.nivel === nivel)) continue;
      if (base !== materiais && !empresas.some((item) => item.base === materiais && item.nivel === nivel)) {
        if (capacidade - empresas.length < 2) continue;
        empresas.push({ base: materiais, nivel });
      }
    }
    if (base === aeroporto && !empresas.some((item) => item.base === aeroporto)) {
      if (capacidade - empresas.length < 2) continue;
      empresas.push(empresa);
    }
    empresas.push(empresa);
  }
  while (empresas.length < capacidade) empresas.push({ base: companhia("TRANSPORTE") });
  return empresas;
}

function percorrerRuas(vizinhas: number[][], origem: number, bloqueio?: number) {
  const distancias = new Int32Array(vizinhas.length).fill(-1);
  distancias[origem] = 0;
  const fila = [origem];
  for (const atual of fila) {
    for (const vizinha of vizinhas[atual]) {
      if (vizinha === bloqueio || distancias[vizinha] >= 0) continue;
      distancias[vizinha] = distancias[atual] + 1;
      fila.push(vizinha);
    }
  }
  return { distancias, alcance: fila.length };
}

function inicioComMaiorDesvio(vizinhas: number[][], vagas: number[], preferirCruzamentos: boolean): number {
  const cruzamentos = preferirCruzamentos ? vagas.filter((i) => vizinhas[i].length >= 3) : [];
  const candidatas = cruzamentos.length ? cruzamentos : vagas.filter((i) => vizinhas[i].length >= 2);
  let melhor = vagas[0];
  let maior = -Infinity;
  for (const casa of candidatas.slice(0, 64)) {
    const entradas = vizinhas[casa];
    let soma = 0;
    for (let i = 0; i < entradas.length - 1; i++) {
      const { distancias, alcance } = percorrerRuas(vizinhas, entradas[i], casa);
      for (const saida of entradas.slice(i + 1)) {
        const distancia = distancias[saida];
        // Travessias sem desvio valem mais quando conectam duas partes grandes do mapa.
        soma += distancia >= 0 ? distancia : vizinhas.length + Math.min(alcance, vizinhas.length - 1 - alcance);
      }
    }
    const media = 2 * soma / (entradas.length * (entradas.length - 1));
    if (media > maior) {
      maior = media;
      melhor = casa;
    }
  }
  return melhor;
}

export function selecionarTitulos(config: Configuracao, grade: GradeProposta, jogoId: number, idInicial: number, jogadores: number): Titulo[] {
  const capacidade = limiteCompanhias(config.quantidade, jogadores);
  const empresas = empresasDoJogo(config, capacidade);
  const propriedades = config.quantidade - empresas.length - 2;
  const qtCidades = Math.min(cidades.length, propriedades);
  const cores = gerarCoresDeGrupos(Math.min(qtCidades, config.gruposCidades ?? configuracaoPadrao.gruposCidades));
  const distribuicao = amostra(Array.from({ length: qtCidades }, (_, i) => cores[i % cores.length]), qtCidades);
  const grupo = [
    ...empresas, { base: detencao },
    ...amostra(cidades, qtCidades).map((base, i) => ({ base, cor: distribuicao[i] })),
  ];
  // Perto do máximo do catálogo, o saldo das vagas usa modelos especiais repetíveis.
  while (grupo.length < config.quantidade - 1) grupo.push({ base: detencao });
  let modelos = [{ base: inicio }, ...amostra(grupo, grupo.length)];
  let posicoes = grade.celulas;
  if (config.especiaisNosCruzamentos) {
    const vizinhas = adjacencias(posicoes);
    const indices = posicoes.map((_, i) => i);
    const vagas = amostra(indices, indices.length);
    const grau = (i: number) => vizinhas[i].length;
    const cruzamento = (i: number) => grau(i) >= 3;
    const valeParaPrioridade = (base: TituloBase) => base === inicio || base === detencao || base === bancoPrivado;
    const posInicio = config.priorizarPassagemInicio ? inicioComMaiorDesvio(vizinhas, vagas, true)
      : vagas.find(cruzamento) ?? vagas.find((i) => grau(i) >= 2) ?? vagas[0];
    const { distancias } = percorrerRuas(vizinhas, posInicio);
    const porCruzamento = (a: number, b: number) => Number(cruzamento(b)) - Number(cruzamento(a));
    const porBeco = (a: number, b: number) => Number(grau(a) === 1) - Number(grau(b) === 1);
    const alcance = (i: number) => distancias[i] < 0 ? Number.MAX_SAFE_INTEGER : distancias[i];
    const detencoes = modelos.filter(({ base }) => base === detencao);
    const bancos = modelos.filter(({ base }) => base === bancoPrivado);
    const posDetencao = vagas.filter((i) => i !== posInicio)
      .sort((a, b) => porCruzamento(a, b) || porBeco(a, b) || alcance(a) - alcance(b))[0];
    const livres = vagas.filter((i) => i !== posInicio && i !== posDetencao);
    const prioritarios = [...bancos, ...detencoes.slice(1)];
    const vagasPrioritarias = livres.sort((a, b) => porCruzamento(a, b) || porBeco(a, b)).splice(0, prioritarios.length);
    const restantes = modelos.filter(({ base }) => !valeParaPrioridade(base));
    if (config.especiaisNosBecos === "priorizar" || config.especiaisNosBecos === "evitar") {
      const sinal = config.especiaisNosBecos === "priorizar" ? -1 : 1;
      livres.sort((a, b) => sinal * porBeco(a, b));
      restantes.sort((a, b) => Number(b.base.tipo === "ESPECIAL") - Number(a.base.tipo === "ESPECIAL"));
    }
    const emOrdem = [modelos[0], detencoes[0], ...prioritarios, ...restantes];
    const distribuidos = new Map([posInicio, posDetencao, ...vagasPrioritarias, ...livres]
      .map((posicao, i) => [posicao, emOrdem[i]]));
    const ordenados = [posInicio, ...indices.filter((i) => i !== posInicio)];
    posicoes = ordenados.map((i) => grade.celulas[i]);
    modelos = ordenados.map((i) => distribuidos.get(i)!);
  } else if (config.priorizarPassagemInicio || config.especiaisNosBecos === "priorizar" || config.especiaisNosBecos === "evitar") {
    const vizinhas = adjacencias(posicoes);
    const fimDeRua = vizinhas.map((vizinhos) => Number(vizinhos.length === 1));
    const sinal = config.especiaisNosBecos === "priorizar" ? -1 : config.especiaisNosBecos === "evitar" ? 1 : 0;
    const indices = posicoes.map((_, i) => i);
    const vagas = amostra(indices, indices.length).sort((a, b) => sinal * (fimDeRua[a] - fimDeRua[b]));
    if (config.priorizarPassagemInicio) {
      const posInicio = inicioComMaiorDesvio(vizinhas, vagas, false);
      vagas.splice(vagas.indexOf(posInicio), 1);
      vagas.unshift(posInicio);
    }
    const especiais = modelos.filter(({ base }) => base.tipo === "ESPECIAL");
    const comuns = modelos.filter(({ base }) => base.tipo !== "ESPECIAL");
    const emOrdem = [...especiais, ...comuns];
    const distribuidos = new Map(vagas.map((posicao, i) => [posicao, emOrdem[i]]));
    const ordenados = [vagas[0], ...indices.filter((i) => i !== vagas[0])];
    posicoes = ordenados.map((i) => grade.celulas[i]);
    modelos = ordenados.map((i) => distribuidos.get(i)!);
  }
  if (config.distribuicaoTitulos) {
    const fixos = config.especiaisNosCruzamentos
      ? new Set(modelos.flatMap(({ base }, i) => base === bancoPrivado ? [i] : [])) : undefined;
    espacarTitulos(modelos, adjacencias(posicoes), config.distribuicaoTitulos, fixos);
  }
  const titulos = posicoes.map((pos, i): Titulo => {
    const { base, nivel, faces, cor } = modelos[i] as Empresa & { cor?: string };
    const companhia = base.tipo === "COMPANHIA";
    return {
      ...pos, id: idInicial + i, jogoId, tituloBaseId: base.id, jogadorId: null, casas: 0, defesas: 0, nivel,
      valorCentavos: base.tipo === "ESPECIAL" ? 0 : Math.round(sortear(config.valor)),
      cor: cor ?? null,
      taxaCentavos: companhia ? Math.round(sortear(config.taxa)) : undefined,
      repasse: companhia ? sortear(base.subtipo === "BENEFICIO_SOCIAL" ?
        config.participacaoSocial ?? configuracaoPadrao.participacaoSocial : config.repasse) / 100 : undefined,
      faces,
    };
  });
  const materiais = new Map<number | undefined, { ids: number[]; proximo: number }>();
  for (const titulo of titulos) {
    if (titulo.tituloBaseId !== niveis[0].id) continue;
    const nivel = materiais.get(titulo.nivel) ?? { ids: [], proximo: 0 };
    nivel.ids.push(titulo.id);
    materiais.set(titulo.nivel, nivel);
  }
  for (const titulo of titulos) {
    if (!niveis.slice(1).some((base) => base.id === titulo.tituloBaseId)) continue;
    const nivel = materiais.get(titulo.nivel);
    if (nivel) titulo.materialId = nivel.ids[nivel.proximo++ % nivel.ids.length];
  }
  return titulos;
}

export function adjacencias(titulos: readonly Celula[]): number[][] {
  const posicoes = new Map(titulos.map(({ posX, posY }, i) => [`${posX},${posY}`, i]));
  return titulos.map(({ posX, posY }) =>
    [[posX + 1, posY], [posX - 1, posY], [posX, posY + 1], [posX, posY - 1]]
      .map(([x, y]) => posicoes.get(`${x},${y}`)).filter((indice) => indice !== undefined));
}
