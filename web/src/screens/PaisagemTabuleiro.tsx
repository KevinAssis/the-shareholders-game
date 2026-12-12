import type { ReactNode } from 'react'
import { terreno, tipoParque } from './terrenoTabuleiro.ts'

export interface JanelaTabuleiro { x: number; y: number; largura: number; altura: number }

export function PaisagemTabuleiro({ mapa, largura, altura, ruas, semente, janela }: {
  mapa: Uint8Array; largura: number; altura: number; ruas: boolean; semente: number; janela?: JanelaTabuleiro
}) {
  const paisagem: ReactNode[] = []
  const fimX = janela ? Math.min(largura, janela.x + janela.largura) : largura
  const fimY = janela ? Math.min(altura, janela.y + janela.altura) : altura
  for (let y = janela?.y ?? 0; y < fimY; y++) {
    for (let x = janela?.x ?? 0; x < fimX; x++) {
      const i = y * largura + x
      if (mapa[i] === terreno.parque) {
        paisagem.push(<span key={i} aria-hidden="true" className={`parque-tabuleiro parque-${tipoParque(x, y, semente)}`}
          style={{ gridColumn: x + 1, gridRow: y + 1 }} />)
      } else if (ruas && mapa[i] === terreno.titulo) {
        const leste = x + 1 < largura && mapa[i + 1] === terreno.titulo
        const sul = y + 1 < altura && mapa[i + largura] === terreno.titulo
        if (leste || sul) paisagem.push(<span key={i} aria-hidden="true" className="rua-tabuleiro"
          data-leste={leste} data-sul={sul} style={{ gridColumn: x + 1, gridRow: y + 1 }} />)
      }
    }
  }
  return paisagem
}
