import type { AparenciaPeao, IconePeao } from '@core'
import { BASE_URL } from '../repositories/backend.ts'

export function imagemPeao(icone: IconePeao): string {
  return `${import.meta.env.BASE_URL}peoes/${icone}.svg`
}

export function urlArquivoPeao(url?: string | null): string | undefined {
  return url?.startsWith('/api/jogadores/') ? `${BASE_URL}${url.slice(4)}` : url ?? undefined
}

export function figuraPeao({ fotoPeao, iconePeao }: AparenciaPeao): string | undefined {
  return urlArquivoPeao(fotoPeao) ?? (iconePeao ? imagemPeao(iconePeao) : undefined)
}
