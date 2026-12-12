import { useRef, type ReactNode } from 'react'
import type { Peao } from './VisaoGeral.tsx'

export function ControlesTabuleiro({ jogadores, meuId, emFoco, zoom, geral, mover, mudarZoom, alternarGeral, focar }: {
  jogadores: Peao[]
  meuId?: number
  emFoco?: number
  zoom: number
  geral: boolean
  mover: (x: number, y: number) => void
  mudarZoom: (nivel: number) => void
  alternarGeral: () => void
  focar: (id: number) => void
}) {
  const opcoes = useRef<HTMLDetailsElement>(null)
  const meuPeao = jogadores.find((jogador) => jogador.id === meuId)
  const outros = jogadores.filter((jogador) => jogador.id !== meuId)
  function botao(icone: ReactNode, rotulo: string, clicar: () => void, inativo = false, pressionado?: boolean) {
    return <button type="button" aria-label={rotulo} title={rotulo} aria-pressed={pressionado}
      disabled={inativo} onClick={clicar}>{icone}</button>
  }
  return <div className="controles-tabuleiro" role="group" aria-label="Navegação do tabuleiro">
    {meuPeao && <button type="button" aria-label="Focar meu jogador" title="Focar meu jogador" onClick={() => {
      focar(meuPeao.id)
      if (opcoes.current) opcoes.current.open = false
    }}>◎</button>}
    {outros.length > 0 && <details className="foco-jogadores" ref={opcoes}>
      <summary aria-label="Focar jogador" title="Focar outro jogador">▾</summary>
      <div className="opcoes-foco">{outros.map((jogador) => <button key={jogador.id} type="button"
        aria-pressed={jogador.id === emFoco} onClick={() => {
          focar(jogador.id)
          if (opcoes.current) opcoes.current.open = false
        }}>{jogador.nome}</button>)}</div>
    </details>}
    <div className="grupo-controles">
      {botao('←', 'Mover uma casa à esquerda', () => mover(-1, 0), geral)}
      {botao('↑', 'Mover uma casa para cima', () => mover(0, -1), geral)}
      {botao('↓', 'Mover uma casa para baixo', () => mover(0, 1), geral)}
      {botao('→', 'Mover uma casa à direita', () => mover(1, 0), geral)}
    </div>
    <div className="grupo-controles">
      {botao('−', 'Diminuir zoom', () => mudarZoom(zoom - .25), !geral && zoom <= .5)}
      {botao(geral ? 'Mapa' : `${Math.round(zoom * 100)}%`, 'Restaurar zoom para 100%', () => mudarZoom(1))}
      {botao('+', 'Aumentar zoom', () => mudarZoom(zoom + .25), !geral && zoom >= 2)}
      {botao('⤢', geral ? 'Voltar à visão detalhada' : 'Mostrar todo o tabuleiro', alternarGeral, false, geral)}
    </div>
  </div>
}
