import { useState } from 'react'
import { cotasDoTitulo, cotasPorTitulo, duracaoTroca, valorLoteMercado, type AcaoPartida, type EstadoPartida, type Titulo } from '@core'
import type { CatalogoSelecao } from './ListaTitulos.tsx'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { dinheiro, nomeCasa } from './formatos.ts'

export function TrocasCotas({ estado, catalogo, travado, executar }: {
  estado: EstadoPartida
  catalogo: CatalogoSelecao
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { jogadores, jogadorId, cotacoes, bases } = catalogo
  const [destino, escolher] = useState<number>()
  const [oferta, oferecer] = useState<number>()
  const [pedido, pedir] = useState<number>()
  const [quantidade, dar] = useState(100)
  const [desejada, receber] = useState(100)
  const titulos = estado.titulos ?? []
  const ordens = estado.ordens ?? []
  const livres = (t: Titulo) => (cotasDoTitulo(t)[jogadorId] ?? 0) - ordens.reduce((n, o) =>
    o.autorId === jogadorId && o.tituloId === t.id && o.produto === 'COTA' && o.lado === 'VENDA' ? n + o.quantidade : n, 0)
  const meus = titulos.filter(t => livres(t) > 0)
  const outros = titulos.filter(t => t.id !== oferta && destino !== undefined && cotasDoTitulo(t)[destino])
  const meu = meus.find(t => t.id === oferta)
  const outro = outros.find(t => t.id === pedido)
  const referencia = (id: number, n: number) => valorLoteMercado((cotacoes.get(id)?.valorCentavos ?? 0) / cotasPorTitulo, n)
  const descrever = (id: number, n: number) => {
    const t = titulos.find(t => t.id === id)
    return `${n} cotas de ${nomeCasa(bases.get(t?.tituloBaseId ?? -1), t?.nivel)} (#${id}) · ${dinheiro(referencia(id, n))}`
  }
  const trocas = ordens.filter(o => o.troca)
  return <>
    <details>
      <summary>Propor troca de cotas</summary>
      <p>Somente o destinatário pode aceitar. Os lotes são trocados por inteiro e o controle dos títulos é preservado.
        Cada lado paga o imposto de cotas sobre o valor de referência recebido no aceite.</p>
      <form onSubmit={async e => {
        e.preventDefault()
        if (!meu || !outro || destino === undefined) return
        if (await executar({ tipo: 'ORDEM', oferta: { produto: 'COTA', lado: 'VENDA', precoCentavos: 0,
          tituloId: meu.id, quantidade, destinatarios: [destino], troca: { tituloId: outro.id, quantidade: desejada } } })) {
          oferecer(undefined)
          pedir(undefined)
        }
      }}>
        <label>Negociar com<select required value={destino ?? ''} onChange={e => {
          escolher(e.target.value ? Number(e.target.value) : undefined)
          pedir(undefined)
        }}>
          <option value="">Escolha um jogador</option>
          {jogadores.filter(j => j.id !== jogadorId).map(j => <option key={j.id} value={j.id}>{j.nome}</option>)}
        </select></label>
        <div className="campos">
          <SelecionarTitulo rotulo="Ofereço" opcoes={meus} catalogo={catalogo} selecionado={oferta} escolher={t => {
            oferecer(t.id)
            dar(Math.min(100, livres(t)))
            if (t.id === pedido) pedir(undefined)
          }} />
          {meu && <label>Cotas oferecidas · {livres(meu)} livres<input required type="number" min={1} max={livres(meu)}
            value={quantidade || ''} onChange={e => dar(e.target.valueAsNumber || 0)} /></label>}
          {destino !== undefined && <SelecionarTitulo rotulo="Peço em troca" opcoes={outros} catalogo={catalogo}
            selecionado={pedido} escolher={t => { pedir(t.id); receber(Math.min(100, cotasDoTitulo(t)[destino])) }} />}
          {outro && destino !== undefined && <label>Cotas pedidas · {cotasDoTitulo(outro)[destino]} em carteira
            <input required type="number" min={1} max={cotasDoTitulo(outro)[destino]} value={desejada || ''}
              onChange={e => receber(e.target.valueAsNumber || 0)} /></label>}
        </div>
        {meu && outro && <p>Você entrega {descrever(meu.id, quantidade)} e recebe {descrever(outro.id, desejada)}.
          Imposto estimado para você · {dinheiro(Math.round(referencia(outro.id, desejada) * (cotacoes.get(outro.id)?.impostoCotas ?? 0)))}</p>}
        <small>Suas cotas ficam reservadas por até {duracaoTroca} rodadas. Você pode cancelar antes do aceite.</small>
        <button className="primario" disabled={travado || !meu || !outro}>Enviar proposta</button>
      </form>
    </details>
    {trocas.map(o => {
      const minha = o.autorId === jogadorId
      const parceiro = jogadores.find(j => j.id === (minha ? o.destinatarios?.[0] : o.autorId))
      const dado = descrever(o.tituloId!, o.quantidade)
      const recebido = descrever(o.troca!.tituloId, o.troca!.quantidade)
      return <article className="registro" key={o.id}>
        <strong>Troca {minha ? 'enviada a' : 'proposta por'} {parceiro?.nome}</strong>
        <p>Você entrega {minha ? dado : recebido}</p>
        <p>Você recebe {minha ? recebido : dado}</p>
        <p>Seu imposto atual · {dinheiro((minha ? o.impostosTroca?.autor : o.impostosTroca?.destinatario) ?? 0)}
          {' · '}Até o fim da rodada {o.rodadaPublicacao! + duracaoTroca - 1}</p>
        {!minha && !o.podeNegociar && <p>Confira as cotas livres e o saldo para impostos de ambos os lados.</p>}
        <div className="botoes">
          {!minha && <button className="primario" disabled={travado || !o.podeNegociar}
            onClick={() => void executar({ tipo: 'ACEITAR_TROCA', ordemId: o.id })}>Aceitar troca</button>}
          <button disabled={travado} onClick={() => void executar({ tipo: 'CANCELAR_ORDEM', ordemId: o.id })}>
            {minha ? 'Cancelar troca' : 'Recusar troca'}</button>
        </div>
      </article>
    })}
  </>
}
