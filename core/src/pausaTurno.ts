export interface PausaTurno {
  inicio: number;
  fim: number;
}

const minuto = 60_000;
const dia = 24 * 60;
const brasilia = 180 * minuto;

export function pausaAtual(agora: number, pausa?: PausaTurno) {
  if (!pausa) return undefined;
  const inicioDia = Math.floor((agora - brasilia) / (dia * minuto)) * dia * minuto + brasilia;
  let inicio = inicioDia + pausa.inicio * minuto;
  if (agora < inicio) inicio -= dia * minuto;
  const fim = inicio + ((pausa.fim - pausa.inicio + dia) % dia) * minuto;
  return { inicio, fim };
}

export function fimDoTurno(agora: number, duracao: number, pausa?: PausaTurno): number {
  if (!pausa) return agora + duracao;
  const janela = pausaAtual(agora, pausa)!;
  let cursor = Math.max(agora, janela.fim);
  let proximaPausa = janela.inicio + dia * minuto;
  while (duracao > proximaPausa - cursor) {
    duracao -= proximaPausa - cursor;
    cursor = janela.fim + (proximaPausa - janela.inicio);
    proximaPausa += dia * minuto;
  }
  return cursor + duracao;
}

export function tempoAtivoRestante(agora: number, fim: number, pausa?: PausaTurno): number {
  if (fim <= agora) return 0;
  if (!pausa) return fim - agora;
  const janela = pausaAtual(agora, pausa)!;
  let descontado = 0;
  for (let inicio = janela.inicio, termino = janela.fim; inicio < fim; inicio += dia * minuto, termino += dia * minuto) {
    descontado += Math.max(0, Math.min(fim, termino) - Math.max(agora, inicio));
  }
  return fim - agora - descontado;
}
