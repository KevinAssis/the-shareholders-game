import type { ResultadoProvavel } from './avancado'
import { direcoesDoGrafo } from './rotasBot'
import type { Titulo, TituloBase } from './types'

export type DestinoPrevistoDado = ResultadoProvavel & {
  detencao?: boolean
  estimativaEscolhaIgual?: true
}

export interface PrevisaoDestinosDado {
  /** Previsão exata até o próximo cruzamento controlado, como no preview do turno. */
  destinos: DestinoPrevistoDado[]
  /** Continua cruzamentos controlados pela hipótese explícita de escolhas equiprováveis. */
  destinosAposEscolhas: DestinoPrevistoDado[]
  probabilidadeDeDupla: number
  probabilidadeDeDetencao: number
  hipoteseEscolhaIgual: boolean
}

export interface OpcoesPrevisaoDado {
  bases?: readonly TituloBase[]
  duplas?: number
  detido?: boolean
}

interface EstadoRota {
  posicao: number
  anterior?: number
  probabilidade: number
  estimada: boolean
}

interface ResultadoRota extends DestinoPrevistoDado {}

function adicionar(mapa: Map<string, ResultadoRota>, resultado: ResultadoRota, consolidar = false) {
  const chave = `${resultado.posicao}:${resultado.passosParaEscolher ?? 0}:${!consolidar && resultado.estimativaEscolhaIgual ? 1 : 0}`
  const atual = mapa.get(chave)
  if (atual) {
    atual.probabilidade += resultado.probabilidade
    if (resultado.estimativaEscolhaIgual) atual.estimativaEscolhaIgual = true
  }
  else mapa.set(chave, resultado)
}

function preverRotas(titulos: readonly Titulo[], vizinhos: readonly number[][], posicao: number,
  anterior: number | undefined, jogadorId: number, pesos: ReadonlyMap<number, number>, detencoes: ReadonlySet<number>,
  estimarEscolhas: boolean): ResultadoRota[] {
  let camada: EstadoRota[] = [{ posicao, anterior, probabilidade: 1, estimada: false }]
  const resultados = new Map<string, ResultadoRota>()
  const maximo = Math.max(0, ...pesos.keys())
  for (let feitos = 0; feitos <= maximo && camada.length; feitos++) {
    const proxima = new Map<string, EstadoRota>()
    for (const estado of camada) {
      const marcador = estado.estimada ? { estimativaEscolhaIgual: true as const } : {}
      const peso = pesos.get(feitos) ?? 0
      if (peso) adicionar(resultados, { posicao: estado.posicao, probabilidade: estado.probabilidade * peso,
        ...(detencoes.has(estado.posicao) ? { detencao: true } : {}), ...marcador }, estimarEscolhas)
      if (feitos === maximo) continue
      const { manual, opcoes } = direcoesDoGrafo(vizinhos[estado.posicao],
        titulos[estado.posicao].jogadorId === jogadorId, estado.anterior)
      if (!opcoes.length || (manual && opcoes.length > 1 && !estimarEscolhas)) {
        for (const [passos, chance] of pesos) if (passos > feitos && chance) {
          adicionar(resultados, { posicao: estado.posicao, probabilidade: estado.probabilidade * chance,
            passosParaEscolher: passos - feitos,
            ...(opcoes.length && detencoes.has(estado.posicao) ? { detencao: true } : {}), ...marcador }, estimarEscolhas)
        }
        continue
      }
      const estimada = estado.estimada || manual && opcoes.length > 1
      const chance = estado.probabilidade / opcoes.length
      for (const destino of opcoes) {
        const chave = `${destino}:${estado.posicao}:${estimada ? 1 : 0}`
        const previa = proxima.get(chave)
        if (previa) previa.probabilidade += chance
        else proxima.set(chave, { posicao: destino, anterior: estado.posicao, probabilidade: chance, estimada })
      }
    }
    camada = [...proxima.values()]
  }
  return [...resultados.values()]
}

/**
 * Distribuição determinística dos destinos após dois dados com o mesmo número de faces.
 * A chamada representa um cenário condicional: ajuste -1, 0 ou +1. Para comparar
 * as opções após ver os dados, chame separadamente para cada ajuste disponível.
 */
export function preverDestinosDado(titulos: readonly Titulo[], posicao: number, anterior: number | undefined,
  jogadorId: number, faces: number, ajuste: -1 | 0 | 1 = 0, opcoes: OpcoesPrevisaoDado = {}): PrevisaoDestinosDado {
  const vazio: PrevisaoDestinosDado = { destinos: [], destinosAposEscolhas: [], probabilidadeDeDupla: 0,
    probabilidadeDeDetencao: 0, hipoteseEscolhaIgual: false }
  if (!Number.isInteger(faces) || faces < 1 || !Number.isInteger(posicao) || !titulos[posicao]) return vazio
  if (opcoes.detido) return { ...vazio, destinos: [{ posicao, probabilidade: 1, detencao: true }],
    destinosAposEscolhas: [{ posicao, probabilidade: 1, detencao: true }] }

  const porCoordenada = new Map(titulos.map(({ posX, posY }, i) => [`${posX},${posY}`, i]))
  const vizinhos = titulos.map(({ posX, posY }) =>
    [[posX + 1, posY], [posX - 1, posY], [posX, posY + 1], [posX, posY - 1]]
      .map(([x, y]) => porCoordenada.get(`${x},${y}`)).filter((i): i is number => i !== undefined))
  const basesDetencao = new Set((opcoes.bases ?? []).filter(base => 'subtipo' in base && base.subtipo === 'DETENCAO').map(base => base.id))
  const detencoes = new Set(titulos.flatMap((titulo, i) => basesDetencao.has(titulo.tituloBaseId) ? [i] : []))
  const contagemSomas = new Map<number, number>()
  for (let a = 1; a <= faces; a++) for (let b = 1; b <= faces; b++) contagemSomas.set(a + b, (contagemSomas.get(a + b) ?? 0) + 1)

  const exatos = new Map<string, ResultadoRota>()
  const estimados = new Map<string, ResultadoRota>()
  const totalResultados = faces * faces
  const terceiraDupla = (opcoes.duplas ?? 0) >= 2
  const probabilidadeDeDupla = 1 / faces
  let probabilidadeDeDetencao = 0
  let hipoteseEscolhaIgual = false

  const pesos = new Map<number, number>()
  for (const [soma, contagem] of contagemSomas) {
    const dupla = soma % 2 === 0 && soma / 2 >= 1 && soma / 2 <= faces
    const enviaParaDetencao = dupla && terceiraDupla
    const contagemMovimento = contagem - Number(enviaParaDetencao)
    const peso = contagemMovimento / totalResultados
    if (enviaParaDetencao) {
      const chance = 1 / totalResultados
      probabilidadeDeDetencao += chance
      if (detencoes.size) for (const destino of detencoes) {
        adicionar(exatos, { posicao: destino, probabilidade: chance / detencoes.size, detencao: true })
        adicionar(estimados, { posicao: destino, probabilidade: chance / detencoes.size, detencao: true }, true)
      }
    }
    if (peso) pesos.set(soma + ajuste, peso)
  }
  for (const resultado of preverRotas(titulos, vizinhos, posicao, anterior, jogadorId, pesos, detencoes, false)) {
    adicionar(exatos, resultado)
    if (resultado.detencao) probabilidadeDeDetencao += resultado.probabilidade
  }
  for (const resultado of preverRotas(titulos, vizinhos, posicao, anterior, jogadorId, pesos, detencoes, true)) {
    adicionar(estimados, resultado, true)
    if (resultado.estimativaEscolhaIgual) hipoteseEscolhaIgual = true
  }

  const ordenar = (a: ResultadoRota, b: ResultadoRota) =>
    b.probabilidade - a.probabilidade || a.posicao - b.posicao || (a.passosParaEscolher ?? 0) - (b.passosParaEscolher ?? 0)
  return { destinos: [...exatos.values()].sort(ordenar), destinosAposEscolhas: [...estimados.values()].sort(ordenar),
    probabilidadeDeDupla, probabilidadeDeDetencao, hipoteseEscolhaIgual }
}
