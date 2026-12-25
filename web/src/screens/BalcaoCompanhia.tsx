import { useState, type FormEvent } from 'react'
import { categoriasPassagem, direitosMovimento, tarifaDireitoMovimento, contagemCasas, ehNivelCasa, precoServicoCompanhia, seguroDoBanco, servicosDeCompanhia,
  tarifaPadraoDados,
  valorLoteMercado, type AcaoPartida, type EstadoPartida, type Configuracao, type DireitoMovimento, type Bilhete, type CotacaoPassagem, type ModalidadeSeguro, type ServicoCompanhia, type SubtipoTitulo, type Titulo, type TituloBase } from '@core'
import { PreviaConstrucao } from './PreviaConstrucao.tsx'
import { nomeCasa, useFormatosNumericos } from './formatos.ts'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import type { CatalogoSelecao } from './ListaTitulos.tsx'
import { EscolherModalidadeSeguro } from './ModalidadeSeguro.tsx'

interface DadosBalcao {
  configuracao?: Configuracao
  estado?: EstadoPartida
  companhia: Titulo
  tipo: SubtipoTitulo
  indice: number
  travado: boolean
  compraDireta?: boolean
  catalogo: CatalogoSelecao
  executar: (acao: AcaoPartida) => Promise<boolean>
}

const servicos = Object.keys(servicosDeCompanhia) as ServicoCompanhia[]

function Servicos({ companhia: companhiaInicial, indice, travado, executar, compraDireta, opcoes, propriedades, bases, configuracao,
  agencias, resumo, catalogo, estado }: DadosBalcao & {
  opcoes: ServicoCompanhia[]
  propriedades: Titulo[]
  bases: Map<number, TituloBase>
  agencias?: Titulo[]
  resumo?: string
}) {
  const { dinheiro } = useFormatosNumericos()
  const [escolhido, setProduto] = useState(opcoes[0])
  const produto = opcoes.includes(escolhido) ? escolhido : opcoes[0]
  const [alvo, setAlvo] = useState('')
  const [quantidade, setQuantidade] = useState(1)
  const [agencia, setAgencia] = useState<number>()
  const companhia = agencias?.find(({ id }) => id === agencia) ?? companhiaInicial
  const nivel = companhia.nivel ?? 1
  if (!ehNivelCasa(nivel)) return null

  const precisaImovel = produto !== 'ATAQUE'
  const imoveis = precisaImovel ? propriedades.filter((titulo) =>
    produto !== 'DEMOLICAO' || contagemCasas(titulo)[nivel - 1] > 0) : []
  const imovel = imoveis.length === 1 ? imoveis[0] : imoveis.find(({ id }) => id === Number(alvo))
  const tarifaAtual = Math.round((companhia.taxaCentavos ?? servicosDeCompanhia[produto].tarifaPadrao) * indice)
  const preco = precoServicoCompanhia(produto, tarifaAtual, indice, nivel, imovel?.valorCentavos ?? 0, true, configuracao)

  function comprar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (precisaImovel && !imovel) return
    void executar({ tipo: compraDireta ? 'COMPRAR_DO_BANCO' : 'COMPRAR_SERVICO_BALCAO',
      companhiaId: companhia.id, produto, quantidade, tituloId: imovel?.id })
  }

  return <details className="balcao-companhia">
    <summary>{resumo ?? `${compraDireta ? 'Balcão à distância' : 'Balcão'} · ${nomeCasa(bases.get(companhia.tituloBaseId), nivel)}`}</summary>
    <form onSubmit={comprar}>
      <div className="campos">
        {agencias && agencias.length > 1 && <SelecionarTitulo rotulo="Agência de defesa" catalogo={catalogo}
          opcoes={agencias} selecionado={companhia.id} escolher={(item) => setAgencia(item.id)} travado={travado} />}
        {opcoes.length > 1 ? <label>Serviço<select value={produto} onChange={(event) => {
          setProduto(event.target.value as ServicoCompanhia)
          setAlvo('')
        }}>
          {opcoes.map((item) => <option key={item} value={item}>{servicosDeCompanhia[item].nome}</option>)}
        </select></label> : <p>{servicosDeCompanhia[produto].nome}{produto === 'DEFESA' && ` N${nivel}`}</p>}
        {precisaImovel && <SelecionarTitulo rotulo={produto === 'DEFESA' ? 'Onde instalar as defesas' :
          produto === 'DEMOLICAO' ? 'Onde demolir' : 'Onde construir'} catalogo={catalogo} opcoes={imoveis}
          selecionado={imovel?.id} escolher={(item) => setAlvo(String(item.id))} travado={travado} />}
        <label>Quantidade<input required type="number" min="1" max={produto === 'ATAQUE' ? 1000 :
          produto === 'DEMOLICAO' && imovel ? contagemCasas(imovel)[nivel - 1] : undefined} value={quantidade || ''}
          onChange={(event) => setQuantidade(event.target.valueAsNumber || 0)} /></label>
      </div>
      {(!precisaImovel || imovel) && <p>Preço por unidade antes do imposto · {dinheiro(preco.precoUnitario)}
        {produto === 'DEMOLICAO' && <> · Revenda por casa {dinheiro(preco.revendaUnitaria)}</>}</p>}
      {estado && produto === 'CASA' && imovel && <PreviaConstrucao estado={estado} titulo={imovel}
        jogadorId={catalogo.jogadorId} {...{ nivel, quantidade }} custo={valorLoteMercado(preco.precoUnitario, quantidade)} />}
      <button disabled={travado || (precisaImovel && !imovel)}>{compraDireta ? 'Contratar à distância' : 'Contratar no balcão'}</button>
    </form>
  </details>
}

export function DefesasDoBanco({ agencias, propriedade, ...dados }: Pick<DadosBalcao, 'indice' | 'travado' | 'executar' | 'catalogo' | 'configuracao'> & {
  agencias: Titulo[]
  propriedade: Titulo
  bases: Map<number, TituloBase>
}) {
  if (!agencias.length) return null
  return <Servicos {...dados} companhia={agencias[0]} agencias={agencias} tipo="DEFESA" compraDireta
    propriedades={[propriedade]} opcoes={['DEFESA']} resumo="Comprar defesas no balcão" />
}

function Passagem({ companhia, travado, executar, compraDireta, temOutroAeroporto, tarifas }: DadosBalcao & {
  temOutroAeroporto: boolean
  tarifas?: Record<Bilhete['categoria'], CotacaoPassagem>
}) {
  const { dinheiro } = useFormatosNumericos()
  const [escolhida, setCategoria] = useState<Bilhete['categoria']>(1)
  const categoria = escolhida === 1 && !temOutroAeroporto ? 2 : escolhida
  const tarifa = tarifas?.[categoria]
  return <details className="balcao-companhia">
    <summary>{compraDireta ? 'Balcão à distância' : 'Balcão'} · comprar passagem</summary>
    <form onSubmit={(event) => {
      event.preventDefault()
      void executar(compraDireta ? { tipo: 'COMPRAR_DO_BANCO', produto: 'VOO', companhiaId: companhia.id, categoria } :
        { tipo: 'COMPRAR_PASSAGEM_BALCAO', companhiaId: companhia.id, categoria })
    }}>
      <label>Categoria da passagem<select value={categoria}
        onChange={(event) => setCategoria(Number(event.target.value) as Bilhete['categoria'])}>
        {([1, 2, 3] as const).map((item) => <option key={item} value={item} disabled={item === 1 && !temOutroAeroporto}>
          {item} · {categoriasPassagem[item]}
        </option>)}
      </select></label>
      {!temOutroAeroporto && <small>A categoria 1 exige outro aeroporto como destino.</small>}
      {tarifa && <>
        <p>Tarifa {dinheiro(tarifa.precoCentavos)} · Imposto {dinheiro(tarifa.impostoCentavos)}
          {!!tarifa.parcelaPropriaCentavos && <> · Abatimento pelas suas cotas {dinheiro(tarifa.parcelaPropriaCentavos)}</>}
        </p>
        <small>O extrato discrimina o imposto e as parcelas destinadas aos cotistas.</small>
      </>}
      <button disabled={travado || !tarifa}>Guardar passagem{tarifa && <> · {dinheiro(tarifa.totalCentavos)}</>}</button>
    </form>
  </details>
}

function SeguroBalcao({ companhia, indice, travado, executar, compraDireta, seguroAtivo }: DadosBalcao & { seguroAtivo?: boolean }) {
  const { dinheiro } = useFormatosNumericos()
  const [modalidadeSeguro, setModalidadeSeguro] = useState<ModalidadeSeguro>('LIMITE')
  const seguro = seguroDoBanco(companhia.taxaCentavos, indice)
  const valor = dinheiro(seguro.coberturaCentavos)
  return <div>
    <EscolherModalidadeSeguro valor={modalidadeSeguro} selecionar={setModalidadeSeguro} />
    <p>{modalidadeSeguro === 'EXCEDENTE'
      ? `Você paga os primeiros ${valor} do próximo aluguel em imóvel de outro jogador. O banco cobre o que passar desse valor.`
      : `O banco cobre até ${valor} do próximo aluguel em imóvel de outro jogador. Você paga o que passar desse valor.`}</p>
    <button type="button" disabled={travado || seguroAtivo} onClick={() => void executar(compraDireta
      ? { tipo: 'COMPRAR_DO_BANCO', produto: 'SEGURO', companhiaId: companhia.id, modalidadeSeguro }
      : { tipo: 'COMPRAR_SEGURO_BALCAO', companhiaId: companhia.id, modalidadeSeguro })}>
      {seguroAtivo ? 'Você já tem seguro ativo' : `Comprar seguro · ${dinheiro(seguro.premioCentavos)}`}
    </button>
  </div>
}

export function BalcaoCompanhia(dados: DadosBalcao & {
  propriedades: Titulo[]
  bases: Map<number, TituloBase>
  temOutroAeroporto: boolean
  ofertaUsada: boolean
  configuracao?: Configuracao
  seguroAtivo?: boolean
  tarifas?: Record<Bilhete['categoria'], CotacaoPassagem>
}) {
  const { dinheiro } = useFormatosNumericos()
  const { tipo, companhia, indice, travado, executar, compraDireta } = dados
  if (tipo === 'AVIACAO') return <Passagem {...dados} />
  if (tipo === 'COMBUSTIVEL') {
    const tarifa = Math.round((companhia.taxaCentavos ?? tarifaPadraoDados) * indice)
    return <>
      <small>O par alugado fica na carteira até você escolhê-lo antes de um lançamento.</small>
      {(!dados.ofertaUsada || compraDireta) && <button disabled={travado} onClick={() => void executar(compraDireta
      ? { tipo: 'COMPRAR_DO_BANCO', produto: 'DADO', companhiaId: companhia.id } : { tipo: 'ALUGAR_DADO', companhiaId: companhia.id })}>
      {compraDireta ? 'Alugar dois dados à distância' : 'Alugar dois dados aqui'} · {dinheiro(tarifa)}
    </button>}
      {dados.configuracao?.direitosMovimento && <div className="botoes">
        {(Object.keys(direitosMovimento) as DireitoMovimento[]).map((produto) => <button key={produto} disabled={travado}
          onClick={() => void executar({ tipo: compraDireta ? 'COMPRAR_DO_BANCO' : 'COMPRAR_DIREITO_BALCAO', produto, companhiaId: companhia.id })}>
          Comprar {direitosMovimento[produto]} · {dinheiro(Math.round(tarifaDireitoMovimento(produto, dados.configuracao) * indice))}
        </button>)}
      </div>}
    </>
  }
  if (tipo === 'SEGURO') return <SeguroBalcao {...dados} />
  const opcoes = servicos.filter((produto) => servicosDeCompanhia[produto].companhia === tipo)
  return opcoes.length ? <Servicos {...dados} opcoes={opcoes} /> : null
}
