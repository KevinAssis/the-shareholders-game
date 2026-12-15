import { useCallback, useEffect, useRef, useState } from 'react'
import type { EstadoEdicao, GrupoEdicao } from '@core'
import { consultarEdicao, reservarEdicao } from '../repositories/jogo.ts'
import { escutarJogo } from '../repositories/websocket.ts'
import { HttpError, mensagemErro } from '../repositories/http.ts'
import { useJogador } from '../stores/jogador.ts'

const grupos: GrupoEdicao[] = ['configuracao', 'propostas', 'titulos']

export function useEdicaoPreJogo(id: number, falhou: (erro: string) => void) {
  const token = useJogador(({ jogador }) => jogador?.token)
  const [sessao] = useState(() => Array.from(crypto.getRandomValues(new Uint8Array(18)),
    (byte) => byte.toString(16).padStart(2, '0')).join(''))
  const [estado, setEstado] = useState<EstadoEdicao>({})
  const minhas = useRef(new Set<GrupoEdicao>())
  const mudancas = useRef<Partial<Record<GrupoEdicao, { sujo: boolean; propostaId?: number }>>>({})
  const versao = useRef(0)
  const leituras = useRef(0)
  const ativo = useRef(false)

  const atualizar = useCallback(async () => {
    const leitura = ++leituras.current
    const dados = await consultarEdicao(id, sessao)
    if (!ativo.current || leitura !== leituras.current) return
    minhas.current = new Set(grupos.filter((grupo) => dados[grupo]?.minha))
    setEstado(dados)
  }, [id, sessao])

  const reservar = useCallback(async (grupo: GrupoEdicao, operacao: 'assumir' | 'renovar' | 'liberar') => {
    try {
      await reservarEdicao(id, grupo, sessao, token, { operacao, ...mudancas.current[grupo], versao: ++versao.current })
      if (operacao !== 'renovar') await atualizar()
      return true
    } catch (erro) {
      if (operacao !== 'renovar' || erro instanceof HttpError && erro.status === 409) {
        falhou(mensagemErro(erro))
        void atualizar().catch(() => {})
      }
      return false
    }
  }, [id, sessao, token, atualizar, falhou])

  useEffect(() => {
    ativo.current = true
    const ler = () => { void atualizar().catch(() => {}) }
    const parar = escutarJogo(id, ler)
    const intervalo = setInterval(ler, 4000)
    return () => {
      ativo.current = false
      leituras.current++
      parar()
      clearInterval(intervalo)
    }
  }, [id, atualizar])

  useEffect(() => {
    const intervalo = setInterval(() => {
      for (const grupo of minhas.current) void reservar(grupo, 'renovar')
    }, 8000)
    return () => clearInterval(intervalo)
  }, [reservar])

  async function marcar(grupo: GrupoEdicao, sujo: boolean, propostaId = mudancas.current[grupo]?.propostaId) {
    mudancas.current[grupo] = { sujo, propostaId }
    return reservar(grupo, 'renovar')
  }

  async function alternar(grupo: GrupoEdicao) {
    if (minhas.current.has(grupo)) {
      if ((mudancas.current[grupo]?.sujo || estado[grupo]?.sujo) && !window.confirm('Liberar esta área e descartar as alterações pendentes?')) return false
      if (await reservar(grupo, 'liberar')) {
        delete mudancas.current[grupo]
        return true
      }
      return false
    }
    return reservar(grupo, 'assumir')
  }

  return { sessao, estado, minhas, mudancas, alternar, marcar }
}
