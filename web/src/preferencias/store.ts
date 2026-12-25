import type { SubtipoTitulo } from '@core'
import { create } from 'zustand'
import { animacoesPadrao, chaveAnimacoes, type Animacoes } from '../screens/animacoes.ts'
import { camposTema, coresTemaPadrao, temas, titulosEspeciais, type Animar, type CoresEspeciais, type Paleta, type Papel, type Tema, type TemaSalvo } from './cores.ts'

import { limitesAbreviacao, numerosPadrao, type PreferenciasNumeros } from './numeros.ts'

const CHAVE = 'banco:preferencias'
const LIMITE = 5000
export const minCaracteresCidade = 4
export const maxCaracteresCidade = 60
export const larguraMinimaTabuleiro = 35
export const larguraMaximaTabuleiro = 85
export const larguraPadraoTabuleiro = 66
const animaveis: Animar[] = ['fundo', 'tabuleiro', 'destaque']

export interface AparenciaTabuleiro {
  bandeiras: boolean
  ruas: boolean
  parques: boolean
  ilustracoes: boolean
  peaoGrande: boolean
  limiteNomeCidade: number
  limiteAndares: number
}

interface LayoutTabuleiro {
  controlesPaisagem: 'direita' | 'esquerda' | 'empilhados'
  controlesEmpilhados: 'acima' | 'abaixo'
  larguraPaisagem: number
  alturaPaisagem: number
  abrirMapaCompleto: boolean
}

export const visoes3D = [
  { valor: '3d', rotulo: 'Tabuleiro 3D' },
  { valor: '3d-controle', rotulo: 'Tabuleiro 3D por proprietário' },
  { valor: '3d-aluguel', rotulo: 'Tabuleiro 3D de aluguéis' },
] as const

export type VisaoTabuleiro = 'normal' | 'controle' | 'aluguel' | 'lista' | 'celular' | typeof visoes3D[number]['valor']

interface Preferencias {
  visaoTabuleiro: VisaoTabuleiro
  tamanhoGradeCelular: 1 | 3 | 4
  animacoes: Animacoes
  placarCompleto: boolean
  titulosDetalhados: boolean
  seguirPeao: boolean
  cameraJogada: boolean
  maoDominante: "destro" | "canhoto"
  dadosAutomaticos: boolean
  roletaAutomatica: boolean
  encerrarTurnoAutomaticamente: boolean
  aparenciaTabuleiro: AparenciaTabuleiro
  layoutTabuleiro: LayoutTabuleiro
  numeros: PreferenciasNumeros
  tema: Tema
  paleta: Paleta
  animar: Animar[]
  coresTitulos: string[] | null
  coresEspeciais: CoresEspeciais
  periodo: number
  ciclo: string[] | null
  temasSalvos: TemaSalvo[]
}

const padrao: Preferencias = {
  visaoTabuleiro: 'normal',
  tamanhoGradeCelular: 1,
  placarCompleto: false, titulosDetalhados: false,
  animacoes: animacoesPadrao, seguirPeao: true, cameraJogada: false, maoDominante: "destro", dadosAutomaticos: false, roletaAutomatica: false, encerrarTurnoAutomaticamente: false,
  aparenciaTabuleiro: { bandeiras: true, ruas: true, parques: true, ilustracoes: true, peaoGrande: false, limiteNomeCidade: 14, limiteAndares: 8 },
  layoutTabuleiro: { controlesPaisagem: 'direita', controlesEmpilhados: 'acima', larguraPaisagem: larguraPadraoTabuleiro,
    alturaPaisagem: 100, abrirMapaCompleto: false },
  numeros: numerosPadrao,
  tema: 'festa', paleta: temas.festa.paleta, animar: [], coresTitulos: null, coresEspeciais: {}, periodo: 8, ciclo: null, temasSalvos: [],
}

function ler(chave: string): unknown {
  try { return JSON.parse(localStorage.getItem(chave) ?? 'null') } catch { return null }
}

function corValida(valor: unknown): valor is string {
  return typeof valor === 'string' && /^#[\da-f]{6}$/i.test(valor)
}

function numero(valor: unknown, minimo: number, maximo: number, fallback: number) {
  return typeof valor === 'number' && Number.isFinite(valor) ? Math.max(minimo, Math.min(maximo, valor)) : fallback
}

function normalizarVisual(dados: Partial<TemaSalvo>): Omit<TemaSalvo, 'nome'> {
  const paleta = { ...padrao.paleta }
  for (const chave of Object.keys(camposTema) as Papel[]) {
    const cor = dados.paleta?.[chave]
    if (corValida(cor)) paleta[chave] = cor
  }
  if (corValida(dados.paleta?.variacao)) paleta.variacao = dados.paleta.variacao
  const coresEspeciais: CoresEspeciais = {}
  for (const subtipo of Object.keys(titulosEspeciais) as SubtipoTitulo[]) {
    const cor = dados.coresEspeciais?.[subtipo]
    if (corValida(cor)) coresEspeciais[subtipo] = cor
  }
  const ciclo = Array.isArray(dados.ciclo) ? dados.ciclo.filter(corValida) : []
  return {
    paleta,
    coresEspeciais,
    ciclo: ciclo.length >= 2 ? ciclo : null,
    animar: animaveis.filter((nome) => Array.isArray(dados.animar) && dados.animar.includes(nome)),
    coresTitulos: Array.isArray(dados.coresTitulos) ? coresTemaPadrao.map((cor, i) => {
      const personalizada = dados.coresTitulos?.[i]
      return corValida(personalizada) ? personalizada : cor
    }) : null,
    periodo: numero(dados.periodo, 2, 60, padrao.periodo),
  }
}

function carregar(): Preferencias {
  const dados = (ler(CHAVE) ?? {}) as Partial<Preferencias>
  const legado = ler(chaveAnimacoes) as Partial<Animacoes> | null
  const animacoes = dados.animacoes ?? legado ?? animacoesPadrao
  const tema = dados.tema === 'customizado' || (typeof dados.tema === 'string' && Object.hasOwn(temas, dados.tema))
    ? dados.tema : padrao.tema
  const visual = normalizarVisual(dados)
  return {
    animacoes: {
      dado: numero(animacoes.dado, 0, LIMITE, padrao.animacoes.dado),
      roleta: numero(animacoes.roleta, 0, LIMITE, padrao.animacoes.roleta),
      passo: numero(animacoes.passo, 0, LIMITE, padrao.animacoes.passo),
    },
    visaoTabuleiro: dados.visaoTabuleiro === 'controle' || dados.visaoTabuleiro === 'aluguel' ||
      dados.visaoTabuleiro === 'lista' || dados.visaoTabuleiro === 'celular' || dados.visaoTabuleiro &&
      visoes3D.some(({ valor }) => valor === dados.visaoTabuleiro) ? dados.visaoTabuleiro : 'normal',
    tamanhoGradeCelular: dados.tamanhoGradeCelular === 3 || dados.tamanhoGradeCelular === 4 ? dados.tamanhoGradeCelular : 1,
    placarCompleto: dados.placarCompleto === true, titulosDetalhados: dados.titulosDetalhados === true,
    seguirPeao: dados.seguirPeao !== false,
    cameraJogada: dados.cameraJogada === true,
    maoDominante: dados.maoDominante === "canhoto" ? "canhoto" : "destro",
    dadosAutomaticos: dados.dadosAutomaticos === true,
    roletaAutomatica: dados.roletaAutomatica === true,
    encerrarTurnoAutomaticamente: dados.encerrarTurnoAutomaticamente === true,
    aparenciaTabuleiro: {
      bandeiras: dados.aparenciaTabuleiro?.bandeiras !== false,
      ruas: dados.aparenciaTabuleiro?.ruas !== false,
      parques: dados.aparenciaTabuleiro?.parques !== false,
      ilustracoes: dados.aparenciaTabuleiro?.ilustracoes !== false,
      peaoGrande: dados.aparenciaTabuleiro?.peaoGrande === true,
      limiteAndares: Math.round(numero(dados.aparenciaTabuleiro?.limiteAndares, 0, 1000, padrao.aparenciaTabuleiro.limiteAndares)),
      limiteNomeCidade: Math.round(numero(dados.aparenciaTabuleiro?.limiteNomeCidade, minCaracteresCidade, maxCaracteresCidade,
        padrao.aparenciaTabuleiro.limiteNomeCidade)),
    },
    layoutTabuleiro: {
      controlesPaisagem: dados.layoutTabuleiro?.controlesPaisagem === 'esquerda' || dados.layoutTabuleiro?.controlesPaisagem === 'empilhados'
        ? dados.layoutTabuleiro.controlesPaisagem : padrao.layoutTabuleiro.controlesPaisagem,
      controlesEmpilhados: dados.layoutTabuleiro?.controlesEmpilhados === 'abaixo' ? 'abaixo' : 'acima',
      larguraPaisagem: Math.round(numero(dados.layoutTabuleiro?.larguraPaisagem, larguraMinimaTabuleiro,
        larguraMaximaTabuleiro, larguraPadraoTabuleiro)),
      alturaPaisagem: Math.round(numero(dados.layoutTabuleiro?.alturaPaisagem, 55, 100, padrao.layoutTabuleiro.alturaPaisagem)),
      abrirMapaCompleto: dados.layoutTabuleiro?.abrirMapaCompleto === true,
    },
    numeros: {
      notacao: dados.numeros?.notacao === 'sufixos' ? 'sufixos' : numerosPadrao.notacao,
      minimo: limitesAbreviacao.find(({ valor }) => valor === dados.numeros?.minimo)?.valor ?? numerosPadrao.minimo,
      acimaDeYotta: dados.numeros?.acimaDeYotta === 'agregar' || dados.numeros?.acimaDeYotta === 'si'
        ? dados.numeros.acimaDeYotta : numerosPadrao.acimaDeYotta,
    },
    tema, ...visual,
    temasSalvos: Array.isArray(dados.temasSalvos) ? dados.temasSalvos.flatMap((salvo) =>
      typeof salvo?.nome === 'string' && salvo.nome.trim() ? [{ nome: salvo.nome, ...normalizarVisual(salvo) }] : []) : [],
  }
}

export const usePreferencias = create<{
  dados: Preferencias
  painelAberto: boolean
  abrirPainel: (aberto: boolean) => void
  atualizar: (mudanca: Partial<Preferencias>) => void
  restaurar: () => void
}>((set) => ({
  dados: carregar(),
  painelAberto: false,
  abrirPainel: (painelAberto) => set({ painelAberto }),
  atualizar: (mudanca) => set(({ dados }) => {
    const novo = { ...dados, ...mudanca }
    localStorage.setItem(CHAVE, JSON.stringify(novo))
    return { dados: novo }
  }),
  restaurar: () => set(({ dados }) => {
    const novo = { ...padrao, temasSalvos: dados.temasSalvos }
    localStorage.setItem(CHAVE, JSON.stringify(novo))
    return { dados: novo }
  }),
}))
