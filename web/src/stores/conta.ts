import { create } from 'zustand'
import type { SessaoConta } from '@core'
import { bancoAndroid } from '../android.ts'
import { HttpError } from '../repositories/http.ts'
import { consultarConta, encerrarConta } from '../repositories/jogador.ts'
import { useJogador } from './jogador.ts'

const chave = 'banco:conta'

function lerToken() {
  const nativo = bancoAndroid?.accountToken?.()
  if (nativo === null) throw new Error('Não foi possível ler a sessão protegida no Android.')
  return nativo || localStorage.getItem(chave) || ''
}

function salvarToken(token: string) {
  if (bancoAndroid?.saveAccountToken) {
    if (!bancoAndroid.saveAccountToken(token)) throw new Error('Não foi possível salvar a sessão no Android.')
    localStorage.removeItem(chave)
  } else if (token) localStorage.setItem(chave, token)
  else localStorage.removeItem(chave)
}

export const useConta = create<{
  conta: SessaoConta | null
  estado: 'carregando' | 'pronta' | 'indisponivel'
  restaurar: () => Promise<void>
  login: (conta: SessaoConta) => void
  sair: () => void
}>((set, get) => {
  let geracao = 0
  return {
    conta: null,
    estado: 'carregando',
    restaurar: async () => {
      const leitura = ++geracao
      set({ estado: 'carregando' })
      try {
        const token = lerToken()
        const conta = token ? await consultarConta(token) : null
        if (leitura !== geracao) return
        if (conta && bancoAndroid?.saveAccountToken && localStorage.getItem(chave)) salvarToken(token)
        set({ conta: conta ? { ...conta, token } : null, estado: 'pronta' })
      } catch (erro) {
        if (leitura !== geracao) return
        if (erro instanceof HttpError && erro.status === 401) {
          try {
            get().sair()
            return
          } catch { /* O token fica guardado se o armazenamento estiver indisponível. */ }
        }
        set({ estado: 'indisponivel' })
      }
    },
    login: (conta) => {
      salvarToken(conta.token)
      geracao++
      useJogador.getState().limpar()
      set({ conta, estado: 'pronta' })
    },
    sair: () => {
      const token = get().conta?.token
      salvarToken('')
      geracao++
      useJogador.getState().limpar()
      set({ conta: null, estado: 'pronta' })
      if (token) void encerrarConta(token).catch(() => {})
    },
  }
})
