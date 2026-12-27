import { useEffect, useMemo, useState } from 'react'
import { pausaAtual, tempoAtivoRestante, type Movimento, type PausaTurno } from '@core'

export function Relogio({ fim, agora, pausa }: { fim?: number; agora?: number; pausa?: PausaTurno }) {
  const [instante, setInstante] = useState(() => agora ?? Date.now())
  useEffect(() => {
    if (!fim) return
    const inicio = Date.now()
    const atualizar = () => setInstante((agora ?? inicio) + Date.now() - inicio)
    atualizar()
    const timer = setInterval(atualizar, 500)
    return () => clearInterval(timer)
  }, [fim, agora])
  if (!fim) return null
  const segundos = Math.ceil(tempoAtivoRestante(instante, fim, pausa) / 1000)
  const pausado = (pausaAtual(instante, pausa)?.fim ?? 0) > instante && segundos > 0
  const dois = (n: number) => String(n).padStart(2, '0')
  return <span className="relogio" role="timer" aria-label={pausado ? 'Tempo restante, relógio pausado' : 'Tempo restante'} data-urgente={!pausado && segundos <= 10}>
    {pausado && 'Pausado · '}{segundos >= 3600 && Math.floor(segundos / 3600) + ':'}{dois(Math.floor(segundos / 60) % 60)}:{dois(segundos % 60)}
  </span>
}

function descricao(m: Movimento) {
  const tipo = m.tipo === 'TEMPO' ? 'Tempo esgotado' : m.tipo === 'VOO' ? 'Voo' :
    m.tipo === 'DETENCAO' ? 'Detenção' : m.dados?.join(' + ') ?? m.resultado ?? 'Trajeto'
  return [m.rodada && `R${m.rodada}`, m.nome, tipo].filter(Boolean).join(' · ')
}

export function numerarPassos(percurso: number[], inicio = 0) {
  const passos = new Map<number, string>()
  percurso.forEach((casa, i) => {
    const anteriores = passos.get(casa)
    passos.set(casa, anteriores ? `${anteriores}·${i + inicio}` : String(i + inicio))
  })
  return passos
}

const semMovimentos: Movimento[] = []

export function useTrilha(movimentos: Movimento[] = semMovimentos, exibirControle = true) {
  const [id, selecionar] = useState(0)
  const opcoes = useMemo(() => exibirControle ? movimentos.slice().reverse().map(
    (m) => <option key={m.id} value={m.id}>#{m.id} · {descricao(m)}</option>) : [], [exibirControle, movimentos])
  const movimento = exibirControle ? movimentos.find((m) => m.id === id) ?? movimentos.at(-1) : undefined
  return useMemo(() => {
    if (!movimento) return {}
    const percurso = [movimento.origem, ...movimento.percurso]
    const controle = <div className="trilha">
      <label>Últimos movimentos
        <select value={id === movimento.id ? id : 0} onChange={(e) => selecionar(Number(e.target.value))}>
          <option value="0">Ao vivo · {descricao(movimentos.at(-1)!)}</option>
          {opcoes}
        </select>
      </label>
      <span title="Casas na ordem percorrida">Casa {percurso.map((p) => p + 1).join(' → ')}</span>
    </div>
    return { controle, caminho: numerarPassos(percurso) }
  }, [id, movimento, movimentos, opcoes])
}
