import { useState, type FormEvent } from 'react'
import { companhiasComCompraDireta, type AcaoPartida, type EstadoPartida, type TituloBase } from '@core'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { centavos, nomeCasa, useFormatosNumericos } from './formatos.ts'

export function EventosEContratos({ estado, bases, jogadorId, travado, executar }: {
  estado: EstadoPartida
  bases: Map<number, TituloBase>
  jogadorId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [lance, setLance] = useState('')
  const [sede, setSede] = useState('')
  const [patrocinio, setPatrocinio] = useState('0')
  const [companhia, setCompanhia] = useState('')
  const [operador, setOperador] = useState('')
  const [duracao, setDuracao] = useState(2)
  const [preco, setPreco] = useState('0')
  const [comissao, setComissao] = useState(20)
  const leilao = estado.leilao
  const turnos = estado.turnosAteFimDaRodada
  const prazo = turnos === undefined ? '' : turnos === 1 ? 'Falta terminar o turno atual.' :
    `Faltam ${turnos} turnos, incluindo o atual.`
  const resultado = estado.resultadoLeilao
  const config = estado.configuracao
  const titulos = estado.titulos ?? []
  const catalogo = { bases, jogadores: estado.jogadores, jogadorId,
    cotacoes: new Map(estado.cotacoes?.map((cotacao) => [cotacao.tituloId, cotacao])) }
  const nomeTitulo = (id: number) => {
    const titulo = titulos.find((item) => item.id === id)
    return nomeCasa(titulo && bases.get(titulo.tituloBaseId), titulo?.nivel)
  }
  const pessoa = (id: number) => estado.jogadores.find((item) => item.id === id)?.nome ?? `Jogador #${id}`
  const meus = titulos.filter(({ jogadorId: dono }) => dono === jogadorId)
  const cidades = meus.filter(({ tituloBaseId }) => bases.get(tituloBaseId)?.tipo === 'CIDADE')
  const contrataveis = meus.filter((titulo) => {
    const base = bases.get(titulo.tituloBaseId)
    return titulo.operadorId === undefined && base?.tipo === 'COMPANHIA' && companhiasComCompraDireta.has(base.subtipo)
  })
  const contratos = estado.contratosOperacao ?? []
  const valorValido = (valor: string) => /^\d+(?:[,.]\d{1,2})?$/.test(valor.trim())
  const submeter = (acao: AcaoPartida, evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault()
    void executar(acao)
  }

  return <>
    {(leilao || resultado) && <section className="registro painel-evento">
      <h3>Leilão do banco</h3>
      {resultado && <p>Rodada {resultado.rodada} · {nomeTitulo(resultado.tituloId)} · {resultado.vencedorId !== undefined
        ? `${pessoa(resultado.vencedorId)} comprou por ${dinheiro(resultado.valorCentavos ?? 0)}` : 'Sem lance válido'}</p>}
      {leilao && <>
        <p><strong>{nomeTitulo(leilao.tituloId)}</strong> · Lance mínimo {dinheiro(leilao.minimoCentavos)} · {leilao.participantes} participantes</p>
        <p><strong>{prazo}</strong> Os lances são fechados. No fim da rodada, vence o maior lance válido. O preço e o imposto entram na dívida do vencedor. Em caso de empate, vale o enviado primeiro.</p>
        {leilao.seuLanceCentavos !== undefined && <p>Seu lance · {dinheiro(leilao.seuLanceCentavos)}</p>}
        <form onSubmit={(evento) => submeter({ tipo: 'LANCE_LEILAO', tituloId: leilao.tituloId, valorCentavos: centavos(lance) }, evento)}>
          <label>Seu lance em R$<input required inputMode="decimal" value={lance} onChange={(e) => setLance(e.target.value)} /></label>
          <div className="botoes">
            <button disabled={travado || centavos(lance) < leilao.minimoCentavos}>Enviar lance</button>
            {leilao.seuLanceCentavos !== undefined && <button type="button" disabled={travado}
              onClick={() => void executar({ tipo: 'LANCE_LEILAO', tituloId: leilao.tituloId, valorCentavos: 0 })}>Retirar lance</button>}
          </div>
        </form>
      </>}
    </section>}
    {estado.candidaturasOlimpicas !== undefined && <section className="registro painel-evento">
      <h3>Candidaturas às Olimpíadas</h3>
      <p><strong>{prazo}</strong> Candidate uma cidade para a próxima rodada. Vence o maior patrocínio que puder ser pago. O desempate favorece a cidade com mais defesas e depois a candidatura mais antiga. Só a sede paga.</p>
      {estado.candidaturasOlimpicas.map(({ jogadorId: id, tituloId, lanceCentavos }) => (
        <p key={id}>{pessoa(id)} · {nomeTitulo(tituloId)} · {dinheiro(lanceCentavos)}</p>
      ))}
      {cidades.length > 0 && <form onSubmit={(evento) => submeter(
        { tipo: 'CANDIDATAR_OLIMPIADAS', tituloId: Number(sede), lanceCentavos: centavos(patrocinio) }, evento)}>
        <div className="campos">
          <SelecionarTitulo rotulo="Cidade candidata" catalogo={catalogo} opcoes={cidades}
            selecionado={Number(sede)} escolher={(item) => setSede(String(item.id))} travado={travado} />
          <label>Patrocínio em R$<input required inputMode="decimal" value={patrocinio} onChange={(e) => setPatrocinio(e.target.value)} /></label>
        </div>
        <button disabled={travado || !cidades.some(({ id }) => id === Number(sede)) || !valorValido(patrocinio)}>Enviar candidatura</button>
      </form>}
    </section>}
    {config?.contratosOperacao && <details className="registro">
      <summary>Contratos de operação</summary>
      <p>O operador paga o valor do contrato, assume a venda de serviços e recebe a comissão acordada. As cotas, o controle do título e o restante das receitas ficam com seus titulares.</p>
      {contratos.map((contrato) => <article className="registro" key={contrato.id}>
        <strong>{nomeTitulo(contrato.tituloId)}</strong>
        <p>{pessoa(contrato.donoId)} → {pessoa(contrato.operadorId)} · {contrato.rodadas} rodadas · {dinheiro(contrato.valorCentavos)}
          {' · '}Comissão {numeroDePainel(contrato.comissao)}%</p>
        {contrato.terminaAntesDaRodada !== undefined ? <p>Encerra antes da rodada {contrato.terminaAntesDaRodada}</p> :
          <div className="botoes">
            {contrato.operadorId === jogadorId && <button disabled={travado}
              onClick={() => void executar({ tipo: 'RESPONDER_OPERACAO', contratoId: contrato.id, aceitar: true })}>Aceitar</button>}
            <button disabled={travado} onClick={() => void executar({ tipo: 'RESPONDER_OPERACAO', contratoId: contrato.id, aceitar: false })}>
              {contrato.donoId === jogadorId ? 'Retirar proposta' : 'Recusar'}
            </button>
          </div>}
      </article>)}
      {contrataveis.length > 0 && estado.jogadores.length > 1 && <form onSubmit={(evento) => submeter(
        { tipo: 'PROPOR_OPERACAO', tituloId: Number(companhia), operadorId: Number(operador), rodadas: duracao,
          valorCentavos: centavos(preco), comissao }, evento)}>
        <div className="campos">
          <SelecionarTitulo rotulo="Companhia para o contrato" catalogo={catalogo} opcoes={contrataveis}
            selecionado={Number(companhia)} escolher={(item) => setCompanhia(String(item.id))} travado={travado} />
          <label>Operador<select required value={operador} onChange={(e) => setOperador(e.target.value)}>
            <option value="">Selecione</option>
            {estado.jogadores.filter(({ id }) => id !== jogadorId).map(({ id, nome }) => <option key={id} value={id}>{nome}</option>)}
          </select></label>
          <label>Duração em rodadas<input required type="number" min="1" max="100" value={duracao} onChange={(e) => setDuracao(e.target.valueAsNumber)} /></label>
          <label>Preço em R$<input required inputMode="decimal" value={preco} onChange={(e) => setPreco(e.target.value)} /></label>
          <label>Comissão do operador (%)<input required type="number" min="0" max="100" step="any" value={comissao}
            onChange={(e) => setComissao(e.target.valueAsNumber)} /></label>
        </div>
        <button disabled={travado || !contrataveis.some(({ id }) => id === Number(companhia)) || !operador || !valorValido(preco)}>Propor contrato</button>
      </form>}
    </details>}
  </>
}
