import { useMemo, type ReactNode } from 'react'
import type { EstadoPartida, Titulo } from '@core'
import { corExibida } from '../preferencias/cores.ts'
import { usePreferencias } from '../preferencias/store.ts'
import type { CatalogoSelecao } from './ListaTitulos.tsx'
import { PeaoVisual } from './PeaoVisual.tsx'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { nomeCasa } from './formatos.ts'

const direcoes = [
  { nome: 'Norte', area: 'norte', seta: '↑', dx: 0, dy: -1 },
  { nome: 'Oeste', area: 'oeste', seta: '←', dx: -1, dy: 0 },
  { nome: 'Leste', area: 'leste', seta: '→', dx: 1, dy: 0 },
  { nome: 'Sul', area: 'sul', seta: '↓', dx: 0, dy: 1 },
] as const

export function TabuleiroCelular({ casas, catalogo, indice, seguindoPeao, selecionar, seguirPeao, proprietario, detalhe }: {
  casas: Titulo[]
  catalogo: Omit<CatalogoSelecao, 'jogadores'> & Pick<EstadoPartida, 'jogadores'>
  indice: number
  seguindoPeao: boolean
  selecionar: (indice: number) => void
  seguirPeao: () => void
  proprietario: ReactNode
  detalhe: ReactNode
}) {
  const posicoes = useMemo(() => new Map(casas.map(({ posX, posY }, i) => [`${posX},${posY}`, i])), [casas])
  const { tamanhoGradeCelular: tamanho, coresTitulos, coresEspeciais } = usePreferencias(({ dados }) => dados)
  const atualizar = usePreferencias(({ atualizar }) => atualizar)
  const casa = casas[indice]
  if (!casa) return null

  const { bases, jogadores } = catalogo
  const ocupantes = jogadores.filter(({ posicao }) => posicao === indice)
  const centro = Math.floor((tamanho - 1) / 2)
  return <div className="tabuleiro-celular">
    <div className="tabuleiro-celular-controles">
      <SelecionarTitulo rotulo="Ir para uma casa" catalogo={catalogo} opcoes={casas}
        vazio="Buscar casa" escolher={(titulo) => {
          const posicao = posicoes.get(`${titulo.posX},${titulo.posY}`)
          if (posicao !== undefined) selecionar(posicao)
        }} />
      <button type="button" aria-pressed={seguindoPeao} onClick={seguirPeao}>Seguir meu peão</button>
      <label>Tamanho da grade<select value={tamanho} onChange={(e) => {
        const valor = e.target.value
        atualizar({ tamanhoGradeCelular: valor === '3' ? 3 : valor === '4' ? 4 : 1 })
      }}>
        <option value="1">1×1</option>
        <option value="3">3×3</option>
        <option value="4">4×4</option>
      </select></label>
    </div>
    <nav className="tabuleiro-celular-ruas" aria-label="Casas vizinhas">
      {direcoes.map(({ nome, area, seta, dx, dy }) => {
        const posicao = posicoes.get(`${casa.posX + dx},${casa.posY + dy}`)
        const vizinha = posicao === undefined ? undefined : casas[posicao]
        const destino = vizinha && nomeCasa(bases.get(vizinha.tituloBaseId), vizinha.nivel)
        return <button key={area} type="button" style={{ gridArea: area }} disabled={posicao === undefined}
          onClick={() => { if (posicao !== undefined) selecionar(posicao) }}
          aria-label={destino ? `${nome}, ${destino}` : `${nome}, sem saída`}>
          <span aria-hidden="true">{seta}</span>
          <small>{destino ?? 'Sem saída'}</small>
        </button>
      })}
      <div className="tabuleiro-celular-centro" aria-live="polite" aria-atomic="true">
        <small>Casa {indice + 1} de {casas.length}</small>
        <strong>{nomeCasa(bases.get(casa.tituloBaseId), casa.nivel)}</strong>
      </div>
    </nav>
    {tamanho > 1 && <div className="tabuleiro-celular-grade" style={{ gridTemplateColumns: `repeat(${tamanho}, minmax(0, 1fr))` }}
      role="group" aria-label={`Casas ao redor, grade ${tamanho} por ${tamanho}`}>
      {Array.from({ length: tamanho * tamanho }, (_, i) => {
        const x = casa.posX + i % tamanho - centro
        const y = casa.posY + Math.floor(i / tamanho) - centro
        const posicao = posicoes.get(`${x},${y}`)
        if (posicao === undefined) return <span key={i} aria-hidden="true" />
        const titulo = casas[posicao]
        const base = bases.get(titulo.tituloBaseId)
        const nome = nomeCasa(base, titulo.nivel)
        const peoes = jogadores.filter((jogador) => jogador.posicao === posicao)
        return <button key={i} type="button" aria-pressed={posicao === indice}
          aria-label={`Casa ${posicao + 1}, ${nome}${peoes.length ? `, ${peoes.map(({ nome }) => nome).join(', ')}` : ''}`}
          style={{ borderBottomColor: corExibida(base, titulo.cor, coresTitulos, coresEspeciais) }} onClick={() => selecionar(posicao)}>
          <small>{posicao + 1}</small>
          <strong>{nome}</strong>
          {peoes.length > 0 && <small className="tabuleiro-celular-grade-peoes">{peoes.map((jogador) =>
            <PeaoVisual key={jogador.id} jogador={jogador} />)}{peoes.length}</small>}
        </button>
      })}
    </div>}
    {proprietario}
    {ocupantes.length > 0 && <ul className="tabuleiro-celular-peoes" aria-label="Peões nesta casa">
      {ocupantes.map((jogador) => <li key={jogador.id}><PeaoVisual jogador={jogador} />{jogador.nome}</li>)}
    </ul>}
    {detalhe}
  </div>
}
