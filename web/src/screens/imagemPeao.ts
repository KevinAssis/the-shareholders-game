import type { AparenciaPeao, IconePeao } from '@core'

export function imagemPeao(icone: IconePeao): string {
  return `${import.meta.env.BASE_URL}peoes/${icone}.svg`
}

export function figuraPeao({ fotoPeao, iconePeao }: AparenciaPeao): string | undefined {
  return fotoPeao ?? (iconePeao ? imagemPeao(iconePeao) : undefined)
}
