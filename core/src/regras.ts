import { limiteValorCentavos, type Configuracao, type PeriodicidadeJuros, type RegrasMercado } from "./avancado";
import { adicionalConstrucao, contagemCasas, niveisCasas } from "./construcoes";
import type { ImpostosConfigurados } from "./impostos";
import type { Titulo, TituloBase } from "./types";

export const beneficioSocialPadrao = { valorCentavos: 5_000, repasse: .15 } as const;

export function beneficioSocialDoTitulo(titulo: Pick<Titulo, "taxaCentavos" | "repasse" | "jogadorId">, indice: number, saldoTesouro?: number, percentualTesouro = 5) {
  const base = titulo.taxaCentavos ?? beneficioSocialPadrao.valorCentavos;
  const total = saldoTesouro === undefined ? Math.round(base * indice) : Math.min(saldoTesouro,
    Math.round(saldoTesouro * (percentualTesouro / 100) * (base / beneficioSocialPadrao.valorCentavos)));
  const repasse = titulo.jogadorId === null ? 0 : titulo.repasse ?? beneficioSocialPadrao.repasse;
  const cotistasCentavos = Math.round(total * repasse);
  return { visitanteCentavos: total - cotistasCentavos, cotistasCentavos, repasse };
}

export function custoFisicoDasObras(titulo: Titulo): number {
  return titulo.custoObrasPorNivel?.reduce((total, custo) => total + custo, 0) ??
    contagemCasas(titulo).reduce((total, quantidade, i) => total + quantidade * adicionalConstrucao(titulo.valorCentavos, niveisCasas[i]), 0);
}

export function valorLiquidacaoPeloCusto(titulo: Titulo, indice: number): number {
  const base = titulo.valorCentavos + .8 * custoFisicoDasObras(titulo) + 1_500 * titulo.defesas;
  return Math.min(limiteValorCentavos, Math.round(base * indice));
}

export function adicionalPorIdadeDaDivida(config: Configuracao | undefined, rodada: number, origem?: number): number {
  if (origem === undefined) return 0;
  const idade = Math.max(0, rodada - origem - (config?.carenciaJurosAntigos ?? 3));
  return Math.min(config?.tetoJurosAntigos ?? 3, idade * (config?.adicionalJurosAntigos ?? 0)) / 100;
}

export const modosNiveisAtaque = {
  IGNORAR: "Ignorar níveis", BLOQUEAR: "Bloquear ataque inferior", EQUIVALENCIA: "Somar força dos ataques",
} as const;

export const regrasBooleanas = {
  direitosMovimento: "Direitos de movimento +1 e −1",
  contratosOperacao: "Novos contratos de operação",
  acompanharTitulos: "Registro do histórico de títulos",
  liquidarObrasPorCusto: "Liquidação das obras pelo custo",
  candidaturaOlimpiadas: "Candidaturas olímpicas",
  beneficioComArrecadacao: "Financiar benefícios com o caixa social",
  indiceComReservas: "Incluir reservas no índice de preços",
  ataqueSuperiorMultiplo: "Permitir remover várias defesas com um ataque",
} as const;
export type CampoRegraBooleana = keyof typeof regrasBooleanas;

export const regrasNumericas = {
  segundosPorTurno: { nome: "Tempo por turno", minimo: 0, maximo: 604_800, unidade: "segundos" },
  cotasParaBalcao: { nome: "Cotas para comprar no balcão à distância", minimo: 0, maximo: 1_000, unidade: "cotas" },
  fatorNiveisAtaque: { nome: "Multiplicador entre níveis de combate", minimo: 2, maximo: 4, unidade: "vezes" },
  percentualTesouroPorBeneficio: { nome: "Parcela do caixa por benefício", minimo: 0, maximo: 100, unidade: "%" },
  janelaBonusInicio: { nome: "Janela de ajuste do bônus de Início", minimo: 0, maximo: 30, unidade: "rodadas" },
  carenciaJurosAntigos: { nome: "Carência dos juros por idade da dívida", minimo: 0, maximo: 100_000, unidade: "rodadas" },
  adicionalJurosAntigos: { nome: "Adicional por idade da dívida", minimo: 0, maximo: 20, unidade: "%" },
  tetoJurosAntigos: { nome: "Teto do adicional por idade da dívida", minimo: 0, maximo: 20, unidade: "%" },
  metaInflacao: { nome: "Meta de inflação por rodada", minimo: -100, maximo: undefined, unidade: "%" },
  limiteInflacao: { nome: "Limite de inflação", minimo: 0, maximo: undefined, unidade: "%" },
  monopolio: { nome: "Limite antimonopólio por companhia", minimo: 0, maximo: 100, unidade: "%" },
  cidadesAdjacentes: { nome: "Limite de cidades adjacentes", minimo: 1, maximo: 50_011, unidade: "cidades" },
  lucroJusto: { nome: "Margem de preço justo", minimo: 0, maximo: 1_000, unidade: "%" },
  carenciaOfertaMulta: { nome: "Carência de ofertas para a multa", minimo: 1, maximo: 100, unidade: "rodadas" },
  taxaVoo: { nome: "Adicional de voo remoto", minimo: 0, maximo: 10_000, unidade: "%" },
  intervaloOlimpiadas: { nome: "Intervalo das Olimpíadas", minimo: 0, maximo: 100_000, unidade: "rodadas" },
  bonusOlimpiadas: { nome: "Bônus de aluguel das Olimpíadas", minimo: 0, maximo: 10_000, unidade: "%" },
  bonusInicioCentavos: { nome: "Bônus do Início", minimo: 0, maximo: limiteValorCentavos, unidade: "centavos" },
  intervaloLeiloes: { nome: "Intervalo dos leilões", minimo: 0, maximo: 100_000, unidade: "rodadas" },
  tarifaMaisUmCentavos: { nome: "Tarifa-base do direito +1", minimo: 0, maximo: limiteValorCentavos, unidade: "centavos" },
  tarifaMenosUmCentavos: { nome: "Tarifa-base do direito −1", minimo: 0, maximo: limiteValorCentavos, unidade: "centavos" },
  intervaloJurosSazonais: { nome: "Intervalo dos juros sazonais", minimo: 0, maximo: 100_000, unidade: "rodadas" },
  adicionalJurosSazonais: { nome: "Adicional de juros sazonais", minimo: 0, maximo: 20, unidade: "%" },
} as const;

export const regrasDeTitulo = {
  valorCentavos: { nome: "Valor-base do título", maximo: 100_000_000, unidade: "centavos" },
  taxaCentavos: { nome: "Tarifa-base ou benefício da companhia", maximo: 100_000_000, unidade: "centavos" },
  repasse: { nome: "Repasse da companhia", maximo: 100, unidade: "%" },
} as const;

export type CampoRegraNumerica = keyof typeof regrasNumericas;
export type CampoRegraDeTitulo = keyof typeof regrasDeTitulo;
export type MudancaRegra =
  | { tipo: "NUMERO"; campo: CampoRegraNumerica; valor: number }
  | { tipo: "OPCAO"; campo: CampoRegraBooleana; valor: boolean }
  | { tipo: "NIVEIS_ATAQUE"; valor: keyof typeof modosNiveisAtaque }
  | { tipo: "ALUGUEL"; valor: Configuracao["aluguel"] }
  | { tipo: "PERIODICIDADE"; valor: PeriodicidadeJuros }
  | { tipo: "MERCADO"; valor: RegrasMercado }
  | { tipo: "CASAS_DO_BANCO"; valor: boolean }
  | { tipo: "IMPOSTOS"; valor: ImpostosConfigurados }
  | { tipo: "TITULO"; tituloId: number; campo: CampoRegraDeTitulo; valor: number };

export function camposDeTitulo(base?: TituloBase): CampoRegraDeTitulo[] {
  if (!base || base.tipo === "ESPECIAL") return [];
  const campos: CampoRegraDeTitulo[] = ["valorCentavos"];
  if (!("subtipo" in base) || base.subtipo === "MATERIAIS") return campos;
  campos.push("taxaCentavos");
  if (["CONSTRUCAO", "DEFESA", "ATAQUE", "BENEFICIO_SOCIAL"].includes(base.subtipo)) campos.push("repasse");
  return campos;
}

export function valorRegraDeTitulo(titulo: Titulo, campo: CampoRegraDeTitulo, base?: TituloBase): number | undefined {
  if (campo === "valorCentavos") return titulo.valorCentavos;
  const social = base?.tipo === "COMPANHIA" && base.subtipo === "BENEFICIO_SOCIAL";
  if (campo === "taxaCentavos") return titulo.taxaCentavos ?? (social ? beneficioSocialPadrao.valorCentavos : undefined);
  const repasse = titulo.repasse ?? (social ? beneficioSocialPadrao.repasse : undefined);
  return repasse === undefined ? undefined : repasse * 100;
}
