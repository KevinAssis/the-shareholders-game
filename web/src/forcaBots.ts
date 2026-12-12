import type { NivelBot } from '@core'

export const faixasDeForca = [
  { rotulo: 'Mais forte', niveis: ['HIBRIDO'] },
  { rotulo: 'Muito fortes', niveis: ['FOCO_TITULOS', 'PLANEJADOR'] },
  { rotulo: 'Forte', niveis: ['RETORNO'] },
  { rotulo: 'Intermediários', niveis: ['EXPANSAO', 'OBRAS'] },
  { rotulo: 'Especialistas de mercado', niveis: ['INVESTIDOR', 'NEGOCIADOR', 'PRUDENTE'] },
  { rotulo: 'Inicial', niveis: ['ESTRATEGICO'] },
  { rotulo: 'Básico', niveis: ['BASICO'] },
] as const satisfies readonly { rotulo: string; niveis: readonly NivelBot[] }[]
