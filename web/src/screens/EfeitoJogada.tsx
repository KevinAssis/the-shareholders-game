import type { CSSProperties } from 'react'
import type { EfeitoJogada as Efeito } from './animacoes.ts'

const pontos = [
  [5], [1, 9], [1, 5, 9], [1, 3, 7, 9], [1, 3, 5, 7, 9], [1, 3, 4, 6, 7, 9],
]
const cores = ['#ff817a', '#ffd65a', '#67dfc0', '#bca0ff']

function polar(angulo: number, raio: number) {
  const radianos = angulo * Math.PI / 180
  return [60 + Math.sin(radianos) * raio, 60 - Math.cos(radianos) * raio]
}

function Dados({ efeito }: { efeito: Extract<Efeito, { tipo: 'dado' }> }) {
  return <div className="dados-visuais" aria-hidden="true" data-girando={efeito.girando}>
    {efeito.valores.map((valor, i) => <div className="cubo-dado" key={i} style={{ '--dado-indice': i } as CSSProperties}>
      {efeito.faces === 6 ? <div className="pontos-dado">
        {Array.from({ length: 9 }, (_, ponto) => <span key={ponto}
          className={pontos[valor - 1]?.includes(ponto + 1) ? 'ponto' : undefined} />)}
      </div> : <div className="numero-dado"><small>D{efeito.faces}</small><b>{valor}</b></div>}
    </div>)}
  </div>
}

function Roleta({ efeito }: { efeito: Extract<Efeito, { tipo: 'roleta' }> }) {
  const fatia = 360 / efeito.setores.length
  const angulo = -(efeito.sorteado ?? 0) * fatia
  return <div className="roleta-visual" aria-hidden="true">
    <span className="ponteiro-roleta" />
    <svg viewBox="0 0 120 120" className="disco-roleta"
      data-girando={efeito.girando} style={{ '--resultado-roleta': `${angulo}deg` } as CSSProperties}>
      {efeito.setores.map((setor, i) => {
        const meio = i * fatia
        const inicio = polar(meio - fatia / 2, 57)
        const fim = polar(meio + fatia / 2, 57)
        const [x, y] = polar(meio, 39)
        return <g key={i}>
          {efeito.setores.length === 1 ? <circle cx="60" cy="60" r="57" fill={cores[0]} /> :
            <path d={`M60 60 L${inicio.join(' ')} A57 57 0 0 1 ${fim.join(' ')} Z`}
              fill={cores[i % cores.length]} stroke="#34214f" strokeWidth="1.8" />}
          <text x={x} y={y} dominantBaseline="central" textAnchor="middle">{setor}</text>
        </g>
      })}
      <circle cx="60" cy="60" r="57" fill="none" stroke="#34214f" strokeWidth="4" />
      <circle cx="60" cy="60" r="10" fill="#fff8ec" stroke="#34214f" strokeWidth="3" />
    </svg>
  </div>
}

export function EfeitoJogada({ efeito }: { efeito?: Efeito }) {
  if (!efeito) return null
  if (efeito.tipo === 'aviso') return <p className="retorno" role="status">{efeito.texto}</p>
  return <div className={`retorno efeito-jogada ${efeito.tipo === 'roleta' ? 'efeito-roleta' : ''}`} role="status">
    {efeito.tipo === 'dado' ? <Dados efeito={efeito} /> : <Roleta efeito={efeito} />}
    <strong>{efeito.texto}</strong>
  </div>
}
