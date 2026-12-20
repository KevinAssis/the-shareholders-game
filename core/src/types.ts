import type { Admissao, Alteracao, Bilhete, Caminhos, CandidaturaOlimpica, Configuracao, ContratoOperacao, Cotacao, DireitoMovimento, Economia, ExtratoItem, GradeProposta, Leilao, Mapa,
  NivelBot, NovaAcao, Olimpiadas, Ordem, Patrimonio, Placar, ResultadoLeilao, Turno, Voto, VotoBot } from "./avancado";
import type { AparenciaPeao } from "./peoes";
import type { Detencao } from "./detencao";
import type { CotacaoPassagem, ModalidadeSeguro, ServicoCompanhia } from "./balcao";
import type { CasasPorNivel, NivelCasa, QuantidadesPorNivel } from "./construcoes";

export type SubtipoTitulo =
  | "SEGURO" | "TRANSPORTE" | "COMBUSTIVEL" | "CONSTRUCAO" | "MATERIAIS"
  | "DEFESA" | "ATAQUE" | "AVIACAO" | "BENEFICIO_SOCIAL" | "DETENCAO" | "INICIO";

export type TituloBase =
  | { id: number; nome: string; tipo: "CIDADE"; pais?: string; regiaoAdministrativa?: string; codigoPais?: string }
  | { id: number; nome: string; tipo: "PAIS"; codigoPais?: string }
  | { id: number; nome: string; tipo: "COMPANHIA" | "ESPECIAL"; subtipo: SubtipoTitulo };

export type TipoTitulo = TituloBase["tipo"];

export interface Jogo {
  id: number;
  nome: string;
  dataCriacao: string;
  ativo: boolean;
  tabuleiro?: Titulo[][];
  mapa?: Mapa;
  revisaoMapa?: number;
  configuracao?: Configuracao;
  configuracaoDoMapa?: Configuracao;
  preparado?: boolean;
  jogadores?: JogadorDTO[];
  encerrado?: boolean;
}

export interface OpcoesCopiaJogo {
  configuracao: boolean;
  tabuleiro: boolean;
  bots: boolean;
  jogadores: boolean;
}

export interface CasaProposta {
  tituloBaseId: number;
  valorCentavos: number;
  cor: string | null;
  posX: number;
  posY: number;
  nivel?: number;
  casas?: number;
  casasPorNivel?: CasasPorNivel;
  defesas?: number;
  defesasPorNivel?: QuantidadesPorNivel;
}

export interface Proposta {
  id: number;
  tabuleiro: CasaProposta[][];
}

export interface OpcoesTabuleiro {
  propostas: Proposta[];
  bases: TituloBase[];
  grades?: GradeProposta[];
  configuracao?: Configuracao;
  maximo?: number;
}

export interface Titulo extends CasaProposta {
  id: number;
  jogoId: number;
  /** Jogador que controla o título, independentemente das cotas. null indica título sem controle de jogador. */
  jogadorId: number | null;
  casas: number;
  defesas: number;
  cotas?: Record<number, number>;
  taxaCentavos?: number;
  repasse?: number;
  materialId?: number;
  faces?: number;
  operadorId?: number;
  comissaoOperador?: number;
  historico?: HistoricoTitulo;
  custoObrasPorNivel?: CasasPorNivel;
}

export const quemOpera = (titulo: Pick<Titulo, "operadorId" | "jogadorId">) => titulo.operadorId ?? titulo.jogadorId;
export const podeComprarDaCompanhia = (titulo: Pick<Titulo, "operadorId" | "jogadorId">, id: number) =>
  titulo.jogadorId === id || titulo.operadorId === id;

export interface HistoricoTitulo {
  chegadas: number;
  visitantes: Record<number, number>;
  alugueisCentavos: number;
  alugueisPagosCentavos?: number;
  receitasCentavos: number;
  obrasCentavos: number;
  porJogador: Record<number, { receitasCentavos: number; investimentosCentavos: number; vendasCentavos: number; alugueisPagosCentavos?: number }>;
}

export interface JogadorDTO extends AparenciaPeao {
  id: number;
  nome: string;
  bot?: NivelBot;
  responsavelBotId?: number;
}

export interface CriarJogadorRequest {
  nome: string;
  senha: string;
  idJogo: number;
}

export interface LoginRequest {
  nome: string;
  senha: string;
}

export interface SessaoJogador extends JogadorDTO {
  token: string;
}

export interface ContaJogador {
  id: string;
  nome: string;
}

export interface SessaoConta extends ContaJogador {
  token: string;
}

export interface Divida {
  credorId: number | null;
  valorCentavos: number;
  atualizadoEm: number;
  jurosCentavos?: number;
  jurosFracao?: number;
  jurosEmprestimoPercentual?: number;
  rodadaOrigem?: number;
  impostosCentavos?: number;
  impostosNaoArrecadadosCentavos?: number;
  naoReservadoCentavos?: number;
  alugueisPorTitulo?: Record<number, number>;
}

export interface PermissaoAtaque {
  vendedorId: number | null;
  nivel: number;
}

export interface Jogada {
  numero: number;
  tipo: "DADO" | "VOO" | "DETENCAO";
  percurso: number[];
  resultado?: number;
  dados?: [number, number];
  faces?: number;
}

export interface Carteira {
  saldoCentavos: number;
  dividas: Divida[];
  ataques: PermissaoAtaque[];
  dado: number;
  detido: boolean;
  detencao?: Detencao;
  ofertasUsadas: boolean;
  roletaDisponivel: boolean;
  multiplicador: number;
  ultimaRoleta?: number;
  extrato?: ExtratoItem[];
  bilhetes?: Bilhete[];
  dadosAlugados?: number[];
  direitosMovimento?: Partial<Record<DireitoMovimento, number>>;
}

export interface OfertaSeguro {
  id: number;
  companhiaId?: number;
  seguradoraId: number | null;
  seguradoId: number;
  premioCentavos: number;
  /** Limite da cobertura ou valor da franquia na modalidade EXCEDENTE. */
  coberturaCentavos: number;
  modalidadeSeguro?: ModalidadeSeguro;
  aceita: boolean;
}

export interface AcoesDaVisita {
  tituloId: number;
  precoTituloCentavos?: number;
  balcao?: SubtipoTitulo;
}

export interface MensagemChat {
  id: number;
  jogadorId: number;
  nome: string;
  texto: string;
  data: number;
}

export const limiteTextoChat = 500;

export interface Movimento {
  id: number;
  jogadorId: number;
  nome: string;
  rodada?: number;
  tipo: Jogada["tipo"] | "TEMPO";
  origem: number;
  percurso: number[];
  dados?: [number, number];
  resultado?: number;
}

export interface EstadoPartida {
  posicaoAnterior?: number;
  turnosAteFimDaRodada?: number;
  movimentos?: Movimento[];
  agora?: number;
  jogadores: (JogadorDTO & { posicao: number; jogada?: Jogada })[];
  carteira: Carteira;
  seguros: OfertaSeguro[];
  turno?: Turno;
  acoesDaVisita?: AcoesDaVisita;
  caminhos?: Caminhos;
  caminhosAjuste?: { ajuste?: DireitoMovimento; caminhos: Caminhos }[];
  economia?: Economia;
  configuracao?: Configuracao;
  olimpiadas?: Olimpiadas;
  candidaturasOlimpicas?: CandidaturaOlimpica[];
  leilao?: Leilao;
  resultadoLeilao?: ResultadoLeilao;
  contratosOperacao?: ContratoOperacao[];
  tesouroSocial?: number;
  cotacoes?: Cotacao[];
  avisosPropriedades?: { semDefesa: number[]; expostasAMulta: number[] };
  tarifasPassagem?: Partial<Record<number, Record<Bilhete["categoria"], CotacaoPassagem>>>;
  titulos?: Titulo[];
  dimensoes?: { largura: number; altura: number };
  patrimonios?: Patrimonio[];
  ordens?: Ordem[];
  votos?: Voto[];
  admissoes?: Admissao[];
  votacoesBots?: VotoBot[];
  multa?: number;
  placar?: Placar[];
  versao?: number;
  alteracoes?: Alteracao[];
}

export type AcaoPartida =
  | NovaAcao
  | { tipo: "DADO"; dadoAlugado?: number }
  | { tipo: "ROLETA" | "COMPRAR_ATAQUE" | "PAGAR_FIANCA" }
  | { tipo: "DADO_AJUSTADO"; produto: DireitoMovimento; produtos?: DireitoMovimento[]; dadoAlugado?: number }
  | { tipo: "DECIDIR_AJUSTE"; usar: boolean; ajuste?: DireitoMovimento }
  | { tipo: "COMPRAR_DIREITO_BALCAO"; companhiaId: number; produto: DireitoMovimento }
  | { tipo: "COMPRAR_TITULO"; tituloId?: number }
  | { tipo: "ALUGAR_DADO"; companhiaId?: number }
  | { tipo: "VOAR"; tituloId: number }
  | { tipo: "COMPRAR_SERVICO_BALCAO"; companhiaId: number; produto: ServicoCompanhia; tituloId?: number; quantidade: number }
  | { tipo: "COMPRAR_SEGURO_BALCAO"; companhiaId: number; modalidadeSeguro?: ModalidadeSeguro }
  | { tipo: "COMPRAR_PASSAGEM_BALCAO"; companhiaId: number; categoria: Bilhete["categoria"] }
  | ({ tipo: "COMPRAR_DO_BANCO"; companhiaId: number } & (
      | { produto: ServicoCompanhia; tituloId?: number; quantidade: number }
      | { produto: "DADO" | DireitoMovimento }
      | { produto: "SEGURO"; modalidadeSeguro?: ModalidadeSeguro }
      | { produto: "VOO"; categoria: Bilhete["categoria"] }
    ))
  | { tipo: "CONSTRUIR"; tituloId: number; nivel?: NivelCasa; quantidade?: number }
  | { tipo: "DEFENDER"; tituloId: number; companhiaId: number }
  | { tipo: "ATACAR"; tituloId: number; permissao: number; vendedorId: number | null; nivel: number; quantidade?: number; porNivel?: boolean }
  | { tipo: "PAGAR"; credorId: number | null; valorCentavos: number; priorizarTaxa?: number | null; priorizarRodada?: number }
  | { tipo: "ACEITAR_SEGURO" | "RECUSAR_SEGURO"; ofertaId: number };

// Tipos usados pelo esboço de telas anterior à implementação do tabuleiro.
export type JogoEntity = Pick<Jogo, "id" | "nome" | "dataCriacao">;
export type JogadorResponse = JogadorDTO;
export type TituloBaseEntity = Pick<TituloBase, "nome" | "tipo">;

export interface TituloEntity extends TituloBaseEntity,
  Pick<Titulo, "jogadorId" | "valorCentavos" | "cor" | "casas" | "defesas"> {
  posx: number;
  posy: number;
}
