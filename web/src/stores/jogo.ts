import { create } from 'zustand'
import type { Jogo } from '@core'
import type { PartidaInicial } from '../repositories/jogador.ts'
import { useJogador } from './jogador.ts'

export const CHAVE_JOGO = 'banco:idJogo'

export const useJogo = create<{
  jogo: Jogo | null
  inicial?: { token: string; partida?: PartidaInicial }
  selecionar: (jogo: Jogo, inicial?: { token: string; partida?: PartidaInicial }) => void
  sair: () => void
}>((set) => ({
  jogo: null,
  selecionar: (jogo, inicial) => {
    localStorage.setItem(CHAVE_JOGO, String(jogo.id))
    useJogador.getState().selecionar(jogo.id)
    set({ jogo, inicial })
  },
  sair: () => {
    localStorage.removeItem(CHAVE_JOGO)
    useJogador.getState().limpar()
    set({ jogo: null, inicial: undefined })
  },
}))
