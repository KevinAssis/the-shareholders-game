import { companhiaPermitida, companhiasPorNivel, companhiasSemNivel, companhiasTributaveis, configuracaoPadrao, dadosCompanhia, faixaImpostoAdaptativo,
  limiteGruposDeCidades, limitePropostas, limiteValorCentavos, maximoEspacoExtra, minimoDeTitulos, niveisCompanhia, periodosJuros, preferenciasMalhaPadrao,
  precosMercado, prioridadesMercado, regrasMercadoPadrao, reservasVazias, totalCompanhias, transacoesTributaveis,
  type CompanhiaComNivel, type CompanhiaSemNivel, type Configuracao, type Distribuicao,
  type ImpostosConfigurados, type PreferenciasMalha, type ProibicoesCompanhias, type QuantidadesCompanhias,
  type PausaTurno, type RegrasMercado, type ReservasCompanhias } from "@core";
import { cidades, especiais } from "../catalogo.ts";
import { exigir } from "../partida/estado.ts";

export const MAXIMO_TITULOS = cidades.length + especiais.length;

export function validarRegrasMercado(entrada: unknown): RegrasMercado {
  const regra = entrada as RegrasMercado;
  exigir(regra && typeof regra === "object" && typeof regra.prioridade === "string" &&
    Object.hasOwn(prioridadesMercado, regra.prioridade) && (regra.preco === undefined ||
      (typeof regra.preco === "string" && Object.hasOwn(precosMercado, regra.preco))), "regras de cruzamento de ordens inválidas");
  exigir(regra.cruzamento === undefined || regra.cruzamento === "MESMO_PRECO" || regra.cruzamento === "DESATIVADO",
    "modo de cruzamento inválido");
  return { prioridade: regra.prioridade, ...(regra.cruzamento !== undefined && { cruzamento: regra.cruzamento }) };
}

function numero(valor: unknown, minimo: number, maximo: number, campo: string, inteiro = false): number {
  exigir(typeof valor === "number" && Number.isFinite(valor) && valor >= minimo && valor <= maximo &&
    (!inteiro || Number.isInteger(valor)), Number.isFinite(maximo)
    ? `${campo} deve estar entre ${minimo} e ${maximo}` : `${campo} deve ser um número finito a partir de ${minimo}`);
  return valor;
}

export function validarPausaTurno(entrada: unknown): PausaTurno | null {
  if (entrada === null) return null;
  exigir(entrada !== null && typeof entrada === "object", "intervalo da pausa inválido");
  const pausa = entrada as PausaTurno;
  const inicio = numero(pausa.inicio, 0, 1439, "início da pausa em minutos", true);
  const fim = numero(pausa.fim, 0, 1439, "fim da pausa em minutos", true);
  exigir(inicio !== fim, "início e fim da pausa devem ser diferentes");
  return { inicio, fim };
}

function tabela<T>(entrada: unknown, chaves: readonly string[], validar: (valor: unknown, chave: string) => T,
  erro?: string): Record<string, T> {
  if (entrada === undefined) return {};
  exigir(entrada !== null && typeof entrada === "object" && !Array.isArray(entrada), erro ?? "configuração de impostos inválida");
  return Object.fromEntries(Object.entries(entrada).map(([chave, valor]) => {
    exigir(chaves.includes(chave), erro ?? "uma categoria de imposto é inválida");
    return [chave, validar(valor, chave)];
  }));
}

export function validarImpostos(entrada: unknown): ImpostosConfigurados | undefined {
  if (entrada === undefined) return;
  const percentual = (valor: unknown) => numero(valor, 0, 100, "taxa de imposto");
  const transacoes = Object.keys(transacoesTributaveis);
  const niveis = niveisCompanhia.map(String);
  const validarFaixa = (valor: unknown, chave: string) => chave === "padrao" ? percentual(valor) : tabela(valor, niveis, percentual);
  const regras = tabela(entrada, ["padrao", "minimoAdaptativo", "maximoAdaptativo", "transacoes", "companhias"], (valor, nome) => {
    if (nome === "padrao" || nome === "minimoAdaptativo" || nome === "maximoAdaptativo") return percentual(valor);
    if (nome === "transacoes") return tabela(valor, transacoes, percentual);
    return tabela(valor, Object.keys(companhiasTributaveis), (regra, tipo) => {
      const campos = Object.hasOwn(companhiasPorNivel, tipo) ? ["padrao", "niveis"] : ["padrao"];
      return tabela(regra, [...campos, "transacoes"], (taxa, chave) => chave === "transacoes"
        ? tabela(taxa, transacoes, (faixa) => tabela(faixa, campos, validarFaixa))
        : validarFaixa(taxa, chave));
    });
  });
  const impostos = regras as ImpostosConfigurados;
  const { minimo, maximo } = faixaImpostoAdaptativo(impostos);
  exigir(minimo <= maximo, "o mínimo do imposto adaptativo deve ser menor ou igual ao máximo");
  return impostos;
}

function distribuicao(entrada: unknown, padrao: Distribuicao, limite: number, campo: string): Distribuicao {
  exigir(entrada === undefined || (entrada !== null && typeof entrada === "object"), `${campo} inválido`);
  const dados = { ...padrao, ...entrada as object };
  const minimo = numero(dados.minimo, 0, limite, `${campo}: mínimo`);
  const maximo = numero(dados.maximo, minimo, limite, `${campo}: máximo`);
  return { minimo, maximo, media: numero(dados.media, minimo, maximo, `${campo}: média`),
    desvio: numero(dados.desvio, 0, limite, `${campo}: desvio`) };
}

function selecoes<T>(entrada: unknown, permitidos: readonly T[], erro = "uma das reservas é inválida"): T[] {
  if (entrada === undefined) return [];
  exigir(Array.isArray(entrada) && entrada.every((item) => permitidos.includes(item)), erro);
  return permitidos.filter((item) => entrada.includes(item));
}

function validarProibicoes(entrada: unknown, reservas?: ReservasCompanhias): ProibicoesCompanhias | undefined {
  if (entrada === undefined) return;
  const erro = "proibição de nível de companhia inválida";
  exigir(entrada !== null && typeof entrada === "object" && !Array.isArray(entrada), erro);
  const dados = entrada as Partial<ProibicoesCompanhias>;
  const tipos = dados.tipos === undefined ? {} : dados.tipos;
  exigir(tipos !== null && typeof tipos === "object" && !Array.isArray(tipos) &&
    Object.keys(tipos).every((tipo) => Object.hasOwn(companhiasPorNivel, tipo)), erro);
  const proibicoes: ProibicoesCompanhias = { niveis: selecoes(dados.niveis, niveisCompanhia, erro), tipos: {} };
  for (const tipo of Object.keys(companhiasPorNivel) as CompanhiaComNivel[]) {
    const niveis = selecoes(tipos[tipo], niveisCompanhia, erro);
    if (niveis.length) proibicoes.tipos[tipo] = niveis;
  }
  for (const tipo of Object.keys(companhiasPorNivel) as CompanhiaComNivel[]) {
    for (const nivel of reservas?.niveis[tipo] ?? []) {
      exigir(companhiaPermitida(proibicoes, tipo, nivel),
        `A reserva de ${companhiasPorNivel[tipo]} N${nivel} conflita com uma proibição desse nível ou de Materiais vinculados.`);
    }
  }
  return proibicoes;
}

function validarReservas(entrada: unknown): ReservasCompanhias | undefined {
  if (entrada === undefined) return;
  exigir(entrada !== null && typeof entrada === "object" && !Array.isArray(entrada), "reservas inválidas");
  const dados = entrada as Partial<ReservasCompanhias>;
  exigir(dados.completar === undefined || typeof dados.completar === "boolean", "preenchimento de companhias inválido");
  const niveis = dados.niveis ?? reservasVazias.niveis;
  exigir(typeof niveis === "object" && !Array.isArray(niveis), "níveis de companhia inválidos");
  return {
    niveis: {
      CONSTRUCAO: selecoes(niveis.CONSTRUCAO, niveisCompanhia), MATERIAIS: selecoes(niveis.MATERIAIS, niveisCompanhia),
      DEFESA: selecoes(niveis.DEFESA, niveisCompanhia), ATAQUE: selecoes(niveis.ATAQUE, niveisCompanhia),
    },
    tipos: selecoes(dados.tipos, Object.keys(companhiasSemNivel) as CompanhiaSemNivel[]),
    combustivel: selecoes(dados.combustivel, dadosCompanhia),
    completar: dados.completar ?? false,
  };
}

function validarQuantidades(entrada: unknown, proibicoes?: ProibicoesCompanhias): QuantidadesCompanhias | undefined {
  if (entrada === undefined) return;
  const erro = "quantidades de companhias inválidas";
  const campos = tabela(entrada, ["niveis", "tipos", "combustivel"], (valor) => valor, erro);
  const quantidade = (valor: unknown) => numero(valor, 0, MAXIMO_TITULOS, "quantidade de companhias", true);
  const niveis = tabela(campos.niveis, Object.keys(companhiasPorNivel), (niveisDoTipo) =>
    tabela(niveisDoTipo, niveisCompanhia.map(String), quantidade, erro), erro) as NonNullable<QuantidadesCompanhias["niveis"]>;
  const tipos = tabela(campos.tipos, Object.keys(companhiasSemNivel), quantidade, erro);
  const combustivel = tabela(campos.combustivel, dadosCompanhia.map(String), quantidade, erro);
  for (const nivel of niveisCompanhia) {
    for (const tipo of Object.keys(companhiasPorNivel) as CompanhiaComNivel[]) {
      if (!niveis[tipo]?.[nivel]) continue;
      exigir(companhiaPermitida(proibicoes, tipo, nivel), `${companhiasPorNivel[tipo]} N${nivel} está proibida`);
      exigir(tipo === "MATERIAIS" || (niveis.MATERIAIS?.[nivel] ?? 0) > 0,
        `${companhiasPorNivel[tipo]} N${nivel} exige pelo menos uma companhia de Materiais N${nivel}`);
    }
  }
  return { niveis, tipos, combustivel };
}

export function validarConfiguracao(entrada: unknown, jogadores: number): Configuracao {
  exigir(entrada === undefined || (entrada !== null && typeof entrada === "object"), "configuração inválida");
  const dados = { ...configuracaoPadrao, ...entrada as object };
  exigir(dados.aluguel === "EXPONENCIAL" || dados.aluguel === "LOGARITMICO", "fórmula de aluguel inválida");
  exigir(Object.hasOwn(periodosJuros, dados.periodicidadeJuros), "periodicidade de juros inválida");
  exigir(typeof dados.sortearTurnos === "boolean", "opção de sorteio de turnos inválida");
  exigir(typeof dados.minimoPorCompanhia === "boolean", "seleção de companhias inválida");
  exigir(typeof dados.bloquearCasasDoBancoPorCompanhia === "boolean", "bloqueio de casas do banco inválido");
  const opcionais = ["direitosMovimento", "contratosOperacao", "acompanharTitulos", "liquidarObrasPorCusto",
    "candidaturaOlimpiadas", "beneficioComArrecadacao", "indiceComReservas", "comprarComDividas", "financiarAcimaDoCaixa"] as const;
  for (const campo of opcionais) exigir(typeof dados[campo] === "boolean", `opção inválida: ${campo}`);
  exigir(["IGNORAR", "BLOQUEAR", "EQUIVALENCIA"].includes(dados.regraNiveisAtaque!), "regra de níveis de ataque inválida");
  exigir(typeof dados.ataqueSuperiorMultiplo === "boolean", "opção de ataque superior inválida");
  const fatorNiveisAtaque = numero(dados.fatorNiveisAtaque, 2, 4, "fator entre níveis de ataque", true);
  const reservasCompanhias = validarReservas(dados.reservasCompanhias);
  const proibicoesCompanhias = validarProibicoes(dados.proibicoesCompanhias, reservasCompanhias);
  const quantidadesCompanhias = validarQuantidades(dados.quantidadesCompanhias, proibicoesCompanhias);
  exigir(!reservasCompanhias || !quantidadesCompanhias, "escolha reservas ou quantidades exatas de companhias");
  const minimo = minimoDeTitulos(dados.minimoPorCompanhia, reservasCompanhias, jogadores, quantidadesCompanhias);
  exigir(jogadores <= cidades.length, "o catálogo não tem cidades suficientes para os jogadores");
  const quantidade = numero(dados.quantidade, minimo, MAXIMO_TITULOS, "número de títulos", true);
  exigir(!quantidadesCompanhias || quantidade - totalCompanhias(quantidadesCompanhias) - 2 <= cidades.length,
    "o catálogo não tem cidades suficientes para a composição escolhida");
  const maximoGrupos = limiteGruposDeCidades(quantidade, reservasCompanhias, jogadores, quantidadesCompanhias);
  const gruposInformados = (entrada as Partial<Configuracao> | undefined)?.gruposCidades;
  const gruposCidades = numero(gruposInformados === undefined
    ? Math.min(configuracaoPadrao.gruposCidades, maximoGrupos) : gruposInformados,
    1, maximoGrupos, "grupos de cidades", true);
  const limite = numero(dados.limiteInflacao, 0, Infinity, "limite de inflação");
  exigir(dados.malha !== null && typeof dados.malha === "object" && !Array.isArray(dados.malha), "preferências de ruas inválidas");
  const malha = { ...preferenciasMalhaPadrao, ...dados.malha };
  exigir(malha.bordas === "preferir" || malha.bordas === "preservar" || malha.bordas === "livre", "preferência de bordas inválida");
  exigir(malha.modelo === undefined || malha.modelo === "sorteio" || malha.modelo === "contorno" || malha.modelo === "sinuoso",
    "modelo de ruas inválido");
  exigir(malha.ocuparTabuleiro === undefined || typeof malha.ocuparTabuleiro === "boolean", "opção de ocupação do tabuleiro inválida");
  const meta = (valor: unknown, campo: string) => valor === undefined ? undefined : numero(valor, 0, MAXIMO_TITULOS, campo, true);
  const distribuicaoTitulos = dados.distribuicaoTitulos;
  if (distribuicaoTitulos !== undefined) {
    exigir(distribuicaoTitulos && typeof distribuicaoTitulos === "object" &&
      ["separarCompanhias", "separarCores", "aeroportosLonge"].every((campo) =>
        typeof distribuicaoTitulos[campo as keyof typeof distribuicaoTitulos] === "boolean"), "distribuição dos títulos inválida");
  }
  const preferencia = (campo: "quarteiroes" | "semSaida" | "comprimentoRuas" | "cruzamentos" | "orientacao", rotulo: string) => numero(malha[campo], -2, 2, rotulo, true);
  const especiaisNosBecos = dados.especiaisNosBecos;
  exigir(especiaisNosBecos === "livre" || especiaisNosBecos === "priorizar" || especiaisNosBecos === "evitar", "preferência de casas especiais inválida");
  const especiaisNosCruzamentos = dados.especiaisNosCruzamentos;
  exigir(especiaisNosCruzamentos === undefined || typeof especiaisNosCruzamentos === "boolean", "preferência de cruzamentos inválida");
  const priorizarPassagemInicio = dados.priorizarPassagemInicio;
  exigir(priorizarPassagemInicio === undefined || typeof priorizarPassagemInicio === "boolean", "preferência de passagem pelo Início inválida");
  return {
    quantidade, gruposCidades, regraNiveisAtaque: dados.regraNiveisAtaque, fatorNiveisAtaque, ataqueSuperiorMultiplo: dados.ataqueSuperiorMultiplo,
    sortearTurnos: dados.sortearTurnos,
    cotasParaBalcao: numero(dados.cotasParaBalcao, 0, 1000, "cotas para acessar o balcão", true),
    pausaTurno: dados.pausaTurno === undefined ? undefined : validarPausaTurno(dados.pausaTurno),
    segundosPorTurno: numero(dados.segundosPorTurno, 0, 604800, "tempo por turno em segundos", true),
    direitosMovimento: dados.direitosMovimento, contratosOperacao: dados.contratosOperacao,
    acompanharTitulos: dados.acompanharTitulos, liquidarObrasPorCusto: dados.liquidarObrasPorCusto,
    candidaturaOlimpiadas: dados.candidaturaOlimpiadas, beneficioComArrecadacao: dados.beneficioComArrecadacao,
    indiceComReservas: dados.indiceComReservas, comprarComDividas: dados.comprarComDividas,
    financiarAcimaDoCaixa: dados.financiarAcimaDoCaixa,
    ajusteJurosPercentual: numero(dados.ajusteJurosPercentual ?? 0, -20, 20, "ajuste dos juros correntes"),
    saldoInicialTesouroSocialCentavos: numero(dados.saldoInicialTesouroSocialCentavos, 0, limiteValorCentavos, "saldo inicial do caixa social", true),
    percentualTesouroPorBeneficio: numero(dados.percentualTesouroPorBeneficio, 0, 100, "percentual do caixa por benefício"),
    janelaBonusInicio: numero(dados.janelaBonusInicio, 0, 30, "janela do bônus de Início", true),
    carenciaJurosAntigos: numero(dados.carenciaJurosAntigos, 0, 100_000, "carência das dívidas antigas", true),
    adicionalJurosAntigos: numero(dados.adicionalJurosAntigos, 0, 20, "acréscimo por idade da dívida"),
    tetoJurosAntigos: numero(dados.tetoJurosAntigos, 0, 20, "teto do acréscimo por idade"),
    intervaloLeiloes: numero(dados.intervaloLeiloes, 0, 100_000, "intervalo dos leilões", true),
    tarifaMaisUmCentavos: numero(dados.tarifaMaisUmCentavos, 0, limiteValorCentavos, "tarifa do direito +1", true),
    tarifaMenosUmCentavos: numero(dados.tarifaMenosUmCentavos, 0, limiteValorCentavos, "tarifa do direito −1", true),
    intervaloJurosSazonais: numero(dados.intervaloJurosSazonais, 0, 100_000, "intervalo dos juros sazonais", true),
    adicionalJurosSazonais: numero(dados.adicionalJurosSazonais, 0, 20, "adicional sazonal"),
    saldoInicialCentavos: numero(dados.saldoInicialCentavos, 1, limiteValorCentavos, "saldo inicial em centavos", true),
    bonusInicioCentavos: numero(dados.bonusInicioCentavos, 0, limiteValorCentavos, "bônus do Início em centavos", true),
    propostas: numero(dados.propostas, 2, limitePropostas(quantidade), "propostas", true),
    proporcao: numero(dados.proporcao, 1.1, 4, "proporção"),
    espacoExtra: numero(dados.espacoExtra, 0, maximoEspacoExtra, "espaço extra", true),
    especiaisNosBecos, especiaisNosCruzamentos, priorizarPassagemInicio,
    distribuicaoTitulos: distribuicaoTitulos && { separarCompanhias: distribuicaoTitulos.separarCompanhias,
      separarCores: distribuicaoTitulos.separarCores, aeroportosLonge: distribuicaoTitulos.aeroportosLonge },
    malha: { modelo: malha.modelo, metaQuarteiroes: meta(malha.metaQuarteiroes, "meta de quarteirões"),
      ocuparTabuleiro: malha.ocuparTabuleiro, metaBecos: meta(malha.metaBecos, "meta de becos"),
      maximoCruzamentos: meta(malha.maximoCruzamentos, "limite de cruzamentos"),
      quarteiroes: preferencia("quarteiroes", "quarteirões"), semSaida: preferencia("semSaida", "ruas sem saída"),
      comprimentoRuas: preferencia("comprimentoRuas", "comprimento das ruas"), cruzamentos: preferencia("cruzamentos", "cruzamentos"),
      orientacao: preferencia("orientacao", "orientação das ruas"), bordas: malha.bordas },
    valor: distribuicao(dados.valor, configuracaoPadrao.valor, 100_000_000, "valor"),
    taxa: distribuicao(dados.taxa, configuracaoPadrao.taxa, 100_000_000, "taxa"),
    repasse: distribuicao(dados.repasse, configuracaoPadrao.repasse, 100, "repasse"),
    participacaoSocial: distribuicao(dados.participacaoSocial, configuracaoPadrao.participacaoSocial, 100, "participação social"),
    aluguel: dados.aluguel,
    baseAluguelExponencial: dados.baseAluguelExponencial === undefined ? undefined : numero(dados.baseAluguelExponencial, 1.01, 10, "base do aluguel exponencial"),
    baseAluguelLogaritmico: dados.baseAluguelLogaritmico === undefined ? undefined : numero(dados.baseAluguelLogaritmico, 1.01, 10, "base do aluguel logarítmico"),
    multiplicadorNiveisAluguel: dados.multiplicadorNiveisAluguel === undefined ? undefined : numero(dados.multiplicadorNiveisAluguel, 0, 10, "multiplicador dos níveis de aluguel"),
    percentualPedagio: dados.percentualPedagio === undefined ? 100 : numero(dados.percentualPedagio, 0, 1000, "percentual do pedágio"),
    percentualAluguel: dados.percentualAluguel === undefined ? undefined : numero(dados.percentualAluguel, 0, 1000, "percentual do aluguel"),
    percentualCasa: dados.percentualCasa === undefined ? undefined : numero(dados.percentualCasa, 0, 1000, "percentual da casa"),
    percentualDefesa: dados.percentualDefesa === undefined ? undefined : numero(dados.percentualDefesa, 0, 1000, "percentual da defesa"),
    precoAtaquePorNivelCentavos: dados.precoAtaquePorNivelCentavos === undefined ? undefined : numero(dados.precoAtaquePorNivelCentavos, 0, limiteValorCentavos, "preço de ataque", true),
    periodicidadeJuros: dados.periodicidadeJuros,
    metaInflacao: numero(dados.metaInflacao, -100, limite, "meta de inflação"), limiteInflacao: limite,
    impostos: validarImpostos(dados.impostos),
    intervaloOlimpiadas: numero(dados.intervaloOlimpiadas, 0, 100_000, "intervalo das Olimpíadas", true),
    bonusOlimpiadas: numero(dados.bonusOlimpiadas, 0, 10_000, "bônus de aluguel das Olimpíadas"),
    monopolio: numero(dados.monopolio, 0, 100, "limite antimonopólio"),
    cidadesAdjacentes: numero(dados.cidadesAdjacentes, 1, MAXIMO_TITULOS, "cidades adjacentes", true),
    lucroJusto: numero(dados.lucroJusto, 0, 1000, "lucro justo"),
    carenciaOfertaMulta: numero(dados.carenciaOfertaMulta, 1, 100, "carência de ofertas para a multa", true),
    mercado: validarRegrasMercado(dados.mercado === undefined ? regrasMercadoPadrao : dados.mercado),
    bloquearCasasDoBancoPorCompanhia: dados.bloquearCasasDoBancoPorCompanhia,
    taxaVoo: numero(dados.taxaVoo, 0, 10000, "taxa de voo"),
    minimoPorCompanhia: dados.minimoPorCompanhia, reservasCompanhias, quantidadesCompanhias, proibicoesCompanhias,
  };
}

export function sortear(distribuicao: Distribuicao): number {
  const normal = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
  return Math.max(distribuicao.minimo, Math.min(distribuicao.maximo, distribuicao.media + normal * distribuicao.desvio));
}

export function configuracaoDaGrade(config: Configuracao, quantidade: number, jogadores: number): Configuracao {
  return validarConfiguracao({ ...config, quantidade,
    propostas: Math.min(config.propostas, limitePropostas(quantidade)),
    gruposCidades: Math.min(config.gruposCidades ?? configuracaoPadrao.gruposCidades,
      limiteGruposDeCidades(quantidade, config.reservasCompanhias, jogadores, config.quantidadesCompanhias)),
  }, jogadores);
}
