import { useState, type FormEvent } from 'react'
import { categoriasPassagem, companhiasComCompraDireta, configuracaoPadrao, contagemCasas, cotacaoPorReferencia, desvioPrecoMercado, ehDireitoMovimento, quemOpera, podeAcessarBalcao, tarifaDireitoMovimento,
  limiteValorCentavos, niveisCasas, precoPassagem, precoPassagemMercado, precoReferenciaMercado, precoServicoCompanhia,
  tarifaPadraoAeroporto, tarifaReferenciaConstrucao,
  periodosJuros, precosMercado, prioridadesMercado, regrasMercadoPadrao, valorLoteMercado,
  type AcaoPartida, type EstadoPartida, type NivelCasa, type Ordem, type Produto, type TituloBase } from '@core'
import { centavos, centavosUnitarios, dinheiro, dinheiroUnitario, nomeCasa, numeroDePainel, precoParaCampo } from './formatos.ts'
import { BalcaoCompanhia } from './BalcaoCompanhia.tsx'

const produtos: Record<Produto, string> = {
  COTA: 'Cotas', PROPRIEDADE: 'Propriedade do título', DADO: 'Dados', CASA: 'Construção', DEMOLICAO: 'Demolição', DEFESA: 'Defesas',
  ATAQUE: 'Ataques', VOO: 'Passagens', SEGURO: 'Seguro de aluguel', EMPRESTIMO: 'Empréstimo', MAIS_UM: 'Direito de movimento +1', MENOS_UM: 'Direito de movimento −1',
}
const fornecedores = { MAIS_UM: 'COMBUSTIVEL', MENOS_UM: 'COMBUSTIVEL', DADO: 'COMBUSTIVEL', CASA: 'CONSTRUCAO', DEMOLICAO: 'CONSTRUCAO',
  DEFESA: 'DEFESA', ATAQUE: 'ATAQUE', VOO: 'AVIACAO', SEGURO: 'SEGURO' } as const

function compararOrdem(ordem: Ordem, jogadorId: number, margem: number) {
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
  const [jurosEmprestimo, setJurosEmprestimo] = useState('')
  const [jurosNaNegociacao, setJurosNaNegociacao] = useState('')
  const [categoriaEscolhida, setCategoria] = useState<1 | 2 | 3>(1)
  const [nivelCasa, setNivelCasa] = useState<NivelCasa>(1)
  const [escolhida, setEscolhida] = useState<number | null>(null)
  const [lote, setLote] = useState(1)
  const [alvo, setAlvo] = useState('')
  const [companhiaBanco, setCompanhiaBanco] = useState<number>()
  const regras = estado.configuracao?.mercado ?? regrasMercadoPadrao
  const periodoJuros = periodosJuros[estado.economia?.periodicidadeJuros ?? estado.configuracao?.periodicidadeJuros ?? 'RODADA'].toLowerCase()
  const titulos = estado.titulos ?? []
  const aeroportos = titulos.filter((titulo) => {
    const base = bases.get(titulo.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'AVIACAO'
  })
  const temOutroAeroporto = aeroportos.length > 1
  const categoria = categoriaEscolhida === 1 && !temOutroAeroporto ? 2 : categoriaEscolhida
  const balcoes = titulos.flatMap((companhia) => {
    const base = bases.get(companhia.tituloBaseId)
    if (!podeAcessarBalcao(companhia, jogadorId, estado.configuracao) || base?.tipo !== 'COMPANHIA' ||
      !companhiasComCompraDireta.has(base.subtipo)) return []
    return [{ companhia, tipo: base.subtipo }]
  })
  const compraBanco = balcoes.find(({ companhia }) => companhia.id === companhiaBanco) ?? balcoes[0]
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

  function enviar(event: FormEvent) {
    event.preventDefault()
    if (!precoValido) return
    void executar({ tipo: 'ORDEM', oferta: {
      produto, lado, quantidade: loteUnitario ? 1 : quantidade, precoCentavos: precoUnitario,
      tituloId: precisaImovel ? Number(titulo) : undefined, companhiaId: fornecedor && empresa ? Number(empresa) : undefined,
      adicional: produto === 'SEGURO' || emprestimo ? centavos(adicional) : undefined,
      jurosEmprestimoPercentual: emprestimo ? Number(jurosEmprestimo) : undefined,
      categoriaVoo: produto === 'VOO' ? categoria : undefined, destinatarios,
      nivelCasa: comNivel && lado === 'COMPRA' ? nivelCasa : undefined,
      acompanharReferencia: podeAcompanhar && acompanharReferencia,
    } })
  }

  return <section className="painel mercado">
    <h2>Mercado</h2>
    <details><summary>Negociação automática</summary>
      <p>Ordens compatíveis são negociadas automaticamente se houver saldo para o valor e os impostos e se os bens ou serviços estiverem disponíveis. O restante fica em aberto.</p>
      <p>Prioridade · {prioridadesMercado[regras.prioridade]}<br />Preço-base · {precosMercado[regras.preco]}</p>
    </details>
    {compraBanco && <details><summary>Comprar no balcão à distância</summary>
      <p>Use a tarifa de balcão das companhias que você controla, opera ou nas quais tem a quantidade exigida de cotas.</p>
      {balcoes.length > 1 && <label>Companhia<select value={compraBanco.companhia.id}
        onChange={(e) => setCompanhiaBanco(Number(e.target.value))}>
        {balcoes.map(({ companhia }) => <option key={companhia.id} value={companhia.id}>
          {nomeTitulo(companhia.id)} · {companhia.posX + 1},{companhia.posY + 1}
        </option>)}
      </select></label>}
      <BalcaoCompanhia key={compraBanco.companhia.id} {...compraBanco} compraDireta propriedades={imoveis} bases={bases}
        indice={indice} travado={travado} executar={executar} ofertaUsada={false} temOutroAeroporto={temOutroAeroporto}
        seguroAtivo={estado.seguros.some((seguro) => seguro.seguradoId === jogadorId && seguro.aceita)}
        tarifas={estado.tarifasPassagem?.[compraBanco.companhia.id]} configuracao={estado.configuracao} />
    </details>}
    <form onSubmit={enviar}>
      <div className="campos">
        <label>Produto<select value={produto} onChange={(e) => {
          setProduto(e.target.value as Produto); setTitulo(''); setEmpresa(''); setPrecoManual(undefined); setAcompanharReferencia(false); setJurosEmprestimo('')
        }}>{Object.entries(produtos).filter(([chave]) => estado.configuracao?.direitosMovimento || !ehDireitoMovimento(chave)).map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}</select></label>
        <label>Ordem<select value={lado} onChange={(e) => {
          const setLado = negocioDoTitulo ? setLadoCotas : setLadoOutros
          setLado(e.target.value as typeof lado); setTitulo(''); setEmpresa(''); setAcompanharReferencia(false)
        }}><option value="COMPRA">Compra</option><option value="VENDA">Venda</option></select></label>
        <label>{emprestimo ? 'Tarifa única por empréstimo em R$' :
          produto === 'SEGURO' ? 'Prêmio por apólice em R$' : 'Preço-base unitário em R$'}<input required inputMode="decimal"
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
      {precisaImovel && <label>Título<select value={titulo} required onChange={(e) => setTitulo(e.target.value)}>
        <option value="">Selecione</option>
        {tituloOpcoes.map((item) => <option key={item.id} value={item.id}>{nomeCasa(bases.get(item.tituloBaseId), item.nivel)}
          {' · '}{item.posX + 1},{item.posY + 1}</option>)}
      </select></label>}
      {fornecedor && <label>Companhia<select value={empresa} required={lado === 'VENDA'} onChange={(e) => setEmpresa(e.target.value)}>
        <option value="">{lado === 'VENDA' ? 'Selecione sua companhia' : 'Qualquer fornecedor'}</option>
        {empresas.map((item) => <option key={item.id} value={item.id}>{nomeCasa(bases.get(item.tituloBaseId), item.nivel)} · {nome(item.jogadorId ?? undefined)}</option>)}
      </select></label>}
      {produto === 'SEGURO' && lado === 'VENDA' && !seguradoras.length && <p>Controle uma seguradora para oferecer apólices.</p>}
      {comNivel && lado === 'VENDA' && <p>O nível da oferta é o nível da construtora escolhida.</p>}
      {propriedade && <p>A negociação transfere o controle do título. Cada cotista conserva suas cotas e os rendimentos correspondentes.</p>}
      {produto === 'CASA' && tarifaBase !== undefined && <>
        <p>Referência da tarifa por casa · {dinheiro(Math.round(tarifaBase * indice))}.
          Ao executar a obra, soma-se à tarifa 5% do valor-base atualizado do imóvel por nível da casa.</p>
        {precoValido && <small>Tarifa anunciada por casa · {dinheiroUnitario(tarifaDaObra)}</small>}
        {alvoDaObra && precoValido && <p>Preço por casa no imóvel escolhido · {dinheiroUnitario(precoServicoCompanhia(
          'CASA', tarifaDaObra, indice, nivelCasa, alvoDaObra.valorCentavos, false).precoUnitario)} antes do imposto.</p>}
      </>}
      {(produto === 'SEGURO' || emprestimo) && <label>{produto === 'SEGURO' ? 'Cobertura em R$' : 'Principal por empréstimo em R$'}
        <input required inputMode="decimal" value={adicional} onChange={(e) => setAdicional(e.target.value)} /></label>}
      {emprestimo && <>
        <label>{lado === 'VENDA' ? 'Taxa fixa de juros' : 'Taxa máxima de juros'} (% por {periodoJuros})
          <input type="number" required min="0" step="any" value={jurosEmprestimo} onChange={(e) => setJurosEmprestimo(e.target.value)} />
        </label>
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
      {podeAcompanhar && <label className="check"><input type="checkbox" checked={acompanharReferencia}
        onChange={(e) => setAcompanharReferencia(e.target.checked)} />
        Reajustar preço automaticamente na proporção da referência
      </label>}
      <fieldset><legend>Destinatários da ordem</legend>
        <p>Sem seleção, a ordem é pública.</p>
        {estado.jogadores.filter((p) => p.id !== jogadorId).map((p) => <label className="check" key={p.id}>
          <input type="checkbox" checked={destinatarios.includes(p.id)} onChange={(e) => setDestinatarios(e.target.checked
            ? [...destinatarios, p.id] : destinatarios.filter((id) => id !== p.id))} />{p.nome}
        </label>)}
      </fieldset>
      <button className="primario" disabled={travado || !precoValido || (emprestimo && (!jurosEmprestimo || !centavos(adicional))) ||
        (produto === 'VOO' && !aeroportos.length)}>Publicar ordem</button>
    </form>
    <h3>Ordens disponíveis</h3>
    {!estado.ordens?.length && <p>Nenhuma ordem disponível.</p>}
    {!!estado.ordens?.length && <details><summary>Como ler os preços</summary>
      <p>Verde indica que o preço favorece seu lado da ordem e vermelho indica o contrário. Cinza indica a faixa de ±{numeroDePainel(margem)}% ou ausência de referência. O mercado compara os preços por unidade com suas casas decimais e arredonda o total do lote ao centavo. Um lote pago custa pelo menos R$ 0,01. Quando a passagem tem tarifa obrigatória, a comparação usa essa tarifa.</p>
    </details>}
    {estado.ordens?.map((ordem) => {
      const comparacao = compararOrdem(ordem, jogadorId, margem)
      const anunciado = ordem.precoAtualCentavos ?? ordem.precoCentavos
      const negociado = ordem.precoNoBalcaoCentavos ?? anunciado
      const ordemEmprestimo = ordem.produto === 'EMPRESTIMO'
      const jurosMaximos = ordemEmprestimo && ordem.lado === 'COMPRA' ? ordem.jurosEmprestimoPercentual : undefined
      const imovelDaOrdem = escolhida === ordem.id && ordem.produto === 'CASA' &&
        titulos.find(({ id }) => id === (ordem.tituloId ?? Number(alvo)))
      return <article className="registro ordem-mercado" data-comparacao={comparacao.cor} key={ordem.id}>
        <strong>{ordem.lado === 'COMPRA' ? 'Compra' : 'Venda'} · {produtos[ordem.produto]} · {nome(ordem.autorId)}</strong>
        <p>{ordem.produto !== 'PROPRIEDADE' && `${ordem.quantidade} × `}{dinheiroUnitario(anunciado)}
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
          ordem.adicional && !ordemEmprestimo ? dinheiro(ordem.adicional) : '',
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
            setLote(ordem.produto === 'COTA' ? ordem.quantidade : 1)
            setAlvo('')
            setJurosNaNegociacao(jurosMaximos === undefined ? '' : String(jurosMaximos))
          }}>Negociar</button>}
        {escolhida === ordem.id && <form onSubmit={async (e) => {
          e.preventDefault()
          if (await executar({ tipo: 'NEGOCIAR', ordemId: ordem.id, quantidade: lote, tituloId: alvo ? Number(alvo) : undefined,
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
          {ordem.lado === 'VENDA' && ['CASA', 'DEMOLICAO', 'DEFESA'].includes(ordem.produto) && !ordem.tituloId &&
            <label>Propriedade<select required value={alvo} onChange={(e) => setAlvo(e.target.value)}>
              <option value="">Selecione</option>{imoveis.filter((item) => ordem.produto !== 'DEMOLICAO' ||
                (ordem.nivelCasa === undefined ? item.casas : contagemCasas(item)[ordem.nivelCasa - 1]) >= lote)
                .map((item) => <option key={item.id} value={item.id}>{nomeCasa(bases.get(item.tituloBaseId))}</option>)}
            </select></label>}
          {['COTA', 'VOO', 'ATAQUE', 'DEFESA', 'DADO', 'DEMOLICAO', 'SEGURO', 'MAIS_UM', 'MENOS_UM'].includes(ordem.produto) && <p>
            Total do lote · {dinheiro(valorLoteMercado(negociado, lote))} antes do imposto
            {ordem.precoNoBalcaoCentavos !== undefined && ' · Tarifa de balcão'}</p>}
          {imovelDaOrdem && ordem.nivelCasa && <p>Total da obra · {dinheiro(valorLoteMercado(precoServicoCompanhia(
            'CASA', negociado, indice, ordem.nivelCasa, imovelDaOrdem.valorCentavos, false).precoUnitario, lote))} antes do imposto.</p>}
          <button disabled={travado}>Confirmar negociação</button>
        </form>}
      </article>
    })}
  </section>
}
