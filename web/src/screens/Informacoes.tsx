import { useState, type ReactNode } from 'react'
import { configuracaoPadrao, periodosJuros, type AcaoPartida, type Configuracao, type EstadoPartida, type TituloBase } from '@core'
import { BotaoNotificacoes } from '../preferencias/BotaoNotificacoes.tsx'
import { dinheiroCompleto, nomeCasa, useFormatosNumericos } from './formatos.ts'

import { Desistencia } from './Desistencia.tsx'
import { Admissoes } from './Admissoes.tsx'
import { ProporRegra } from './ProporRegra.tsx'
import { PreviaEconomia, regraTemPrevia } from './PreviaEconomia.tsx'
import { ResumoVotoRegra } from './ResumoVotoRegra.tsx'
import { VotacoesBots } from './Bots.tsx'
import { EventosEContratos } from "./EventosEContratos.tsx"
import { RegrasDaPartida } from './RegrasDaPartida.tsx'

export function Informacoes({ menu, estado, configuracao, bases, meuId, travado, executar, desistir }: {
  menu: ReactNode
  estado: EstadoPartida
  configuracao?: Configuracao
  bases: Map<number, TituloBase>
  meuId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
  desistir: () => Promise<void>
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [multiplicador, setMultiplicador] = useState('1')
  const [propondo, setPropondo] = useState(false)
  const config = { ...configuracaoPadrao, ...configuracao }
  const nomeTitulo = (id: number) => {
    const titulo = estado.titulos?.find((item) => item.id === id)
    return titulo ? nomeCasa(bases.get(titulo.tituloBaseId), titulo.nivel) : `Título #${id}`
  }
  const taxas = estado.economia
  const percentual = (n: number) => `${numeroDePainel(n)}%`
  return <section className="painel">
    {menu}
    <BotaoNotificacoes />
    {taxas && <dl className="indicadores">
      <div><dt>Saldo total</dt><dd title={dinheiroCompleto(taxas.totalCentavos)}>{dinheiro(taxas.totalCentavos)}</dd></div>
      <div><dt>Saldo médio</dt><dd title={dinheiroCompleto(taxas.mediaCentavos)}>{dinheiro(taxas.mediaCentavos)}</dd></div>
      {taxas.reservasEntreJogadoresCentavos !== undefined && <div><dt>Reservas para outros jogadores</dt><dd>{dinheiro(taxas.reservasEntreJogadoresCentavos)}</dd></div>}
      {taxas.mediaMonetariaCentavos !== undefined && <div><dt>Média com reservas privadas</dt><dd>{dinheiro(taxas.mediaMonetariaCentavos)}</dd></div>}
      {taxas.totalDividasCentavos !== undefined && <div><dt>Dívidas totais</dt><dd>{dinheiro(taxas.totalDividasCentavos)}</dd></div>}
      {taxas.totalDividasAntigasCentavos !== undefined && <div><dt>Dívidas com adicional por idade</dt><dd>{dinheiro(taxas.totalDividasAntigasCentavos)}</dd></div>}
      {taxas.bonusInicioAtualCentavos !== undefined && <div><dt>Bônus atual do Início</dt><dd>{dinheiro(taxas.bonusInicioAtualCentavos)}</dd></div>}
      <div><dt>Índice de preços</dt><dd>{numeroDePainel(taxas.indice, 4)}×</dd></div>
      <div><dt>Inflação da última rodada</dt><dd>{percentual(taxas.inflacao)}</dd></div>
      <div><dt>Juros por {periodosJuros[taxas.periodicidadeJuros ?? 'RODADA'].toLowerCase()}</dt><dd>{percentual(taxas.juros * 100)}</dd></div>
      <div><dt>Imposto padrão</dt><dd>{percentual(taxas.imposto * 100)}</dd></div>
      <div><dt>Multiplicador da multa</dt><dd>{estado.multa ?? 1}×</dd></div>
    </dl>}
    {estado.tesouroSocial !== undefined && <p>Saldo do caixa social · {dinheiro(estado.tesouroSocial)}</p>}
    {!estado.placar && <EventosEContratos estado={estado} bases={bases} jogadorId={meuId} travado={travado} executar={executar} />}
    <RegrasDaPartida configuracao={configuracao} />
    {!estado.placar && <VotacoesBots estado={estado} meuId={meuId} travado={travado} executar={executar} />}
    {!estado.placar && <Admissoes admissoes={estado.admissoes ?? []} jogadores={estado.jogadores}
      meuId={meuId} travado={travado} executar={executar} />}
    {estado.placar ? <><h3>Placar final</h3><ol>{estado.placar.map((item) => <li key={item.jogadorId}>
      {item.nome} · {dinheiro(item.patrimonioCentavos)}</li>)}</ol></> : <>
      <h3>Votações</h3>
      <details className="propostas-regras" onToggle={(e) => setPropondo(e.currentTarget.open)}>
        <summary>Propor mudança de regra</summary>
        <p>Uma proposta passa com pelo menos 60% dos jogadores humanos. Alterações econômicas passam a valer após a aprovação. As Olimpíadas usam a nova configuração a partir da próxima rodada.</p>
        {propondo && <ProporRegra config={config} titulos={estado.titulos ?? []} bases={bases}
          indice={taxas?.indice} caixaSocial={estado.tesouroSocial} travado={travado} executar={executar} />}
      </details>
      <button disabled={travado} onClick={() => void executar({ tipo: 'VOTO', assunto: 'LIQUIDAR' })}>Propor encerramento imediato</button>
      <form onSubmit={(e) => { e.preventDefault(); void executar({ tipo: 'VOTO', assunto: 'MULTA', multiplicador: Number(multiplicador) }) }}>
        <label>Multiplicador proposto<input required type="number" step="any" value={multiplicador} onChange={(e) => setMultiplicador(e.target.value)} /></label>
        <button disabled={travado}>Propor multiplicador</button>
      </form>
    </>}
    {estado.votos?.map((voto) => <article className="registro" key={voto.id}>
      {voto.regra ? <ResumoVotoRegra regra={voto.regra} antes={voto.anterior} nomeTitulo={nomeTitulo} /> :
        <strong>{voto.tipo === 'MULTA' ? `Multiplicador ${voto.multiplicador}×` : 'Encerramento imediato'}</strong>}
      <p>{voto.situacao === 'ABERTO' ? 'Em votação' : voto.situacao === 'APROVADO' ? 'Aprovada' : 'Rejeitada'} · {voto.aFavor.length} a favor · {voto.contra.length} contra
        {voto.tipo === 'REGRA' && voto.situacao === 'ABERTO' && ` · ${Math.ceil(estado.jogadores.filter(({ bot }) => !bot).length * .6)} votos para aprovar`}</p>
      {voto.situacao === 'ABERTO' && regraTemPrevia(voto.regra) && <PreviaEconomia config={config}
        titulos={estado.titulos} bases={bases} indice={taxas?.indice} caixaSocial={estado.tesouroSocial} regra={voto.regra} />}
      {voto.situacao === 'ABERTO' && voto.autorId !== meuId && <div className="botoes">
        <button disabled={travado} aria-pressed={voto.aFavor.includes(meuId)}
          onClick={() => void executar({ tipo: 'VOTAR', votoId: voto.id, aFavor: true })}>A favor</button>
        <button disabled={travado} aria-pressed={voto.contra.includes(meuId)}
          onClick={() => void executar({ tipo: 'VOTAR', votoId: voto.id, aFavor: false })}>Contra</button>
      </div>}
    </article>)}
    {!estado.placar && <Desistencia desistir={desistir} travado={travado} restantes={estado.jogadores.length - 1} />}
  </section>
}
