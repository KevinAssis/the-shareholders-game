import type { EspacoPeoesSalvos, PreferenciaPeao, SessaoJogador } from '@core'
import { bancoAndroid } from '../android.ts'
import { post, request } from './http.ts'

export function login(idJogo: number, nome: string, senha: string): Promise<SessaoJogador & { aviso?: string }> {
  return post(`/jogadores/${idJogo}/auth`, { nome, senha, incluirAvisos: bancoAndroid ? true : undefined })
}

export function cadastrar(idJogo: number, nome: string, senha: string): Promise<number> {
  return post('/jogadores', { idJogo, nome, senha })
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
