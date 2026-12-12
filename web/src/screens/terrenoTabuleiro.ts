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

export function tipoParque(x: number, y: number, semente: number) {
  const sorteio = Math.imul(x + 1, 73_856_093) ^ Math.imul(y + 1, 19_349_663) ^ semente
  return parques[(sorteio >>> 0) % parques.length]
}
