import type { ContaJogador, EspacoPeoesSalvos, EstadoPartida, Jogo, PreferenciaPeao, SessaoConta, SessaoJogador, Titulo, TituloBase } from '@core'
import { bancoAndroid } from '../android.ts'
import { post, request } from './http.ts'

export type Credenciais = { nome: string; senha: string }
export type SessaoPartida = SessaoJogador & { aviso?: string }

export function autenticar(dados: Credenciais, acao: 'login' | 'cadastro' | 'migrar', idJogo?: number): Promise<SessaoConta> {
  const path = acao === 'cadastro' ? '/conta' : acao === 'migrar' ? `/conta/migrar/${idJogo}` : '/conta/auth'
  return post(path, dados)
}

export interface PartidaInicial {
  estado: EstadoPartida
  bases: TituloBase[]
  titulos?: Titulo[]
}

export interface AberturaJogo {
  jogo: Jogo
  participacao: SessaoPartida | null
  partida?: PartidaInicial
}

export function consultarConta(token: string, jogo?: number): Promise<ContaJogador & { abertura?: AberturaJogo | null }> {
  return request({ method: 'GET', path: '/conta/sessao', token,
    query: { jogo, avisos: jogo && bancoAndroid?.savePlayer ? true : undefined } })
}

export function encerrarConta(token: string): Promise<void> {
  return request({ method: 'DELETE', path: '/conta/sessao', token })
}

export function consultarParticipacao(idJogo: number, token: string): Promise<SessaoPartida | null> {
  return request({ method: 'GET', path: `/conta/partidas/${idJogo}`, token, query: { avisos: bancoAndroid?.savePlayer ? true : undefined } })
}

export function entrarNaPartida(idJogo: number, token: string, antigo?: Credenciais): Promise<SessaoPartida> {
  return request({ method: 'POST', path: `/conta/partidas/${idJogo}`, token, body: { antigo, avisos: !!bancoAndroid?.savePlayer } })
}

export function consultarPeao(idJogo: number, token: string): Promise<PreferenciaPeao> {
  return request({ method: 'GET', path: `/jogadores/${idJogo}/peao`, token })
}

export function salvarPeao(idJogo: number, token: string, aparencia: Omit<PreferenciaPeao, 'fotoPeao'>,
  imagem: { pixelsFoto?: string | null; fotoSalva?: string; arquivarFoto?: boolean }): Promise<PreferenciaPeao> {
  return request({ method: 'PUT', path: `/jogadores/${idJogo}/peao`, token, body: { ...aparencia, ...imagem } })
}

export function enviarModeloPeao(idJogo: number, token: string, arquivo: File): Promise<{ modeloPeao: string }> {
  const body = new Blob([arquivo], { type: 'model/gltf-binary' })
  return request({ method: 'POST', path: `/jogadores/${idJogo}/peao/modelo`, token, body })
}

export function consultarEspacoPeoes(): Promise<EspacoPeoesSalvos> {
  return request({ method: 'GET', path: '/jogadores/peoes-salvos/espaco' })
}
