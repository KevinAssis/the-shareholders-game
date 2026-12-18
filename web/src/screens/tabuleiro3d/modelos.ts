import {
  BoxGeometry, ConeGeometry, CylinderGeometry, Group, IcosahedronGeometry, Mesh, MeshLambertMaterial, OctahedronGeometry, SphereGeometry,
  type BufferGeometry,
} from 'three'
import type { IconePeao } from '@core'

export function modelosDoTabuleiro() {
  const telhado = new CylinderGeometry(.075, .17, .086, 4)
  telhado.rotateY(Math.PI / 4)
  return {
    bloco: new BoxGeometry(1, 1, 1),
    telhado,
    torre: new CylinderGeometry(.137, .156, 1, 8),
    aro: new CylinderGeometry(.166, .166, 1, 8),
    pino: new CylinderGeometry(.17, .195, 1, 24),
    esfera: new SphereGeometry(1, 16, 12),
    cone: new ConeGeometry(1, 1, 16),
    dado: new BoxGeometry(1, 1, 1),
    cristal: new OctahedronGeometry(1),
    copa: new IcosahedronGeometry(1, 0),
    tronco: new CylinderGeometry(.72, 1, 1, 6),
    disco: new CylinderGeometry(1, 1, 1, 20),
  }
}

export type Geometrias = ReturnType<typeof modelosDoTabuleiro>

export function montarPeao(geometrias: Geometrias, cor: string, icone?: IconePeao) {
  const grupo = new Group()
  const material = new MeshLambertMaterial({ color: cor })
  const detalhe = new MeshLambertMaterial({ color: '#fff1d1' })
  function peca(geometria: BufferGeometry, x: number, y: number, z: number, a: number, b: number, c: number, claro = false) {
    const objeto = new Mesh(geometria, claro ? detalhe : material)
    objeto.position.set(x, y, z)
    objeto.scale.set(a, b, c)
    grupo.add(objeto)
  }
  peca(geometrias.pino, 0, .044, 0, 1, .088, 1)
  peca(geometrias.pino, 0, .088, 0, .95, .028, .95, true)
  if (icone === 'foguete') {
    peca(geometrias.esfera, 0, .24, 0, .083, .145, .083, true)
    peca(geometrias.cone, 0, .385, 0, .076, .14, .076)
    peca(geometrias.esfera, 0, .269, .068, .038, .038, .026)
    peca(geometrias.cone, -.082, .15, 0, .047, .14, .044)
    peca(geometrias.cone, .082, .15, 0, .047, .14, .044)
  } else if (icone === 'dado') {
    peca(geometrias.dado, 0, .225, 0, .232, .232, .232, true)
    for (const x of [-.063, 0, .063]) peca(geometrias.esfera, x, .225 + x, .115, .021, .021, .009)
    for (const z of [-.064, .064]) peca(geometrias.esfera, z, .342, z, .022, .009, .022)
    peca(geometrias.esfera, .115, .225, 0, .009, .022, .022)
  } else if (icone === 'castelo') {
    peca(geometrias.torre, 0, .235, 0, .86, .27, .86)
    peca(geometrias.aro, 0, .369, 0, .91, .045, .91, true)
    for (const x of [-.081, .081]) for (const z of [-.081, .081]) {
      peca(geometrias.bloco, x, .405, z, .067, .06, .067)
    }
  } else if (icone === 'diamante') {
    peca(geometrias.cristal, 0, .26, 0, .148, .172, .148, true)
  } else {
    peca(geometrias.cone, 0, .2, 0, .125, .225, .125)
    peca(geometrias.pino, 0, .29, 0, .47, .035, .47, true)
    peca(geometrias.esfera, 0, .37, 0, .092, .095, .092)
  }
  if (grupo.children.every((objeto) => (objeto as Mesh).material !== detalhe)) detalhe.dispose()
  return grupo
}
