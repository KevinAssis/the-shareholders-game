import { useState, type FormEvent } from 'react'
import { categoriasPassagem, direitosMovimento, tarifaDireitoMovimento, contagemCasas, ehNivelCasa, precoServicoCompanhia, seguroDoBanco, servicosDeCompanhia,
  tarifaPadraoDados,
  type AcaoPartida, type Configuracao, type DireitoMovimento, type Bilhete, type CotacaoPassagem, type ServicoCompanhia, type SubtipoTitulo, type Titulo, type TituloBase } from '@core'
import { dinheiro, nomeCasa } from './formatos.ts'

interface DadosBalcao {
  companhia: Titulo
  tipo: SubtipoTitulo
  indice: number
  travado: boolean
  compraDireta?: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}

const servicos = Object.keys(servicosDeCompanhia) as ServicoCompanhia[]

function Servicos({ companhia: companhiaInicial, indice, travado, executar, compraDireta, opcoes, propriedades, bases,
  agencias, resumo }: DadosBalcao & {
  opcoes: ServicoCompanhia[]
  propriedades: Titulo[]
  bases: Map<number, TituloBase>
  agencias?: Titulo[]
  resumo?: string
}) {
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
  const preco = precoServicoCompanhia(produto, tarifaAtual, indice, nivel, imovel?.valorCentavos ?? 0, true)

  function comprar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void executar({ tipo: compraDireta ? 'COMPRAR_DO_BANCO' : 'COMPRAR_SERVICO_BALCAO',
      companhiaId: companhia.id, produto, quantidade, tituloId: imovel?.id })
  }

  return <details className="balcao-companhia">
    <summary>{resumo ?? `${compraDireta ? 'Balcão à distância' : 'Balcão'} · ${nomeCasa(bases.get(companhia.tituloBaseId), nivel)}`}</summary>
    <form onSubmit={comprar}>
      <div className="campos">
        {agencias && agencias.length > 1 && <label>Agência de Defesa<select value={companhia.id}
          onChange={(event) => setAgencia(Number(event.target.value))}>
          {agencias.map((item) => <option key={item.id} value={item.id}>
            {nomeCasa(bases.get(item.tituloBaseId), item.nivel ?? 1)} · {item.posX + 1},{item.posY + 1}
          </option>)}
        </select></label>}
        {opcoes.length > 1 ? <label>Serviço<select value={produto} onChange={(event) => {
          setProduto(event.target.value as ServicoCompanhia)
          setAlvo('')
        }}>
          {opcoes.map((item) => <option key={item} value={item}>{servicosDeCompanhia[item].nome}</option>)}
        </select></label> : <p>{servicosDeCompanhia[produto].nome}{produto === 'DEFESA' && ` N${nivel}`}</p>}
        {precisaImovel && <label>Propriedade<select required value={imovel?.id ?? ''} onChange={(event) => setAlvo(event.target.value)}>
          <option value="">{imoveis.length ? 'Selecione' : 'Nenhuma propriedade elegível'}</option>
          {imoveis.map((titulo) => <option key={titulo.id} value={titulo.id}>
            {nomeCasa(bases.get(titulo.tituloBaseId))} · {titulo.posX + 1},{titulo.posY + 1}
          </option>)}
        </select></label>}
        <label>Quantidade<input required type="number" min="1" max={produto === 'ATAQUE' ? 1000 :
          produto === 'DEMOLICAO' && imovel ? contagemCasas(imovel)[nivel - 1] : undefined} value={quantidade || ''}
          onChange={(event) => setQuantidade(event.target.valueAsNumber || 0)} /></label>
      </div>
      {(!precisaImovel || imovel) && <p>Preço por unidade antes do imposto · {dinheiro(preco.precoUnitario)}
        {produto === 'DEMOLICAO' && <> · Revenda por casa {dinheiro(preco.revendaUnitaria)}</>}</p>}
      <button disabled={travado || (precisaImovel && !imovel)}>{compraDireta ? 'Contratar à distância' : 'Contratar no balcão'}</button>
    </form>
  </details>
}

export function DefesasDoBanco({ agencias, propriedade, ...dados }: Pick<DadosBalcao, 'indice' | 'travado' | 'executar'> & {
  agencias: Titulo[]
  propriedade: Titulo
  bases: Map<number, TituloBase>
}) {
  if (!agencias.length) return null
  return <Servicos {...dados} companhia={agencias[0]} agencias={agencias} tipo="DEFESA" compraDireta
    propriedades={[propriedade]} opcoes={['DEFESA']} resumo="Comprar defesas do banco" />
}

function Passagem({ companhia, travado, executar, compraDireta, temOutroAeroporto, tarifas }: DadosBalcao & {
  temOutroAeroporto: boolean
  tarifas?: Record<Bilhete['categoria'], CotacaoPassagem>
}) {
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

export function BalcaoCompanhia(dados: DadosBalcao & {
  propriedades: Titulo[]
  bases: Map<number, TituloBase>
  temOutroAeroporto: boolean
  ofertaUsada: boolean
  configuracao?: Configuracao
  seguroAtivo?: boolean
  tarifas?: Record<Bilhete['categoria'], CotacaoPassagem>
}) {
  const { tipo, companhia, indice, travado, executar, compraDireta } = dados
  if (tipo === 'AVIACAO') return <Passagem {...dados} />
  if (tipo === 'COMBUSTIVEL') {
    const tarifa = Math.round((companhia.taxaCentavos ?? tarifaPadraoDados) * indice)
    return <>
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
  if (tipo === 'SEGURO'  && compraDireta) {
    const seguro = seguroDoBanco(companhia.taxaCentavos, indice)
    return <div>
      <p>Cobertura do próximo aluguel até {dinheiro(seguro.coberturaCentavos)}</p>
      <button disabled={travado || dados.seguroAtivo} onClick={() => void executar({
        tipo: 'COMPRAR_DO_BANCO', produto: 'SEGURO', companhiaId: companhia.id,
      })}>{dados.seguroAtivo ? 'Você já tem seguro ativo' : `Comprar seguro pelo banco · ${dinheiro(seguro.premioCentavos)}`}</button>
    </div>
  }
  const opcoes = servicos.filter((produto) => servicosDeCompanhia[produto].companhia === tipo)
  return opcoes.length ? <Servicos {...dados} opcoes={opcoes} /> : null
}
