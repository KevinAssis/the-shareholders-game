import { useMemo, useState } from 'react'
import { alertaDePedagio, previaEconomica, type Configuracao, type FaixaEconomica, type MudancaRegra, type Titulo, type TituloBase } from '@core'
import { useFormatosNumericos } from './formatos.ts'

const camposEconomicos = new Set([
  'percentualPedagio', 'percentualAluguel', 'baseAluguelExponencial', 'baseAluguelLogaritmico',
  'multiplicadorNiveisAluguel', 'percentualTesouroPorBeneficio', 'beneficioComArrecadacao',
])

interface Referencia {
  config: Configuracao
  titulos?: readonly Titulo[]
  bases?: ReadonlyMap<number, TituloBase>
  indice?: number
  caixaSocial?: number
}

export function regraTemPrevia(regra?: MudancaRegra) {
  return regra && (regra.tipo === 'ALUGUEL' || regra.tipo === 'TITULO' ||
    ((regra.tipo === 'NUMERO' || regra.tipo === 'OPCAO') && camposEconomicos.has(regra.campo)))
}

export function AlertaPedagio({ config }: Pick<Referencia, 'config'>) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const aviso = alertaDePedagio(config)
  if (!aviso) return null
  return <p className="alerta-pedagio" role="status">
    <strong>Pedágios altos em relação ao saldo inicial.</strong>{' '}
    Uma passagem custa em média {dinheiro(Math.round(aviso.media))} ({numeroDePainel(100 * aviso.fracaoMedia, 1)}% do saldo)
    e pode chegar a {dinheiro(aviso.maximo)} ({numeroDePainel(100 * aviso.fracaoMaxima, 1)}%) no índice inicial, antes dos impostos.
    Passagens repetidas podem acumular dívidas rapidamente.
  </p>
}

export function PreviaEconomia({ regra, ...referencia }: Referencia & { regra?: MudancaRegra }) {
  const [aberta, abrir] = useState(false)
  if (regra && !regraTemPrevia(regra)) return null
  return <details className="previa-economia" onToggle={evento => abrir(evento.currentTarget.open)}>
    <summary>{regra ? 'Comparar valores antes e depois' : 'Prévia dos valores da partida'}</summary>
    {aberta && <TabelaPrevia {...referencia} regra={regra} />}
  </details>
}

function TabelaPrevia({ config, titulos, bases, indice, caixaSocial, regra }: Referencia & { regra?: MudancaRegra }) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [casas, mudarCasas] = useState(5)
  const escopo = { titulos, bases, indice, caixaSocial, casas, tituloEmVotacao: regra?.tipo === 'TITULO' ? regra.tituloId : undefined }
  const atual = useMemo(() => previaEconomica(config, escopo), [config, titulos, bases, indice, caixaSocial, casas, escopo.tituloEmVotacao])
  const depois = useMemo(() => {
    if (!regra) return
    if (regra.tipo === 'ALUGUEL') return previaEconomica({ ...config, aluguel: regra.valor }, escopo)
    if (regra.tipo === 'NUMERO' || regra.tipo === 'OPCAO') return previaEconomica({ ...config, [regra.campo]: regra.valor }, escopo)
    if (regra.tipo === 'TITULO') return previaEconomica(config, {
      ...escopo,
      titulos: titulos?.map(t => t.id === regra.tituloId
        ? { ...t, [regra.campo]: regra.campo === 'repasse' ? regra.valor / 100 : regra.valor } : t),
    })
  }, [regra, config, titulos, bases, indice, caixaSocial, casas, escopo.tituloEmVotacao])
  const propostas = new Map(depois?.linhas.map(linha => [linha.id, linha.faixa]))
  const saldo = atual.saldoInicial
  const progressao = (depois ?? atual).progressaoAluguel
  const faixasN5 = progressao.find(linha => linha.nivel === 5)?.faixas
  const alertaN5 = faixasN5?.findIndex(faixa => faixa.media > saldo) ?? -1
  const referenciaAluguel = alertaN5 >= 0 ? faixasN5?.[alertaN5].media : undefined
  const antesPorNivel = new Map(atual.progressaoAluguel.map(linha => [linha.nivel, linha.faixas]))
  return <>
    <p>{atual.temMapa
      ? `Valores do tabuleiro com índice de preços ${numeroDePainel(indice ?? 1, 4)}×, mantido na comparação.`
      : 'Estimativa do sorteio inicial com índice de preços 1×. As faixas usam os limites configurados.'}
      {' '}Valores brutos, sem impostos, bônus de cor ou Olimpíadas. O pedágio usa o percentual definido sobre a tarifa corrigida de transporte. O aluguel usa o valor do imóvel.</p>
    <p><strong>Saldo inicial por pessoa</strong> {dinheiro(saldo)} · <strong>Caixa social inicial</strong> {dinheiro(atual.caixaInicial)}
      {caixaSocial !== undefined && <> · <strong>Caixa social atual</strong> {dinheiro(caixaSocial)}</>}</p>
    {progressao.length > 0 && <>
      <label>Comparar até quantas casas<input type="number" value={casas} min={1} max={20}
        onChange={evento => mudarCasas(Math.min(20, Math.max(1, Math.floor(evento.target.valueAsNumber || 1))))} /></label>
      <p>Cada coluna soma o peso de casas do mesmo nível antes de aplicar a fórmula de aluguel.</p>
      {saldo > 0 && referenciaAluguel !== undefined &&
        <p>O aluguel médio com {alertaN5 + 1} {alertaN5 === 0 ? 'casa' : 'casas'} N5 equivale a {numeroDePainel(referenciaAluguel / saldo, 1)} vezes o saldo inicial.</p>}
      <div className="previa-economia-rolagem curva-aluguel" role="region" aria-label="Progressão dos aluguéis" tabIndex={0}>
        <table aria-label="Aluguel por nível e quantidade de casas">
          <thead><tr><th scope="col">Nível</th>
            {atual.quantidades.map(n => <th key={n} scope="col">{n} {n === 1 ? 'casa' : 'casas'}</th>)}
          </tr></thead>
          <tbody>{progressao.map(linha => <tr key={linha.nivel}><th scope="row">N{linha.nivel}</th>
            {linha.faixas.map((faixa, i) => {
              const anterior = depois ? antesPorNivel.get(linha.nivel)?.[i]?.media : undefined
              return <td key={atual.quantidades[i]}>
                {anterior !== undefined && <small className="previa-economia-faixa">
                  Em vigor {dinheiro(Math.round(anterior))}
                </small>}
                <ConteudoFaixa faixa={faixa} saldo={saldo} anterior={anterior} />
              </td>
            })}
          </tr>)}</tbody>
        </table>
      </div>
    </>}
    <div className="previa-economia-rolagem">
      <table>
        <thead><tr><th scope="col">Valor</th><th scope="col">{depois ? 'Em vigor' : 'Estimativa'}</th>
          {depois && <th scope="col">Com a proposta</th>}</tr></thead>
        <tbody>{atual.linhas.map(linha => {
          const proposta = propostas.get(linha.id)
          const social = linha.id.startsWith("beneficio")
          return <tr key={linha.id}><th scope="row">{linha.nome}</th>
            <Valores faixa={linha.faixa} saldo={saldo} caixa={social ? atual.caixaUsado : undefined} />
            {depois && (proposta ? <Valores faixa={proposta} saldo={saldo} anterior={linha.faixa.media} caixa={social ? depois.caixaUsado : undefined} /> : <td>—</td>)}
          </tr>
        })}</tbody>
      </table>
    </div>
  </>
}

interface ValoresProps {
  faixa: FaixaEconomica
  saldo: number
  anterior?: number
  caixa?: number
}

function Valores(props: ValoresProps) {
  return <td><ConteudoFaixa {...props} /></td>
}

function ConteudoFaixa({ faixa, saldo, anterior, caixa }: ValoresProps) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const proporcao = 100 * faixa.media / saldo
  const diferenca = anterior === undefined || anterior === faixa.media ? undefined : faixa.media - anterior
  return <>
    <strong>{dinheiro(Math.round(faixa.media))}</strong>
    {saldo > 0 && <small> · {numeroDePainel(proporcao, 1)}% do saldo inicial</small>}
    {caixa !== undefined && caixa > 0 && <small> · {numeroDePainel(100 * faixa.media / caixa, 1)}% do caixa social</small>}
    {diferenca !== undefined && <small> · {diferenca > 0 ? '+' : '−'}{dinheiro(Math.round(Math.abs(diferenca)))}</small>}
    {faixa.minimo !== faixa.maximo && <small className="previa-economia-faixa">
      Mín. {dinheiro(faixa.minimo)} · Máx. {dinheiro(faixa.maximo)}
    </small>}
  </>
}
