import { create } from 'zustand'
import type { SessaoConta } from '@core'
import { bancoAndroid } from '../android.ts'
import { HttpError } from '../repositories/http.ts'
import { consultarConta, encerrarConta, type AberturaJogo } from '../repositories/jogador.ts'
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
  restaurar: (jogo?: number) => Promise<{ token: string; abertura: AberturaJogo | null } | undefined>
  login: (conta: SessaoConta) => void
  sair: () => void
}>((set, get) => {
  let geracao = 0
  return {
    conta: null,
    estado: 'carregando',
    restaurar: async (jogo) => {
      const leitura = ++geracao
      set({ estado: 'carregando' })
      try {
        const token = lerToken()
        const sessao = token ? await consultarConta(token, jogo) : null
        if (leitura !== geracao) return
        if (sessao && bancoAndroid?.saveAccountToken && localStorage.getItem(chave)) salvarToken(token)
        set({ conta: sessao ? { id: sessao.id, nome: sessao.nome, token } : null, estado: 'pronta' })
        if (sessao?.abertura !== undefined) return { token, abertura: sessao.abertura }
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
