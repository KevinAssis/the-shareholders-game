import { PreviaConstrucao } from "./PreviaConstrucao.tsx"
import { TrocasCotas } from "./TrocasCotas.tsx"
import { useRef, useState, type FormEvent } from 'react'
import { categoriasPassagem, configuracaoPadrao, contagemCasas, cotacaoPorReferencia, desvioPrecoMercado, ehDireitoMovimento, quemOpera, tarifaDireitoMovimento,
  limiteValorCentavos, niveisCasas, precoPassagem, precoPassagemMercado, precoReferenciaMercado, precoServicoCompanhia,
  tarifaPadraoAeroporto, tarifaReferenciaConstrucao,
  periodosJuros, valorLoteMercado,
  type AcaoPartida, type EstadoPartida, type ModalidadeSeguro, type NivelCasa, type Ordem, type Produto, type TituloBase } from '@core'
import { centavos, centavosUnitarios, nomeCasa, precoParaCampo, useFormatosNumericos } from './formatos.ts'
import { BalcoesDisponiveis } from './BalcoesDisponiveis.tsx'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { EscolherModalidadeSeguro } from './ModalidadeSeguro.tsx'

const produtos: Record<Produto, string> = {
  COTA: 'Cotas', PROPRIEDADE: 'Propriedade do título', DADO: 'Dados', CASA: 'Construção', DEMOLICAO: 'Demolição', DEFESA: 'Defesas',
  ATAQUE: 'Ataques', VOO: 'Passagens', SEGURO: 'Seguro de aluguel', EMPRESTIMO: 'Empréstimo', MAIS_UM: 'Direito de movimento +1', MENOS_UM: 'Direito de movimento −1',
}
const fornecedores = { MAIS_UM: 'COMBUSTIVEL', MENOS_UM: 'COMBUSTIVEL', DADO: 'COMBUSTIVEL', CASA: 'CONSTRUCAO', DEMOLICAO: 'CONSTRUCAO',
  DEFESA: 'DEFESA', ATAQUE: 'ATAQUE', VOO: 'AVIACAO', SEGURO: 'SEGURO' } as const

function compararOrdem(ordem: Ordem, jogadorId: number, margem: number, numeroDePainel: ReturnType<typeof useFormatosNumericos>['numeroDePainel']) {
  const referencia = ordem.precoReferenciaCentavos
  if (referencia === undefined) return { cor: 'neutra', texto: 'Sem preço de referência' }
  const preco = ordem.precoNoBalcaoCentavos ?? ordem.precoAtualCentavos ?? ordem.precoCentavos
  const diferenca = desvioPrecoMercado(preco, referencia)
  const cotacao = ordem.precoNoBalcaoCentavos === undefined ? cotacaoPorReferencia(ordem, referencia) : undefined
  const vende = (ordem.lado === 'VENDA') === (ordem.autorId === jogadorId)
  const ganho = vende ? diferenca : -diferenca
  const dentroDaFaixa = desvioPrecoMercado(preco, referencia * (1 - margem / 100)) >= 0 &&
    desvioPrecoMercado(preco, referencia * (1 + margem / 100)) <= 0
  const cor = dentroDaFaixa ? 'neutra' : ganho > 0 ? 'ganho' : 'perda'
  const texto = cor === 'ganho' ? 'Favorável para você' : cor === 'perda' ? 'Desfavorável para você' : 'Na faixa de referência'
  const percentual = referencia > 0 && diferenca ? ` (${numeroDePainel(Math.abs(diferenca / referencia) * 100, 4)}%)` : ''
  return { cor, texto, referencia, diferenca, percentual, limite: cotacao?.limite }
}

export function Mercado({ estado, bases, jogadorId, travado, executar, margem = configuracaoPadrao.lucroJusto }: {
  estado: EstadoPartida
  bases: Map<number, TituloBase>
  jogadorId: number
  travado: boolean
  margem?: number
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { dinheiro, dinheiroUnitario, numeroDePainel } = useFormatosNumericos()
  const [balcoesAbertos, abrirBalcoes] = useState(false)
  const [produto, setProduto] = useState<Produto>('COTA')
  const [ladoCotas, setLadoCotas] = useState<'COMPRA' | 'VENDA'>('VENDA')
  const [ladoOutros, setLadoOutros] = useState<'COMPRA' | 'VENDA'>('COMPRA')
  const negocioDoTitulo = produto === 'COTA' || produto === 'PROPRIEDADE'
  const lado = negocioDoTitulo ? ladoCotas : ladoOutros
  const [quantidade, setQuantidade] = useState(1)
  const [precoManual, setPrecoManual] = useState<string>()
  const [acompanharReferencia, setAcompanharReferencia] = useState(false)
  const [titulo, setTitulo] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [destinatarios, setDestinatarios] = useState<number[]>([])
  const [adicional, setAdicional] = useState('')
  const [modalidadeSeguro, setModalidadeSeguro] = useState<ModalidadeSeguro>('LIMITE')
  const [jurosEmprestimo, setJurosEmprestimo] = useState('')
  const [jurosNaNegociacao, setJurosNaNegociacao] = useState('')
  const [categoriaEscolhida, setCategoria] = useState<1 | 2 | 3>(1)
  const [nivelCasa, setNivelCasa] = useState<NivelCasa>(1)
  const [escolhida, setEscolhida] = useState<number | null>(null)
  const [cotacaoVista, setCotacaoVista] = useState<number>()
  const [contra, setContra] = useState<Ordem>()
  const formulario = useRef<HTMLFormElement>(null)
  const [lote, setLote] = useState(1)
  const [alvo, setAlvo] = useState('')
  const ordens = estado.ordens?.filter(o => !o.troca)
  const periodoJuros = periodosJuros[estado.economia?.periodicidadeJuros ?? estado.configuracao?.periodicidadeJuros ?? 'RODADA'].toLowerCase()
  const titulos = estado.titulos ?? []
  const aeroportos = titulos.filter((titulo) => {
    const base = bases.get(titulo.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'AVIACAO'
  })
  const temOutroAeroporto = aeroportos.length > 1
  const categoria = categoriaEscolhida === 1 && !temOutroAeroporto ? 2 : categoriaEscolhida
  const catalogo = { bases, jogadores: estado.jogadores, jogadorId,
    cotacoes: new Map(estado.cotacoes?.map((cotacao) => [cotacao.tituloId, cotacao])) }
  const propriedade = produto === 'PROPRIEDADE'
  const emprestimo = produto === 'EMPRESTIMO'
  const precisaImovel = produto === 'COTA' || propriedade || (lado === 'COMPRA' && ['CASA', 'DEMOLICAO', 'DEFESA'].includes(produto))
  const fornecedor = produto in fornecedores ? fornecedores[produto as keyof typeof fornecedores] : undefined
  const nome = (id?: number) => estado.jogadores.find((p) => p.id === id)?.nome ?? 'Todos'
  const comNivel = produto === 'CASA' || produto === 'DEMOLICAO'
  const loteUnitario = propriedade || (produto === 'SEGURO' && lado === 'COMPRA')
  const seguradoras = titulos.filter((item) => {
    const base = bases.get(item.tituloBaseId)
    return quemOpera(item) === jogadorId && base?.tipo === 'COMPANHIA' && base.subtipo === 'SEGURO'
  })
  const imoveis = titulos.filter((item) => {
    const base = bases.get(item.tituloBaseId)
    return (base?.tipo === 'CIDADE' || base?.tipo === 'PAIS') && item.jogadorId === jogadorId
  })
  const alvoVenda = produto === 'COTA' && lado === 'VENDA'
  const alvoCompra = produto === 'COTA' && lado === 'COMPRA'
  const tituloOpcoes = propriedade ? titulos.filter((item) => item.jogadorId !== null && item.operadorId === undefined &&
    (lado === 'VENDA' ? item.jogadorId === jogadorId : item.jogadorId !== jogadorId)) :
    alvoVenda ? titulos.filter((item) => item.cotas ? item.cotas[jogadorId] : item.jogadorId === jogadorId) :
    alvoCompra ? titulos.filter((item) => item.jogadorId !== null) :
      produto === 'DEMOLICAO' ? imoveis.filter((item) => contagemCasas(item)[nivelCasa - 1] > 0) : imoveis
  const empresas = fornecedor ? titulos.filter((item) => {
    const base = bases.get(item.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === fornecedor && (lado === 'COMPRA'
      ? !comNivel || item.nivel === nivelCasa : quemOpera(item) === jogadorId)
  }) : []
  const selecionada = empresas.find(({ id }) => id === Number(empresa))
  const fornecedoresAtivos = empresas.filter(({ jogadorId }) => jogadorId !== null)
  const tarifaDaEmpresa = (item: (typeof empresas)[number]) =>
    item.taxaCentavos ?? (produto === 'VOO' ? tarifaPadraoAeroporto : undefined)
  const semPreferencia = fornecedoresAtivos[0] && tarifaDaEmpresa(fornecedoresAtivos[0])
  const tarifaBase = ehDireitoMovimento(produto) ? tarifaDireitoMovimento(produto, estado.configuracao) : produto === 'CASA' && (lado === 'COMPRA' || selecionada)
    ? tarifaReferenciaConstrucao(empresas, selecionada)
    : selecionada ? tarifaDaEmpresa(selecionada) : !empresa && lado === 'COMPRA' &&
      fornecedoresAtivos.every((item) => tarifaDaEmpresa(item) === semPreferencia) ? semPreferencia : undefined
  const referencia = precoReferenciaMercado(produto, {
    patrimonioCentavos: estado.cotacoes?.find(({ tituloId }) => tituloId === Number(titulo))?.valorCentavos,
    tarifaCentavos: tarifaBase,
  })
  const alvoDemolicao = produto === 'DEMOLICAO' && lado === 'COMPRA'
    ? tituloOpcoes.find(({ id }) => id === Number(titulo)) : undefined
  const indice = estado.economia?.indice ?? 1
  const podeAcompanhar = (referencia ?? 0) > 0 && (!fornecedor ||
    Math.round(((produto === 'VOO' || produto === 'CASA' || ehDireitoMovimento(produto) ? tarifaBase : selecionada?.taxaCentavos) ?? 0) * indice) > 0)
  const revendaUnitaria = alvoDemolicao && precoServicoCompanhia('DEMOLICAO', 0, indice,
    nivelCasa, alvoDemolicao.valorCentavos, false).revendaUnitaria
  const tetoDaDemolicao = revendaUnitaria === undefined ? Infinity : Math.floor(revendaUnitaria * .2) / indice
  const precoDeReferencia = referencia && referencia > 0 ? referencia : 0
  const sugestaoCentavos = Math.min(precoDeReferencia, limiteValorCentavos, tetoDaDemolicao)
  const sugestaoPreco = sugestaoCentavos > 0 ? precoParaCampo(sugestaoCentavos) : ''
  const preco = precoManual ?? (emprestimo ? '0,00' : sugestaoPreco)
  const precoUnitario = centavosUnitarios(preco)
  const precoValido = precoUnitario <= limiteValorCentavos && (precoUnitario > 0 || (emprestimo && precoUnitario === 0))
  const alvoDaObra = produto === 'CASA' && lado === 'COMPRA' ? imoveis.find(({ id }) => id === Number(titulo)) : undefined
  const tarifaDaObra = precoUnitario * indice
  const nomeTitulo = (id?: number) => {
    const item = titulos.find((t) => t.id === id)
    return item ? nomeCasa(bases.get(item.tituloBaseId), item.nivel) : ''
  }

  const escolhaValida = (!precisaImovel || tituloOpcoes.some(({ id }) => id === Number(titulo))) &&
    (!fornecedor || (empresa ? !!selecionada : lado === 'COMPRA'))

  function abrirContraproposta(ordem: Ordem) {
    const ladoOposto = ordem.lado === 'COMPRA' ? 'VENDA' : 'COMPRA'
    setContra(ordem)
    setProduto(ordem.produto)
    setLadoCotas(ladoOposto)
    setLadoOutros(ladoOposto)
    setTitulo(ordem.tituloId === undefined ? '' : String(ordem.tituloId))
    setEmpresa(ordem.companhiaId === undefined ? '' : String(ordem.companhiaId))
    setQuantidade(ordem.quantidade)
    setPrecoManual(precoParaCampo(ordem.precoCentavos))
    setAcompanharReferencia(false)
    setAdicional(ordem.adicional === undefined ? '' : precoParaCampo(ordem.adicional))
    setJurosEmprestimo(ordem.jurosEmprestimoPercentual === undefined ? '' : String(ordem.jurosEmprestimoPercentual))
    setModalidadeSeguro(ordem.modalidadeSeguro ?? 'LIMITE')
    setCategoria(ordem.categoriaVoo ?? 1)
    setNivelCasa(ordem.nivelCasa ?? 1)
    setDestinatarios([ordem.autorId])
    setEscolhida(null)
    formulario.current?.scrollIntoView({ block: 'start' })
    formulario.current?.querySelector<HTMLInputElement>('input[name="preco-ordem"]')?.focus()
  }

  function sairDaContraproposta() {
    setContra(undefined)
    setDestinatarios([])
  }

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!precoValido || !escolhaValida) return
    const publicada = await executar({ tipo: 'ORDEM', oferta: {
      produto, lado, quantidade: loteUnitario ? 1 : quantidade, precoCentavos: precoUnitario,
      tituloId: contra?.tituloId ?? (precisaImovel ? Number(titulo) : undefined), companhiaId: fornecedor && empresa ? Number(empresa) : undefined,
      adicional: produto === 'SEGURO' || emprestimo ? centavos(adicional) : undefined,
      modalidadeSeguro: produto === 'SEGURO' ? modalidadeSeguro : undefined,
      jurosEmprestimoPercentual: emprestimo ? Number(jurosEmprestimo) : undefined,
      categoriaVoo: produto === 'VOO' ? categoria : undefined, destinatarios,
      nivelCasa: comNivel && lado === 'COMPRA' ? nivelCasa : undefined,
      acompanharReferencia: !contra && podeAcompanhar && acompanharReferencia, contrapropostaDeId: contra?.id,
    } })
    if (publicada && contra) sairDaContraproposta()
  }

  return <section className="painel mercado">
    <h2>Mercado</h2>
    <TrocasCotas estado={estado} catalogo={catalogo} travado={travado} executar={executar} />
    <details><summary>Negociação automática</summary>
      <p>{estado.configuracao?.mercado?.cruzamento === 'DESATIVADO'
        ? 'O cruzamento automático está desativado nesta partida.'
        : 'Ordens compatíveis só cruzam automaticamente quando têm o mesmo preço vigente.'} Para propor outro preço, envie uma contraproposta privada.</p>
    </details>
    <details onToggle={(e) => { if (e.currentTarget.open) abrirBalcoes(true) }}><summary>Comprar no balcão</summary>
      {balcoesAbertos && <BalcoesDisponiveis estado={estado} catalogo={catalogo} travado={travado} executar={executar} />}
    </details>
    <form ref={formulario} onSubmit={e => void enviar(e)}>
      {contra && <div className="registro">
        <strong>Contraproposta para {nome(contra.autorId)}</strong>
        <p>A outra pessoa precisa aceitar. A ordem original continua em aberto.</p>
        <button type="button" onClick={sairDaContraproposta}>Voltar à ordem comum</button>
      </div>}
      <div className="campos">
        <label>Produto<select disabled={!!contra} value={produto} onChange={(e) => {
          setProduto(e.target.value as Produto); setTitulo(''); setEmpresa(''); setPrecoManual(undefined); setAcompanharReferencia(false); setJurosEmprestimo('')
        }}>{Object.entries(produtos).filter(([chave]) => estado.configuracao?.direitosMovimento || !ehDireitoMovimento(chave)).map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}</select></label>
        <label>Ordem<select disabled={!!contra} value={lado} onChange={(e) => {
          const setLado = negocioDoTitulo ? setLadoCotas : setLadoOutros
          setLado(e.target.value as typeof lado); setTitulo(''); setEmpresa(''); setAcompanharReferencia(false)
        }}><option value="COMPRA">Compra</option><option value="VENDA">Venda</option></select></label>
        <label>{emprestimo ? 'Tarifa única por empréstimo em R$' :
          produto === 'SEGURO' ? 'Prêmio por apólice em R$' : 'Preço-base unitário em R$'}<input name="preco-ordem" required inputMode="decimal"
          value={preco} onChange={(e) => setPrecoManual(e.target.value)} />
          {sugestaoPreco && precoManual === undefined && <small>Sugestão de preço</small>}
          {!!preco.trim() && !precoValido && <small>Informe um preço válido com até 10 casas decimais.</small>}
        </label>
        {!loteUnitario && <label>Quantidade<input required type="number" min="1" max={comNivel || produto === 'DEFESA' ? undefined : 1000} value={quantidade || ''}
          onChange={(e) => setQuantidade(e.target.valueAsNumber || 0)} /></label>}
      </div>
      {sugestaoPreco && precoManual !== undefined && precoUnitario !== centavosUnitarios(sugestaoPreco) &&
        <button type="button" onClick={() => setPrecoManual(undefined)}>Usar sugestão de {dinheiroUnitario(sugestaoCentavos)}</button>}
      {comNivel && lado === 'COMPRA' && <label>Nível da casa<select value={nivelCasa} onChange={(event) => {
        setNivelCasa(Number(event.target.value) as NivelCasa); setEmpresa(''); if (produto === 'DEMOLICAO') setTitulo('')
      }}>{niveisCasas.map((nivel) => <option key={nivel} value={nivel}>N{nivel}</option>)}</select></label>}
      {precisaImovel && <SelecionarTitulo rotulo="Título da ordem" catalogo={catalogo} opcoes={tituloOpcoes}
        selecionado={Number(titulo)} escolher={(item) => setTitulo(String(item.id))} travado={travado || contra?.tituloId !== undefined} />}
      {fornecedor && <SelecionarTitulo rotulo="Companhia fornecedora" catalogo={catalogo} opcoes={empresas}
        selecionado={Number(empresa)} escolher={(item) => setEmpresa(String(item.id))} travado={travado}
        vazio={lado === 'VENDA' ? 'Selecione sua companhia' : 'Qualquer fornecedor'}
        aoLimpar={lado === 'COMPRA' ? () => setEmpresa('') : undefined} />}
      {produto === 'SEGURO' && lado === 'VENDA' && !seguradoras.length && <p>Controle uma seguradora para oferecer apólices.</p>}
      {comNivel && lado === 'VENDA' && <p>O nível da oferta é o nível da construtora escolhida.</p>}
      {propriedade && <p>A negociação transfere o controle do título. Cada cotista conserva suas cotas e os rendimentos correspondentes. Quem assumir a administração com zero cotas paga pelas obras e não recebe parte do aluguel.</p>}
      {produto === 'DADO' && <p>Cada compra acrescenta um par de dados alugados à carteira. O comprador escolhe quando usá-lo.</p>}
      {produto === 'CASA' && tarifaBase !== undefined && <>
        <p>Referência da tarifa por casa · {dinheiro(Math.round(tarifaBase * indice))}.
          {estado.configuracao?.percentualCasa === undefined && ' Ao executar a obra, soma-se à tarifa 5% do valor-base atualizado do imóvel por nível da casa.'}</p>
        {precoValido && <small>Tarifa anunciada por casa · {dinheiroUnitario(tarifaDaObra)}</small>}
        {alvoDaObra && precoValido && <PreviaConstrucao {...{ estado, jogadorId, quantidade }} titulo={alvoDaObra}
          nivel={nivelCasa} custo={valorLoteMercado(precoServicoCompanhia('CASA', tarifaDaObra, indice, nivelCasa,
            alvoDaObra.valorCentavos, false, estado.configuracao).precoUnitario, quantidade)} />}
      </>}
      {produto === 'SEGURO' && <EscolherModalidadeSeguro valor={modalidadeSeguro} selecionar={setModalidadeSeguro} />}
      {(produto === 'SEGURO' || emprestimo) && <label>{emprestimo ? 'Principal por empréstimo em R$'
        : modalidadeSeguro === 'EXCEDENTE' ? 'Franquia em R$' : 'Limite de cobertura em R$'}
        <input required inputMode="decimal" value={adicional} onChange={(e) => setAdicional(e.target.value)} /></label>}
      {produto === 'SEGURO' && <p>{modalidadeSeguro === 'EXCEDENTE'
        ? 'O segurado paga até a franquia. Os cotistas da seguradora dividem o que passar desse valor.'
        : 'Os cotistas da seguradora dividem a cobertura até o limite. O segurado paga o que passar desse valor.'}</p>}
      {emprestimo && <>
        <label>{lado === 'VENDA' ? 'Taxa fixa de juros' : 'Taxa máxima de juros'} (% por {periodoJuros})
          <input type="number" required min="0" step="any" value={jurosEmprestimo} onChange={(e) => setJurosEmprestimo(e.target.value)} />
        </label>
        {estado.economia && <p>Juros atuais do banco · {numeroDePainel(estado.economia.juros * 100, 4)}% por {periodoJuros}.</p>}
        <p>A tarifa é somada uma vez ao principal. Os juros definidos pelo credor incidem sobre a dívida restante.</p>
      </>}
      {produto === 'VOO' && <>
        <label>Categoria<select value={categoria} onChange={(e) => setCategoria(Number(e.target.value) as 1 | 2 | 3)}>
          {([1, 2, 3] as const).map((item) => <option key={item} value={item} disabled={item === 1 && !temOutroAeroporto}>
            {item} · {categoriasPassagem[item]}
          </option>)}
        </select></label>
        {!temOutroAeroporto && <small>{aeroportos.length ? 'A categoria 1 exige outro aeroporto como destino.' : 'A partida não tem aeroportos.'}</small>}
        {precoValido && <p><strong>Preço anunciado · {dinheiroUnitario(precoPassagemMercado(
          precoUnitario, indice, categoria, estado.configuracao?.taxaVoo))}</strong> por passagem.
          O preço-base recebe o ajuste do índice de preços e o adicional da categoria.
          {categoria === 1 && <> Se o comprador estiver no aeroporto emissor, vale a tarifa de balcão.</>}
        </p>}
        {tarifaBase !== undefined && <small>Referência da categoria · {dinheiro(precoPassagem(
          Math.round(tarifaBase * indice), categoria, estado.configuracao?.taxaVoo))} por passagem, antes do imposto.</small>}
      </>}
      {!contra && podeAcompanhar && <label className="check"><input type="checkbox" checked={acompanharReferencia}
        onChange={(e) => setAcompanharReferencia(e.target.checked)} />
        Reajustar preço automaticamente na proporção da referência
      </label>}
      {!contra && <fieldset><legend>Destinatários da ordem</legend>
        <p>Sem seleção, a ordem é pública.</p>
        {estado.jogadores.filter((p) => p.id !== jogadorId).map((p) => <label className="check" key={p.id}>
          <input type="checkbox" checked={destinatarios.includes(p.id)} onChange={(e) => setDestinatarios(e.target.checked
            ? [...destinatarios, p.id] : destinatarios.filter((id) => id !== p.id))} />{p.nome}
        </label>)}
      </fieldset>}
      <button className="primario" disabled={travado || !escolhaValida || !precoValido || (emprestimo && (!jurosEmprestimo || !centavos(adicional))) ||
        (produto === 'VOO' && !aeroportos.length)}>{contra ? 'Enviar contraproposta' : 'Publicar ordem'}</button>
    </form>
    <h3>Ordens disponíveis</h3>
    {!ordens?.length && <p>Nenhuma ordem disponível.</p>}
    {!!ordens?.length && <details><summary>Como ler os preços</summary>
      <p>Verde indica que o preço favorece seu lado da ordem e vermelho indica o contrário. Cinza indica a faixa de ±{numeroDePainel(margem)}% ou ausência de referência. O mercado compara os preços por unidade com suas casas decimais e arredonda o total do lote ao centavo. Um lote pago custa pelo menos R$ 0,01. Quando a passagem tem tarifa obrigatória, a comparação usa essa tarifa.</p>
    </details>}
    {ordens?.map((ordem) => {
      const comparacao = compararOrdem(ordem, jogadorId, margem, numeroDePainel)
      const anunciado = ordem.precoAtualCentavos ?? ordem.precoCentavos
      const negociado = ordem.precoNoBalcaoCentavos ?? anunciado
      const cotacaoMudou = cotacaoVista !== negociado
      const ordemEmprestimo = ordem.produto === 'EMPRESTIMO'
      const jurosMaximos = ordemEmprestimo && ordem.lado === 'COMPRA' ? ordem.jurosEmprestimoPercentual : undefined
      const exigeAlvo = ordem.lado === 'VENDA' && ['CASA', 'DEMOLICAO', 'DEFESA'].includes(ordem.produto) && !ordem.tituloId
      const alvosDaOrdem = exigeAlvo ? imoveis.filter((item) => ordem.produto !== 'DEMOLICAO' ||
        (ordem.nivelCasa === undefined ? item.casas : contagemCasas(item)[ordem.nivelCasa - 1]) >= lote) : []
      const alvoValido = !exigeAlvo || alvosDaOrdem.some(({ id }) => id === Number(alvo))
      const imovelDaOrdem = escolhida === ordem.id && ordem.produto === 'CASA' && ordem.lado === 'VENDA' &&
        titulos.find(({ id }) => id === (ordem.tituloId ?? Number(alvo)))
      return <article className="registro ordem-mercado" data-comparacao={comparacao.cor} key={ordem.id}>
        <strong>{ordem.contrapropostaDeId !== undefined && 'Contraproposta · '}{ordem.lado === 'COMPRA' ? 'Compra' : 'Venda'} · {produtos[ordem.produto]} · {nome(ordem.autorId)}</strong>
        <p>{ordem.produto !== 'PROPRIEDADE' && `${numeroDePainel(ordem.quantidade, 0)} × `}{dinheiroUnitario(anunciado)}
          {ordem.produto === 'CASA' && ' de tarifa por casa'}{ordemEmprestimo && ' de tarifa única'}</p>
        {ordem.produto === 'COTA' && <small>Total anunciado do lote · {dinheiro(valorLoteMercado(anunciado, ordem.quantidade))} antes do imposto</small>}
        {ordemEmprestimo && <p>Principal {dinheiro(ordem.adicional ?? 0)} por empréstimo · {ordem.jurosEmprestimoPercentual === undefined
          ? 'Ordem antiga. Republique com uma taxa fixa.'
          : `${ordem.lado === 'VENDA' ? 'Juros fixos' : 'Juros máximos'} de ${numeroDePainel(ordem.jurosEmprestimoPercentual, 10)}% por ${periodoJuros}`}</p>}
        {ordem.precoNoBalcaoCentavos !== undefined && <small>Tarifa obrigatória no aeroporto emissor · {dinheiro(negociado)} por passagem</small>}
        <div className="referencia-ordem">
          <strong>{comparacao.texto}</strong>
          {comparacao.referencia !== undefined && <span>{ordem.produto === 'CASA' ? 'Referência da tarifa' : 'Referência'} {dinheiroUnitario(comparacao.referencia)} por unidade · {comparacao.diferenca
            ? `${dinheiroUnitario(Math.abs(comparacao.diferenca))} ${comparacao.diferenca > 0 ? 'acima' : 'abaixo'}${comparacao.percentual}`
            : 'Mesmo preço'}</span>}
          {(ordem.acompanharReferencia || ordem.autorId === jogadorId) && ordem.proporcaoReferencia !== undefined &&
            <span>{ordem.acompanharReferencia ? 'Proporção fixada' : 'Proporção inicial'} · {numeroDePainel(ordem.proporcaoReferencia * 100, 2)}% da referência</span>}
          {comparacao.limite && <span>O preço atingiu o teto monetário do jogo.</span>}
          {ordem.acompanharReferencia && (comparacao.referencia ?? 0) <= 0 && <span>Reajuste aguardando uma referência positiva.</span>}
        </div>
        <p>{[nomeTitulo(ordem.tituloId), nomeTitulo(ordem.companhiaId),
          ordem.nivelCasa ? `Nível N${ordem.nivelCasa}` : '',
          ordem.categoriaVoo ? `Categoria ${ordem.categoriaVoo} · ${categoriasPassagem[ordem.categoriaVoo]}` : '',
          ordem.adicional && !ordemEmprestimo ? `${ordem.produto === 'SEGURO'
            ? ordem.modalidadeSeguro === 'EXCEDENTE' ? 'Cobertura acima de ' : 'Cobertura até ' : ''}${dinheiro(ordem.adicional)}` : '',
          ordem.destinatarios?.length ? ordem.destinatarios.map(nome).join(', ') : 'Pública'].filter(Boolean).join(' · ')}</p>
        {ordem.autorId === jogadorId && ordem.rodadaElegivelMulta !== undefined && ordem.justo !== undefined &&
          <small>{!ordem.justo ? 'Preço acima do limite para reduzir a multa' :
            (estado.turno?.rodada ?? 0) < ordem.rodadaElegivelMulta
              ? `Pode reduzir a multa a partir do fechamento da rodada ${ordem.rodadaElegivelMulta}`
              : 'Conta para reduzir a multa no próximo fechamento se o preço continuar justo'}</small>}
        {ordem.autorId === jogadorId && !ordemEmprestimo &&
          (ordem.proporcaoReferencia !== undefined || (ordem.precoReferenciaCentavos ?? 0) > 0) &&
          <label className="check" title="Ao desativar, a ordem volta ao preço-base publicado.">
            <input type="checkbox" checked={ordem.acompanharReferencia === true} disabled={travado}
              onChange={(e) => void executar({ tipo: 'ACOMPANHAR_REFERENCIA', ordemId: ordem.id, acompanhar: e.target.checked })} />
            Reajustar pela referência
          </label>}
        {ordem.autorId === jogadorId ? <button disabled={travado} onClick={() => void executar({ tipo: 'CANCELAR_ORDEM', ordemId: ordem.id })}>Cancelar</button>
          : ordem.podeNegociar && <button disabled={travado} onClick={() => {
            setEscolhida(ordem.id)
            setCotacaoVista(negociado)
            setLote(ordem.produto === 'COTA' ? ordem.quantidade : 1)
            setAlvo('')
            setJurosNaNegociacao(jurosMaximos === undefined ? '' : String(jurosMaximos))
          }}>Negociar</button>}
        {ordem.autorId !== jogadorId && <button type="button" disabled={travado}
          onClick={() => abrirContraproposta(ordem)}>Contrapropor</button>}
        {escolhida === ordem.id && <form onSubmit={async (e) => {
          e.preventDefault()
          if (!alvoValido || cotacaoMudou) return
          if (await executar({ tipo: 'NEGOCIAR', ordemId: ordem.id, precoUnitarioConfirmado: cotacaoVista, quantidade: lote, tituloId: alvo ? Number(alvo) : undefined,
            jurosEmprestimoPercentual: jurosMaximos === undefined ? undefined : Number(jurosNaNegociacao) })) setEscolhida(null)
        }}>
          {ordem.produto === 'PROPRIEDADE' ? <p>Transferência de controle · {dinheiro(valorLoteMercado(negociado, 1))} antes do imposto</p> :
            <label>Quantidade<input type="number" required min="1" max={ordem.produto === 'SEGURO' ? 1 : ordem.quantidade} value={lote}
              onChange={(e) => setLote(e.target.valueAsNumber || 0)} /></label>}
          {jurosMaximos !== undefined && <label>Taxa fixa de juros (% por {periodoJuros})
            <input type="number" required min="0" max={jurosMaximos} step="any" value={jurosNaNegociacao}
              onChange={(e) => setJurosNaNegociacao(e.target.value)} />
          </label>}
          {ordemEmprestimo && <p>Principal {dinheiro((ordem.adicional ?? 0) * lote)} · Dívida inicial {dinheiro((ordem.adicional ?? 0) * lote + valorLoteMercado(negociado, lote))}</p>}
          {exigeAlvo && <SelecionarTitulo rotulo="Propriedade do serviço" catalogo={catalogo} opcoes={alvosDaOrdem}
            selecionado={Number(alvo)} escolher={(item) => setAlvo(String(item.id))} travado={travado} />}
          {['COTA', 'VOO', 'ATAQUE', 'DEFESA', 'DADO', 'DEMOLICAO', 'SEGURO', 'MAIS_UM', 'MENOS_UM'].includes(ordem.produto) && <p>
            Total do lote · {dinheiro(valorLoteMercado(negociado, lote))} antes do imposto
            {ordem.precoNoBalcaoCentavos !== undefined && ' · Tarifa de balcão'}</p>}
          {imovelDaOrdem && ordem.nivelCasa && <PreviaConstrucao {...{ estado, jogadorId }} titulo={imovelDaOrdem}
            quantidade={lote} nivel={ordem.nivelCasa} custo={valorLoteMercado(precoServicoCompanhia(
              'CASA', negociado, indice, ordem.nivelCasa, imovelDaOrdem.valorCentavos, false, estado.configuracao).precoUnitario, lote)} />}
          {cotacaoMudou ? <button key="rever" type="button" disabled={travado} onClick={e => {
            e.preventDefault()
            setCotacaoVista(negociado)
          }}>
            Rever cotação atualizada
          </button> : <button key="confirmar" type="submit" disabled={travado || !alvoValido}>Confirmar negociação</button>}
        </form>}
      </article>
    })}
  </section>
}
