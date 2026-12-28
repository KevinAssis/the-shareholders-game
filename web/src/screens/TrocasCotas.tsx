import { useState } from 'react'
import { cotasDoTitulo, cotasPorTitulo, cotasReservadasPelaOrdem, duracaoTroca, valorLoteMercado,
  type AcaoPartida, type EstadoPartida, type ProdutoTroca, type Titulo } from '@core'
import type { CatalogoSelecao } from './ListaTitulos.tsx'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { nomeCasa, useFormatosNumericos } from './formatos.ts'

type Contrapartida = ProdutoTroca | 'MANTER_COTAS'

export function TrocasCotas({ estado, catalogo, travado, executar }: {
  estado: EstadoPartida
  catalogo: CatalogoSelecao
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro } = useFormatosNumericos()
  const { jogadores, jogadorId, cotacoes, bases } = catalogo
  const [destino, escolher] = useState<number>()
  const [oferta, oferecer] = useState<number>()
  const [pedido, pedir] = useState<number>()
  const [produto, escolherProduto] = useState<ProdutoTroca>('COTA')
  const [contrapartida, escolherContrapartida] = useState<Contrapartida>('COTA')
  const [quantidade, dar] = useState(100)
  const [desejada, receber] = useState(100)
  const titulos = estado.titulos ?? []
  const ordens = estado.ordens ?? []
  const manter = contrapartida === 'MANTER_COTAS'
  const reservadas = (t: Titulo) => ordens.reduce((n, o) =>
    o.autorId === jogadorId && o.tituloId === t.id ? n + cotasReservadasPelaOrdem(o) : n, 0)
  const livres = (t: Titulo) => (cotasDoTitulo(t)[jogadorId] ?? 0) - reservadas(t)
  const controla = (t: Titulo, id: number) => {
    const base = bases.get(t.tituloBaseId)
    return t.jogadorId === id && t.operadorId === undefined &&
      !(base?.tipo === 'ESPECIAL' && (base.subtipo === 'INICIO' || base.subtipo === 'DETENCAO'))
  }
  const meus = titulos.filter(t => produto === 'COTA' ? livres(t) > 0 :
    controla(t, jogadorId) && (!manter || (!reservadas(t) && livres(t) > 0)) &&
    !ordens.some(o => o.produto === 'PROPRIEDADE' && o.lado === 'VENDA' && o.tituloId === t.id))
  const outros = destino === undefined || manter ? [] : titulos.filter(t => contrapartida === 'PROPRIEDADE'
    ? controla(t, destino) : (produto !== 'COTA' || t.id !== oferta) && (cotasDoTitulo(t)[destino] ?? 0) > 0)
  const meu = meus.find(t => t.id === oferta)
  const outro = manter ? meu : outros.find(t => t.id === pedido)
  const limitePedido = manter && meu ? livres(meu) : outro && destino !== undefined ? (cotasDoTitulo(outro)[destino] ?? 0) : 0
  const referencia = (id: number, n: number) => valorLoteMercado((cotacoes.get(id)?.valorCentavos ?? 0) / cotasPorTitulo, n)
  const nome = (id: number) => {
    const t = titulos.find(t => t.id === id)
    return `${nomeCasa(bases.get(t?.tituloBaseId ?? -1), t?.nivel)} (#${id})`
  }
  const descrever = (tipo: ProdutoTroca, id: number, n: number) => tipo === 'PROPRIEDADE'
    ? `a administração de ${nome(id)}` : `${n} cotas de ${nome(id)} · ${dinheiro(referencia(id, n))}`
  const trocas = ordens.filter(o => o.troca)
  return <>
    <details>
      <summary>Propor troca de cotas ou administração</summary>
      <p>O destinatário aceita a proposta inteira. Quem recebe cotas paga o imposto sobre o valor de referência do lote.</p>
      <form onSubmit={async e => {
        e.preventDefault()
        if (!meu || !outro || destino === undefined) return
        if (await executar({ tipo: 'ORDEM', oferta: { produto, lado: 'VENDA', precoCentavos: 0,
          tituloId: meu.id, quantidade: produto === 'COTA' ? quantidade : 1, destinatarios: [destino],
          troca: { tituloId: outro.id, quantidade: contrapartida === 'PROPRIEDADE' ? 1 : desejada,
            produto: manter ? 'COTA' : contrapartida, manterCotas: manter || undefined } } })) {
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
          <label>Ofereço<select value={produto} onChange={e => {
            escolherProduto(e.target.value as ProdutoTroca)
            escolherContrapartida('COTA')
            oferecer(undefined)
            pedir(undefined)
          }}>
            <option value="COTA">Cotas</option>
            <option value="PROPRIEDADE">Administração do título</option>
          </select></label>
          <label>Em troca<select value={contrapartida} onChange={e => {
            const tipo = e.target.value as Contrapartida
            escolherContrapartida(tipo)
            pedir(undefined)
            if (tipo === 'MANTER_COTAS' && meu) receber(Math.max(1, livres(meu) - 100))
          }}>
            <option value="COTA">Receber cotas</option>
            {produto === 'COTA' && <option value="PROPRIEDADE">Receber a administração de um título</option>}
            {produto === 'PROPRIEDADE' && <option value="MANTER_COTAS">Manter cotas do título oferecido</option>}
          </select></label>
          <SelecionarTitulo rotulo="Título oferecido" opcoes={meus} catalogo={catalogo} selecionado={oferta} escolher={t => {
            oferecer(t.id)
            dar(Math.min(100, livres(t)))
            if (manter) receber(Math.max(1, livres(t) - 100))
            if (produto === 'COTA' && contrapartida === 'COTA' && t.id === pedido) pedir(undefined)
          }} />
          {meu && produto === 'COTA' && <label>Cotas oferecidas · {livres(meu)} livres<input required type="number" min={1} max={livres(meu)}
            value={quantidade || ''} onChange={e => dar(e.target.valueAsNumber || 0)} /></label>}
          {!manter && destino !== undefined && <SelecionarTitulo rotulo="Título pedido" opcoes={outros} catalogo={catalogo}
            selecionado={pedido} escolher={t => { pedir(t.id); receber(Math.min(100, cotasDoTitulo(t)[destino] ?? 0)) }} />}
          {outro && contrapartida !== 'PROPRIEDADE' && <label>{manter ? 'Cotas que você mantém' : 'Cotas pedidas'}
            <input required type="number" min={1} max={limitePedido} value={desejada || ''}
              onChange={e => receber(e.target.valueAsNumber || 0)} /></label>}
        </div>
        {meu && outro && (manter
          ? <p>Você cede {descrever(produto, meu.id, 1)}, mantém {desejada} cotas e transfere {Math.max(0, limitePedido - desejada)} cotas ao destinatário.</p>
          : <p>Você entrega {descrever(produto, meu.id, quantidade)} e recebe {descrever(contrapartida === 'PROPRIEDADE' ? 'PROPRIEDADE' : 'COTA', outro.id, desejada)}.
            {contrapartida === 'COTA' && <> Imposto estimado para você · {dinheiro(Math.round(referencia(outro.id, desejada) * (cotacoes.get(outro.id)?.impostoCotas ?? 0)))}</>}</p>)}
        <small>A proposta vence em até {duracaoTroca} rodadas. Você pode cancelar antes do aceite.</small>
        <button className="primario" disabled={travado || destino === undefined || !meu || !outro}>Enviar proposta</button>
      </form>
    </details>
    {trocas.map(o => {
      const troca = o.troca!
      const minha = o.autorId === jogadorId
      const parceiro = jogadores.find(j => j.id === (minha ? o.destinatarios?.[0] : o.autorId))
      const tituloId = o.tituloId!
      const dado = descrever(o.produto === 'PROPRIEDADE' ? 'PROPRIEDADE' : 'COTA', tituloId, o.quantidade)
      const recebido = descrever(troca.produto ?? 'COTA', troca.tituloId, troca.quantidade)
      return <article className="registro" key={o.id}>
        <strong>{o.contrapropostaDeId === undefined ? 'Troca' : 'Contraproposta'} {minha ? 'enviada a' : 'proposta por'} {parceiro?.nome}</strong>
        {troca.manterCotas ? <>
          <p>Você {minha ? 'cede' : 'recebe'} {dado}{o.cotasTransferidas ? ` e ${o.cotasTransferidas} cotas` : ''}.</p>
          <p>{minha ? 'Você mantém' : `${parceiro?.nome} mantém`} {troca.quantidade} cotas desse título.</p>
        </> : <>
          <p>Você entrega {minha ? dado : recebido}</p>
          <p>Você recebe {minha ? recebido : dado}</p>
        </>}
        <p>Seu imposto atual · {dinheiro((minha ? o.impostosTroca?.autor : o.impostosTroca?.destinatario) ?? 0)}
          {' · '}Até o fim da rodada {o.rodadaPublicacao! + duracaoTroca - 1}</p>
        {!minha && !o.podeNegociar && <p>Confira a administração, as cotas livres e o saldo para impostos de ambos os lados.</p>}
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
