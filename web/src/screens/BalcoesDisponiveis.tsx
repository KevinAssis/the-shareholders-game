import { useMemo } from 'react'
import { companhiasComCompraDireta, cotasDoTitulo, podeAcessarBalcao, podeComprarDaCompanhia, servicosDeCompanhia,
  type AcaoPartida, type EstadoPartida, type SubtipoTitulo } from '@core'
import { BalcaoCompanhia } from './BalcaoCompanhia.tsx'
import type { CatalogoSelecao } from './ListaTitulos.tsx'
import { nomeCasa, useFormatosNumericos } from './formatos.ts'

const produtos = new Map<SubtipoTitulo, string[]>([
  ['COMBUSTIVEL', ['Aluguel de dois dados']],
  ['AVIACAO', ['Passagens aéreas']],
  ['SEGURO', ['Seguro de aluguel']],
])
for (const servico of Object.values(servicosDeCompanhia)) {
  produtos.set(servico.companhia, [...(produtos.get(servico.companhia) ?? []), servico.nome])
}

export function BalcoesDisponiveis({ estado, catalogo, travado, executar }: {
  estado: EstadoPartida
  catalogo: CatalogoSelecao
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const { numeroDePainel } = useFormatosNumericos()
  const { bases, jogadorId } = catalogo
  const { configuracao, acoesDaVisita, carteira } = estado
  const balcoes = useMemo(() => (estado.titulos ?? []).flatMap((companhia) => {
    const base = bases.get(companhia.tituloBaseId)
    if (base?.tipo !== 'COMPANHIA') return []
    const local = acoesDaVisita?.tituloId === companhia.id && acoesDaVisita.balcao === base.subtipo
    const remoto = companhiasComCompraDireta.has(base.subtipo) && podeAcessarBalcao(companhia, jogadorId, configuracao)
    return local || remoto ? [{ companhia, tipo: base.subtipo, local, remoto }] : []
  }).sort((a, b) => Number(b.local) - Number(a.local)), [estado.titulos, acoesDaVisita, bases, jogadorId, configuracao])
  const propriedades = useMemo(() => (estado.titulos ?? []).filter((titulo) => {
    const tipo = bases.get(titulo.tituloBaseId)?.tipo
    return titulo.jogadorId === jogadorId && (tipo === 'CIDADE' || tipo === 'PAIS')
  }), [estado.titulos, bases, jogadorId])
  const aeroportos = (estado.titulos ?? []).filter((titulo) => {
    const base = bases.get(titulo.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'AVIACAO'
  }).length

  if (estado.placar) return null
  return <section className="painel">
    <h2>Balcões disponíveis</h2>
    {balcoes.length > 0 && <p>Nas compras rateadas, sua parcela é abatida na cobrança. A tarifa anunciada mostra o valor antes do abatimento e do imposto.</p>}
    {balcoes.length ? <div className="cards-titulos">{balcoes.map(({ companhia, tipo, local, remoto }) => {
      const parcela = cotasDoTitulo(companhia)[jogadorId] ?? 0
      const acesso = local ? 'Na casa em que você está' : podeComprarDaCompanhia(companhia, jogadorId) ?
        'Pelo controle ou operação da companhia' : `Por cotas · ${numeroDePainel(parcela)} cotas`
      let ofertas = produtos.get(tipo) ?? []
      if (tipo === 'COMBUSTIVEL') {
        if (!remoto && carteira.ofertasUsadas) ofertas = []
        if (configuracao?.direitosMovimento) ofertas = [...ofertas, 'Direitos +1 e −1']
      }
      return <article className="registro" key={companhia.id}>
        <strong>{nomeCasa(bases.get(companhia.tituloBaseId), companhia.nivel)} · {companhia.posX + 1}, {companhia.posY + 1}</strong>
        <small>{acesso}{local && remoto && ' · também disponível à distância'}</small>
        <p>{ofertas.join(' · ')}</p>
        <BalcaoCompanhia {...{ companhia, tipo, bases, catalogo, propriedades, travado, executar, configuracao, estado }}
          compraDireta={remoto} indice={estado.economia?.indice ?? 1} temOutroAeroporto={aeroportos > 1}
          ofertaUsada={carteira.ofertasUsadas} tarifas={estado.tarifasPassagem?.[companhia.id]}
          seguroAtivo={estado.seguros.some((seguro) => seguro.seguradoId === jogadorId && seguro.aceita)} />
      </article>
    })}</div> : <p>Você não tem balcões disponíveis agora.</p>}
  </section>
}
