export const limitesAbreviacao = [
  { valor: 1_000, rotulo: 'Mil' },
  { valor: 1_000_000, rotulo: 'Um milhão' },
  { valor: 100_000_000, rotulo: 'Cem milhões' },
  { valor: 1_000_000_000, rotulo: 'Um bilhão' },
] as const

export interface PreferenciasNumeros {
  notacao: 'cientifica' | 'sufixos'
  minimo: typeof limitesAbreviacao[number]['valor']
  acimaDeYotta: 'cientifica' | 'agregar' | 'si'
}

export const numerosPadrao: PreferenciasNumeros = {
  notacao: 'cientifica',
  minimo: 100_000_000,
  acimaDeYotta: 'cientifica',
}

export const prefixos = [
  ['k', 'quilo'], ['M', 'mega'], ['G', 'giga'], ['T', 'tera'], ['P', 'peta'],
  ['E', 'exa'], ['Z', 'zetta'], ['Y', 'yotta'], ['R', 'ronna'], ['Q', 'quetta'],
] as const

const escalaYotta = 8
const sobrescritos = '⁰¹²³⁴⁵⁶⁷⁸⁹'
const mantissa = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3, useGrouping: false })

export function abreviarNumero(valor: number, preferencias: PreferenciasNumeros, compacto = false): string | undefined {
  if (!Number.isFinite(valor) || Math.abs(valor) < preferencias.minimo) return
  const [coeficiente, expoente] = valor.toExponential(compacto ? 1 : 3).split('e+')
  const potencia = Number(expoente)
  const escala = Math.floor(potencia / 3)
  let sufixo: string | undefined
  if (preferencias.notacao === 'sufixos') {
    if (escala <= escalaYotta || preferencias.acimaDeYotta === 'si') {
      sufixo = prefixos[escala - 1]?.[0]
    } else if (preferencias.acimaDeYotta === 'agregar') {
      const restante = escala % escalaYotta
      sufixo = (prefixos[restante - 1]?.[0] ?? '') + 'Y'.repeat(Math.floor(escala / escalaYotta))
    }
  }
  if (sufixo) return mantissa.format(Number(`${coeficiente}e${potencia % 3}`)) + sufixo
  const expoenteVisual = Array.from(expoente, (digito) => sobrescritos[Number(digito)]).join('')
  return `${mantissa.format(Number(coeficiente))}${compacto ? '×10' : ' × 10'}${expoenteVisual}`
}
