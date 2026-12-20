import type { MensagemChat, Movimento, Configuracao, Admissao, Alteracao, CandidaturaOlimpica, Carteira, ContaJogador, ContratoOperacao, GradeProposta, GrupoEdicao, Jogada, JogadorDTO, Jogo, Leilao, OfertaSeguro, Olimpiadas, Ordem, Placar, Proposta, ResultadoLeilao, Titulo, Turno, Voto, VotoBot } from "@core";

export interface ContaRecord extends ContaJogador {
  senhaHash: string;
  salt: string;
  sessoes: string[];
}

export interface JogadorRecord extends JogadorDTO {
  testesPrecoBot?: { tituloId: number; tarifa: number; vendeu: boolean; rodada: number }[];
  revisarOrdensBot?: number[];
  negociacoesBot?: { rodada: number; parceiro: number; tituloId: number;
    tipo: "VENDA" | "COMPRA" | "SERVICO" | "ACEITE" | "RECUSA" | "EXPIRADA"; pedidoId?: number; proporcao: number }[];
  ultimaTrocaBot?: { rodada: number; parceiro: number };
  contaId?: string;
  senhaHash?: string;
  salt?: string;
  jogoId: number;
  pixelsPeaoPng?: string;
  partida?: Carteira & { posicao: number; posicaoAnterior?: number; jogada?: Jogada };
}

export type TituloRecord = Titulo;

export type MontagemInicial = Pick<JogoRecord, "configuracao" | "configuracaoDoMapa" | "grades" |
  "mapasPorProposta" | "propostaAprovadaId" | "preparado" | "dimensoes" | "titulos" | "jogadores">;

export interface JogoRecord extends Omit<Jogo, "tabuleiro" | "mapa"> {
  montagemInicial?: MontagemInicial;
  chat?: MensagemChat[];
  movimentos?: Movimento[];
  jogadores: JogadorRecord[];
  titulos: TituloRecord[];
  propostas: Proposta[];
  seguros?: OfertaSeguro[];
  proximoSeguro?: number;
  grades?: GradeProposta[];
  edicaoCoordenada?: boolean;
  pendenciasEdicao?: Partial<Record<GrupoEdicao, string>>;
  propostaAprovadaId?: number;
  configuracaoDoMapa?: Configuracao;
  mapasPorProposta?: Record<number, { titulos: Titulo[]; revisaoMapa?: number; configuracao: Configuracao }>;
  dimensoes?: { largura: number; altura: number };
  turno?: Turno;
  jogaramNaRodada?: number[];
  mediaAnterior?: number;
  mediasBonusInicio?: number[];
  inflacao?: number;
  olimpiadas?: Olimpiadas;
  rodadaOlimpicaComprometida?: number;
  candidaturasOlimpicas?: CandidaturaOlimpica[];
  leilao?: Pick<Leilao, "tituloId" | "rodada" | "minimoCentavos"> & { lances: { jogadorId: number; valorCentavos: number }[] };
  leiloesAnteriores?: { rodada: number; vencedor?: number; proporcao: number }[];
  resultadoLeilao?: ResultadoLeilao;
  contratosOperacao?: ContratoOperacao[];
  tesouroSocial?: number;
  tributosDaRodada?: number;
  ordens?: Ordem[];
  precosBots?: Record<number, { operadorId: number; tarifaBase: number; rodada: number; ordemId: number; vendeu: boolean }>;
  votos?: Voto[];
  admissoes?: Admissao[];
  multa?: number;
  placar?: Placar[];
  versao?: number;
  alteracoes?: Alteracao[];
  proximoRegistro?: number;
  proximoIdBot?: number;
  votacoesBots?: VotoBot[];
}

export interface MetaRecord {
  nextId: number;
  formato?: number;
}
