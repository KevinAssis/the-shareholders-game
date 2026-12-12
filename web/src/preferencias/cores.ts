import type { SubtipoTitulo, TituloBase } from '@core'

export const camposTema = {
  fundo: 'Fundo da página',
  painel: 'Painéis',
  destaque: 'Botões e destaques',
  tabuleiro: 'Fundo do tabuleiro',
  peao: 'Seu peão',
} as const

export type Papel = keyof typeof camposTema
export type Paleta = Record<Papel, string> & { variacao: string }
export type Animar = 'fundo' | 'tabuleiro' | 'destaque'

export const temas = {
  festa: { nome: 'Festa', paleta: {
    fundo: '#f4edff', painel: '#fdfbf5', destaque: '#6240bd', tabuleiro: '#ded8f5', peao: '#861646', variacao: '#ffc9de',
  }, ciclo: ['#ffc9de', '#ffdc83', '#95e8d2', '#c4b0ff'] },
  oceano: { nome: 'Oceano', paleta: {
    fundo: '#ddf5fa', painel: '#f5fcff', destaque: '#08758a', tabuleiro: '#b6d9ef', peao: '#134575', variacao: '#8befdf',
  }, ciclo: ['#8befdf', '#9fc9ff', '#f4a8bf'] },
  sorvete: { nome: 'Sorvete', paleta: {
    fundo: '#fff3d8', painel: '#fff9f0', destaque: '#ab3758', tabuleiro: '#ffd1b1', peao: '#7034a1', variacao: '#ffd483',
  }, ciclo: ['#ffd483', '#ffc4e3', '#a4ead8'] },
  arcade: { nome: 'Arcade', paleta: {
    fundo: '#20223a', painel: '#2f324e', destaque: '#b7ef74', tabuleiro: '#53547b', peao: '#f2a0ee', variacao: '#52679c',
  }, ciclo: ['#52679c', '#7a509a', '#347c76', '#9a567a'] },
  mata: { nome: 'Mata', paleta: {
    fundo: '#e6f2da', painel: '#fff9e7', destaque: '#2c663e', tabuleiro: '#aed491', peao: '#9a4732', variacao: '#c6e67a',
  }, ciclo: ['#c6e67a', '#aee6be', '#e8b97e'] },
  porDoSol: { nome: 'Pôr do sol', paleta: {
    fundo: '#ffe5d5', painel: '#fff6ea', destaque: '#ac3d59', tabuleiro: '#f3b596', peao: '#614093', variacao: '#ffd17c',
  }, ciclo: ['#ffd17c', '#ff9e86', '#d29aef'] },
  galaxia: { nome: 'Galáxia', paleta: {
    fundo: '#21152d', painel: '#382747', destaque: '#e7a3ff', tabuleiro: '#57467d', peao: '#70e9db', variacao: '#633d94',
  }, ciclo: ['#633d94', '#995d9e', '#3d6693', '#3e796e'] },
  retro: { nome: 'Retrô', paleta: {
    fundo: '#f7eccc', painel: '#fff5da', destaque: '#a64a2f', tabuleiro: '#d5ae78', peao: '#226d68', variacao: '#eec565',
  }, ciclo: ['#eec565', '#e5977f', '#97cbb6'] },
  piquenique: { nome: 'Piquenique', paleta: {
    fundo: '#e8f5de', painel: '#fffdf1', destaque: '#b43e59', tabuleiro: '#cbe4a5', peao: '#394bad', variacao: '#ffbecd',
  }, ciclo: ['#ffbecd', '#f8e287', '#abe4a4', '#b5dbff'] },
  vulcao: { nome: 'Vulcão', paleta: {
    fundo: '#291b24', painel: '#432631', destaque: '#ff9a6c', tabuleiro: '#684051', peao: '#ffd778', variacao: '#963f45',
  }, ciclo: ['#963f45', '#94573c', '#804678'] },
} satisfies Record<string, { nome: string; paleta: Paleta; ciclo: string[] }>

export type Tema = keyof typeof temas | 'customizado'

export interface TemaSalvo {
  nome: string
  paleta: Paleta
  animar: Animar[]
  coresTitulos: string[] | null
  coresEspeciais: CoresEspeciais
  periodo: number
  ciclo: string[] | null
}

export function coresDoCiclo(tema: Tema, paleta: Paleta, ciclo: string[] | null): string[] {
  return ciclo ?? (tema === 'customizado' ? [paleta.variacao, paleta.destaque, paleta.tabuleiro] : temas[tema].ciclo)
}

export function corDoTexto(hex: string): string {
  const cor = hex.replace(/^#/, '')
  const valor = (inicio: number) => {
    const canal = parseInt(cor.slice(inicio, inicio + 2), 16) / 255
    return canal <= .04045 ? canal / 12.92 : ((canal + .055) / 1.055) ** 2.4
  }
  return .2126 * valor(0) + .7152 * valor(2) + .0722 * valor(4) > .179 ? '#000000' : '#ffffff'
}

const grupos = [
  ['FF817A', '895431'], ['FFD65A', '976619'], ['67DFC0', '2D6544'], ['78A8FF', '32679A'], ['BCA0FF', '784D88'],
]
export const coresTemaPadrao = grupos.map(([nova]) => `#${nova}`)
export const nomesGrupos = ['Coral', 'Amarelo', 'Menta', 'Azul', 'Lavanda']

export function corDoTitulo(cor: string | null, locais: string[] | null): string | undefined {
  if (!cor || !/^[0-9a-f]{6}$/i.test(cor)) return
  const indice = grupos.findIndex((grupo) => grupo.includes(cor.toUpperCase()))
  return locais?.[indice] ?? `#${cor}`
}

export const titulosEspeciais = {
  SEGURO: { nome: 'Seguradora', cor: '#cbe5ff' },
  TRANSPORTE: { nome: 'Pedágio', cor: '#efe2ad' },
  COMBUSTIVEL: { nome: 'Combustível', cor: '#ffdaac' },
  CONSTRUCAO: { nome: 'Construção', cor: '#ffc0ae' },
  MATERIAIS: { nome: 'Materiais', cor: '#bfebdb' },
  DEFESA: { nome: 'Defesa', cor: '#d2dcf7' },
  ATAQUE: { nome: 'Ataque', cor: '#fdbad2' },
  AVIACAO: { nome: 'Aeroporto', cor: '#a9dff8' },
  BENEFICIO_SOCIAL: { nome: 'Benefício social', cor: '#c8eeb7' },
  DETENCAO: { nome: 'Detenção', cor: '#e1d7ea' },
  INICIO: { nome: 'Início', cor: '#ffe493' },
} satisfies Record<SubtipoTitulo, { nome: string; cor: string }>

export type CoresEspeciais = Partial<Record<SubtipoTitulo, string>>

export function corExibida(base: TituloBase | undefined, cor: string | null, cidades: string[] | null,
  especiais: CoresEspeciais): string | undefined {
  if (base && 'subtipo' in base) return especiais[base.subtipo] ?? titulosEspeciais[base.subtipo].cor
  return corDoTitulo(cor, cidades)
}
