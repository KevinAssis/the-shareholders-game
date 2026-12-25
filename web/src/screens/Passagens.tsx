import { useState } from 'react'
import { categoriasPassagem, origemAceitaPeloBilhete, type AcaoPartida, type Bilhete, type EstadoPartida,
  type Titulo, type TituloBase } from '@core'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { nomeCasa, useFormatosNumericos } from './formatos.ts'

export function dadosDeVoo(estado: EstadoPartida, titulos: Titulo[], bases: Map<number, TituloBase>, jogadorId: number) {
  const posicao = estado.jogadores.find(({ id }) => id === jogadorId)?.posicao ?? 0
  const origemId = titulos[posicao]?.id
  const aeroportos = new Map(titulos.flatMap((titulo, indice) => {
    const base = bases.get(titulo.tituloBaseId)
    return base?.tipo === 'COMPANHIA' && base.subtipo === 'AVIACAO'
      ? [[titulo.id, `${nomeCasa(base)} · Casa ${indice + 1}`] as const] : []
  }))
  const destinos = [...aeroportos].filter(([id]) => id !== origemId)
  const turno = estado.turno
  const impedimento = !turno ? 'Voo indisponível nesta partida' :
    estado.carteira.detido ? 'Disponível após a detenção' :
    turno.jogadorId !== jogadorId ? 'Disponível na sua jogada' :
    turno.cumpriuDetencao ? 'Disponível na sua próxima jogada' :
    turno.fase === 'AJUSTE' ? 'Disponível após decidir o direito de movimento' :
    turno.fase === 'CAMINHO' ? 'Disponível após concluir o trajeto' :
    turno.vooUsado ? 'Você já voou nesta jogada' :
    !destinos.length ? 'Nenhum aeroporto de destino a partir daqui' : undefined
  return { aeroportos, destinos, origemId, impedimento }
}

export function Passagens({ estado, titulos, bases, jogadorId, travado, executar, exibirVazio = false }: {
  estado: EstadoPartida
  titulos: Titulo[]
  bases: Map<number, TituloBase>
  jogadorId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
  exibirVazio?: boolean
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [escolhido, setEscolhido] = useState<number>()
  const { aeroportos, destinos, origemId, impedimento } = dadosDeVoo(estado, titulos, bases, jogadorId)
  const destino = destinos.find(([id]) => id === escolhido)?.[0] ?? destinos[0]?.[0]
  const tarifa = origemId === undefined ? undefined : estado.tarifasPassagem?.[origemId]?.[1]
  const vooImediato = !impedimento && tarifa !== undefined && origemId !== undefined && aeroportos.has(origemId)
  const grupos = new Map<string, { bilhete: Bilhete; passagem: number; quantidade: number }>()
  estado.carteira.bilhetes?.forEach((bilhete, passagem) => {
    const chave = `${bilhete.companhiaId}:${bilhete.categoria}`
    const grupo = grupos.get(chave)
    if (grupo) grupo.quantidade++
    else grupos.set(chave, { bilhete, passagem, quantidade: 1 })
  })
  if (!exibirVazio && !vooImediato && !grupos.size) return null

  return <section className="passagens-aereas">
    <h3>Passagens aéreas</h3>
    {!grupos.size && !vooImediato && <p>Nenhuma passagem disponível.</p>}
    {destino !== undefined && (grupos.size > 0 || vooImediato) && <SelecionarTitulo rotulo="Aeroporto de destino"
      catalogo={{ bases, jogadores: estado.jogadores, jogadorId,
        cotacoes: new Map(estado.cotacoes?.map((cotacao) => [cotacao.tituloId, cotacao])) }}
      opcoes={titulos.filter(({ id }) => id !== origemId && aeroportos.has(id))}
      selecionado={destino} escolher={(titulo) => setEscolhido(titulo.id)} travado={travado} />}
    {grupos.size > 0 && <ul>{[...grupos].map(([chave, { bilhete, passagem, quantidade }]) => {
      const emissor = aeroportos.get(bilhete.companhiaId) ?? `Aeroporto #${bilhete.companhiaId}`
      const motivo = !origemAceitaPeloBilhete(bilhete, origemId) ? `Embarque em ${emissor}` : impedimento
      return <li key={chave}>
        <strong>{numeroDePainel(quantidade, 0)} × Categoria {bilhete.categoria}</strong>
        <small>{categoriasPassagem[bilhete.categoria]} · {emissor}</small>
        {motivo ? <small>{motivo}</small> : destino !== undefined && <button type="button" disabled={travado}
          onClick={() => void executar({ tipo: 'USAR_PASSAGEM', passagem, tituloId: destino })}>
          Usar passagem {bilhete.categoria === 3 && estado.turno?.fase === 'DADO' && 'e dispensar os dados'}
        </button>}
      </li>
    })}</ul>}
    {vooImediato && destino !== undefined && <>
      <button type="button" disabled={travado}
        onClick={() => void executar({ tipo: 'VOAR', tituloId: destino })}>
        Comprar voo imediato · {dinheiro(tarifa.totalCentavos)}
      </button>
      <small>Tarifa {dinheiro(tarifa.precoCentavos)} · Imposto {dinheiro(tarifa.impostoCentavos)}
        {!!tarifa.parcelaPropriaCentavos && <> · Abatimento pelas suas cotas {dinheiro(tarifa.parcelaPropriaCentavos)}</>}
      </small>
    </>}
  </section>
}
