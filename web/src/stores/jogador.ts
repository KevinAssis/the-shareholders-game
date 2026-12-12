import { create } from 'zustand'
import type { SessaoJogador } from '@core'

const chaveUsuario = (idJogo: number) => `shareholders-game:usuario:${idJogo}`

export function lerUsuario(idJogo: number): Partial<SessaoJogador> & { senha?: string } {
  try {
    const salvo = JSON.parse(localStorage.getItem(chaveUsuario(idJogo)) ?? '{}')
    return salvo && typeof salvo === 'object' ? salvo : {}
  } catch {
    return {}
  }
}

export const useJogador = create<{
  idJogo: number | null
  jogador: SessaoJogador | null
  restaurar: (idJogo: number) => void
  login: (idJogo: number, jogador: SessaoJogador) => void
  logoff: () => void
}>((set, get) => ({
  idJogo: null,
  jogador: null,
  restaurar: (idJogo) => {
    if (get().idJogo === idJogo) return
    const { id, nome, token } = lerUsuario(idJogo)
    set({ idJogo, jogador: typeof id === 'number' && typeof nome === 'string' && typeof token === 'string'
      ? { id, nome, token } : null })
  },
  login: (idJogo, jogador) => {
    localStorage.setItem(chaveUsuario(idJogo), JSON.stringify(jogador))
    set({ idJogo, jogador })
  },
  logoff: () => {
    const { idJogo } = get()
    if (idJogo !== null) localStorage.removeItem(chaveUsuario(idJogo))
    set({ idJogo: null, jogador: null })
  },
}))
