import { BASE_URL, ORIGIN } from './backend.ts'
import type { RespostaBot, TrabalhoBot } from '@core'

export function escutarJogo(id: number, atualizar: (evento?: any) => void, canal: 'partida' | 'chat' = 'partida'): () => void {
  const url = `${ORIGIN.replace(/^http/, 'ws')}${BASE_URL}/ws?jogo=${id}&canal=${canal}`
  let socket: WebSocket
  let timeout: ReturnType<typeof setTimeout>
  let parado = false

  function conectar() {
    socket = new WebSocket(url)
    socket.onopen = atualizar
    socket.onmessage = ({ data }) => {
      const evento = JSON.parse(data)
      const chat = evento.tipo === 'chat'
      if (chat === (canal === 'chat')) atualizar(evento)
    }
    socket.onerror = () => socket.close()
    socket.onclose = () => {
      if (!parado) timeout = setTimeout(conectar, 1800)
    }
  }

  conectar()
  return () => {
    parado = true
    clearTimeout(timeout)
    socket.close()
  }
}

export function escutarPresenca(id: number, token: string | undefined, atualizar: (ids: number[]) => void): () => void {
  const url = `${ORIGIN.replace(/^http/, 'ws')}${BASE_URL}/ws?jogo=${id}&canal=presenca`
  let socket: WebSocket
  let reconectar: ReturnType<typeof setTimeout>
  let parado = false

  function conectar() {
    socket = new WebSocket(url)
    socket.onopen = () => { if (token && !parado) socket.send(JSON.stringify({ token })) }
    socket.onmessage = ({ data }) => { if (!parado) atualizar(JSON.parse(data).jogadores) }
    socket.onerror = () => socket.close()
    socket.onclose = () => {
      if (parado) return
      atualizar([])
      reconectar = setTimeout(conectar, 1800)
    }
  }

  conectar()
  return () => {
    parado = true
    clearTimeout(reconectar)
    socket.close()
  }
}

export function executarBotsNoNavegador(id: number, token: string): () => void {
  const url = `${ORIGIN.replace(/^http/, 'ws')}${BASE_URL}/ws?jogo=${id}&executarBots=1`
  let socket: WebSocket
  let timeout: ReturnType<typeof setTimeout>
  let parado = false

  function conectar() {
    let worker: Worker
    try {
      worker = new Worker(new URL('./bots.worker.ts', import.meta.url), { type: 'module' })
    } catch { return }
    const conexao = socket = new WebSocket(url)
    conexao.onopen = () => conexao.send(JSON.stringify({ tipo: 'autenticar-bot', token }))
    conexao.onmessage = ({ data }: MessageEvent<string>) => {
      const mensagem = JSON.parse(data) as TrabalhoBot
      if (mensagem.tipo === 'calcular-bot') worker.postMessage(mensagem)
    }
    worker.onmessage = ({ data }: MessageEvent<RespostaBot>) => {
      if (conexao.readyState === WebSocket.OPEN) conexao.send(JSON.stringify(data))
    }
    worker.onerror = () => conexao.close()
    conexao.onerror = () => conexao.close()
    conexao.onclose = (evento) => {
      worker.terminate()
      if (!parado && evento.code !== 1008) timeout = setTimeout(conectar, 1800)
    }
  }

  if (typeof Worker === 'undefined') return () => {}
  conectar()
  return () => {
    parado = true
    clearTimeout(timeout)
    socket?.close()
  }
}
