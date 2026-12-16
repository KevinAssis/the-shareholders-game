import type { NivelBot } from '@core'

interface GrupoBots {
  rotulo: string
  niveis: NivelBot[]
}

export function indicacoesBots(quantidade?: number) {
  const pequeno = quantidade !== undefined && quantidade <= 112
  const enorme = quantidade !== undefined && quantidade >= 400
  const competitivos: NivelBot[] = pequeno ? ['FOCO_TITULOS', 'HIBRIDO']
    : ['FOCO_TITULOS', 'ESTRATEGISTA', enorme ? 'RETORNO' : 'NEGOCIADOR']
  const alternativos: NivelBot[] = ['ESTRATEGISTA', 'RETORNO', 'PLANEJADOR', 'HIBRIDO']
  const grupos: GrupoBots[] = [
    { rotulo: 'Recomendados para competir', niveis: competitivos },
    ...(!competitivos.includes('NEGOCIADOR') ? [{ rotulo: 'Liquidez e trocas de cotas', niveis: ['NEGOCIADOR'] as NivelBot[] }] : []),
    { rotulo: 'Rotas e investimentos', niveis: alternativos.filter(n => !competitivos.includes(n)) },
  ]
  const dica = pequeno
    ? 'Proprietário e Híbrido se destacaram em mesas de quatro bots com 32 ou 58 títulos.'
    : enorme
      ? 'Em tabuleiros enormes, esses três venceram 375 das 576 partidas com 12 bots e 400 a 1.500 títulos.'
      : 'Em tabuleiros grandes, esses três venceram 94 das 144 partidas com 12 bots e 166, 200 ou 300 títulos.'
  return { competitivos, grupos, dica }
}

export const outrosBots: NivelBot[] = ['INVESTIDOR', 'EXPANSAO', 'OBRAS', 'PRUDENTE', 'ESTRATEGICO', 'BASICO']
