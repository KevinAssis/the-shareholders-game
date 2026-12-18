import type { SubtipoTitulo, TituloBase } from '@core'

const bandeiras = new Map(Object.entries(import.meta.glob<string>(
  '../../../node_modules/flag-icons/flags/4x3/[a-z][a-z].svg', { eager: true, import: 'default', query: '?url&no-inline' },
)).map(([arquivo, url]) => [arquivo.slice(-6, -4), url]))

const artes = import.meta.glob<string>('../assets/tabuleiro/*.svg', { eager: true, import: 'default', query: '?url' })
const desenhos: Record<SubtipoTitulo, string> = {
  INICIO: 'building-arch', DETENCAO: 'lock', SEGURO: 'umbrella', TRANSPORTE: 'building-bridge',
  COMBUSTIVEL: 'gas-station', CONSTRUCAO: 'crane', MATERIAIS: 'building-warehouse',
  DEFESA: 'shield', ATAQUE: 'swords', AVIACAO: 'plane', BENEFICIO_SOCIAL: 'building-bank',
}

export function bandeiraTitulo(base?: TituloBase): string | undefined {
  return base && 'codigoPais' in base && base.codigoPais ? bandeiras.get(base.codigoPais) : undefined
}

export function ilustracaoTitulo(base?: TituloBase): string | undefined {
  return base && 'subtipo' in base ? artes[`../assets/tabuleiro/${desenhos[base.subtipo]}.svg`] : undefined
}

export function tipoVisualTitulo(base: TituloBase | undefined, local?: string) {
  if (base?.tipo === 'PAIS') return 'País'
  if (base?.tipo === 'CIDADE') return local || 'Cidade'
  return base?.tipo === 'COMPANHIA' ? 'Companhia' : 'Especial'
}
