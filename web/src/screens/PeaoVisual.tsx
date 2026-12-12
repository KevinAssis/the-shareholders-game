import type { AparenciaPeao, PreferenciaPeao } from '@core'
import { figuraPeao } from './imagemPeao.ts'

export function PeaoVisual({ jogador, classe = '' }: { jogador: AparenciaPeao | PreferenciaPeao; classe?: string }) {
  const figura = figuraPeao({ fotoPeao: jogador.fotoPeao ?? undefined, iconePeao: jogador.iconePeao ?? undefined })
  return figura ? <img className={`icone-peao-jogador ${classe}`} src={figura} alt="" aria-hidden="true"
    style={jogador.corPeao ? { backgroundColor: jogador.corPeao } : undefined} /> : null
}
