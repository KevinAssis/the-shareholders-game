import { create } from 'zustand'
import type { SessaoJogador } from '@core'
import { bancoAndroid } from '../android.ts'
import type { SessaoPartida } from '../repositories/jogador.ts'

export function nomeAntigo(idJogo?: number): string {
  if (idJogo === undefined) return ''
  try {
    const salvo = JSON.parse(localStorage.getItem(`banco:usuario:${idJogo}`) ?? '{}')
    return typeof salvo?.nome === 'string' ? salvo.nome : ''
  } catch {
    return ''
  }
}

export const useJogador = create<{
  idJogo: number | null
  jogador: SessaoJogador | null
  selecionar: (idJogo: number) => void
  login: (idJogo: number, jogador: SessaoPartida) => void
  limpar: () => void
}>((set, get) => ({
  idJogo: null,
  jogador: null,
  selecionar: (idJogo) => {
    if (get().idJogo !== idJogo) set({ idJogo, jogador: null })
  },
  login: (idJogo, { aviso, ...jogador }) => {
    localStorage.removeItem(`banco:usuario:${idJogo}`)
    localStorage.removeItem(`shareholders-game:usuario:${idJogo}`)
    if (aviso) bancoAndroid?.savePlayer?.(String(idJogo), jogador.nome, aviso)
    set({ idJogo, jogador })
  },
  limpar: () => set({ jogador: null }),
}))
