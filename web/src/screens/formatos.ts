import { contagemCasas, contagemDefesas, niveisCasas, type CasaProposta, type QuantidadesPorNivel, type TituloBase } from '@core'

import { useMemo } from 'react'
import { usePreferencias } from '../preferencias/store.ts'
import { abreviarNumero, type PreferenciasNumeros } from '../preferencias/numeros.ts'

const nomesPaises = new Intl.DisplayNames('pt-BR', { type: 'region' })
const caracteres = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })
const inteiros = new Intl.NumberFormat('pt-BR')
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const maxDecimaisPreco = 10
const moedaUnitaria = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', maximumFractionDigits: maxDecimaisPreco,
})
const decimalUnitario = new Intl.NumberFormat('pt-BR', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: maxDecimaisPreco })
export const faixasIndicador = [
  { inicio: 1, fim: 9, cor: '#34624e', nome: 'Verde' },
  { inicio: 10, fim: 99, cor: '#245595', nome: 'Azul' },
  { inicio: 100, fim: 999, cor: '#724092', nome: 'Roxo' },
  { inicio: 1_000, fim: Infinity, cor: '#9a461b', nome: 'Laranja' },
] as const

export const dinheiroCompleto = (centavos: number) => moeda.format(centavos / 100)

const decimaisDePainel = new Map<number, Intl.NumberFormat>()

function formatosNumericos(preferencias: PreferenciasNumeros) {
  function numeroDePainel(valor: number, casasDecimais = 3) {
    const abreviado = abreviarNumero(valor, preferencias)
    if (abreviado !== undefined) return abreviado
    let formato = decimaisDePainel.get(casasDecimais)
    if (!formato) {
      formato = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: casasDecimais })
      decimaisDePainel.set(casasDecimais, formato)
    }
    return formato.format(valor)
  }

  const dinheiro = (centavos: number) => {
    const abreviado = abreviarNumero(centavos / 100, preferencias)
    return abreviado === undefined ? dinheiroCompleto(centavos) : `R$ ${abreviado}`
  }

  function dinheiroUnitario(centavos: number): string {
    const reais = centavos / 100
    const abreviado = abreviarNumero(reais, preferencias)
    if (abreviado !== undefined) return `R$ ${abreviado}`
    const minimo = 10 ** -maxDecimaisPreco
    if (reais > 0 && reais < minimo) return `< ${moedaUnitaria.format(minimo)}`
    return moedaUnitaria.format(reais)
  }

  function indicadorQuantidade(quantidade: number) {
    const { cor } = faixasIndicador.find((faixa) => quantidade <= faixa.fim) ?? faixasIndicador[3]
    return { texto: abreviarNumero(quantidade, preferencias, true) ?? inteiros.format(quantidade), cor }
  }

  return {
    numeroDePainel, dinheiro, dinheiroUnitario, indicadorQuantidade,
    rotuloCasas: (titulo: Pick<CasaProposta, 'casas' | 'casasPorNivel'>) => rotuloNiveis(contagemCasas(titulo), numeroDePainel),
    rotuloDefesas: (titulo: Pick<CasaProposta, 'defesas' | 'defesasPorNivel'>) => rotuloNiveis(contagemDefesas(titulo), numeroDePainel),
  }
}

export function useFormatosNumericos() {
  const preferencias = usePreferencias((state) => state.dados.numeros)
  return useMemo(() => formatosNumericos(preferencias), [preferencias])
}

export const precoParaCampo = (centavos: number) => decimalUnitario.format(centavos / 100)

export function centavosUnitarios(texto: string): number {
  const partes = /^(\d*)(?:[,.](\d{1,10}))?$/.exec(texto.trim())
  if (!partes || !(partes[1] || partes[2])) return NaN
  const fracao = (partes[2] ?? '').padEnd(2, '0')
  return Number(`${partes[1]}${fracao.slice(0, 2)}.${fracao.slice(2)}`)
}

export function centavos(texto: string): number {
  const partes = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(texto.trim())
  if (!partes) return 0
  const total = Number(partes[1]) * 100 + Number((partes[2] ?? '').padEnd(2, '0'))
  return Number.isSafeInteger(total) ? total : 0
}

export function nomeCasa(base?: TituloBase, nivel?: number): string {
  return base ? `${base.nome}${nivel ? ` · N${nivel}` : ''}` : 'Título'
}

export function localCidade(base?: TituloBase): string {
  if (base?.tipo !== 'CIDADE') return ''
  const pais = base.pais || (base.codigoPais ? nomesPaises.of(base.codigoPais.toUpperCase()) : '')
  return [base.regiaoAdministrativa, pais].filter(Boolean).join(' · ')
}

export function encurtarNomeCidade(nome: string, limite: number): string {
  if (nome.length <= limite) return nome
  let posicao = 0
  for (const { index } of caracteres.segment(nome)) {
    if (posicao++ === limite) return `${nome.slice(0, index).trimEnd()}…`
  }
  return nome
}

export function rotuloCasas(titulo: Pick<CasaProposta, 'casas' | 'casasPorNivel'>): string {
  return rotuloNiveis(contagemCasas(titulo))
}

export function rotuloDefesas(titulo: Pick<CasaProposta, 'defesas' | 'defesasPorNivel'>): string {
  return rotuloNiveis(contagemDefesas(titulo))
}

function rotuloNiveis(contagem: QuantidadesPorNivel, formatar = inteiros.format): string {
  return contagem.flatMap((quantidade, i) => quantidade ? [`N${niveisCasas[i]} · ${formatar(quantidade)}`] : []).join(' / ')
}
