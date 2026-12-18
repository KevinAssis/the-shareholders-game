import { COLUNAS, LINHAS, indiceCasa, percurso, type CasaProposta, type Celula, type Titulo, type TituloBase } from '@core'
import { lazy, Suspense, useCallback, useLayoutEffect, useMemo, useRef, useState,
  type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'

import { encurtarNomeCidade, localCidade, nomeCasa, rotuloCasas, rotuloDefesas } from './formatos.ts'
import { usePreferencias } from '../preferencias/store.ts'
import { corDoTexto, corExibida, temas } from '../preferencias/cores.ts'
import { ControlesTabuleiro } from './ControlesTabuleiro.tsx'
import { VisaoGeral, type Peao } from './VisaoGeral.tsx'
import { figuraPeao } from './imagemPeao.ts'
import { PeaoVisual } from './PeaoVisual.tsx'
import { ResumoCasas, ResumoDefesas } from './Construcoes.tsx'
import { bandeiraTitulo, ilustracaoTitulo, tipoVisualTitulo } from './arteTabuleiro.ts'
import { PaisagemTabuleiro, type JanelaTabuleiro } from './PaisagemTabuleiro.tsx'
import { criarTerreno, sementeDaPaisagem } from './terrenoTabuleiro.ts'

export interface MarcaTabuleiro { cor: string; rotulo: string }

const TAMANHO_CASA = 104
const TAMANHO_LOTE = 32
const ESPACO = 6

export interface PropsTabuleiro<T extends CasaProposta> {
  tridimensional?: boolean
  casas: T[]
  bases: Map<number, TituloBase>
  selecionada: number | null
  jogadores?: Peao[]
  grade?: { largura: number; altura: number }
  destinos?: ReadonlySet<number>
  caminho?: ReadonlyMap<number, string>
  modelo?: boolean
  editarCelulas?: (posicoes: readonly Celula[]) => void
  seguirPeao?: boolean
  focoNaSelecao?: boolean
  ajustarTela?: boolean
  visivel?: boolean
  comecarComMapaCompleto?: boolean
  meuId?: number
  posicaoOlimpiadas?: number
  camera?: ReactNode
  camada?: ReadonlyMap<number, MarcaTabuleiro>
  recorte?: JanelaTabuleiro
  clicar: (casa: T, indice: number) => void
}

const Tabuleiro3D = lazy(() => import('./tabuleiro3d/Tabuleiro3D.tsx'))

export function Tabuleiro<T extends CasaProposta>(props: PropsTabuleiro<T>) {
  const [falhou, setFalhou] = useState(false)
  if (!props.tridimensional || props.visivel === false || props.recorte || props.editarCelulas || props.modelo) return <TabuleiroPlano {...props} />

  return falhou
    ? <><p role="status">O 3D está indisponível neste dispositivo. Exibindo o mapa plano.</p><TabuleiroPlano {...props} /></>
    : <Suspense fallback={<p role="status">Carregando tabuleiro 3D…</p>}>
      <Tabuleiro3D {...props} clicar={(_, indice) => props.clicar(props.casas[indice], indice)} aoFalhar={() => setFalhou(true)} />
    </Suspense>
}

function TabuleiroPlano<T extends CasaProposta>({ casas, bases, selecionada, jogadores = [], meuId, clicar, grade, destinos, caminho,
  modelo, editarCelulas, seguirPeao = true, focoNaSelecao, ajustarTela, visivel = true, comecarComMapaCompleto = false, posicaoOlimpiadas, camera, camada,
  recorte }: PropsTabuleiro<T>) {
  const rolo = useRef<HTMLDivElement>(null)
  const gradeFixa = useRef<HTMLDivElement>(null)
  const centroPedido = useRef<{ x: number; y: number } | null>(null)
  const arrasteEdicao = useRef<{ id: number; x: number; y: number; visitadas: Set<number> } | null>(null)
  const ignorarClique = useRef(false)
  const preferencias = usePreferencias(({ dados }) => dados)
  const paleta = preferencias.tema === 'customizado' ? preferencias.paleta : temas[preferencias.tema].paleta
  const [foco, setFoco] = useState(meuId)
  const [zoom, setZoom] = useState(1)
  const [mapaCompleto, setGeral] = useState(() => comecarComMapaCompleto || !!ajustarTela && preferencias.layoutTabuleiro.abrirMapaCompleto)
  const geral = !recorte && mapaCompleto
  const [janela, setJanela] = useState({ x: 0, y: 0, largura: 12, altura: 12 })
  const largura = grade?.largura ?? COLUNAS
  const altura = grade?.altura ?? LINHAS
  const aparencia = preferencias.aparenciaTabuleiro
  const ruas = aparencia.ruas && !editarCelulas
  const parques = aparencia.parques && !editarCelulas && !modelo && !camada
  const terreno = useMemo(() => ruas || parques ? criarTerreno(largura, altura, casas, parques) : undefined,
    [ruas, parques, largura, altura, casas])
  const sementeParques = useMemo(() => parques
    ? sementeDaPaisagem(casas, largura, altura) : 0,
  [parques, casas, largura, altura])
  const tamanho = modelo ? TAMANHO_LOTE : TAMANHO_CASA
  const espaco = ruas ? ESPACO + (modelo ? 2 : 5) : ESPACO
  const passo = (tamanho + espaco) * zoom
  const peoes = jogadores.map((jogador) => ({
    ...jogador, casa: grade ? casas[jogador.posicao] : percurso[jogador.posicao],
  }))
  const focado = peoes.find((peao) => peao.id === foco)
  const selecionadaCasa = selecionada == null ? undefined : grade ? casas[selecionada] : percurso[selecionada]
  const alvo = focoNaSelecao ? selecionadaCasa : preferencias.seguirPeao && seguirPeao ? focado?.casa : undefined
  const alvoX = alvo?.posX
  const alvoY = alvo?.posY
  const virtual = !recorte && !!grade && casas.length > 800
  const limite = recorte ?? (virtual ? janela : undefined)
  const fixo = !!recorte

  const atualizarJanela = useCallback((area: HTMLDivElement) => {
    if (!virtual) return
    setJanela({
      x: Math.max(0, Math.floor(area.scrollLeft / passo) - 2),
      y: Math.max(0, Math.floor(area.scrollTop / passo) - 2),
      largura: Math.ceil(area.clientWidth / passo) + 5,
      altura: Math.ceil(area.clientHeight / passo) + 5,
    })
  }, [passo, virtual])

  const centralizar = useCallback((x: number, y: number) => {
    const area = rolo.current
    if (!area) return
    area.scrollTo({ left: (x + .5) * passo - area.clientWidth / 2,
      top: (y + .5) * passo - area.clientHeight / 2, behavior: 'instant' })
    atualizarJanela(area)
  }, [passo, atualizarJanela])

  useLayoutEffect(() => {
    const area = rolo.current
    if (!area || fixo || geral || !visivel || camera) return
    const centro = centroPedido.current
    if (centro) {
      centroPedido.current = null
      centralizar(centro.x, centro.y)
    } else if (alvoX !== undefined && alvoY !== undefined) {
      const x = alvoX * passo
      const y = alvoY * passo
      if (x < area.scrollLeft || x + passo > area.scrollLeft + area.clientWidth ||
          y < area.scrollTop || y + passo > area.scrollTop + area.clientHeight) centralizar(alvoX, alvoY)
    }
    atualizarJanela(area)
  }, [fixo, geral, alvoX, alvoY, passo, centralizar, atualizarJanela, visivel, camera])

  useLayoutEffect(() => {
    const area = rolo.current
    if (!area || !virtual || geral) return
    const observer = new ResizeObserver(() => atualizarJanela(area))
    observer.observe(area)
    return () => observer.disconnect()
  }, [virtual, geral, atualizarJanela])

  useLayoutEffect(() => {
    const area = rolo.current
    const conteudo = gradeFixa.current
    if (!area || !conteudo) return
    const ajustarZoom = () => {
      if (area.clientWidth && conteudo.offsetWidth) setZoom(Math.min(1.25, (area.clientWidth - 1) / conteudo.offsetWidth))
    }
    ajustarZoom()
    const observador = new ResizeObserver(ajustarZoom)
    observador.observe(area)
    return () => observador.disconnect()
  }, [fixo, recorte?.largura, tamanho, espaco])

  function irPara(x: number, y: number) {
    if (geral) {
      centroPedido.current = { x, y }
      setGeral(false)
    } else centralizar(x, y)
  }

  function mudarZoom(nivel: number) {
    const novo = Math.max(.5, Math.min(2, nivel))
    if (novo === zoom && !geral) return
    const area = rolo.current
    if (area && !geral) centroPedido.current = {
      x: (area.scrollLeft + area.clientWidth / 2) / passo - .5,
      y: (area.scrollTop + area.clientHeight / 2) / passo - .5,
    }
    setZoom(novo)
    setGeral(false)
  }

  function alternarGeral() {
    const area = rolo.current
    if (area && !geral) centroPedido.current = {
      x: (area.scrollLeft + area.clientWidth / 2) / passo - .5,
      y: (area.scrollTop + area.clientHeight / 2) / passo - .5,
    }
    setGeral(!geral)
  }

  function alternarNoTrajeto(event: MouseEvent<HTMLDivElement>, inicio = { x: event.clientX, y: event.clientY }, visitadas = new Set<number>()) {
    const area = rolo.current
    if (!editarCelulas || !area) return
    const caixa = event.currentTarget.getBoundingClientRect()
    const estilo = getComputedStyle(event.currentTarget)
    const origemX = caixa.left + Number.parseFloat(estilo.paddingLeft) * zoom
    const origemY = caixa.top + Number.parseFloat(estilo.paddingTop) * zoom
    const visor = area.getBoundingClientRect()
    const dx = event.clientX - inicio.x
    const dy = event.clientY - inicio.y
    // Intermediárias evitam pular casas quando o navegador agrupa movimentos rápidos.
    const amostras = Math.max(1, Math.ceil(4 * Math.max(Math.abs(dx), Math.abs(dy)) / passo))
    const celulas: Celula[] = []
    for (let i = 0; i <= amostras; i++) {
      const telaX = inicio.x + dx * i / amostras
      const telaY = inicio.y + dy * i / amostras
      if (telaX < visor.left || telaX >= visor.left + area.clientWidth ||
          telaY < visor.top || telaY >= visor.top + area.clientHeight) continue
      const x = telaX - origemX
      const y = telaY - origemY
      const posX = Math.floor(x / passo)
      const posY = Math.floor(y / passo)
      const indice = posY * largura + posX
      if (posX < 0 || posX >= largura || posY < 0 || posY >= altura || visitadas.has(indice) ||
          x % passo >= tamanho * zoom || y % passo >= tamanho * zoom) continue
      visitadas.add(indice)
      celulas.push({ posX, posY })
    }
    if (celulas.length) editarCelulas(celulas)
  }

  function iniciarEdicao(event: PointerEvent<HTMLDivElement>) {
    ignorarClique.current = event.pointerType === 'mouse' && event.isPrimary && event.button === 0
    if (!ignorarClique.current) return
    event.preventDefault()
    const inicio = { id: event.pointerId, x: event.clientX, y: event.clientY, visitadas: new Set<number>() }
    arrasteEdicao.current = inicio
    event.currentTarget.setPointerCapture(event.pointerId)
    alternarNoTrajeto(event, inicio, inicio.visitadas)
  }

  function moverEdicao(event: PointerEvent<HTMLDivElement>) {
    const inicio = arrasteEdicao.current
    if (inicio?.id !== event.pointerId) return
    alternarNoTrajeto(event, inicio, inicio.visitadas)
    inicio.x = event.clientX
    inicio.y = event.clientY
  }

  function cancelarEdicao(event: PointerEvent<HTMLDivElement>) {
    if (arrasteEdicao.current?.id === event.pointerId) arrasteEdicao.current = null
  }

  function clicarNaGrade(event: MouseEvent<HTMLDivElement>) {
    if (!ignorarClique.current || event.detail === 0) alternarNoTrajeto(event)
    ignorarClique.current = false
  }

  return <div className={`mapa-tabuleiro${ajustarTela ? ' mapa-ajustado' : ''}`} data-camera={camera ? true : undefined}
    style={ajustarTela ? { '--altura-tabuleiro': preferencias.layoutTabuleiro.alturaPaisagem / 100 } as CSSProperties : undefined}>
    {!recorte && <ControlesTabuleiro jogadores={jogadores} meuId={meuId} emFoco={foco} zoom={zoom} geral={geral}
      mover={(x, y) => rolo.current?.scrollBy({ left: x * passo, top: y * passo, behavior: 'instant' })}
      mudarZoom={mudarZoom} alternarGeral={alternarGeral} focar={(id) => {
        setFoco(id)
        const casa = peoes.find((p) => p.id === id)?.casa
        if (casa) irPara(casa.posX, casa.posY)
      }} />}
    {geral ? <VisaoGeral sedeOlimpiadas={posicaoOlimpiadas === undefined ? undefined : casas[posicaoOlimpiadas]} casas={casas} colunas={largura} linhas={altura} selecionada={selecionadaCasa} caminho={caminho}
      peoes={peoes} meuId={meuId} paleta={paleta} cores={preferencias.coresTitulos}
      bases={bases} rotular={comecarComMapaCompleto || !!camada} camada={camada} coresEspeciais={preferencias.coresEspeciais}
      terrenoMapa={terreno} ruas={ruas} sementeParques={sementeParques} ilustracoes={aparencia.ilustracoes && !camada}
      peaoGrande={aparencia.peaoGrande} limiteNomeCidade={aparencia.limiteNomeCidade} focar={irPara} /> :
    <div ref={rolo} className={recorte ? 'recorte-tabuleiro' : 'rolo-tabuleiro'}
      onScroll={virtual ? (e) => atualizarJanela(e.currentTarget) : undefined} tabIndex={recorte ? undefined : 0}
      role={recorte ? 'group' : undefined}
      aria-label={recorte ? `Tabuleiro, grade ${recorte.largura} por ${recorte.altura}` : 'Tabuleiro rolável'}>
    <div ref={recorte ? gradeFixa : undefined} className={`grade${editarCelulas ? ' grade-editavel' : ''}`}
      onClick={editarCelulas ? clicarNaGrade : undefined}
      onPointerDown={editarCelulas ? iniciarEdicao : undefined} onPointerMove={editarCelulas ? moverEdicao : undefined}
      onPointerUp={editarCelulas ? (event) => { moverEdicao(event); cancelarEdicao(event) } : undefined}
      onPointerCancel={editarCelulas ? cancelarEdicao : undefined}
      onLostPointerCapture={editarCelulas ? cancelarEdicao : undefined} style={{
      '--colunas': recorte?.largura ?? largura, '--linhas': recorte?.altura ?? altura,
      '--tamanho-casa': `${tamanho}px`, '--espaco-casas': `${espaco}px`, zoom,
    } as CSSProperties}>
      {terreno && <PaisagemTabuleiro mapa={terreno} largura={largura} altura={altura} ruas={ruas}
        semente={sementeParques} janela={limite} origem={recorte} />}
      {casas.map((casa, ordem) => {
        if (limite && (casa.posX < limite.x || casa.posX >= limite.x + limite.largura ||
          casa.posY < limite.y || casa.posY >= limite.y + limite.altura)) return null
        const base = bases.get(casa.tituloBaseId)
        const bandeira = aparencia.bandeiras && !camada ? bandeiraTitulo(base) : undefined
        const ilustracao = aparencia.ilustracoes && !camada ? ilustracaoTitulo(base) : undefined
        const indice = grade ? ordem : indiceCasa(casa.posX, casa.posY)
        const peoes = jogadores.filter((jogador) => jogador.posicao === indice)
        const peaoGrande = aparencia.peaoGrande && (peoes.find((peao) => peao.id === meuId && figuraPeao(peao)) ?? peoes.find(figuraPeao))
        const peoesNaLinha = peaoGrande ? peoes.filter((peao) => peao.id !== peaoGrande.id || peao.nomeComIcone) : peoes
        const marca = camada?.get(ordem)
        const cor = marca?.cor ?? corExibida(base, casa.cor, preferencias.coresTitulos, preferencias.coresEspeciais)
        const destino = destinos?.has(indice)
        const noCaminho = caminho?.get(indice)
        const sede = indice === posicaoOlimpiadas
        const descricao = nomeCasa(base, casa.nivel)
        const quantidade = casa.casas ?? 0
        const defesas = casa.defesas ?? 0
        const local = localCidade(base)
        const destaque = peoes.some((jogador) => jogador.id === meuId)
        const dono = 'jogadorId' in casa && jogadores.find((jogador) => jogador.id === casa.jogadorId)
        const minhaCota = meuId !== undefined && (!dono || dono.id !== meuId) && 'cotas' in casa &&
          !!(casa.cotas as Titulo['cotas'])?.[meuId] && jogadores.find((jogador) => jogador.id === meuId)
        if (modelo) return <div className="lote" key={`${casa.posX},${casa.posY}`} style={{ gridColumn: casa.posX + 1,
          gridRow: casa.posY + 1 }} title={`Casa ${indice + 1}`} />
        return <button type="button" key={indice} aria-pressed={selecionada === indice}
          className={`casa ${destaque ? 'minha-posicao' : ''} ${base?.tipo === 'ESPECIAL' ? 'especial' : ''} ${destino ? 'destino' : ''} ${noCaminho ? 'caminho' : ''} ${sede ? 'casa-olimpiadas' : ''}`}
          title={[descricao, marca?.rotulo, sede && 'Sede das Olimpíadas', local, quantidade > 0 && `Casas: ${rotuloCasas(casa)}`, defesas > 0 && `Defesas: ${rotuloDefesas(casa)}`].filter(Boolean).join(' · ')}
          aria-label={[descricao, marca?.rotulo, sede && 'Sede das Olimpíadas', local, quantidade > 0 && `Casas: ${rotuloCasas(casa)}`,
            defesas > 0 && `Defesas: ${rotuloDefesas(casa)}`, destino && 'destino possível', noCaminho && `passo ${noCaminho} do trajeto`,
            dono && `proprietário: ${dono.nome}`, peoes.length > 0 && peoes.map((peao) => peao.nome).join(', ')]
            .filter(Boolean).join(', ')}
          style={{ '--cor-casa': cor, '--texto-casa': cor ? corDoTexto(cor) : undefined, gridColumn: casa.posX - (recorte?.x ?? 0) + 1,
            gridRow: casa.posY - (recorte?.y ?? 0) + 1 } as CSSProperties}
          onClick={() => clicar(casa, ordem)}>
          {noCaminho && <span className="passo-trilha" aria-hidden="true">{noCaminho}</span>}
          {ilustracao && <span className="ilustracao-titulo" aria-hidden="true" style={{ maskImage: `url("${ilustracao}")` }} />}
          {peaoGrande && <PeaoVisual jogador={peaoGrande} classe="peao-central-tabuleiro" />}
          <span className="linha-casa">{sede && <span aria-hidden="true">🏅</span>}{bandeira && <img className="bandeira-titulo" src={bandeira} alt="" />}
            <span className="tipo-casa">{tipoVisualTitulo(base, local)}</span>
          </span>
          <strong className={base?.tipo === 'CIDADE' ? 'nome-cidade-tabuleiro' : undefined}>
            {base?.tipo === 'CIDADE' ? encurtarNomeCidade(descricao, aparencia.limiteNomeCidade) : descricao}
          </strong>
          {marca && <small className="rotulo-camada-tabuleiro">{marca.rotulo}</small>}
          {(quantidade > 0 || defesas > 0) && <span className="melhorias-no-tabuleiro">
            <ResumoCasas titulo={casa} compactoNoMapa />
            <ResumoDefesas titulo={casa} compactoNoMapa />
          </span>}
          {(dono || minhaCota) && <span className="dono">
            {dono && <><PeaoVisual jogador={dono} /><span>{dono.nome}</span></>}
            {minhaCota && <span title="Você possui cotas neste título"><PeaoVisual jogador={minhaCota} /></span>}
          </span>}
          {peoesNaLinha.length > 0 && <span className="peoes" aria-label={peoesNaLinha.map((peao) => peao.nome).join(', ')}>
            {peoesNaLinha.map((peao) => {
              const figura = peaoGrande && peaoGrande.id === peao.id ? undefined : figuraPeao(peao)
              const fundo = peao.corPeao ?? peao.marcador?.cor
              const comNome = figura && peao.nomeComIcone
              return <span key={peao.id} title={peao.nome}
                className={`nome-com-emoji${peao.id === meuId ? ' meu-peao' : ''}${figura ? ' peao-com-icone' : ''}${comNome ? ' peao-icone-e-nome' : ''}`}
                style={fundo ? { background: fundo, color: corDoTexto(fundo) } : undefined}>
                {figura ? <><img src={figura} alt={comNome ? '' : peao.nome} />{comNome && <span>{peao.nome}</span>}</> : peao.nome}
              </span>
            })}
          </span>}
        </button>
      })}
    </div>
    </div>}
    {camera}
  </div>
}
