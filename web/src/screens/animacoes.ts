export interface Animacoes { dado: number; roleta: number; passo: number }
export const animacoesPadrao: Animacoes = { dado: 800, roleta: 950, passo: 135 }
export const chaveAnimacoes = 'shareholders-game:animacoes'

export interface PassoAnimado { posicao: number; anterior?: number; proxima?: number; duracao: number }

export type EfeitoJogada =
  | { tipo: 'dado'; texto: string; girando: boolean; faces: number; valores: number[] }
  | { tipo: 'roleta'; texto: string; girando: boolean; setores: string[]; sorteado?: number }
  | { tipo: 'aviso'; texto: string; girando?: boolean }
