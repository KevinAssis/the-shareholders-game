import { COLUNAS, LINHAS, contagemCasas, contagemDefesas, indiceCasa, type CasaProposta } from '@core'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { corExibida, temas } from '../../preferencias/cores.ts'
import { usePreferencias } from '../../preferencias/store.ts'
import { coresPeoes } from '../Placar.tsx'
import { bandeiraTitulo, ilustracaoTitulo, tipoVisualTitulo } from '../arteTabuleiro.ts'
import { corDoParque, criarTerreno, sementeDaPaisagem, terreno, tipoParque } from '../terrenoTabuleiro.ts'
import { encurtarNomeCidade, localCidade, nomeCasa, useFormatosNumericos } from '../formatos.ts'
import { figuraPeao, urlArquivoPeao } from '../imagemPeao.ts'
import type { PropsTabuleiro } from '../Tabuleiro.tsx'
import { criarCena, excedente, torreAlta, type Lote3D } from './cena.ts'
import type { Face3D } from './faces.ts'
import './tabuleiro3d.scss'

type Navegacao = { modo: 'livre' | 'trilha' } | { modo: 'peao'; id: number }

export default function Tabuleiro3D({ casas, bases, selecionada, jogadores, meuId, clicar, grade, destinos, caminho,
  seguirPeao = true, focoNaSelecao, ajustarTela, comecarComMapaCompleto, posicaoOlimpiadas, camada, aoFalhar }: PropsTabuleiro<CasaProposta> & {
  aoFalhar: () => void
}) {
  const { numeroDePainel, rotuloCasas, rotuloDefesas } = useFormatosNumericos()
  const preferencias = usePreferencias(({ dados }) => dados)
  const paleta = preferencias.tema === 'customizado' ? preferencias.paleta : temas[preferencias.tema].paleta
  const [navegacao, setNavegacao] = useState<Navegacao>(() => meuId !== undefined && seguirPeao && preferencias.seguirPeao &&
    !focoNaSelecao && !comecarComMapaCompleto && !(ajustarTela && preferencias.layoutTabuleiro.abrirMapaCompleto)
    ? { modo: 'peao', id: meuId } : { modo: 'livre' })
  const [indiceTrilha, setIndiceTrilha] = useState<number>()
  const [semi, setSemi] = useState(false)
  const caixa = useRef<HTMLDivElement>(null)
  const rotulos = useRef<HTMLCanvasElement>(null)
  const cena = useRef<ReturnType<typeof criarCena>>(null)
  const falhar = useRef(aoFalhar)
  const ponteiro = useRef<{ id: number; x: number; y: number; arrastou: boolean }>(null)
  const aparencia = preferencias.aparenciaTabuleiro
  const largura = grade?.largura ?? COLUNAS
  const altura = grade?.altura ?? LINHAS

  const { lotes, indices, ordem, sequencia, ordemNaTrilha } = useMemo(() => {
    const indices = new Map<number, number>()
    const lotes = casas.map((casa, i): Lote3D => {
      const indice = grade ? i : indiceCasa(casa.posX, casa.posY)
      const base = bases.get(casa.tituloBaseId)
      const marca = camada?.get(i)
      const nome = nomeCasa(base, casa.nivel)
      indices.set(indice, i)
      return {
        x: casa.posX, z: casa.posY, limite: aparencia.limiteAndares, nome, marca: marca?.rotulo,
        nomeImpresso: base?.tipo === 'CIDADE' ? encurtarNomeCidade(nome, aparencia.limiteNomeCidade) : nome,
        tipo: tipoVisualTitulo(base, localCidade(base)),
        linhas: base?.tipo === 'CIDADE' ? 1 : undefined,
        bandeira: aparencia.bandeiras && !camada ? bandeiraTitulo(base) : undefined,
        ilustracao: aparencia.ilustracoes && !camada ? ilustracaoTitulo(base) : undefined,
        cor: base?.tipo === 'ESPECIAL' ? '#ffe598' :
          marca?.cor ?? corExibida(base, casa.cor, preferencias.coresTitulos, preferencias.coresEspeciais) ?? paleta.painel,
        caminho: caminho?.get(indice), sede: indice === posicaoOlimpiadas, destino: destinos?.has(indice),
        casas: contagemCasas(casa), defesas: contagemDefesas(casa),
      }
    })
    const sequencia = grade ? lotes.map((_, i) => i) : [...indices].sort(([a], [b]) => a - b).map(([, i]) => i)
    return { lotes, indices, ordem: new Map(lotes.map((lote, i) => [lote, i])), sequencia,
      ordemNaTrilha: new Map(sequencia.map((indice, ordem) => [indice, ordem])) }
  }, [casas, grade, bases, camada, preferencias.coresTitulos, preferencias.coresEspeciais, paleta.painel, caminho, destinos, posicaoOlimpiadas, aparencia])

  const parques = useMemo(() => {
    if (!aparencia.parques || camada) return []
    const mapa = criarTerreno(largura, altura, casas, true)
    const semente = sementeDaPaisagem(casas, largura, altura)
    const dados: Face3D[] = []
    mapa.forEach((valor, indice) => {
      if (valor !== terreno.parque) return
      const x = indice % largura
      const z = Math.floor(indice / largura)
      const parque = tipoParque(x, z, semente)
      dados.push({ x, z, nome: '', parque, cor: corDoParque(parque) })
    })
    return dados
  }, [aparencia.parques, camada, largura, altura, casas])

  const posicaoSelecionada = selecionada === null ? undefined : indices.get(selecionada)
  const peaoSeguido = navegacao.modo === 'peao' ? navegacao.id : undefined
  const peaoEmFoco = jogadores?.find(({ id }) => id === peaoSeguido)
  const posicaoPeao = peaoEmFoco ? indices.get(peaoEmFoco.posicao) : undefined
  const alvo = navegacao.modo === 'peao' ? posicaoPeao ?? posicaoSelecionada : navegacao.modo === 'trilha'
    ? indiceTrilha ?? posicaoSelecionada : posicaoSelecionada
  const lote = alvo === undefined ? undefined : lotes[alvo]
  const casasExtras = lote && excedente(lote, 'casas')
  const defesasExtras = lote && excedente(lote, 'defesas')
  const casaAlvo = alvo === undefined ? undefined : casas[alvo]
  const overview = comecarComMapaCompleto || ajustarTela && preferencias.layoutTabuleiro.abrirMapaCompleto
  const inicial = useRef({ lote, overview })
  const ultimaSelecao = useRef(selecionada)

  useLayoutEffect(() => { falhar.current = aoFalhar }, [aoFalhar])
  useLayoutEffect(() => {
    if (!caixa.current || !rotulos.current) return
    try {
      const criada = criarCena(caixa.current, rotulos.current, largura, altura, () => falhar.current())
      cena.current = criada
      return () => { cena.current = null; criada.destruir() }
    } catch {
      falhar.current()
    }
  }, [largura, altura])
  useLayoutEffect(() => { cena.current?.atualizarCorTabuleiro(paleta.tabuleiro) }, [paleta.tabuleiro, largura, altura])
  useLayoutEffect(() => { cena.current?.atualizarLotes(lotes, parques, aparencia.ruas) }, [lotes, parques, aparencia.ruas, largura, altura])
  useLayoutEffect(() => {
    cena.current?.centralizar(inicial.current.overview ? undefined : inicial.current.lote, true)
  }, [largura, altura])
  useLayoutEffect(() => {
    cena.current?.atualizarPeoes((jogadores ?? []).flatMap((peao, i) => {
      const indice = indices.get(peao.posicao)
      const lote = indice === undefined ? undefined : lotes[indice]
      if (!lote) return []
      return [{
        id: peao.id, lote, nome: peao.nome, icone: peao.iconePeao, figura: figuraPeao(peao), modelo: urlArquivoPeao(peao.modeloPeao),
        cor: peao.corPeao ?? peao.marcador?.cor ?? (peao.id === meuId ? paleta.peao : coresPeoes[i % coresPeoes.length]),
        mostrarNome: peao.nomeComIcone,
      }]
    }), semi)
  }, [jogadores, lotes, indices, meuId, paleta.peao, semi, largura, altura])
  useLayoutEffect(() => {
    if (focoNaSelecao && posicaoSelecionada !== undefined && selecionada !== ultimaSelecao.current) {
      setNavegacao({ modo: 'livre' })
      cena.current?.centralizar(lotes[posicaoSelecionada])
    }
  }, [focoNaSelecao, posicaoSelecionada, selecionada, lotes])
  useLayoutEffect(() => {
    if (!cena.current) return
    cena.current.controle.enablePan = navegacao.modo === 'livre'
    cena.current.selecionar(lote)
  }, [navegacao.modo, lote, largura, altura])
  const x = lote?.x
  const z = lote?.z
  useLayoutEffect(() => {
    const mudouSelecao = ultimaSelecao.current !== selecionada
    ultimaSelecao.current = selecionada
    if (x !== undefined && z !== undefined && navegacao.modo !== 'livre' && !(mudouSelecao && focoNaSelecao)) {
      cena.current?.centralizar({ x, z })
    }
  }, [navegacao.modo, x, z, selecionada, focoNaSelecao, largura, altura])

  function mudarModo(valor: string) {
    if (valor === 'livre') return setNavegacao({ modo: 'livre' })
    if (valor === 'trilha') {
      setIndiceTrilha(alvo ?? sequencia[0])
      setNavegacao({ modo: 'trilha' })
    } else {
      setNavegacao({ modo: 'peao', id: Number(valor) })
    }
    const seguindo = valor === 'trilha' ? lote : lotes[indices.get(jogadores?.find(({ id }) => id === Number(valor))?.posicao ?? -1) ?? -1]
    if (seguindo) cena.current?.centralizar(seguindo, true)
  }

  function percorrer(delta: number) {
    if (!sequencia.length) return
    const atual = alvo === undefined ? undefined : ordemNaTrilha.get(alvo)
    const proxima = sequencia[((atual ?? (delta < 0 ? 0 : -1)) + delta + sequencia.length) % sequencia.length]
    setIndiceTrilha(proxima)
    setNavegacao({ modo: 'trilha' })
    if (navegacao.modo !== 'trilha') cena.current?.centralizar(lotes[proxima], true)
  }

  function teclado(evento: KeyboardEvent) {
    const direcoes: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
    const direcao = direcoes[evento.key]
    if (direcao) {
      evento.preventDefault()
      if (navegacao.modo === 'livre') cena.current?.deslocar(...direcao)
      else percorrer(direcao[0] + direcao[1])
    } else if (evento.key === 'Enter' && casaAlvo && alvo !== undefined) {
      evento.preventDefault()
      clicar(casaAlvo, alvo)
    }
  }

  function tocar(evento: PointerEvent) {
    const inicio = ponteiro.current
    ponteiro.current = null
    if (!inicio || inicio.id !== evento.pointerId || inicio.arrastou ||
      Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > 5) return
    const tocada = cena.current?.localizar(evento.clientX, evento.clientY)
    const indice = tocada && ordem.get(tocada)
    if (indice !== undefined) clicar(casas[indice], indice)
  }

  return <div className={`tabuleiro-3d${ajustarTela ? ' tabuleiro-3d-ajustado' : ''}`}
    style={{ '--altura-paisagem-3d': `${preferencias.layoutTabuleiro.alturaPaisagem}dvh` } as React.CSSProperties}>
    <div className="controles-3d" role="group" aria-label="Navegação do tabuleiro 3D">
      <label>Câmera<select aria-label="Câmera" value={peaoSeguido ?? navegacao.modo} onChange={(evento) => mudarModo(evento.target.value)}>
        <option value="livre">Livre</option>
        <option value="trilha">Linha de títulos</option>
        {jogadores?.map(({ id, nome }) => <option key={id} value={id}>
          {id === meuId ? 'Seguir meu peão' : `Seguir ${nome}`}
        </option>)}
      </select></label>
      <div className="grupo-controles">
        <button type="button" title="Título anterior" aria-label="Título anterior" onClick={() => percorrer(-1)} disabled={!lotes.length}>←</button>
        <button type="button" title="Próximo título" aria-label="Próximo título" onClick={() => percorrer(1)} disabled={!lotes.length}>→</button>
        <button type="button" title="Afastar" aria-label="Afastar" onClick={() => cena.current?.aproximar(1.25)}>−</button>
        <button type="button" title="Aproximar" aria-label="Aproximar" onClick={() => cena.current?.aproximar(.8)}>+</button>
        <button type="button" title="Mostrar todo o tabuleiro" aria-label="Mostrar todo o tabuleiro" onClick={() => {
          setNavegacao({ modo: 'livre' })
          cena.current?.centralizar(undefined, true)
        }}>⤢</button>
      </div>
      {lote && torreAlta(lote) && <div className="grupo-controles">
        <button type="button" onClick={() => cena.current?.enquadrarTorre(lote)}>Ver torre inteira</button>
        <button type="button" onClick={() => cena.current?.olharParaCima(lote)}>Olhar para cima</button>
        <button type="button" onClick={() => cena.current?.centralizar(lote, true)}>Ver base</button>
      </div>}
      <label className="peoes-semi-3d"><input type="checkbox" checked={semi} onChange={(evento) => setSemi(evento.target.checked)} />Peões em relevo</label>
    </div>
    <div ref={caixa} className="visor-3d" role="group" tabIndex={0}
      aria-label="Tabuleiro 3D. Arraste para girar. No modo livre, arraste com botão direito ou use as setas para deslocar."
      onKeyDown={teclado}
      onPointerDown={(evento) => {
        if (!evento.isPrimary || evento.button !== 0) {
          ponteiro.current = null
          return
        }
        ponteiro.current = { id: evento.pointerId, x: evento.clientX, y: evento.clientY, arrastou: false }
      }}
      onPointerMove={(evento) => {
        const inicio = ponteiro.current
        if (inicio && Math.hypot(evento.clientX - inicio.x, evento.clientY - inicio.y) > 5) inicio.arrastou = true
      }}
      onPointerCancel={() => { ponteiro.current = null }} onPointerUp={tocar}>
      <canvas ref={rotulos} className="rotulos-3d" aria-hidden="true" />
    </div>
    {lote && casaAlvo && alvo !== undefined && <div className="lote-em-foco-3d">
      <button type="button" onClick={() => clicar(casaAlvo, alvo)}>{lote.nome}</button>
      <span aria-live="polite">
        {[lote.sede && '🏅 Sede das Olimpíadas', lote.marca,
          casasExtras ? `Casas: ${numeroDePainel(lote.limite + casasExtras, 0)} (${numeroDePainel(lote.limite, 0)} visíveis + ${numeroDePainel(casasExtras, 0)})` : undefined,
          defesasExtras ? `Defesas: ${numeroDePainel(lote.limite + defesasExtras, 0)} (${numeroDePainel(lote.limite, 0)} visíveis + ${numeroDePainel(defesasExtras, 0)})` : undefined,
          casaAlvo.casas ? `Casas ${rotuloCasas(casaAlvo)}` : undefined,
          casaAlvo.defesas ? `Defesas ${rotuloDefesas(casaAlvo)}` : undefined].filter(Boolean).join(' · ')}
      </span>
    </div>}
  </div>
}
