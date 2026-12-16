import { adicionalConstrucao, type NivelCasa } from "./construcoes";
import { limiteValorCentavos, type Bilhete, type Configuracao } from "./avancado";
import type { OfertaSeguro, SubtipoTitulo, Titulo } from "./types";

export const servicosDeCompanhia = {
  CASA: { nome: "Construir casas", companhia: "CONSTRUCAO", tarifaPadrao: 5_000 },
  DEMOLICAO: { nome: "Demolir casas", companhia: "CONSTRUCAO", tarifaPadrao: 5_000 },
  DEFESA: { nome: "Instalar defesas", companhia: "DEFESA", tarifaPadrao: 3_000 },
  ATAQUE: { nome: "Comprar ataques", companhia: "ATAQUE", tarifaPadrao: 4_000 },
} satisfies Record<string, { nome: string; companhia: SubtipoTitulo; tarifaPadrao: number }>;

export type ServicoCompanhia = keyof typeof servicosDeCompanhia;
export const companhiasComCompraDireta: ReadonlySet<SubtipoTitulo> = new Set([
  ...Object.values(servicosDeCompanhia).map(({ companhia }) => companhia), "COMBUSTIVEL", "AVIACAO", "SEGURO",
]);
export const tarifaPadraoAeroporto = 2_500;
export const tarifaPadraoDados = 1_500;
export const tarifaPadraoSeguro = 1_500;

export function bloqueiaCasasDoBancoPorCompanhia(config?: Pick<Configuracao, "bloquearCasasDoBancoPorCompanhia">): boolean {
  return config?.bloquearCasasDoBancoPorCompanhia !== false;
}

export function tarifaReferenciaConstrucao(construtorasDoNivel: readonly Titulo[], companhia?: Titulo): number {
  const { tarifaPadrao } = servicosDeCompanhia.CASA;
  if (companhia) return companhia.taxaCentavos ?? tarifaPadrao;
  const ativas = construtorasDoNivel.filter(({ jogadorId }) => jogadorId !== null);
  const referencias = ativas.length ? ativas : construtorasDoNivel;
  if (!referencias.length) return tarifaPadrao;
  return Math.round(referencias.reduce((total, { taxaCentavos }) => total + (taxaCentavos ?? tarifaPadrao), 0) / referencias.length);
}

export const categoriasPassagem = {
  1: "Aeroporto emissor · dado obrigatório",
  2: "Qualquer origem · dado obrigatório",
  3: "Qualquer origem · dado opcional",
} satisfies Record<Bilhete["categoria"], string>;

export function origemAceitaPeloBilhete(bilhete: Bilhete, origemId?: number): boolean {
  return bilhete.categoria !== 1 || bilhete.companhiaId === origemId;
}

export interface CotacaoPassagem {
  precoCentavos: number;
  parcelaPropriaCentavos: number;
  impostoCentavos: number;
  totalCentavos: number;
}

export function seguroDoBanco(tarifaCentavos: number | undefined, indice: number) {
  const premioCentavos = Math.max(1, Math.round((tarifaCentavos ?? tarifaPadraoSeguro) * indice));
  return { premioCentavos, coberturaCentavos: Math.min(limiteValorCentavos, premioCentavos * 5) };
}

export const modalidadesSeguro = {
  LIMITE: "Cobrir até o limite",
  EXCEDENTE: "Cobrir acima da franquia",
} as const;

export type ModalidadeSeguro = keyof typeof modalidadesSeguro;

export function modalidadeSeguroValida(modalidade: unknown): modalidade is ModalidadeSeguro | undefined {
  return modalidade === undefined || modalidade === "LIMITE" || modalidade === "EXCEDENTE";
}

export function valorCobertoPeloSeguro(aluguel: number, apolice?: Pick<OfertaSeguro, "modalidadeSeguro" | "coberturaCentavos">): number {
  if (!apolice) return 0;
  return apolice.modalidadeSeguro === "EXCEDENTE"
    ? Math.max(0, aluguel - apolice.coberturaCentavos)
    : Math.min(aluguel, apolice.coberturaCentavos);
}

export function precoServicoCompanhia(produto: ServicoCompanhia, tarifaAtual: number, indice: number,
  nivel: NivelCasa, valorBaseImovel: number, balcao: boolean, config?: Configuracao): { precoUnitario: number; revendaUnitaria: number } {
  if (produto === "CASA") return {
    precoUnitario: config?.percentualCasa === undefined ? tarifaAtual + Math.round(adicionalConstrucao(valorBaseImovel, nivel) * indice) :
      balcao ? Math.round(valorBaseImovel * config.percentualCasa / 100 * nivel * indice) : tarifaAtual, revendaUnitaria: 0,
  };
  if (produto === "DEMOLICAO") {
    const revendaUnitaria = Math.round((config?.percentualCasa === undefined ? adicionalConstrucao(valorBaseImovel, nivel) : valorBaseImovel * config.percentualCasa / 100 * nivel) * .8 * indice);
    return { precoUnitario: balcao ? Math.min(tarifaAtual, Math.floor(revendaUnitaria * .2)) : tarifaAtual, revendaUnitaria };
  }
  if (produto === "DEFESA" && config?.percentualDefesa !== undefined)
    return { precoUnitario: balcao ? Math.round(valorBaseImovel * config.percentualDefesa / 100 * nivel * indice) : tarifaAtual, revendaUnitaria: 0 };
  if (produto === "ATAQUE" && config?.precoAtaquePorNivelCentavos !== undefined)
    return { precoUnitario: balcao ? Math.round(config.precoAtaquePorNivelCentavos * nivel * indice) : tarifaAtual, revendaUnitaria: 0 };
  return { precoUnitario: tarifaAtual, revendaUnitaria: 0 };
}

/** Preços médios de balcão N3 antes de impostos e atualização monetária. */
export function compararAtaqueDefesaNivel3(config: Configuracao) {
  const valor = config.valor.media;
  const defesa = precoServicoCompanhia("DEFESA", servicosDeCompanhia.DEFESA.tarifaPadrao, 1, 3, valor, true, config).precoUnitario;
  const ataque = precoServicoCompanhia("ATAQUE", servicosDeCompanhia.ATAQUE.tarifaPadrao, 1, 3, valor, true, config).precoUnitario;
  return { valorTituloCentavos: valor, ataqueCentavos: ataque, defesaCentavos: defesa };
}

function fatorPassagem(categoria: Bilhete["categoria"], taxaVoo?: Configuracao["taxaVoo"]): number {
  return 1 + (taxaVoo ?? 0) / 100 * (categoria - 1);
}

export function precoPassagem(valor: number, categoria: Bilhete["categoria"], taxaVoo?: Configuracao["taxaVoo"]): number {
  return Math.round(valor * fatorPassagem(categoria, taxaVoo));
}

export function precoPassagemMercado(base: number, indice: number, categoria: Bilhete["categoria"], taxaVoo?: Configuracao["taxaVoo"]): number {
  return base * indice * fatorPassagem(categoria, taxaVoo);
}
