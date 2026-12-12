import { cotasDoTitulo, cotasPorTitulo, type JogadorDTO, type Titulo } from '@core'
import { PeaoVisual } from './PeaoVisual.tsx'

const inteiro = new Intl.NumberFormat('pt-BR')
const percentual = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 })

export function CotasTitulo({ titulo, jogadores }: { titulo: Titulo; jogadores: JogadorDTO[] }) {
  const cotistas = Object.entries(cotasDoTitulo(titulo))
    .filter(([, quantidade]) => quantidade > 0)
    .sort(([, a], [, b]) => b - a)
  const controlador = jogadores.find(({ id }) => id === titulo.jogadorId)
  if (!cotistas.length && titulo.jogadorId === null) return null

  return <dl className="cotas-titulo" aria-label="Controle e cotas do título">
    {titulo.jogadorId !== null && <div>
      <dt>Controle</dt>
      <dd>{controlador?.nome ?? `Jogador #${titulo.jogadorId}`}</dd>
    </div>}
    {cotistas.map(([id, quantidade]) => {
      const jogador = jogadores.find((item) => item.id === Number(id))
      return <div key={id}>
        <dt>{jogador && <PeaoVisual jogador={jogador} />}{jogador?.nome ?? `Jogador #${id}`}</dt>
        <dd>{inteiro.format(quantidade)} {quantidade === 1 ? 'cota' : 'cotas'} · {percentual.format(quantidade / cotasPorTitulo)}</dd>
      </div>
    })}
  </dl>
}
