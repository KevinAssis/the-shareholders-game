import type { MensagemChat, Movimento, Admissao, Alteracao, CandidaturaOlimpica, Carteira, ContratoOperacao, GradeProposta, Jogada, JogadorDTO, Jogo, Leilao, OfertaSeguro, Olimpiadas, Ordem, Placar, Proposta, ResultadoLeilao, Titulo, Turno, Voto, VotoBot } from "@core";

export interface JogadorRecord extends JogadorDTO {
  senhaHash: string;
  salt: string;
  jogoId: number;
  pixelsPeaoPng?: string;
  partida?: Carteira & { posicao: number; posicaoAnterior?: number; jogada?: Jogada };
}

export type TituloRecord = Titulo;

export interface JogoRecord extends Omit<Jogo, "tabuleiro" | "mapa"> {
  chat?: MensagemChat[];
  movimentos?: Movimento[];
  jogadores: JogadorRecord[];
  titulos: TituloRecord[];
  propostas: Proposta[];
  seguros?: OfertaSeguro[];
  proximoSeguro?: number;
  grades?: GradeProposta[];
  dimensoes?: { largura: number; altura: number };
  turno?: Turno;
  jogaramNaRodada?: number[];
  mediaAnterior?: number;
  mediasBonusInicio?: number[];
  inflacao?: number;
  olimpiadas?: Olimpiadas;
  candidaturasOlimpicas?: CandidaturaOlimpica[];
  leilao?: Pick<Leilao, "tituloId" | "rodada" | "minimoCentavos"> & { lances: { jogadorId: number; valorCentavos: number }[] };
  resultadoLeilao?: ResultadoLeilao;
  contratosOperacao?: ContratoOperacao[];
  tesouroSocial?: number;
  tributosDaRodada?: number;
  ordens?: Ordem[];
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
