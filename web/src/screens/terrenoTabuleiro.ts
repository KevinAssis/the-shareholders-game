import type { Celula } from '@core'

export const terreno = { vazio: 0, titulo: 1, parque: 2 } as const

export function criarTerreno(largura: number, altura: number, casas: readonly Celula[], parques: boolean): Uint8Array {
  const mapa = new Uint8Array(largura * altura)
  for (const { posX, posY } of casas) mapa[posY * largura + posX] = terreno.titulo
  if (!parques) return mapa

  // Os vazios ligados à borda são o exterior. Só os vazios cercados recebem paisagem.
  const visitadas = new Uint8Array(mapa.length)
  const fila = new Int32Array(mapa.length)
  let total = 0
  function marcar(i: number) {
    if (mapa[i] || visitadas[i]) return
    visitadas[i] = 1
    fila[total++] = i
  }
  for (let x = 0; x < largura; x++) {
    marcar(x)
    marcar((altura - 1) * largura + x)
  }
  for (let y = 0; y < altura; y++) {
    marcar(y * largura)
    marcar(y * largura + largura - 1)
  }
  for (let n = 0; n < total; n++) {
    const i = fila[n]
    const x = i % largura
    if (x > 0) marcar(i - 1)
    if (x + 1 < largura) marcar(i + 1)
    if (i >= largura) marcar(i - largura)
    if (i + largura < mapa.length) marcar(i + largura)
  }
  for (let i = 0; i < mapa.length; i++) {
    if (mapa[i] === terreno.vazio && !visitadas[i]) mapa[i] = terreno.parque
  }
  return mapa
}

const parques = ['bosque', 'praca', 'jardim'] as const
type Parque = typeof parques[number]
type Arvore = [x: number, y: number, cor: string, raio: number]
const arvoresDasEsquinas: Arvore[] = [
  [.23, .26, '#407e4f', .15], [.74, .29, '#649754', .15],
  [.25, .73, '#649754', .15], [.74, .73, '#407e4f', .15],
]

export function arvoresDoParque(tipo: Parque): readonly Arvore[] {
  return tipo === 'bosque' ? [...arvoresDasEsquinas, [.52, .52, '#347552', .22]] : arvoresDasEsquinas
}

export function corDoParque(tipo: Parque) {
  return tipo === 'praca' ? '#dce8ae' : '#adc884'
}

export function tipoParque(x: number, y: number, semente: number) {
  const sorteio = Math.imul(x + 1, 73_856_093) ^ Math.imul(y + 1, 19_349_663) ^ semente
  return parques[(sorteio >>> 0) % parques.length]
}

export function desenharParque(ctx: CanvasRenderingContext2D, x: number, y: number, lado: number, tipo: Parque, plano = true) {
  ctx.fillStyle = corDoParque(tipo)
  ctx.fillRect(x, y, lado, lado)
  if (lado < 10 || !plano) return
  const circulo = (a: number, b: number, cor: string, raio: number) => {
    ctx.beginPath()
    ctx.arc(x + a * lado, y + b * lado, raio * lado, 0, Math.PI * 2)
    ctx.fillStyle = cor
    ctx.fill()
  }
  ctx.fillStyle = '#f1dab0'
  if (tipo !== 'bosque') ctx.fillRect(x + lado * .43, y, lado * .14, lado)
  if (tipo === 'praca') {
    ctx.fillRect(x, y + lado * .43, lado, lado * .14)
    circulo(.5, .5, '#6aaeb3', .21)
    circulo(.5, .5, '#baeced', .10)
  }
  for (const arvore of arvoresDoParque(tipo)) circulo(...arvore)
}


export function sementeDaPaisagem(casas: readonly { tituloBaseId: number }[], largura: number, altura: number) {
  return casas.reduce((soma, casa) => (soma + Math.imul(casa.tituloBaseId, 83_492_791)) | 0, largura * altura)
}
