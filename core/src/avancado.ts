import type { PausaTurno } from "./pausaTurno";
import type { ProibicoesCompanhias, QuantidadesCompanhias, ReservasCompanhias } from "./reservas";
import type { AparenciaPeao } from "./peoes";
import type { MudancaRegra } from "./regras";
import type { ImpostosConfigurados } from "./impostos";
import type { CasasPorNivel, NivelCasa, QuantidadesPorNivel } from "./construcoes";
import type { ModalidadeSeguro } from "./balcao";
import { preferenciasMalhaPadrao, type PreferenciasMalha } from "./malha";
import type { CasaProposta, Jogada, Movimento, Titulo, TituloBase } from "./types";

export interface Distribuicao {
  minimo: number;
  maximo: number;
  media: number;
  desvio: number;
}

export const periodosJuros = { RODADA: "Rodada", JOGADA: "Jogada", MINUTO: "Minuto" } as const;
export type PeriodicidadeJuros = keyof typeof periodosJuros;

export const prioridadesMercado = { PRECO: "Melhor preço, depois antiguidade", ANTIGUIDADE: "Ordem mais antiga primeiro" } as const;
export const precosMercado = {
  ANTIGA: "Preço da ordem mais antiga", MENOR: "Menor preço (favorece quem compra)",
  MAIOR: "Maior preço (favorece quem vende)", MEDIA: "Média dos dois preços",
} as const;

export interface RegrasMercado {
  prioridade: keyof typeof prioridadesMercado;
  /** Campo legado de configurações e votações salvas. */
  preco?: keyof typeof precosMercado;
  cruzamento?: "MESMO_PRECO" | "DESATIVADO";
}

export const regrasMercadoPadrao: RegrasMercado = { prioridade: "PRECO", preco: "ANTIGA" };

export interface Configuracao {
  percentualPedagio?: number;
  percentualAluguel?: number;
  baseAluguelExponencial?: number;
  baseAluguelLogaritmico?: number;
  multiplicadorNiveisAluguel?: number;
  percentualCasa?: number;
  percentualDefesa?: number;
  precoAtaquePorNivelCentavos?: number;
  segundosPorTurno?: number;
  pausaTurno?: PausaTurno | null;
  sortearTurnos?: boolean;
  cotasParaBalcao?: number;
  quantidade: number;
  saldoInicialCentavos?: number;
  bonusInicioCentavos?: number;
  gruposCidades: number;
  propostas: number;
  proporcao: number;
  espacoExtra: number;
  malha: PreferenciasMalha;
  distribuicaoTitulos?: {
    separarCompanhias: boolean;
    separarCores: boolean;
    aeroportosLonge: boolean;
  };
  especiaisNosBecos: "livre" | "priorizar" | "evitar";
  especiaisNosCruzamentos?: boolean;
  priorizarPassagemInicio?: boolean;
  valor: Distribuicao;
  taxa: Distribuicao;
  repasse: Distribuicao;
  participacaoSocial: Distribuicao;
  aluguel: "EXPONENCIAL" | "LOGARITMICO";
  metaInflacao: number;
  periodicidadeJuros: PeriodicidadeJuros;
  limiteInflacao: number;
  impostos?: ImpostosConfigurados;
  intervaloOlimpiadas?: number;
  bonusOlimpiadas?: number;
  candidaturaOlimpiadas?: boolean;
  intervaloLeiloes?: number;
  direitosMovimento?: boolean;
  tarifaMaisUmCentavos?: number;
  tarifaMenosUmCentavos?: number;
  contratosOperacao?: boolean;
  acompanharTitulos?: boolean;
  liquidarObrasPorCusto?: boolean;
  beneficioComArrecadacao?: boolean;
  saldoInicialTesouroSocialCentavos?: number;
  percentualTesouroPorBeneficio?: number;
  indiceComReservas?: boolean;
  comprarComDividas?: boolean;
  financiarAcimaDoCaixa?: boolean;
  ajusteJurosPercentual?: number;
  janelaBonusInicio?: number;
  carenciaJurosAntigos?: number;
  adicionalJurosAntigos?: number;
  tetoJurosAntigos?: number;
  intervaloJurosSazonais?: number;
  adicionalJurosSazonais?: number;
  monopolio: number;
  cidadesAdjacentes: number;
  lucroJusto: number;
  carenciaOfertaMulta?: number;
  mercado?: RegrasMercado;
  regraNiveisAtaque?: "IGNORAR" | "BLOQUEAR" | "EQUIVALENCIA";
  fatorNiveisAtaque?: number;
  ataqueSuperiorMultiplo?: boolean;
  bloquearCasasDoBancoPorCompanhia?: boolean;
  taxaVoo: number;
  minimoPorCompanhia: boolean;
  reservasCompanhias?: ReservasCompanhias;
  quantidadesCompanhias?: QuantidadesCompanhias;
  proibicoesCompanhias?: ProibicoesCompanhias;
}

export const maximoEspacoExtra = 100;
export const limiteValorCentavos = 1_000_000_000_000;
export const precosNovos = { percentualAluguel: 20, percentualCasa: 33, percentualDefesa: 25, precoAtaquePorNivelCentavos: 7000 } as const;
export const saldoInicialPadraoCentavos = 150_000;
export const bonusInicioPadraoCentavos = 20_000;

export const configuracaoPadrao: Configuracao = {
  segundosPorTurno: 0, sortearTurnos: true, cotasParaBalcao: 100,
  quantidade: 60, gruposCidades: 5, propostas: 3, proporcao: 1.8, espacoExtra: 0,
  saldoInicialCentavos: saldoInicialPadraoCentavos,
  bonusInicioCentavos: bonusInicioPadraoCentavos,
  malha: preferenciasMalhaPadrao,
  especiaisNosBecos: "livre",
  valor: { minimo: 10_000, maximo: 40_000, media: 25_000, desvio: 7_500 },
  percentualPedagio: 100,
  taxa: { minimo: 100, maximo: 5_000, media: 1_500, desvio: 850 },
  repasse: { minimo: 0, maximo: 100, media: 50, desvio: 15 },
  participacaoSocial: { minimo: 0, maximo: 25, media: 12, desvio: 4 },
  aluguel: "LOGARITMICO", metaInflacao: 2, limiteInflacao: 8, periodicidadeJuros: "RODADA",
  monopolio: 60, cidadesAdjacentes: 3, lucroJusto: 15, carenciaOfertaMulta: 1, taxaVoo: 75, mercado: regrasMercadoPadrao,
  bloquearCasasDoBancoPorCompanhia: true,
  regraNiveisAtaque: "IGNORAR", fatorNiveisAtaque: 2, ataqueSuperiorMultiplo: false,
  minimoPorCompanhia: true, intervaloOlimpiadas: 0, bonusOlimpiadas: 50,
  candidaturaOlimpiadas: false, intervaloLeiloes: 0, direitosMovimento: false,
  tarifaMaisUmCentavos: 1_500, tarifaMenosUmCentavos: 1_500,
  contratosOperacao: false, acompanharTitulos: false, liquidarObrasPorCusto: false, beneficioComArrecadacao: false,
  saldoInicialTesouroSocialCentavos: 0, percentualTesouroPorBeneficio: 5,
  indiceComReservas: false, comprarComDividas: true, financiarAcimaDoCaixa: false, ajusteJurosPercentual: 0, janelaBonusInicio: 0,
  carenciaJurosAntigos: 3, adicionalJurosAntigos: 0, tetoJurosAntigos: 3,
  intervaloJurosSazonais: 0, adicionalJurosSazonais: 2,
};

export function saldoInicialDaPartida(config?: Pick<Configuracao, "saldoInicialCentavos">): number {
  return config?.saldoInicialCentavos ?? saldoInicialPadraoCentavos;
}

export function limitePropostas(titulos: number): number {
  // Limita o total de coordenadas de uma resposta, inclusive para catálogos grandes.
  return Math.floor(600_000 / Math.max(1, titulos));
}

export interface Celula { posX: number; posY: number }
export type GrupoEdicao = "configuracao" | "propostas" | "titulos";
export type EstadoEdicao = Partial<Record<GrupoEdicao, { nome: string; minha: boolean; sujo: boolean; livre?: boolean }>>;

export interface GradeProposta {
  id: number;
  largura: number;
  altura: number;
  celulas: Celula[];
  editadaManualmente?: boolean;
  propostaOrigemId?: number;
  configuracaoDaProposta?: Configuracao;
}

export interface Cotacao {
  impostoCotas?: number;
  tituloId: number;
  valorCentavos: number;
  aluguelCentavos: number;
  bonusCor: number;
  taxaCentavos: number;
  pedagioCentavos?: number;
}

export interface ExtratoItem {
  data: number;
  motivo: string;
  valorCentavos: number;
  saldoDebitadoCentavos?: number;
  contraparte: number | null;
  tipo: "COBRANCA" | "TRANSFERENCIA" | "RECEBIMENTO" | "JUROS" | "IMPOSTO" | "CREDITO";
}

export interface Olimpiadas { tituloId: number; rodada: number; bonus: number }
export interface CandidaturaOlimpica { tituloId: number; jogadorId: number; lanceCentavos: number }
export interface Leilao {
  tituloId: number;
  rodada: number;
  minimoCentavos: number;
  participantes: number;
  seuLanceCentavos?: number;
}
export interface ResultadoLeilao { tituloId: number; rodada: number; vencedorId?: number; valorCentavos?: number }
export interface ContratoOperacao {
  id: number;
  tituloId: number;
  donoId: number;
  operadorId: number;
  valorCentavos: number;
  rodadas: number;
  comissao: number;
  terminaAntesDaRodada?: number;
}
export const direitosMovimento = { MAIS_UM: "+1 casa", MENOS_UM: "−1 casa" } as const;
export type DireitoMovimento = keyof typeof direitosMovimento;
export const ehDireitoMovimento = (valor: unknown): valor is DireitoMovimento => valor === "MAIS_UM" || valor === "MENOS_UM";
export function tarifaDireitoMovimento(produto: DireitoMovimento, config?: Configuracao): number {
  const campo = produto === "MAIS_UM" ? "tarifaMaisUmCentavos" : "tarifaMenosUmCentavos";
  return config?.[campo] ?? configuracaoPadrao[campo]!;
}

export interface Economia {
  percentualDefesa?: number;
  mediaCentavos: number;
  totalCentavos: number;
  reservasEntreJogadoresCentavos?: number;
  mediaMonetariaCentavos?: number;
  totalDividasCentavos?: number;
  totalDividasAntigasCentavos?: number;
  bonusInicioAtualCentavos?: number;
  indice: number;
  inflacao: number;
  juros: number;
  avisoJuros?: { rodada: number; taxaProjetada: number; variacaoSazonal: number };
  periodicidadeJuros: PeriodicidadeJuros;
  imposto: number;
}

export interface Turno {
  expiraEm?: number;
  pausaTurno?: PausaTurno;
  jogadorId: number;
  rodada: number;
  fase: "DADO" | "AJUSTE" | "CAMINHO" | "ENCERRAR";
  duplas: number;
  etapaBot?: number;
  janelaBotId?: number;
  vooUsado?: boolean;
  cumpriuDetencao?: boolean;
  dados?: [number, number];
  restantes?: number;
  ajusteMovimento?: DireitoMovimento;
  ajustesDeclarados?: DireitoMovimento[];
  facesDoAjuste?: number;
  anterior?: number;
  visitaAnterior?: { jogadorId: number; tituloId: number };
}

export interface ResultadoProvavel {
  posicao: number;
  probabilidade: number;
  passosParaEscolher?: number;
}

export interface GrupoDeRotas {
  id: string;
  cruzamento: number;
  caminho: number[];
  resultados: ResultadoProvavel[];
}

export interface Caminhos {
  manual: boolean;
  opcoes: number[];
  destinos: { posicao: number; caminho?: number[] }[];
  grupos: GrupoDeRotas[];
}

export type Produto = "COTA" | "PROPRIEDADE" | "DADO" | "CASA" | "DEMOLICAO" | "DEFESA" | "ATAQUE" | "VOO" | "SEGURO" | "EMPRESTIMO" | DireitoMovimento;
export const cotasPorTitulo = 1_000;

export function podeAcessarBalcao(titulo: Titulo, jogadorId: number, config?: Configuracao): boolean {
  const minimo = config?.cotasParaBalcao ?? 100;
  return titulo.jogadorId === jogadorId || titulo.operadorId === jogadorId ||
    (minimo > 0 && (cotasDoTitulo(titulo)[jogadorId] ?? 0) >= minimo);
}

export function escolherBalcao(companhias: readonly Titulo[], jogadorId: number, config?: Configuracao): Titulo | undefined {
  return companhias.find((item) => item.jogadorId === jogadorId || item.operadorId === jogadorId) ??
    companhias.find((item) => podeAcessarBalcao(item, jogadorId, config));
}

export function cotasDoTitulo(titulo: Pick<Titulo, "cotas" | "jogadorId">): Record<number, number> {
  return titulo.cotas ?? (titulo.jogadorId === null ? {} : { [titulo.jogadorId]: cotasPorTitulo });
}

export function precoReferenciaMercado(produto: Produto, dados: {
  patrimonioCentavos?: number;
  tarifaCentavos?: number;
}): number | undefined {
  if (produto === "SEGURO" || produto === "PROPRIEDADE" || produto === "EMPRESTIMO") return;
  if (produto === "COTA") return dados.patrimonioCentavos === undefined ? undefined : dados.patrimonioCentavos / cotasPorTitulo;
  return dados.tarifaCentavos;
}

export const duracaoTroca = 3;

export type ProdutoTroca = "COTA" | "PROPRIEDADE";

export interface OfertaMercado {
  /** Contrapartida da proposta privada. Propostas antigas pedem cotas por padrão. */
  troca?: { tituloId: number; quantidade: number; produto?: ProdutoTroca; manterCotas?: boolean };
  produto: Produto;
  lado: "COMPRA" | "VENDA";
  /** Preço por unidade em centavos, com frações de centavo. */
  precoCentavos: number;
  quantidade: number;
  contrapropostaDeId?: number;
  tituloId?: number;
  companhiaId?: number;
  nivelCasa?: NivelCasa;
  adicional?: number;
  modalidadeSeguro?: ModalidadeSeguro;
  jurosEmprestimoPercentual?: number;
  destinatarios?: number[];
  categoriaVoo?: 1 | 2 | 3;
  acompanharReferencia?: boolean;
}

export interface Ordem extends OfertaMercado {
  impostosTroca?: { autor: number; destinatario: number };
  /** Cotas cedidas junto com a administração, fixadas ao publicar a proposta. */
  cotasTransferidas?: number;
  id: number;
  autorId: number;
  rodadaPublicacao?: number;
  rodadaElegivelMulta?: number;
  justo?: boolean;
  precoAtualCentavos?: number;
  precoReferenciaCentavos?: number;
  precoNoBalcaoCentavos?: number;
  proporcaoReferencia?: number;
  podeNegociar?: boolean;
}

export function cotasReservadasPelaOrdem(ordem: Ordem): number {
  if (ordem.lado !== "VENDA") return 0;
  if (ordem.produto === "COTA") return ordem.quantidade;
  if (ordem.troca?.manterCotas) return ordem.troca.quantidade + (ordem.cotasTransferidas ?? 0);
  return 0;
}

export function lotesDaTroca(ordem: Ordem) {
  const pedido = ordem.troca!;
  const oferecido = { tituloId: ordem.tituloId!, quantidade: ordem.quantidade, produto: ordem.produto as ProdutoTroca, doAutor: true };
  if (pedido.manterCotas) {
    return ordem.cotasTransferidas ? [oferecido, { ...oferecido, produto: "COTA" as const, quantidade: ordem.cotasTransferidas }] : [oferecido];
  }
  return [oferecido, { tituloId: pedido.tituloId, quantidade: pedido.quantidade, produto: pedido.produto ?? "COTA", doAutor: false }];
}

export function cotacaoPorReferencia(ordem: Pick<Ordem, "acompanharReferencia" | "proporcaoReferencia">, referencia?: number) {
  const proporcao = ordem.proporcaoReferencia;
  if (!ordem.acompanharReferencia || proporcao === undefined || !Number.isFinite(proporcao) || proporcao <= 0 ||
      referencia === undefined || !Number.isFinite(referencia) || referencia <= 0) return;
  const proporcional = referencia * proporcao;
  return { precoCentavos: Math.min(limiteValorCentavos, proporcional),
    limite: proporcional > limiteValorCentavos ? "maximo" : undefined } as const;
}

export function valorLoteMercado(precoUnitario: number, quantidade: number): number {
  const bruto = precoUnitario * quantidade;
  // Compensa o erro binário quando um total decimal cai exatamente no meio centavo.
  return bruto > 0 ? Math.max(1, Math.round(bruto + bruto * (Number.EPSILON / 2))) : 0;
}

export function desvioPrecoMercado(preco: number, referencia: number): number {
  const desvio = preco - referencia;
  return Math.abs(desvio) <= Math.max(preco, referencia) * Number.EPSILON * 2 ? 0 : desvio;
}

export interface Voto {
  id: number;
  autorId: number;
  tipo: "LIQUIDAR" | "MULTA" | "REGRA";
  regra?: MudancaRegra;
  anterior?: MudancaRegra;
  multiplicador?: number;
  aFavor: number[];
  contra: number[];
  situacao: "ABERTO" | "APROVADO" | "REJEITADO";
}

export const niveisBot = {
  BASICO: "Básico", ESTRATEGICO: "Estratégico", INVESTIDOR: "Investidor", NEGOCIADOR: "Negociador", PRUDENTE: "Prudente",
  ESTRATEGISTA: "Estrategista", EXPANSAO: "Expansão", OBRAS: "Obras", RETORNO: "Retorno", PLANEJADOR: "Planejador", HIBRIDO: "Híbrido", FOCO_TITULOS: "Proprietário",
} as const;
export type NivelBot = keyof typeof niveisBot;
export const descricoesBots: Record<NivelBot, string> = {
  BASICO: "Compra títulos e quita dívidas conforme o saldo.",
  ESTRATEGICO: "Compara trajetos, considera obras e procura compras no mercado e em leilões.",
  INVESTIDOR: "Busca rendas recorrentes, investe em cidades visitadas e reduz exposição a multas.",
  NEGOCIADOR: "Compra e vende cotas, renova ofertas e propõe trocas para diversificar a carteira.",
  PRUDENTE: "Mantém uma reserva maior e evita aumentar a exposição a multas e dívidas.",
  ESTRATEGISTA: "Compara investimentos e dívidas, ajusta lances a leilões anteriores e aprende com as negociações da partida.",
  EXPANSAO: "Mantém menos caixa em reserva, oferece lances maiores e reinveste mais em construção.",
  OBRAS: "Concentra o investimento em construção e exige descontos maiores para comprar cotas.",
  RETORNO: "Escolhe rotas e reinveste em até duas obras por turno conforme o retorno estimado de aluguel e revenda.",
  PLANEJADOR: "Compara obras em lote e escolhe rotas levando em conta aluguéis, pedágios e bônus de passagem.",
  HIBRIDO: "Combina uma rede treinada com regras de compra, leilões, trocas, rotas e obras em lote.",
  FOCO_TITULOS: "Prioriza a aquisição de títulos e reinveste em até duas obras por turno.",
};
export type PropostaBot = { tipo: "ENTRADA"; nome: string; bot: NivelBot; responsavelBotId?: number } | { tipo: "SAIDA"; jogadorId: number };
export type VotoBot = PropostaBot & { nome?: string; id: number; eleitores: number[]; aFavor: number[]; situacao: Voto["situacao"] };

export interface Admissao {
  jogadorId: number;
  eleitores: number[];
  saldoInicialCentavos: number;
  participantesAnteriores?: number[];
  voto?: Omit<Voto, "tipo" | "multiplicador" | "regra" | "anterior"> & { percentual: number; titulosDoados?: number };
}

export interface Patrimonio {
  jogadorId: number;
  saldoCentavos: number;
  dividasCentavos: number;
  casas: number;
  patrimonioCentavos: number;
}
export interface Placar extends Patrimonio { nome: string }
export interface Alteracao { versao: number; tipo: string; data: number }

export type NovaAcao =
  | { tipo: "ENCERRAR_TURNO" }
  | { tipo: "DIRECAO"; caminho: number[] }
  | { tipo: "ORDEM"; oferta: OfertaMercado }
  | { tipo: "ACOMPANHAR_REFERENCIA"; ordemId: number; acompanhar: boolean }
  | { tipo: "CANCELAR_ORDEM"; ordemId: number; motivoBot?: string }
  | { tipo: "ACEITAR_TROCA"; ordemId: number }
  | { tipo: "NEGOCIAR"; ordemId: number; quantidade?: number; tituloId?: number; jurosEmprestimoPercentual?: number; precoUnitarioConfirmado?: number }
  | { tipo: "VOTO"; assunto: "LIQUIDAR" | "MULTA"; multiplicador?: number }
  | { tipo: "VOTO"; assunto: "REGRA"; regra: MudancaRegra }
  | { tipo: "VOTAR"; votoId: number; aFavor: boolean }
  | { tipo: "PROPOR_DOACAO"; jogadorId: number; percentual: number }
  | { tipo: "VOTAR_DOACAO"; votoId: number; aFavor: boolean }
  | { tipo: "LANCE_LEILAO"; tituloId: number; valorCentavos: number }
  | { tipo: "CANDIDATAR_OLIMPIADAS"; tituloId: number; lanceCentavos: number }
  | { tipo: "PROPOR_OPERACAO"; tituloId: number; operadorId: number; rodadas: number; valorCentavos: number; comissao: number }
  | { tipo: "RESPONDER_OPERACAO"; contratoId: number; aceitar: boolean }
  | { tipo: "PROPOR_BOT"; proposta: PropostaBot }
  | { tipo: "VOTAR_BOT"; votoId: number; aFavor: boolean }
  | { tipo: "DESISTIR"; confirmado: boolean }
  | { tipo: "USAR_PASSAGEM"; passagem: number; tituloId: number };

export interface Bilhete { categoria: 1 | 2 | 3; companhiaId: number }
export interface Mapa<T extends CasaProposta = Titulo> { largura: number; altura: number; titulos: T[] }

export interface JogadorEspectador extends Patrimonio, AparenciaPeao {
  nome: string;
  bot?: NivelBot;
  posicao: number;
  titulos: number;
  defesas: number;
  jogada?: Jogada;
}

export interface EstadoEspectador {
  id: number;
  nome: string;
  ativo: boolean;
  encerrado: boolean;
  mapaId?: number;
  mapa?: Mapa<CasaProposta>;
  bases?: TituloBase[];
  jogadores: JogadorEspectador[];
  construcoes?: [posicao: number, casas: CasasPorNivel][];
  defesas?: [posicao: number, defesas: QuantidadesPorNivel][];
  totalTitulos: number;
  economia: Economia;
  olimpiadas?: Pick<Olimpiadas, "bonus" | "rodada"> & { posicao: number };
  movimentos?: Movimento[];
  agora?: number;
  turno?: Pick<Turno, "expiraEm" | "pausaTurno" | "jogadorId" | "rodada" | "fase">;
}
