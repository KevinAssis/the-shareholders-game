import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three'
import { corDoTexto } from '../../preferencias/cores.ts'
import { desenharParque, type tipoParque } from '../terrenoTabuleiro.ts'

export interface Face3D {
  x: number
  z: number
  cor: string
  nome: string
  nomeImpresso?: string
  tipo?: string
  marca?: string
  ilustracao?: string
  bandeira?: string
  linhas?: number
  parque?: ReturnType<typeof tipoParque>
}

const ladoFace = 128
const colunas = 8
const atlas = colunas * ladoFace
const capacidade = colunas ** 2
const segmentador = new Intl.Segmenter('pt-BR', { granularity: 'grapheme' })

export function criarFaces(passo: number, altura: number, redesenhar: () => void) {
  const imagemAtlas = document.createElement('canvas')
  imagemAtlas.width = imagemAtlas.height = atlas
  const ctx = imagemAtlas.getContext('2d')!
  const tintura = document.createElement('canvas')
  tintura.width = tintura.height = 80
  const esboco = tintura.getContext('2d')!
  const textura = new CanvasTexture(imagemAtlas)
  textura.colorSpace = SRGBColorSpace
  textura.anisotropy = 8
  const material = new MeshBasicMaterial({ map: textura })
  const geometria = new BufferGeometry()
  const face = new Mesh(geometria, material)
  face.frustumCulled = false
  const xyz = new Float32Array(capacidade * 12)
  const uv = new Float32Array(capacidade * 8)
  const indices = new Uint16Array(capacidade * 6)
  for (let i = 0; i < capacidade; i++) {
    const v = i * 4
    indices.set([v, v + 2, v + 1, v, v + 3, v + 2], i * 6)
  }
  geometria.setIndex(new BufferAttribute(indices, 1))
  geometria.setAttribute('position', new BufferAttribute(xyz, 3))
  geometria.setAttribute('uv', new BufferAttribute(uv, 2))
  geometria.setDrawRange(0, 0)

  const imagens = new Map<string, HTMLImageElement>()
  let invalidado = true
  let celulaX = NaN
  let celulaZ = NaN
  let orientacao = NaN
  let ativos = new Set<Face3D>()
  let dados: Face3D[] = []
  let encerrado = false

  function obter(url?: string) {
    if (!url) return
    let imagem = imagens.get(url)
    if (!imagem) {
      imagem = new Image()
      imagem.onload = () => {
        if (encerrado) return
        invalidado = true
        redesenhar()
      }
      imagens.set(url, imagem)
      imagem.src = url
    }
    return imagem.naturalWidth ? imagem : undefined
  }

  function escrever(valor: string, maximo: number, numero: number, x: number, y: number, passoLinha: number) {
    let pendente = valor.trim()
    for (let i = 0; i < numero && pendente; i++) {
      if (ctx.measureText(pendente).width <= maximo) {
        ctx.fillText(pendente, x, y)
        break
      }
      const palavras = pendente.split(' ')
      let parte = palavras.shift()!
      while (palavras.length && ctx.measureText(`${parte} ${palavras[0]}`).width <= maximo) parte += ' ' + palavras.shift()
      const resto = palavras.join(' ')
      const reticencias = i === numero - 1 && !!resto || ctx.measureText(parte).width > maximo
      if (reticencias) {
        const letras = Array.from(segmentador.segment(parte), ({ segment }) => segment)
        while (letras.length && ctx.measureText(letras.join('') + '…').width > maximo) letras.pop()
        parte = letras.join('') + '…'
      }
      ctx.fillText(parte, x, y)
      pendente = resto
      y += passoLinha
    }
  }

  function desenhar(item: Face3D, i: number) {
    const x = (i % colunas) * ladoFace
    const z = Math.floor(i / colunas) * ladoFace
    ctx.save()
    ctx.beginPath()
    ctx.rect(x, z, ladoFace, ladoFace)
    ctx.clip()
    if (item.parque) {
      desenharParque(ctx, x, z, ladoFace, item.parque, false)
      ctx.strokeStyle = '#3e694e85'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 1, z + 1, ladoFace - 2, ladoFace - 2)
    } else {
      const texto = corDoTexto(item.cor)
      ctx.fillStyle = item.cor
      ctx.fillRect(x, z, ladoFace, ladoFace)
      ctx.fillStyle = '#20113a30'
      ctx.fillRect(x, z + ladoFace - 4, ladoFace, 4)
      const desenho = obter(item.ilustracao)
      if (desenho) {
        esboco.clearRect(0, 0, 80, 80)
        esboco.drawImage(desenho, 0, 0, 80, 80)
        esboco.globalCompositeOperation = 'source-in'
        esboco.fillStyle = texto
        esboco.fillRect(0, 0, 80, 80)
        esboco.globalCompositeOperation = 'source-over'
        ctx.globalAlpha = .19
        ctx.drawImage(tintura, x + 50, z + 48, 74, 74)
        ctx.globalAlpha = 1
      }
      const bandeira = obter(item.bandeira)
      if (bandeira) {
        ctx.fillStyle = '#211a464d'
        ctx.fillRect(x + 6, z + 7, 24, 18)
        ctx.drawImage(bandeira, x + 7, z + 8, 22, 16)
      }
      ctx.textBaseline = 'top'
      ctx.fillStyle = texto
      ctx.font = '600 13px system-ui'
      escrever(item.tipo ?? '', bandeira ? 86 : 114, 1, x + (bandeira ? 35 : 7), z + 9, 0)
      ctx.font = '750 17px system-ui'
      escrever(item.nomeImpresso ?? item.nome, 114, item.linhas ?? 3, x + 7, z + 30, 20)
      if (item.marca) {
        ctx.font = '650 14px system-ui'
        escrever(item.marca, 114, 1, x + 7, z + 102, 0)
      }
    }
    ctx.restore()
  }

  function orientar(giro: number) {
    let i = 0
    for (const item of ativos) {
      const u = i % colunas * ladoFace
      const y = Math.floor(i / colunas) * ladoFace
      const esquerda = (u + .7) / atlas
      const direita = (u + ladoFace - .7) / atlas
      const cima = 1 - (y + .7) / atlas
      const baixo = 1 - (y + ladoFace - .7) / atlas
      const cantos = [esquerda, cima, direita, cima, direita, baixo, esquerda, baixo]
      for (let v = 0; v < 4; v++) {
        const canto = ((v + (item.parque ? 0 : giro)) % 4) * 2
        uv[i * 8 + v * 2] = cantos[canto]
        uv[i * 8 + v * 2 + 1] = cantos[canto + 1]
      }
      i++
    }
    geometria.attributes.uv.needsUpdate = true
    orientacao = giro
  }

  return {
    face,
    atualizar(novosDados: Face3D[]) {
      dados = novosDados
      invalidado = true
    },
    desenharPerto(x: number, z: number, distancia: number, azimute: number) {
      face.visible = distancia < 32
      if (!face.visible) return
      const a = Math.round(x / passo)
      const b = Math.round(z / passo)
      const giro = (Math.round(azimute / (Math.PI / 2)) + 4) % 4
      if (!invalidado && celulaX === a && celulaZ === b) {
        if (orientacao !== giro) orientar(giro)
        return
      }
      invalidado = false
      celulaX = a
      celulaZ = b
      const proximos = dados.filter((item) => Math.abs(item.x - a) <= 12 && Math.abs(item.z - b) <= 12)
      proximos.sort((p, q) => (p.x - a) ** 2 + (p.z - b) ** 2 - ((q.x - a) ** 2 + (q.z - b) ** 2))
      ativos = new Set(proximos.slice(0, capacidade))
      let i = 0
      for (const item of ativos) {
        desenhar(item, i)
        const cx = item.x * passo
        const cz = item.z * passo
        const r = .549
        const y = item.parque ? .059 : altura + .001
        xyz.set([cx - r, y, cz - r, cx + r, y, cz - r, cx + r, y, cz + r, cx - r, y, cz + r], i * 12)
        i++
      }
      geometria.attributes.position.needsUpdate = true
      orientar(giro)
      geometria.setDrawRange(0, i * 6)
      textura.needsUpdate = true
      const usados = new Set([...ativos].flatMap((item) => [item.bandeira, item.ilustracao]))
      for (const url of imagens.keys()) if (!usados.has(url)) imagens.delete(url)
    },
    contem(item: Face3D) { return face.visible && ativos.has(item) },
    destruir() {
      encerrado = true
      geometria.dispose()
      textura.dispose()
      material.dispose()
      imagens.clear()
    },
  }
}
