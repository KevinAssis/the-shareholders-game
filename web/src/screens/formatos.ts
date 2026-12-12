import { contagemCasas, contagemDefesas, niveisCasas, type CasaProposta, type QuantidadesPorNivel, type TituloBase } from '@core'

const nomesPaises = new Intl.DisplayNames('pt-BR', { type: 'region' })
const caracteres = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })
const inteiros = new Intl.NumberFormat('pt-BR')
const moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const maxDecimaisPreco = 10
const moedaUnitaria = new Intl.NumberFormat('pt-BR', {
  style: 'currency', currency: 'BRL', maximumFractionDigits: maxDecimaisPreco,
})
const decimalUnitario = new Intl.NumberFormat('pt-BR', { useGrouping: false, minimumFractionDigits: 2, maximumFractionDigits: maxDecimaisPreco })
const mantissa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 })
const sobrescritos = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const limiteNotacaoDecimal = 100_000_000
const numerosCurtos = new Intl.NumberFormat('pt-BR', { maximumSignificantDigits: 2, useGrouping: false })
const sufixos = ['', 'k', 'M', 'B', 'T', 'Q']

export const faixasIndicador = [
  { inicio: 1, fim: 9, cor: '#34624e', nome: 'Verde' },
  { inicio: 10, fim: 99, cor: '#245595', nome: 'Azul' },
  { inicio: 100, fim: 999, cor: '#724092', nome: 'Roxo' },
  { inicio: 1_000, fim: Infinity, cor: '#9a461b', nome: 'Laranja' },
] as const

export function indicadorQuantidade(quantidade: number): { texto: string; cor: string } {
  const { cor } = faixasIndicador.find((faixa) => quantidade <= faixa.fim) ?? faixasIndicador[3]
  if (quantidade < 1_000) return { texto: inteiros.format(quantidade), cor }
  let escala = Math.min(sufixos.length - 1, Math.floor(Math.log10(quantidade) / 3))
  let reduzido = Number((quantidade / 1_000 ** escala).toPrecision(2))
  if (reduzido >= 1_000 && escala < sufixos.length - 1) {
    escala++
    reduzido = 1
  }
  return { texto: `${numerosCurtos.format(reduzido)}${sufixos[escala]}`, cor }
}

export function numeroDePainel(valor: number, casasDecimais = 3): string {
  if (!Number.isFinite(valor) || Math.abs(valor) < limiteNotacaoDecimal) {
    return valor.toLocaleString('pt-BR', { maximumFractionDigits: casasDecimais })
  }
  const [coeficiente, expoente] = valor.toExponential(3).split('e+')
  return `${mantissa.format(Number(coeficiente))} × 10${Array.from(expoente, (digito) => sobrescritos[Number(digito)]).join('')}`
}

export const dinheiroCompleto = (centavos: number) => moeda.format(centavos / 100)
export const dinheiro = (centavos: number) =>
  Number.isFinite(centavos) && Math.abs(centavos) >= limiteNotacaoDecimal * 100
    ? `R$ ${numeroDePainel(centavos / 100)}` : dinheiroCompleto(centavos)

export function dinheiroUnitario(centavos: number): string {
  const reais = centavos / 100
  const minimo = 10 ** -maxDecimaisPreco
  if (reais > 0 && reais < minimo) return `< ${moedaUnitaria.format(minimo)}`
  return moedaUnitaria.format(reais)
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

function rotuloNiveis(contagem: QuantidadesPorNivel): string {
  return contagem.flatMap((quantidade, i) => quantidade ? [`N${niveisCasas[i]} · ${inteiros.format(quantidade)}`] : []).join(' / ')
}
