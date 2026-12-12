export interface RotaBot {
  origem: number;
  opcoes: number[];
  restantes: number;
  vizinhos: number[][];
  controla: boolean[];
  passagem: number[];
  chegada: number[];
}

export function direcoesDoGrafo(vizinhos: number[], controla: boolean, anterior: number | undefined) {
  const manual = vizinhos.length > 2 && controla;
  if (vizinhos.length === 2 && anterior === undefined) return { manual: false, opcoes: [vizinhos[0]] };
  return { manual, opcoes: manual || vizinhos.length <= 1 ? vizinhos : vizinhos.filter((n) => n !== anterior) };
}

export function valorDoTrajeto(passagem: number[], chegada: number[],
  direcoes: (posicao: number, anterior: number | undefined) => ReturnType<typeof direcoesDoGrafo>) {
  const calculados = new Map<number, number>();
  const tamanho = chegada.length;
  function continuar(posicao: number, anterior: number | undefined, restantes: number): number {
    if (restantes === 0) return chegada[posicao];
    const chave = (restantes * (tamanho + 1) + (anterior ?? tamanho)) * tamanho + posicao;
    const calculado = calculados.get(chave);
    if (calculado !== undefined) return calculado;
    const { manual, opcoes } = direcoes(posicao, anterior);
    const valores = opcoes.map((destino) => passagem[destino] + continuar(destino, posicao, restantes - 1));
    const valor = manual ? Math.max(...valores) : valores.reduce((soma, item) => soma + item, 0) / valores.length;
    calculados.set(chave, valor);
    return valor;
  }
  return continuar;
}

export function ordenarRotas({ origem, opcoes, restantes, vizinhos, controla, passagem, chegada }: RotaBot): number[] {
  const continuar = valorDoTrajeto(passagem, chegada, (posicao, anterior) =>
    direcoesDoGrafo(vizinhos[posicao], controla[posicao], anterior));
  return opcoes.map((destino, indice) => ({ indice, valor: passagem[destino] + continuar(destino, origem, restantes) }))
    .sort((a, b) => b.valor - a.valor).map(({ indice }) => indice);
}
