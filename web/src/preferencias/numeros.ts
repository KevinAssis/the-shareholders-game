export const limitesAbreviacao = [
  { valor: 1_000, rotulo: 'Mil' },
  { valor: 1_000_000, rotulo: 'Um milhão' },
  { valor: 100_000_000, rotulo: 'Cem milhões' },
  { valor: 1_000_000_000, rotulo: 'Um bilhão' },
] as const

export const opcoesAcimaDeYotta = [
  { valor: 'cientifica', rotulo: 'Passar para notação científica' },
  { valor: 'agregar', rotulo: 'Combinar sufixos com yotta (MY)' },
  { valor: 'si', rotulo: 'Usar R e Q, depois notação científica' },
  { valor: 'si-agregar', rotulo: 'Usar R e Q, depois combinar sufixos (kQ)' },
] as const

export interface PreferenciasNumeros {
  notacao: 'cientifica' | 'sufixos'
  minimo: typeof limitesAbreviacao[number]['valor']
  acimaDeYotta: typeof opcoesAcimaDeYotta[number]['valor']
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
    const modo = preferencias.acimaDeYotta
    const limite = modo === 'si' || modo === 'si-agregar' ? prefixos.length : escalaYotta
    if (escala <= limite) {
      sufixo = prefixos[escala - 1][0]
    } else if (modo === 'agregar' || modo === 'si-agregar') {
      const restante = escala % limite
      const base = prefixos[limite - 1][0]
      sufixo = (prefixos[restante - 1]?.[0] ?? '') + base.repeat(Math.floor(escala / limite))
    }
  }
  if (sufixo) return mantissa.format(Number(`${coeficiente}e${potencia % 3}`)) + sufixo
  const expoenteVisual = Array.from(expoente, (digito) => sobrescritos[Number(digito)]).join('')
  return `${mantissa.format(Number(coeficiente))}${compacto ? '×10' : ' × 10'}${expoenteVisual}`
}
