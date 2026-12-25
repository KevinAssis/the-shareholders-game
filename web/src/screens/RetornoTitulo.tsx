import { useState } from 'react'
import { calcularAluguel, bloqueiaCasasDoBancoPorCompanhia, contagemCasas, cotasDoTitulo, cotasPorTitulo,
  niveisCasas, pesoCasasAluguel, pesoNivelAluguel, precoServicoCompanhia, escolherBalcao, servicosDeCompanhia, valorLiquidacaoPeloCusto,
  type EstadoPartida, type NivelCasa, type Titulo, type TituloBase } from '@core'
import { useFormatosNumericos } from './formatos.ts'

export function RetornoTitulo({ titulo, estado, titulos, bases, meuId, abertoInicial = false }: {
  titulo: Titulo
  estado: EstadoPartida
  titulos: Titulo[]
  bases: Map<number, TituloBase>
  meuId: number
  abertoInicial?: boolean
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [nivel, setNivel] = useState<NivelCasa>(1)
  const [quantidade, setQuantidade] = useState(1)
  const [aberto, setAberto] = useState(abertoInicial)
  const indice = estado.economia?.indice ?? 1
  const configuracao = estado.configuracao
  const historico = titulo.historico
  const tipo = bases.get(titulo.tituloBaseId)?.tipo
  const imovel = tipo === 'CIDADE' || tipo === 'PAIS'
  const cotas = cotasDoTitulo(titulo)
  const minhasCotas = cotas[meuId] ?? 0
  const investimento = historico?.porJogador[meuId]
  const participantes = new Set([...Object.keys(cotas), ...Object.keys(historico?.porJogador ?? {})])
  const cotacao = estado.cotacoes?.find((item) => item.tituloId === titulo.id)
  const recuperacao = configuracao?.liquidarObrasPorCusto && imovel
    ? valorLiquidacaoPeloCusto(titulo, indice, configuracao) : undefined

  let projecao
  if (aberto && imovel) {
    const peso = pesoCasasAluguel(titulo, configuracao)
    const olimpico = estado.olimpiadas?.tituloId === titulo.id ? 1 + estado.olimpiadas.bonus / 100 : 1
    const calcular = (total: number) => calcularAluguel(titulo.valorCentavos, total, configuracao, indice, cotacao?.bonusCor ?? 1, olimpico)
    const previsto = calcular(peso + pesoNivelAluguel(nivel, configuracao) * quantidade)
    const atual = calcular(peso)
    const ganho = previsto - atual
    const parcela = ganho * minhasCotas / cotasPorTitulo
    const construtoras = titulos.filter((item) => {
      const base = bases.get(item.tituloBaseId)
      return base?.tipo === 'COMPANHIA' && base.subtipo === 'CONSTRUCAO' && item.nivel === nivel
    })
    const propria = escolherBalcao(construtoras, meuId, configuracao)
    const ativa = construtoras.find((item) => item.jogadorId !== null)
    const tarifaBase = (item?: Titulo) => item?.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao
    const obraAvulsa = precoServicoCompanhia('CASA', tarifaBase(ativa ?? construtoras[0]) * indice, indice, nivel, titulo.valorCentavos, true, configuracao).precoUnitario
    const tarifaObra = (tarifaCentavos: number) => precoServicoCompanhia(
      'CASA', tarifaCentavos, indice, nivel, titulo.valorCentavos, false, configuracao).precoUnitario
    const custos = (estado.ordens ?? []).flatMap((ordem) => ordem.produto === 'CASA' && ordem.lado === 'VENDA' &&
      ordem.nivelCasa === nivel && ordem.quantidade >= quantidade && ordem.autorId !== meuId &&
      (ordem.tituloId === undefined || ordem.tituloId === titulo.id)
      ? [tarifaObra(ordem.precoAtualCentavos ?? ordem.precoCentavos)] : [])
    if (propria) custos.push(precoServicoCompanhia('CASA', tarifaBase(propria) * indice, indice, nivel, titulo.valorCentavos, true, configuracao).precoUnitario)
    else if (!ativa || !bloqueiaCasasDoBancoPorCompanhia(configuracao)) custos.push(obraAvulsa)
    const total = custos.length ? Math.round(Math.min(...custos) * quantidade) : undefined
    projecao = { previsto, ganho, parcela, total }
  }

  if (!configuracao?.acompanharTitulos && recuperacao === undefined) return null

  return <details className="retorno-titulo" open={aberto} onToggle={(event) => setAberto(event.currentTarget.open)}>
    <summary>Histórico e retorno</summary>
    {aberto && <>
      {configuracao?.acompanharTitulos && <>
        <p>{numeroDePainel(historico?.chegadas ?? 0)} chegadas · {Object.keys(historico?.visitantes ?? {}).length} jogadores distintos</p>
        {imovel && <p>Aluguéis cobrados {dinheiro(historico?.alugueisCentavos ?? 0)} · Quitados {dinheiro(historico?.alugueisPagosCentavos ?? 0)}
          {' · '}Obras contratadas {dinheiro(historico?.obrasCentavos ?? 0)}</p>}
        <p>Receitas atribuídas {dinheiro(historico?.receitasCentavos ?? 0)}
          {investimento && <> · Seu investimento {dinheiro(investimento.investimentosCentavos)}
            {' · '}Seu retorno registrado {dinheiro(investimento.receitasCentavos + investimento.vendasCentavos)}</>}
        </p>
        {participantes.size > 0 && <details open={abertoInicial}><summary>Exibir por jogador</summary>
          <ul>{[...participantes].map((id) => {
            const dados = historico?.porJogador[+id]
            return <li key={id}><strong>{estado.jogadores.find((pessoa) => pessoa.id === +id)?.nome ?? `Jogador #${id}`}</strong>
              {' · '}{numeroDePainel((cotas[+id] ?? 0) / 10)}% das cotas · Investiu {dinheiro(dados?.investimentosCentavos ?? 0)}
              {' · '}Receitas atribuídas {dinheiro(dados?.receitasCentavos ?? 0)}
              {' · '}Aluguéis quitados {dinheiro(dados?.alugueisPagosCentavos ?? 0)} · Vendas e revendas {dinheiro(dados?.vendasCentavos ?? 0)}
            </li>
          })}</ul>
        </details>}
        {projecao && <>
          <h3>Simular uma obra</h3>
          <div className="campos">
            <label>Nível<select value={nivel} onChange={(e) => setNivel(Number(e.target.value) as NivelCasa)}>
              {niveisCasas.map((item) => <option key={item} value={item}>N{item}</option>)}
            </select></label>
            <label>Casas<input type="number" min="1" max={Number.MAX_SAFE_INTEGER} step="1" value={quantidade}
              onChange={(e) => setQuantidade(Math.max(1, Math.trunc(e.target.valueAsNumber || 1)))} /></label>
          </div>
          <p>{numeroDePainel(contagemCasas(titulo)[nivel - 1], 0)} casas N{nivel} instaladas · Aluguel projetado {dinheiro(projecao.previsto)}
            {' · '}Aumento {dinheiro(projecao.ganho)} por cobrança.</p>
          <p>{projecao.total === undefined ? 'Sem preço disponível para esse lote no banco ou nas ordens de venda visíveis.' :
            `Custo estimado ${dinheiro(projecao.total)} antes do imposto.`}
            {minhasCotas > 0 && <> Sua parte do aumento {dinheiro(projecao.parcela)} por cobrança
              {projecao.total !== undefined && projecao.parcela > 0 &&
                ` · Cerca de ${numeroDePainel(Math.ceil(projecao.total / projecao.parcela))} cobranças para recuperar o custo com suas cotas`}.</>}
          </p>
        </>}
      </>}
      {recuperacao !== undefined && <p>Venda ao banco na liquidação, ao índice atual · {dinheiro(recuperacao)} pelo título inteiro
        {minhasCotas > 0 && <> · {dinheiro(Math.round(recuperacao * minhasCotas / cotasPorTitulo))} pelas suas cotas</>}.</p>}
    </>}
  </details>
}
