import { useLayoutEffect, useMemo, useRef, type CSSProperties } from 'react'
import type { Titulo, TituloBase } from '@core'
import { corDoTexto, corExibida, temas } from '../preferencias/cores.ts'
import { usePreferencias } from '../preferencias/store.ts'
import type { PassoAnimado } from './animacoes.ts'
import { bandeiraTitulo, ilustracaoTitulo } from './arteTabuleiro.ts'
import { encurtarNomeCidade, nomeCasa } from './formatos.ts'
import { figuraPeao } from './imagemPeao.ts'
import type { Peao } from './VisaoGeral.tsx'

const vizinhanca = [[-1, 0], [1, 0], [0, -1], [0, 1]]
const coordenada = (x: number, y: number) => `${x},${y}`

export function CameraJogada({ passo, casas, bases, peao }: {
  passo: PassoAnimado; casas: Titulo[]; bases: Map<number, TituloBase>; peao: Peao
}) {
  const preferencias = usePreferencias(({ dados }) => dados)
  const visor = useRef<HTMLDivElement>(null)
  const mapa = useMemo(() => new Map(casas.map((casa) => [coordenada(casa.posX, casa.posY), casa])), [casas])
  useLayoutEffect(() => {
    visor.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [])

  const atual = casas[passo.posicao]
  if (!atual) return null
  const adjacente = (casa?: Titulo): casa is Titulo => !!casa && Math.abs(casa.posX - atual.posX) + Math.abs(casa.posY - atual.posY) === 1
  const anterior = passo.anterior === undefined ? undefined : casas[passo.anterior]
  const proxima = passo.proxima === undefined ? undefined : casas[passo.proxima]
  const laterais = [...new Set([anterior, proxima,
    ...vizinhanca.map(([dx, dy]) => mapa.get(coordenada(atual.posX + dx, atual.posY + dy))),
  ].filter(adjacente))].slice(0, 2)
  const dx = adjacente(anterior) ? anterior.posX - atual.posX : 0
  const dy = adjacente(anterior) ? anterior.posY - atual.posY : 0
  const figura = figuraPeao(peao)
  const paleta = preferencias.tema === 'customizado' ? preferencias.paleta : temas[preferencias.tema].paleta
  const fundo = peao.corPeao ?? paleta.peao
  const nomeAtual = nomeCasa(bases.get(atual.tituloBaseId), atual.nivel)

  return <div ref={visor} className="camera-jogada" role="group" aria-label={`Movimento de ${peao.nome} em ${nomeAtual}`}>
    {[atual, ...laterais].map((casa) => {
      const base = bases.get(casa.tituloBaseId)
      const nome = nomeCasa(base, casa.nivel)
      const cor = corExibida(base, casa.cor, preferencias.coresTitulos, preferencias.coresEspeciais)
      const bandeira = preferencias.aparenciaTabuleiro.bandeiras ? bandeiraTitulo(base) : undefined
      const ilustracao = preferencias.aparenciaTabuleiro.ilustracoes ? ilustracaoTitulo(base) : undefined
      return <div key={casa.id} className="casa-camera" data-atual={casa === atual || undefined} title={nome} style={{
        gridColumn: casa.posX - atual.posX + 2, gridRow: casa.posY - atual.posY + 2,
        backgroundColor: cor, color: cor ? corDoTexto(cor) : undefined,
      }}>
        {ilustracao && <span className="ilustracao-titulo" aria-hidden="true" style={{ maskImage: `url("${ilustracao}")` }} />}
        <strong>{bandeira && <img className="bandeira-titulo" src={bandeira} alt="" />}{nome}</strong>
      </div>
    })}
    <div className="marcador-camera" aria-hidden="true">
      <div key={`${passo.anterior}-${passo.posicao}-${passo.proxima}`} className="peao-camera" style={{
        '--origem-x': `${dx * 100 / 3}cqw`, '--origem-y': `${dy * 100 / 3}cqw`,
        '--tempo-passo': `${passo.duracao}ms`, backgroundColor: fundo, color: corDoTexto(fundo),
      } as CSSProperties}>
        {figura ? <img src={figura} alt="" /> : <strong>{encurtarNomeCidade(peao.nome, 8)}</strong>}
        {figura && peao.nomeComIcone && <span>{peao.nome}</span>}
      </div>
    </div>
  </div>
}
