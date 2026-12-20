import { useMemo, useState } from 'react'
import { preverDestinosDado, type Titulo, type TituloBase } from '@core'

export function DestinosDados({ casas, bases, posicao, anterior, jogadorId, normal, alugados, ofertas, duplas, direitos, nome }: {
  casas: Titulo[]; bases: Map<number, TituloBase>; posicao: number; anterior?: number; jogadorId: number
  normal: number; alugados: number[]; ofertas: number[]; duplas: number; direitos: { MAIS_UM?: number; MENOS_UM?: number }
  nome: (posicao: number) => string
}) {
  const [ajuste, setAjuste] = useState<-1 | 0 | 1>(0)
  const resultados = useMemo(() => [...new Set([normal, ...alugados, ...ofertas])].map(f => ({ faces: f, ...preverDestinosDado(casas, posicao, anterior, jogadorId, f, ajuste,
    { bases: [...bases.values()], duplas }) })), [casas, bases, posicao, anterior, jogadorId, normal, alugados, ofertas, duplas, ajuste])
  return <div className="comparacao-dados">
    <p>As probabilidades incluem o sorteio nos cruzamentos. Um cruzamento sob seu controle interrompe a previsão até sua escolha.</p>
    {(direitos.MAIS_UM || direitos.MENOS_UM) && <label>Cenário de movimento<select value={ajuste} onChange={e => setAjuste(Number(e.target.value) as -1 | 0 | 1)}>
      <option value={0}>Sem ajuste</option>
      {!!direitos.MAIS_UM && <option value={1}>Usando direito +1</option>}
      {!!direitos.MENOS_UM && <option value={-1}>Usando direito −1</option>}
    </select></label>}
    {(direitos.MAIS_UM || direitos.MENOS_UM) && <small>Após declarar um direito e ver os dados, você pode usá-lo ou descartá-lo. Cada cenário abaixo representa uma dessas escolhas.</small>}
    <div className="comparacao-dados-lista">{resultados.map(resultado => <section key={resultado.faces}>
      <h4>D{resultado.faces} {resultado.faces === normal ? '· normal' : alugados.includes(resultado.faces) ? '· alugado na carteira' : '· disponível para alugar no mercado ou balcão'}</h4>
      <p>Dupla · {(resultado.probabilidadeDeDupla * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%
        {' · '}Detenção · {(resultado.probabilidadeDeDetencao * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</p>
      <ul>{resultado.destinos.map((d, i) => <li key={`${d.posicao}-${d.passosParaEscolher}-${i}`}>
        <strong>{(d.probabilidade * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</strong> · {nome(d.posicao)}
        {d.passosParaEscolher ? ` · escolha de caminho com ${d.passosParaEscolher} passos` : ''}{d.detencao ? ' · detenção' : ''}
      </li>)}</ul>
      {!!resultado.destinosAposEscolhas?.some(d => d.estimativaEscolhaIgual) && <details><summary>Possíveis destinos após suas escolhas</summary>
        <p>Estimativa com chances iguais para cada caminho sob seu controle. Sua decisão pode alterar essas probabilidades.</p>
        <ul>{resultado.destinosAposEscolhas.map((d, i) => <li key={`${d.posicao}-${i}`}>
          <strong>{(d.probabilidade * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%</strong> · {nome(d.posicao)}{d.detencao ? ' · detenção' : ''}
        </li>)}</ul>
      </details>}
    </section>)}</div>
    <small>Na terceira dupla consecutiva, você vai à detenção. Duplas anteriores permitem outro lançamento.</small>
  </div>
}
