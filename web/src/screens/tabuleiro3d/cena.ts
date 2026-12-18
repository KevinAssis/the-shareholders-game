import {
  Box3, CanvasTexture, Color, Group, HemisphereLight, DirectionalLight, InstancedMesh, Matrix4, Mesh,
  MeshLambertMaterial, PerspectiveCamera, Plane, Raycaster, Scene, Sprite, SpriteMaterial,
  SRGBColorSpace, Texture, Vector2, Vector3, WebGLRenderer, type Material, type Object3D,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { modelosDoTabuleiro, montarPeao, type Geometrias } from './modelos.ts'
import { BASE_URL } from '../../repositories/backend.ts'
import { modelosProntos } from './modelosProntos.ts'
import type { IconePeao, QuantidadesPorNivel } from '@core'
import { criarFaces, type Face3D } from './faces.ts'
import { arvoresDoParque } from '../terrenoTabuleiro.ts'

export interface Lote3D extends Face3D {
  caminho?: string
  destino?: boolean
  sede?: boolean
  limite: number
  casas: QuantidadesPorNivel
  defesas: QuantidadesPorNivel
}

export interface Peao3D {
  id: number
  lote: Lote3D
  cor: string
  nome: string
  icone?: IconePeao
  figura?: string
  modelo?: string
  mostrarNome?: boolean
}

const corExcedente = '#754407'
const coresCasas = ['#70d69e', '#6bcced', '#ffd97b', '#fca28b', '#cbb9ff']
const coresDefesas = ['#a0b6cb', '#7a9cba', '#6283ae', '#5669ab', '#6652a1']
const passo = 1.24
const topo = .12
const chao = new Plane(new Vector3(0, 1, 0), -topo)
type Peca = [x: number, y: number, z: number, a: number, b: number, c: number, cor: string]
type MatrizPecas = Partial<Record<keyof Geometrias, Peca[]>>

const chave = (x: number, z: number) => `${x},${z}`
const soma = (niveis: QuantidadesPorNivel) => niveis.reduce((total, atual) => total + atual, 0)
const andares = (lote: Lote3D, tipo: 'casas' | 'defesas') => Math.min(lote.limite || Infinity, soma(lote[tipo]))
export const excedente = (lote: Lote3D, tipo: 'casas' | 'defesas') => soma(lote[tipo]) - andares(lote, tipo)
const alturaPilha = (lote: Lote3D, tipo: 'casas' | 'defesas') => andares(lote, tipo) * .135
const alturaTorre = (lote: Lote3D) => Math.max(alturaPilha(lote, 'casas'), alturaPilha(lote, 'defesas'))
export const torreAlta = (lote: Lote3D) => alturaTorre(lote) > 2

function montarParque(lote: Face3D, pecas: MatrizPecas) {
  if (!lote.parque) return
  const x = lote.x * passo
  const z = lote.z * passo
  const discos = pecas.disco ??= []
  const troncos = pecas.tronco ??= []
  const copas = pecas.copa ??= []
  const areia = '#f1dab0'
  if (lote.parque !== 'bosque') pecas.bloco!.push([x, .061, z, .154, .005, 1.096, areia])
  for (const [u, v, verde, raio] of arvoresDoParque(lote.parque)) {
    const a = x + (u - .5) * 1.1
    const b = z + (v - .5) * 1.1
    const tamanho = raio * 1.06
    discos.push([a + .04, .061, b + .025, tamanho * 1.1, .005, tamanho * .77, '#829e66'])
    troncos.push([a, .15, b, .026, .18, .026, '#70503b'])
    copas.push([a, .235 + tamanho * .55, b, tamanho, tamanho * 1.08, tamanho, verde])
    copas.push([a - tamanho * .25, .25 + tamanho * .88, b - tamanho * .15,
      tamanho * .70, tamanho * .83, tamanho * .71, verde === '#649754' ? '#7da965' : '#57935c'])
  }
  if (lote.parque === 'praca') {
    pecas.bloco!.push([x, .061, z, 1.096, .005, .154, areia])
    discos.push([x, .097, z, .23, .075, .23, '#e6d9b9'])
    discos.push([x, .136, z, .194, .008, .194, '#459ba9'])
    discos.push([x, .172, z, .043, .069, .043, '#eee5cc'])
    discos.push([x, .212, z, .084, .026, .084, '#accecf'])
    discos.push([x, .227, z, .063, .008, .063, '#6eb9c8'])
    discos.push([x, .233, z, .027, .005, .027, '#c7f0ec'])
  }
}

function pilha(lote: Lote3D, tipo: 'casas' | 'defesas', pecas: MatrizPecas) {
  const niveis = lote[tipo]
  const defesa = tipo === 'defesas'
  const total = andares(lote, tipo)
  const x = lote.x * passo + (defesa ? .245 : -.245)
  const z = lote.z * passo - .235
  const corpo = defesa ? (pecas.torre ??= []) : (pecas.bloco ??= [])
  let indice = 0
  for (let nivel = 4; nivel >= 0 && indice < total; nivel--) {
    const cor = (defesa ? coresDefesas : coresCasas)[nivel]
    // Em pilhas gigantes, agrupe andares da mesma cor preservando a altura real.
    const grupo = Math.ceil(total / 1000)
    const fim = Math.min(total, indice + niveis[nivel])
    while (indice < fim) {
      const espessura = Math.min(grupo, fim - indice) * .135
      const y = topo + indice * .135
      corpo.push([x, y + (espessura - .03) / 2, z, defesa ? 1 : .272, espessura - .03, defesa ? 1 : .272, cor])
      indice = Math.min(indice + grupo, fim)
      if (defesa) (pecas.aro ??= []).push([x, y + espessura - .024, z, 1, .027, 1, '#344761'])
      else (pecas.bloco ??= []).push([x, y + espessura - .024, z, .288, .024, .288, '#40394d'])
    }
  }
  if (!indice) return
  const y = topo + indice * .135
  const extra = excedente(lote, tipo)
  // Um aro para unidades, dois para dezenas, três para centenas e quatro para milhares.
  const aros = extra > 0 ? Math.min(4, Math.floor(Math.log10(extra)) + 1) : 0
  for (let i = 0; i < aros; i++) {
    const centro = y - .02 - i * .047
    if (defesa) (pecas.aro ??= []).push([x, centro, z, 1.12, .03, 1.12, '#ffcb45'])
    else (pecas.bloco ??= []).push([x, centro, z, .325, .03, .325, '#ffcb45'])
  }
  if (defesa) {
    for (const dx of [-.087, .087]) for (const dz of [-.087, .087]) {
      (pecas.bloco ??= []).push([x + dx, y + .027, z + dz, .065, .054, .065, '#b3c5d6'])
    }
  } else {
    (pecas.telhado ??= []).push([x, y + .043, z, 1.28, 1, 1.28, '#b65846'])
  }
}

function liberarModelo(objeto: Object3D) {
  const materiais = new Set<Material>()
  const texturas = new Set<Texture>()
  objeto.traverse((item) => {
    if (!(item instanceof Mesh)) return
    item.geometry.dispose()
    const usados: Material[] = Array.isArray(item.material) ? item.material : [item.material]
    usados.forEach((material) => materiais.add(material))
  })
  for (const material of materiais) {
    for (const valor of Object.values(material)) if (valor instanceof Texture) texturas.add(valor)
    material.dispose()
  }
  for (const textura of texturas) {
    if (textura.source.data instanceof ImageBitmap) textura.source.data.close()
    textura.dispose()
  }
}

export function criarCena(area: HTMLDivElement, texto: HTMLCanvasElement, largura: number, altura: number, aoPerderContexto: () => void) {
  const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  const contexto = texto.getContext('2d')
  const cena = new Scene()
  const perspectiva = 43
  const maximo = Math.max(48, Math.hypot(largura, altura) * passo * 3.1)
  const camera = new PerspectiveCamera(perspectiva, 1, .09, maximo * 2)
  const controle = new OrbitControls(camera, renderer.domElement)
  controle.minDistance = 1.8
  controle.maxDistance = maximo
  controle.minPolarAngle = .06
  controle.maxPolarAngle = Math.PI * .455
  controle.zoomSpeed = .8
  controle.keyPanSpeed = 26
  renderer.domElement.setAttribute('aria-hidden', 'true')
  renderer.domElement.addEventListener('webglcontextlost', aoPerderContexto)
  area.prepend(renderer.domElement)

  cena.add(new HemisphereLight('#f5f8ff', '#8d9bb6', 1.72))
  const sol = new DirectionalLight('#fff1d8', 1.5)
  sol.position.set(-8, 14, -5)
  cena.add(sol)
  const geometrias = modelosDoTabuleiro()
  const material = new MeshLambertMaterial({ color: '#ffffff' })
  const piso = new Mesh(geometrias.bloco, new MeshLambertMaterial())
  const base = new Mesh(geometrias.bloco, new MeshLambertMaterial())
  const centroX = (largura - 1) * passo / 2
  const centroZ = (altura - 1) * passo / 2
  piso.scale.set(largura * passo + .18, .1, altura * passo + .18)
  piso.position.set(centroX, -.05, centroZ)
  base.scale.set(largura * passo + .32, .17, altura * passo + .32)
  base.position.set(centroX, -.185, centroZ)
  cena.add(base, piso)
  const tabuleiro = new Group()
  const jogadores = new Group()
  const destaque = new Group()
  const realce = new MeshLambertMaterial({ color: '#ffe4a5' })
  for (const lado of [-1, 1]) {
    const horizontal = new Mesh(geometrias.bloco, realce)
    horizontal.position.set(0, topo + .014, lado * .536)
    horizontal.scale.set(1.112, .028, .041)
    const vertical = new Mesh(geometrias.bloco, realce)
    vertical.position.set(lado * .536, topo + .014, 0)
    vertical.scale.set(.041, .028, 1.03)
    destaque.add(horizontal, vertical)
  }
  destaque.visible = false
  const faces = criarFaces(passo, topo, solicitar)
  cena.add(tabuleiro, faces.face, jogadores, destaque)

  let lotes = new Map<string, Lote3D>()
  let rotulos: { lote?: Lote3D; x: number; y: number; z: number; texto: string; cor: string }[] = []
  let sede: Lote3D | undefined
  let torres: Lote3D[] = []
  let alturaMaxima = 0
  let selecionada: Lote3D | undefined
  let px = 1
  let w = 1
  let h = 1
  let frame = 0
  let destruida = false
  const pecasJogadores = new Map<number, {
    chave: string; grupo: Group; peao: Peao3D; sprites?: Sprite; importado?: Group; ativo: boolean; rotulo: boolean
  }>()
  const ponto = new Vector3()
  const matrizes = new Matrix4()
  const cor = new Color()
  const loader = new GLTFLoader()
  loader.manager.setURLModifier((url) => {
    const raiz = `${BASE_URL}/jogadores/peoes-salvos/`
    if (!url.startsWith('blob:') && !(url.startsWith(raiz) && /^[a-f0-9]{64}\.glb$/.test(url.slice(raiz.length)))) {
      throw new Error('O modelo deve usar apenas dados internos.')
    }
    return url
  })

  function projetar(x: number, y: number, z: number) {
    ponto.set(x, y, z).project(camera)
    if (Math.abs(ponto.x) > 1.1 || Math.abs(ponto.y) > 1.1 || Math.abs(ponto.z) > 1) return
    return [(ponto.x + 1) * w / 2, (1 - ponto.y) * h / 2] as const
  }

  function renderizar() {
    frame = 0
    const distancia = camera.position.distanceTo(controle.target)
    faces.desenharPerto(controle.target.x, controle.target.z, distancia, controle.getAzimuthalAngle())
    if (camera.position.y < .2) {
      camera.position.y = .2
      camera.lookAt(controle.target)
    }
    renderer.render(cena, camera)
    if (!contexto) return
    contexto.setTransform(px, 0, 0, px, 0, 0)
    contexto.clearRect(0, 0, w, h)
    const ocupados: [number, number, number, number][] = []
    function rotulo(x: number, y: number, z: number, valor: string, fundo: string, prioridade = false) {
      if (!contexto) return
      const pos = projetar(x, y, z)
      if (!pos) return
      const [u, yTela] = pos
      const meio = Math.min(77, contexto.measureText(valor).width / 2) + 4
      const livre = (v: number) => !ocupados.some(([a, b, c, d]) =>
        u + meio > a && u - meio < b && v + 8 > c && v - 8 < d)
      let v = yTela
      if (!prioridade && !livre(v)) {
        if (fundo !== corExcedente) return
        v -= 20
        if (v < 8 || !livre(v)) return
      }
      ocupados.push([u - meio - 2, u + meio + 2, v - 9, v + 9])
      contexto.fillStyle = fundo
      contexto.fillRect(u - meio, v - 8, meio * 2, 16)
      contexto.fillStyle = '#fff8eb'
      contexto.fillText(valor, u, v, meio * 2 - 8)
    }
    contexto.font = '600 11px system-ui'
    contexto.textAlign = 'center'
    contexto.textBaseline = 'middle'
    if (sede) rotulo(sede.x * passo, topo + .12, sede.z * passo + .18, '🏅 Olimpíadas', '#84420b', true)
    if (selecionada && selecionada !== sede) rotulo(selecionada.x * passo, topo + .05, selecionada.z * passo + .37,
      selecionada.marca ?? selecionada.nome, '#382a44', true)
    if (distancia >= 22 && selecionada && torreAlta(selecionada)) {
      for (const tipo of ['casas', 'defesas'] as const) {
        const quantidade = soma(selecionada[tipo])
        if (!quantidade) continue
        rotulo(selecionada.x * passo + (tipo === 'casas' ? -.245 : .245),
          topo + alturaPilha(selecionada, tipo), selecionada.z * passo - .235,
          quantidade + ' ' + tipo, tipo === 'casas' ? '#286549' : '#344b70')
      }
    }
    if (distancia < 22) {
      for (const peca of pecasJogadores.values()) {
        if (!peca.rotulo) continue
        const posicao = peca.grupo.position
        rotulo(posicao.x, posicao.y + .54, posicao.z, peca.peao.nome, '#1c2940')
      }
      for (const item of rotulos) {
        if (item.lote && faces.contem(item.lote)) continue
        if (Math.abs(item.x - controle.target.x) > 30 || Math.abs(item.z - controle.target.z) > 30) continue
        rotulo(item.x, item.y, item.z, item.texto, item.cor)
      }
    }
  }

  function solicitar() {
    if (!frame && !destruida) frame = requestAnimationFrame(renderizar)
  }

  const observador = new ResizeObserver(() => {
    w = Math.max(1, area.clientWidth)
    h = Math.max(1, area.clientHeight)
    px = Math.min(devicePixelRatio || 1, 2)
    renderer.setPixelRatio(px)
    renderer.setSize(w, h, false)
    texto.width = Math.round(w * px)
    texto.height = Math.round(h * px)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    solicitar()
  })
  observador.observe(area)
  controle.addEventListener('change', solicitar)

  function atualizarLotes(dados: Lote3D[], parques: Face3D[], ruas: boolean) {
    faces.atualizar([...dados, ...parques])
    for (const objeto of [...tabuleiro.children]) {
      tabuleiro.remove(objeto)
      if (objeto instanceof InstancedMesh) objeto.dispose()
    }
    lotes = new Map(dados.map((lote) => [chave(lote.x, lote.z), lote]))
    sede = dados.find((lote) => lote.sede)
    torres = dados.filter((lote) => alturaTorre(lote) > 0)
    alturaMaxima = torres.reduce((h, lote) => Math.max(h, alturaTorre(lote)), 0)
    controle.maxDistance = Math.max(maximo, alturaMaxima * 5)
    camera.far = controle.maxDistance * 2
    camera.updateProjectionMatrix()
    rotulos = []
    const pecas: MatrizPecas = { bloco: [] }
    const blocos = pecas.bloco!
    for (const parque of parques) {
      blocos.push([parque.x * passo, .029, parque.z * passo, 1.1, .058, 1.1, parque.cor])
      montarParque(parque, pecas)
    }
    for (const lote of dados) {
      const x = lote.x * passo
      const z = lote.z * passo
      blocos.push([x, topo / 2, z, 1.1, topo, 1.1, lote.cor])
      const estado = lote.sede ? '#ffb83e' : lote.destino ? '#70f1e2' : lote.caminho ? '#fff2ab' : undefined
      if (estado) blocos.push([x, topo + .008, z + .49, .99, .02, .085, estado])
      const leste = lotes.has(chave(lote.x + 1, lote.z))
      const sul = lotes.has(chave(lote.x, lote.z + 1))
      if (ruas && leste) {
        blocos.push([x + passo / 2, .026, z, .145, .047, .37, '#555a70'])
        blocos.push([x + passo / 2, .05, z, .14, .008, .017, '#f8d88f'])
      }
      if (ruas && sul) {
        blocos.push([x, .026, z + passo / 2, .37, .047, .145, '#555a70'])
        blocos.push([x, .05, z + passo / 2, .017, .008, .14, '#f8d88f'])
      }
      pilha(lote, 'casas', pecas)
      pilha(lote, 'defesas', pecas)
      const casas = soma(lote.casas)
      const defesas = soma(lote.defesas)
      rotulos.push({ lote, x, y: topo, z: z + .37, texto: lote.marca ?? lote.nome, cor: '#233145' })
      if (lote.caminho) rotulos.push({ x: x + .38, y: topo + .025, z: z + .43, texto: lote.caminho, cor: '#5b4321' })
      const casasExtras = excedente(lote, 'casas')
      const defesasExtras = excedente(lote, 'defesas')
      if (casas) rotulos.push({ x: x - .245, y: topo + alturaPilha(lote, 'casas') + .15, z: z - .235,
        texto: casasExtras ? `⌂ +${casasExtras}` : `⌂ ${casas}`, cor: casasExtras ? corExcedente : '#3f3250' })
      if (defesas) rotulos.push({ x: x + .245, y: topo + alturaPilha(lote, 'defesas') + .14, z: z - .235,
        texto: defesasExtras ? `⬟ +${defesasExtras}` : `⬟ ${defesas}`, cor: defesasExtras ? corExcedente : '#344b70' })
    }
    for (const [nome, itens] of Object.entries(pecas)) {
      if (!itens.length) continue
      const malha = new InstancedMesh(geometrias[nome as keyof Geometrias], material, itens.length)
      itens.forEach(([x, y, z, a, b, c, fundo], i) => {
        matrizes.makeScale(a, b, c).setPosition(x, y, z)
        malha.setMatrixAt(i, matrizes)
        malha.setColorAt(i, cor.set(fundo))
      })
      tabuleiro.add(malha)
    }
    solicitar()
  }

  function retirar(peca: ReturnType<typeof pecasJogadores.get>) {
    if (!peca) return
    peca.ativo = false
    peca.sprites?.material.map?.dispose()
    peca.sprites?.material.dispose()
    if (peca.importado) {
      peca.grupo.remove(peca.importado)
      liberarModelo(peca.importado)
    }
    const materiais = new Set<Material>()
    peca.grupo.traverse((objeto) => { if (objeto instanceof Mesh) materiais.add(objeto.material as Material) })
    materiais.forEach((item) => item.dispose())
    jogadores.remove(peca.grupo)
  }

  function atualizarPeoes(dados: Peao3D[], semi: boolean) {
    const presentes = new Set(dados.map(({ id }) => id))
    for (const [id, peca] of pecasJogadores) {
      if (presentes.has(id)) continue
      retirar(peca)
      pecasJogadores.delete(id)
    }
    const ocupacao = new Map<Lote3D, number>()
    for (const peao of dados) {
      const { id, icone, figura, modelo, cor } = peao
      const usarModelo = !semi && modelo
      const nativo = !semi && !usarModelo && icone && modelosProntos.has(icone) ? icone : undefined
      const imagem = nativo ? undefined : figura
      const identidade = `${cor}:${nativo}:${imagem}:${usarModelo}`
      let peca = pecasJogadores.get(id)
      if (peca?.chave !== identidade) {
        retirar(peca)
        const grupo = montarPeao(geometrias, cor, nativo)
        const nova = { chave: identidade, grupo, peao, ativo: true, rotulo: false }
        peca = nova
        pecasJogadores.set(id, nova)
        jogadores.add(grupo)
        if (imagem) {
          const sprite = new Sprite(new SpriteMaterial({ transparent: true, alphaTest: .1 }))
          sprite.position.y = .295
          sprite.scale.set(.365, .365, 1)
          sprite.visible = false
          const atual = peca
          peca.sprites = sprite
          grupo.add(sprite)
          const img = new Image()
          img.onload = () => {
            if (!atual.ativo) return
            const tela = document.createElement('canvas')
            tela.width = tela.height = 128
            const ctx = tela.getContext('2d')
            if (!ctx) return
            ctx.drawImage(img, 0, 0, 128, 128)
            const textura = new CanvasTexture(tela)
            textura.colorSpace = SRGBColorSpace
            sprite.material.map = textura
            sprite.material.needsUpdate = true
            sprite.visible = !atual.importado
            for (const parte of grupo.children.slice(2)) if (parte !== sprite && parte !== atual.importado) parte.visible = false
            solicitar()
          }
          img.src = imagem
        }
        if (usarModelo) {
          const atual = peca
          loader.load(usarModelo, ({ scene }) => {
            if (!atual.ativo) return liberarModelo(scene)
            const caixa = new Box3().setFromObject(scene)
            const centro = caixa.getCenter(new Vector3())
            const tamanho = caixa.getSize(new Vector3())
            const escala = Math.min(.38 / tamanho.x, .43 / tamanho.y, .38 / tamanho.z)
            if (!Number.isFinite(escala) || escala <= 0 || !Number.isFinite(centro.length())) return liberarModelo(scene)
            const suporte = new Group()
            suporte.add(scene)
            suporte.scale.setScalar(escala)
            suporte.position.set(-centro.x * escala, .102 - caixa.min.y * escala, -centro.z * escala)
            atual.importado = suporte
            for (const parte of grupo.children.slice(2)) parte.visible = false
            grupo.add(suporte)
            solicitar()
          }, undefined, () => {})
        }
      }
      peca.peao = peao
      peca.rotulo = !!peao.mostrarNome || (!figura && !nativo && !usarModelo)
      const indice = ocupacao.get(peao.lote) ?? 0
      ocupacao.set(peao.lote, indice + 1)
      const angulo = indice * 2.4
      const raio = indice === 0 ? 0 : Math.min(.34, .17 + indice * .033)
      peca.grupo.position.set(peao.lote.x * passo + Math.cos(angulo) * raio,
        topo + Math.max(0, indice - 5) * .028, peao.lote.z * passo + .164 + Math.sin(angulo) * raio * .68)
      peca.grupo.scale.setScalar(indice > 0 ? .75 : 1)
    }
    solicitar()
  }

  function selecionar(lote?: Lote3D) {
    selecionada = lote
    destaque.visible = !!lote
    if (lote) destaque.position.set(lote.x * passo, 0, lote.z * passo)
    solicitar()
  }

  function centralizar(lote?: Pick<Lote3D, 'x' | 'z'>, reiniciar = false) {
    if (controle.maxPolarAngle > Math.PI / 2) reiniciar = true
    controle.maxPolarAngle = Math.PI * .455
    const deslocamento = camera.position.clone().sub(controle.target)
    controle.target.set((lote?.x ?? (largura - 1) / 2) * passo, 0, (lote?.z ?? (altura - 1) / 2) * passo)
    if (reiniciar) {
      deslocamento.set(.52, .82, 1.13)
      if (lote) {
        const lateral = new Vector3(lote.x - (largura - 1) / 2, 0, lote.z - (altura - 1) / 2)
        if (lateral.lengthSq() > .2) deslocamento.copy(lateral.setLength(1.22)).setY(1.08)
        deslocamento.multiplyScalar(4.7)
      } else {
        const vertical = alturaMaxima > 2 ? alturaMaxima : 0
        controle.target.y = vertical / 2
        const diagonal = Math.hypot(largura * passo, altura * passo, vertical)
        const ajuste = Math.min(1, Math.max(.38, area.clientWidth / Math.max(1, area.clientHeight)))
        deslocamento.setLength(Math.min(controle.maxDistance, Math.max(6, diagonal * 1.28 / ajuste)))
      }
    }
    camera.position.copy(controle.target).add(deslocamento)
    controle.update()
    solicitar()
  }

  const raio = new Raycaster()
  const mouse = new Vector2()
  const caixaPilha = new Box3()
  const acertou = new Vector3()
  function localizar(x: number, y: number) {
    const limites = area.getBoundingClientRect()
    mouse.set((x - limites.left) / limites.width * 2 - 1, 1 - (y - limites.top) / limites.height * 2)
    raio.setFromCamera(mouse, camera)
    const local = raio.ray.intersectPlane(chao, ponto)
    let maisProxima = local ? raio.ray.origin.distanceToSquared(local) : Infinity
    let destino = local ? lotes.get(chave(Math.round(local.x / passo), Math.round(local.z / passo))) : undefined
    for (const lote of torres) {
      for (const tipo of ['casas', 'defesas'] as const) {
        const altura = alturaPilha(lote, tipo)
        if (!altura) continue
        const cx = lote.x * passo + (tipo === 'casas' ? -.245 : .245)
        const cz = lote.z * passo - .235
        caixaPilha.min.set(cx - .17, topo, cz - .17)
        caixaPilha.max.set(cx + .17, topo + altura + .075, cz + .17)
        if (!raio.ray.intersectBox(caixaPilha, acertou)) continue
        const distancia = raio.ray.origin.distanceToSquared(acertou)
        if (distancia < maisProxima) {
          maisProxima = distancia
          destino = lote
        }
      }
    }
    return destino
  }

  return {
    controle, atualizarLotes, atualizarPeoes, centralizar, selecionar, localizar,
    atualizarCorTabuleiro(tabuleiro: string) {
      piso.material.color.set(tabuleiro)
      base.material.color.copy(piso.material.color).multiplyScalar(.62)
      solicitar()
    },
    olharParaCima(lote: Lote3D) {
      const x = lote.x * passo
      const z = lote.z * passo - .235
      controle.target.set(x, 2.4, z)
      camera.position.set(x + .16, .45, z + .7)
      controle.maxPolarAngle = Math.acos((camera.position.y - controle.target.y) / camera.position.distanceTo(controle.target))
      controle.update()
      solicitar()
    },
    enquadrarTorre(lote: Lote3D) {
      controle.maxPolarAngle = Math.PI * .455
      const altura = alturaTorre(lote)
      controle.target.set(lote.x * passo, topo + altura / 2, lote.z * passo - .235)
      camera.position.set(.28, .18, 1).setLength((altura + 1) * 1.55).add(controle.target)
      controle.update()
      solicitar()
    },
    deslocar(x: number, z: number) {
      const frente = camera.position.clone().sub(controle.target).setY(0).normalize()
      const passo = Math.max(.25, camera.position.distanceTo(controle.target) * .095)
      const delta = new Vector3(frente.z * x + frente.x * z, 0, -frente.x * x + frente.z * z).multiplyScalar(passo)
      controle.target.add(delta)
      camera.position.add(delta)
      controle.update()
    },
    aproximar(fator: number) {
      const delta = camera.position.clone().sub(controle.target)
      delta.setLength(Math.max(controle.minDistance, Math.min(controle.maxDistance, delta.length() * fator)))
      camera.position.copy(controle.target).add(delta)
      controle.update()
    },
    destruir() {
      destruida = true
      cancelAnimationFrame(frame)
      observador.disconnect()
      controle.dispose()
      for (const peca of pecasJogadores.values()) retirar(peca)
      for (const objeto of tabuleiro.children) if (objeto instanceof InstancedMesh) objeto.dispose()
      Object.values(geometrias).forEach((item) => item.dispose())
      faces.destruir()
      material.dispose()
      piso.material.dispose()
      base.material.dispose()
      realce.dispose()
      renderer.domElement.removeEventListener('webglcontextlost', aoPerderContexto)
      renderer.dispose()
      renderer.forceContextLoss()
      renderer.domElement.remove()
    },
  }
}
