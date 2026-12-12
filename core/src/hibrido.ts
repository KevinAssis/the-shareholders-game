import type { RotaBot } from "./rotasBot";

export const tiposAcoesHibrido = [
  "DADO", "ENCERRAR_TURNO", "DIRECAO", "ROLETA", "DECIDIR_AJUSTE", "PAGAR_FIANCA",
  "COMPRAR_TITULO", "CONSTRUIR", "LANCE_LEILAO", "ORDEM", "CANCELAR_ORDEM", "NEGOCIAR",
  "PAGAR", "DADO_AJUSTADO", "ALUGAR_DADO", "VOAR", "USAR_PASSAGEM", "COMPRAR_PASSAGEM_BALCAO",
  "COMPRAR_DIREITO_BALCAO", "COMPRAR_SERVICO_BALCAO", "ATACAR", "CANDIDATAR_OLIMPIADAS",
  "PROPOR_OPERACAO", "RESPONDER_OPERACAO", "PASSAR_JANELA",
] as const;

type Camada = { pesos: Float32Array; vieses: Float32Array };

export interface ObservacaoHibrido {
  estado: number[];
  acoes: number[][];
}

export function carregarHibrido(arquivo: DataView) {
  let deslocamento = 0;
  function lerPesos(tamanho: number): Float32Array {
    const inicio = deslocamento;
    deslocamento += tamanho * 4;
    return Float32Array.from({ length: tamanho }, (_, i) => arquivo.getFloat32(inicio + i * 4, true));
  }

  function lerCamada(entrada: number, saida: number): Camada {
    return { pesos: lerPesos(entrada * saida), vieses: lerPesos(saida) };
  }

  const contexto1 = lerCamada(33, 64);
  const contexto2 = lerCamada(64, 64);
  const tiposPesos = lerPesos(tiposAcoesHibrido.length * 12);
  const alvo1 = lerCamada(30, 64);
  const alvo2 = lerCamada(64, 64);
  const interacao = lerCamada(64, 1);
  if (deslocamento !== arquivo.byteLength) throw new Error("Dimensões inesperadas nos pesos do bot Híbrido");

  return function pontuar(estado: readonly number[], acoes: readonly number[][]): number[] {
    const contexto = linear(linear(estado, contexto1, true), contexto2);
    const contagem = new Array<number>(tiposAcoesHibrido.length).fill(0);
    for (const [tipo] of acoes) contagem[tipo]++;
    return acoes.map(([tipo, ...dados]) => {
      const entrada = [...tiposPesos.subarray(tipo * 12, tipo * 12 + 12), ...dados];
      const alvo = linear(linear(entrada, alvo1, true), alvo2);
      const combinacao = alvo.map((valor, i) => Math.tanh(valor + contexto[i]));
      return linear(combinacao, interacao)[0] - Math.log(contagem[tipo]);
    });
  };
}

function linear(entrada: readonly number[], { pesos, vieses }: Camada, ativar = false): number[] {
  return Array.from(vieses, (vies, linha) => {
    let valor = vies;
    for (let i = 0; i < entrada.length; i++) valor += entrada[i] * pesos[linha * entrada.length + i];
    return ativar ? Math.tanh(valor) : valor;
  });
}

export function ordenarHibrido(pontos: readonly number[], aleatoriedade: readonly number[]): number[] {
  return pontos.map((ponto, indice) => ({
    indice, valor: ponto - Math.log(-Math.log(Math.max(Number.MIN_VALUE, aleatoriedade[indice]))),
  })).sort((a, b) => b.valor - a.valor).map(({ indice }) => indice);
}

export interface TrabalhoBot {
  tipo: "calcular-bot";
  id: string;
  versao: number;
  quantidade: number;
  rota?: RotaBot;
  hibrido?: ObservacaoHibrido & { aleatoriedade: number[] };
}

export interface RespostaBot {
  tipo: "resultado-bot";
  id: string;
  versao: number;
  ordem: number[];
}
