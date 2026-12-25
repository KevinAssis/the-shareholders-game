import type { Cotacao, JogadorDTO, Titulo, TituloBase } from '@core'
import type { VisaoTabuleiro } from '../preferencias/store.ts'
import type { MarcaTabuleiro } from './Tabuleiro.tsx'
import type { useFormatosNumericos } from './formatos.ts'
import { coresPeoes } from './Placar.tsx'

export function dadosDaCamada(visao: VisaoTabuleiro, casas: Titulo[], bases: Map<number, TituloBase>,
  cotacoes: ReadonlyMap<number, Pick<Cotacao, 'aluguelCentavos'>>, jogadores: JogadorDTO[], dinheiro: ReturnType<typeof useFormatosNumericos>['dinheiro']) {
  const camada = new Map<number, MarcaTabuleiro>()
  const legenda: MarcaTabuleiro[] = []
  if (visao === 'controle' || visao === '3d-controle') {
    legenda.push({ cor: '#dedce5', rotulo: 'Banco' })
    const donos = new Map(jogadores.map((item, i) => [
      item.id, { cor: item.corPeao ?? coresPeoes[i % coresPeoes.length], rotulo: item.nome },
    ]))
    const ativos = new Set<number>()
    casas.forEach((casa, indice) => {
      if (bases.get(casa.tituloBaseId)?.tipo === 'ESPECIAL') return
      if (casa.jogadorId !== null) ativos.add(casa.jogadorId)
      camada.set(indice, casa.jogadorId === null ? legenda[0] : donos.get(casa.jogadorId) ?? legenda[0])
    })
    for (const id of ativos) {
      const marca = donos.get(id)
      if (marca) legenda.push(marca)
    }
  } else if (visao === 'aluguel' || visao === '3d-aluguel') {
    const valores = [...new Set(casas.map(({ id }) => cotacoes.get(id)?.aluguelCentavos ?? 0).filter((n) => n > 0))].sort((a, b) => a - b)
    const faixas = Math.min(valores.length, 4)
    const cores = ['#d6f2d6', '#f0e6a6', '#f8b175', '#ed817a']
    const limites = Array.from({ length: faixas }, (_, i) => valores[Math.ceil(valores.length * (i + 1) / faixas) - 1])
    legenda.push({ cor: '#dedce5', rotulo: 'Sem aluguel' })
    limites.forEach((maximo, i) => {
      legenda.push({ cor: cores[i], rotulo: `Até ${dinheiro(maximo)}` })
    })
    casas.forEach(({ id }, indice) => {
      const valor = cotacoes.get(id)?.aluguelCentavos ?? 0
      const faixa = limites.findIndex((limite) => valor <= limite)
      camada.set(indice, valor > 0 && faixa >= 0 ? { cor: cores[faixa], rotulo: dinheiro(valor) } : legenda[0])
    })
  }
  return { camada: camada.size ? camada : undefined, legenda }
}

export function LegendaCamada({ marcas }: { marcas: MarcaTabuleiro[] }) {
  return marcas.length > 0 && <ul className="legenda-camada-tabuleiro">
    {marcas.map(({ cor, rotulo }, i) => <li key={i}><span className="amostra-cor" style={{ background: cor }} />{rotulo}</li>)}
  </ul>
}
