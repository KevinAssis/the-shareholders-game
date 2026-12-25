import { useState } from 'react'
import { adicionalPorIdadeDaDivida, direitosMovimento, periodosJuros, type AcaoPartida, type EstadoPartida, type Titulo, type TituloBase } from '@core'
import { centavos, dinheiroCompleto, nomeCasa, useFormatosNumericos } from './formatos.ts'
import { Passagens } from './Passagens.tsx'

function gruposConsecutivos<T>(itens: readonly T[], iguais: (a: T, b: T) => boolean) {
  const grupos: { item: T; inicio: number; quantidade: number }[] = []
  itens.forEach((item, inicio) => {
    const ultimo = grupos.at(-1)
    if (ultimo && iguais(ultimo.item, item)) ultimo.quantidade++
    else grupos.push({ item, inicio, quantidade: 1 })
  })
  return grupos
}

export function Carteira({ estado, titulos, bases, meuId, travado, executar }: {
  estado: EstadoPartida
  titulos: Titulo[]
  bases: Map<number, TituloBase>
  meuId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const direitos = estado.carteira.direitosMovimento
  const [credor, setCredor] = useState('')
  const [valor, setValor] = useState('')
  const [priorizarRodada, setPriorizarRodada] = useState<number>()
  const [priorizarTaxa, setPriorizarTaxa] = useState<number | null>()
  const periodoJuros = periodosJuros[estado.economia?.periodicidadeJuros ?? estado.configuracao?.periodicidadeJuros ?? 'RODADA'].toLowerCase()
  const outros = estado.jogadores.filter((jogador) => jogador.id !== meuId)
  const movimentacoes = (estado.carteira.extrato ?? []).filter((item) => item.saldoDebitadoCentavos !== 0)
  const pessoa = (id: number | null) => id === null ? 'Banco' : estado.jogadores.find((jogador) => jogador.id === id)?.nome ?? 'Jogador'
  const ataques = gruposConsecutivos(estado.carteira.ataques, (a, b) => a.nivel === b.nivel && a.vendedorId === b.vendedorId)
  const emissorDoSeguro = (companhiaId: number | undefined, seguradoraId: number | null) => {
    if (companhiaId === undefined) return pessoa(seguradoraId)
    const indice = titulos.findIndex(({ id }) => id === companhiaId)
    return indice < 0 ? `Seguradora #${companhiaId}` : `${nomeCasa(bases.get(titulos[indice].tituloBaseId))} · Casa ${indice + 1}`
  }

  return <section className="painel carteira">
    <h2>Carteira</h2>
    {estado.turno && <p>Dados normais · D{estado.carteira.dado}. Pares alugados · {estado.carteira.dadosAlugados?.length ? estado.carteira.dadosAlugados.map(faces => `D${faces}`).join(', ') : 'nenhum'}. Escolha qual usar antes de lançar.</p>}
    {estado.configuracao?.direitosMovimento && <p>Direitos de movimento · {direitos?.MAIS_UM ?? 0} de {direitosMovimento.MAIS_UM}
      {' · '}{direitos?.MENOS_UM ?? 0} de {direitosMovimento.MENOS_UM}. Declare antes de lançar. Depois escolha usar ou descartar o direito.</p>}
    <div className="saldo"><span>Saldo em caixa</span><strong title={dinheiroCompleto(estado.carteira.saldoCentavos)}>{dinheiro(estado.carteira.saldoCentavos)}</strong></div>
    <div className="campos inventario-carteira">
      <section>
        <h3>Permissões de ataque</h3>
        {ataques.length === 0 ? <p>Nenhum ataque disponível.</p> : <ul>
          {ataques.map(({ item, quantidade, inicio }) => <li key={inicio}>
            <strong>{quantidade} × N{item.nivel}</strong><span>{pessoa(item.vendedorId)}</span>
          </li>)}
        </ul>}
      </section>
      <Passagens estado={estado} titulos={titulos} bases={bases} jogadorId={meuId} travado={travado} executar={executar} exibirVazio />
    </div>
    <h3>Valores devidos</h3>
    {estado.carteira.dividas.length === 0 && <p>Sem dívidas.</p>}
    <ul className="dividas">
      {estado.carteira.dividas.map((divida) => <li key={`${divida.credorId ?? 'banco'}:${divida.jurosEmprestimoPercentual ?? 'partida'}:${divida.rodadaOrigem ?? ''}`}>
        <button type="button" onClick={() => {
          setCredor(divida.credorId === null ? '' : String(divida.credorId))
          setPriorizarTaxa(divida.jurosEmprestimoPercentual ?? null)
          setPriorizarRodada(divida.rodadaOrigem)
          setValor((divida.valorCentavos / 100).toFixed(2).replace('.', ','))
        }}><span>{pessoa(divida.credorId)}</span><strong>{dinheiro(divida.valorCentavos)}</strong></button>
        {estado.economia && <small>
          {divida.jurosEmprestimoPercentual !== undefined && <>Taxa fixa {numeroDePainel(divida.jurosEmprestimoPercentual, 10)}% por {periodoJuros} · </>}
          {divida.rodadaOrigem !== undefined && <>Desde a rodada {divida.rodadaOrigem} ·
            {' '}{numeroDePainel((estado.economia.juros + adicionalPorIdadeDaDivida(estado.configuracao, estado.turno?.rodada ?? 1, divida.rodadaOrigem)) * 100)}% por {periodoJuros} · </>}
          Juros acumulados {dinheiro(divida.jurosCentavos ?? 0)} · impostos {dinheiro(divida.impostosCentavos ?? 0)}
        </small>}
      </li>)}
    </ul>
    <form onSubmit={async (event) => {
      event.preventDefault()
      if (await executar({ tipo: 'PAGAR', credorId: credor === '' ? null : Number(credor), valorCentavos: centavos(valor), priorizarTaxa, priorizarRodada })) {
        setValor('')
        setPriorizarTaxa(undefined)
        setPriorizarRodada(undefined)
      }
    }}>
      <div className="campos">
        <label>Credor<select value={credor} onChange={(event) => {
          setCredor(event.target.value)
          setPriorizarTaxa(undefined)
          setPriorizarRodada(undefined)
        }}>
          <option value="">Banco</option>
          {outros.map((jogador) => <option value={jogador.id} key={jogador.id}>{jogador.nome}</option>)}
        </select></label>
        <label>Valor em R$<input inputMode="decimal" required value={valor} onChange={(event) => setValor(event.target.value)} /></label>
      </div>
      {typeof priorizarTaxa === 'number' && <small>Prioriza a dívida com juros de {numeroDePainel(priorizarTaxa, 10)}% por {periodoJuros}.</small>}
      <button disabled={travado || !centavos(valor)}>Transferir</button>
    </form>
    {estado.economia && <details open>
      <summary>Extrato da partida</summary>
      {!movimentacoes.length && <p>Sem movimentações.</p>}
      <ol className="extrato">{movimentacoes.reverse().map((item, i) => {
        const credito = item.tipo === 'CREDITO' || item.tipo === 'RECEBIMENTO'
        const valor = credito ? item.valorCentavos : -(item.saldoDebitadoCentavos ?? item.valorCentavos)
        const sentido = valor > 0 ? 'entrada' : valor < 0 ? 'saida' : undefined
        return <li key={i}>
          <strong>{item.motivo}</strong>
          <span className="valor-extrato" data-sentido={sentido}>{valor > 0 && '+'}{dinheiro(valor || 0)}</span>
          <small>{pessoa(item.contraparte)} · {new Date(item.data).toLocaleString('pt-BR')}</small>
        </li>
      })}</ol>
    </details>}
    <h3>Seguros</h3>
    {estado.seguros.length === 0 && <p>Nenhuma apólice.</p>}
    {estado.seguros.map((oferta) => <div className="apolice" key={oferta.id}>
      <strong>{oferta.aceita ? 'Ativo' : 'Pendente'} · {emissorDoSeguro(oferta.companhiaId, oferta.seguradoraId)} → {pessoa(oferta.seguradoId)}</strong>
      <p>Prêmio {dinheiro(oferta.premioCentavos)} · cobertura {oferta.modalidadeSeguro === 'EXCEDENTE' ? 'acima de' : 'até'} {dinheiro(oferta.coberturaCentavos)}</p>
      <p>{oferta.companhiaId !== undefined ? 'Os cotistas da seguradora dividem a cobertura conforme suas cotas.' :
        `${pessoa(oferta.seguradoraId)} assume a cobertura.`} {oferta.modalidadeSeguro === 'EXCEDENTE'
        ? 'O segurado paga até a franquia.' : 'O segurado paga o que exceder o limite.'}</p>
      {!oferta.aceita && oferta.seguradoId === meuId && <div className="botoes">
        <button disabled={travado} onClick={() => void executar({ tipo: 'ACEITAR_SEGURO', ofertaId: oferta.id })}>Aceitar</button>
        <button disabled={travado} onClick={() => void executar({ tipo: 'RECUSAR_SEGURO', ofertaId: oferta.id })}>Recusar</button>
      </div>}
    </div>)}
  </section>
}
