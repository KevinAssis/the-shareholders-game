import { create } from 'zustand'
import type { Jogo } from '@core'
import { useJogador } from './jogador.ts'

export const CHAVE_JOGO = 'banco:idJogo'

export const useJogo = create<{
  jogo: Jogo | null
  selecionar: (jogo: Jogo) => void
  sair: () => void
}>((set) => ({
  jogo: null,
  selecionar: (jogo) => {
    localStorage.setItem(CHAVE_JOGO, String(jogo.id))
    useJogador.getState().selecionar(jogo.id)
    set({ jogo })
  },
  sair: () => {
    localStorage.removeItem(CHAVE_JOGO)
    useJogador.getState().limpar()
    set({ jogo: null })
  },
}))
