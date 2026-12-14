import { CAMINHO_BANCO } from '../repositories/backend.ts'
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { periodosJuros, type EstadoEspectador, type JogadorEspectador } from '@core'
import { espectador } from '../repositories/jogo.ts'
import { escutarJogo } from '../repositories/websocket.ts'
import { mensagemErro } from '../repositories/http.ts'
import { corDoTexto } from '../preferencias/cores.ts'
import { BotaoPreferencias } from '../preferencias/BotaoPreferencias.tsx'
import { dinheiro, dinheiroCompleto, numeroDePainel, nomeCasa, rotuloCasas, rotuloDefesas } from './formatos.ts'
import { numerarPassos, Relogio, useTrilha } from './Movimentos.tsx'
import { Tabuleiro } from './Tabuleiro.tsx'
import { LegendaIndicadores, ResumoCasas, ResumoDefesas } from './Construcoes.tsx'

const coresPeoes = ['#4c38b1', '#a63352', '#087282', '#8a4807', '#276046', '#732382', '#175493', '#87412d']
const fases = { DADO: 'Aguardando dados', AJUSTE: 'Decidindo o direito de movimento', CAMINHO: 'Escolhendo trajeto', ENCERRAR: 'Finalizando turno' }
const larguraMinimaPlacar = 25
const larguraMaximaPlacar = 65

type EntradaPlacar = JogadorEspectador & { numero: number; cor: string; local: string }

function Placar({ id, recolhido, entradas, jogadorDaVez }: {
  id: string; recolhido: boolean; entradas: EntradaPlacar[]; jogadorDaVez?: number
}) {
  const [altura, setAltura] = useState(window.innerHeight)
  const [pagina, setPagina] = useState(0)
  const quantidade = Math.max(3, Math.min(12, Math.floor((altura - 265) / 53)))
  const paginas = Math.max(1, Math.ceil(entradas.length / quantidade))
  const exibida = pagina % paginas

  useEffect(() => {
    const redimensionar = () => setAltura(window.innerHeight)
    window.addEventListener('resize', redimensionar)
    return () => window.removeEventListener('resize', redimensionar)
  }, [])

  useEffect(() => {
    if (recolhido || paginas <= 1) return
    const intervalo = setInterval(() => setPagina((anterior) => (anterior + 1) % paginas), 12_000)
    return () => clearInterval(intervalo)
  }, [paginas, recolhido])

  return <section id={id} className="painel espectador-placar" hidden={recolhido}>
    <div className="cabecalho-painel"><h2>Placar</h2>
      <span>{entradas.length} {entradas.length === 1 ? 'jogador' : 'jogadores'}</span>
    </div>
    {entradas.length === 0 ? <p>Aguardando jogadores.</p> : <div className="espectador-placar-rolagem">
      <table>
        <thead><tr><th scope="col">Jogador</th><th scope="col">Casas</th><th scope="col">Patrimônio</th>
          <th scope="col">Saldo</th><th scope="col">Dívida total</th></tr></thead>
        <tbody>{entradas.slice(exibida * quantidade, (exibida + 1) * quantidade).map((item, indice) =>
          <tr key={item.jogadorId} className={jogadorDaVez === item.jogadorId ? 'jogador-da-vez' : undefined}>
            <th scope="row"><div className="espectador-jogador">
              <span className="espectador-peao" style={{ '--cor-marcador': item.cor,
                '--texto-marcador': corDoTexto(item.cor) } as CSSProperties}>{item.numero}</span>
              <div>
                <strong>{exibida * quantidade + indice + 1}º · {item.nome}{item.bot && ' · Bot'}</strong>
                <span className="espectador-local" title={item.local}>{item.local}</span>
                <small>{item.titulos} tít. · {item.defesas} def. {item.jogada?.resultado !== undefined && <> · Dado {item.jogada.resultado}</>}</small>
              </div>
            </div></th>
            <td>{item.casas}</td>
            <td className="valor-patrimonio">{dinheiro(item.patrimonioCentavos)}</td>
            <td>{dinheiro(item.saldoCentavos)}</td>
            <td>{dinheiro(item.dividasCentavos)}</td>
          </tr>)}</tbody>
      </table>
    </div>}
    {paginas > 1 && <div className="botoes espectador-paginacao">
      <button aria-label="Página anterior do placar" onClick={() => setPagina((exibida + paginas - 1) % paginas)}>‹</button>
      <span>{exibida + 1} / {paginas}</span>
      <button aria-label="Próxima página do placar" onClick={() => setPagina((exibida + 1) % paginas)}>›</button>
    </div>}
  </section>
}

function PaineisEspectador({ children, placarId, placarRecolhido, entradas, jogadorDaVez }: {
  children: ReactNode; placarId: string; placarRecolhido: boolean; entradas: EntradaPlacar[]; jogadorDaVez?: number
}) {
  const [largura, setLargura] = useState(41)
  const grade = useRef<HTMLDivElement>(null)
  const inicio = useRef<{ id: number; x: number; porcentagem: number; disponivel: number }>(null)
  const limitar = (valor: number) => Math.max(larguraMinimaPlacar, Math.min(larguraMaximaPlacar, valor))
  const terminarArraste = (id: number) => { if (inicio.current?.id === id) inicio.current = null }

  return <div ref={grade} className="espectador-grade" data-placar-recolhido={placarRecolhido || undefined}
    style={{ '--fracao-placar': largura / 100 } as CSSProperties} onPointerMove={(e) => {
      const arraste = inicio.current
      if (arraste?.id !== e.pointerId) return
      if (e.buttons === 0) return terminarArraste(e.pointerId)
      setLargura(limitar(arraste.porcentagem + (arraste.x - e.clientX) * 100 / arraste.disponivel))
    }} onPointerUp={(e) => terminarArraste(e.pointerId)} onPointerCancel={(e) => terminarArraste(e.pointerId)}>
    {children}
    {!placarRecolhido && <div className="espectador-divisor" role="separator" tabIndex={0}
      title="Arraste para ajustar a largura do placar" aria-label="Largura do placar" aria-controls={placarId}
      aria-orientation="vertical" aria-valuemin={larguraMinimaPlacar} aria-valuemax={larguraMaximaPlacar}
      aria-valuenow={Math.round(largura)} aria-valuetext={`${Math.round(largura)}% da largura`} onKeyDown={(e) => {
        switch (e.key) {
          case 'ArrowLeft': setLargura((anterior) => limitar(anterior + 2)); break
          case 'ArrowRight': setLargura((anterior) => limitar(anterior - 2)); break
          case 'Home': setLargura(larguraMinimaPlacar); break
          case 'End': setLargura(larguraMaximaPlacar); break
          default: return
        }
        e.preventDefault()
      }} onPointerDown={(e) => {
        const disponivel = (grade.current?.clientWidth ?? 0) - e.currentTarget.offsetWidth
        if (!e.isPrimary || e.button !== 0 || disponivel <= 0) return
        e.preventDefault()
        e.currentTarget.focus()
        inicio.current = { id: e.pointerId, x: e.clientX, porcentagem: largura, disponivel }
        e.currentTarget.setPointerCapture(e.pointerId)
      }} onLostPointerCapture={(e) => terminarArraste(e.pointerId)} />}
    <Placar id={placarId} recolhido={placarRecolhido} entradas={entradas} jogadorDaVez={jogadorDaVez} />
  </div>
}

export function Espectador({ id }: { id: number }) {
  const [estado, setEstado] = useState<EstadoEspectador>()
  const [erro, setErro] = useState('')
  const [selecionada, setSelecionada] = useState<{ mapaId?: number; posicao: number }>()
  const [telaCheia, setTelaCheia] = useState(!!document.fullscreenElement)
  const [placarRecolhido, setPlacarRecolhido] = useState(false)
  const placarId = useId()

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id <= 0) return
    let ativo = true
    let carregando = false
    let pendente = false
    let mapaId: number | undefined
    async function atualizar() {
      if (!ativo) return
      if (carregando) {
        pendente = true
        return
      }
      carregando = true
      try {
        const novo = await espectador(id, mapaId)
        if (!ativo) return
        mapaId = novo.mapaId
        setEstado((anterior) => novo.mapaId !== undefined && novo.mapaId === anterior?.mapaId && !novo.mapa
          ? { ...novo, mapa: anterior.mapa, bases: anterior.bases } : novo)
        setErro('')
      } catch (error) {
        if (ativo) setErro(mensagemErro(error))
      } finally {
        carregando = false
        if (pendente && ativo) {
          pendente = false
          void atualizar()
        }
      }
    }

    void atualizar()
    const parar = escutarJogo(id, () => void atualizar())
    const intervalo = setInterval(() => void atualizar(), 15_000)
    return () => { ativo = false; parar(); clearInterval(intervalo) }
  }, [id])

  useEffect(() => {
    const mudou = () => setTelaCheia(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', mudou)
    return () => document.removeEventListener('fullscreenchange', mudou)
  }, [])

  const bases = useMemo(() => new Map(estado?.bases?.map((base) => [base.id, base])), [estado?.bases])
  const mapa = estado?.mapa
  const construcoes = estado?.construcoes
  const defesas = estado?.defesas
  const casas = useMemo(() => {
    if (!mapa || (!construcoes?.length && !defesas?.length)) return mapa?.titulos ?? []
    const contagem = new Map(construcoes)
    const protecao = new Map(defesas)
    return mapa.titulos.map((titulo, i) => {
      const casasPorNivel = contagem.get(i)
      const defesasPorNivel = protecao.get(i)
      return casasPorNivel || defesasPorNivel ? { ...titulo, casasPorNivel, defesasPorNivel,
        casas: casasPorNivel?.reduce((total, quantidade) => total + quantidade, 0),
        defesas: defesasPorNivel?.reduce((total, quantidade) => total + quantidade, 0) } : titulo
    })
  }, [mapa, construcoes, defesas])
  const trilha = useTrilha(estado?.movimentos)
  const turno = estado?.turno
  const evento = estado?.olimpiadas
  const cidadeSede = evento && casas[evento.posicao]
  const atual = estado?.jogadores.find((jogador) => jogador.jogadorId === turno?.jogadorId)
  const escolhido = selecionada?.mapaId === estado?.mapaId ? selecionada?.posicao : undefined
  const titular = escolhido ?? atual?.posicao
  const casa = titular === undefined ? undefined : casas[titular]
  const entradas: EntradaPlacar[] = (estado?.jogadores ?? []).map((jogador, indice) => {
    const titulo = mapa?.titulos[jogador.posicao]
    return {
      ...jogador, numero: indice + 1, cor: jogador.corPeao ?? coresPeoes[indice % coresPeoes.length],
      local: titulo ? nomeCasa(bases.get(titulo.tituloBaseId), titulo.nivel) : '',
    }
  })
  const peoes = entradas.map((item) => ({
    id: item.jogadorId, nome: item.nome, posicao: item.posicao, iconePeao: item.iconePeao, fotoPeao: item.fotoPeao,
    corPeao: item.corPeao, nomeComIcone: item.nomeComIcone,
    marcador: { numero: item.numero, cor: item.cor, destaque: item.jogadorId === turno?.jogadorId },
  }))
  const ranking = [...entradas].sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos || a.jogadorId - b.jogadorId)
  const situacao = estado?.encerrado ? 'Partida encerrada' : estado?.ativo ? 'Ao vivo' : mapa ? 'Aguardando início' : 'Montagem'

  async function alternarTelaCheia() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    } catch {
      // A tela simplificada continua disponível se o navegador negar tela cheia.
    }
  }

  if (!estado) return <main className="pagina">
    <h1>Modo espectador</h1>
    <p role="status">{!Number.isSafeInteger(id) || id <= 0 ? 'Link de partida inválido.' : erro || 'Carregando partida…'}</p>
    <a className="atalho-espectador" href={CAMINHO_BANCO}>Ver partidas</a>
  </main>

  return <main className="espectador">
    <header className="espectador-cabecalho">
      <div className="espectador-nome">
        <div className="espectador-status"><span className="espectador-etiqueta">{erro ? 'Reconectando' : situacao}</span> Modo espectador</div>
        <h1>{estado.nome}</h1>
      </div>
      <div className="espectador-marcadores">
        {turno && <div><small>Rodada {turno.rodada} · {fases[turno.fase]}</small><strong>{atual?.nome ?? '—'}<Relogio fim={turno.expiraEm} agora={estado.agora} /></strong></div>}
        <div><small>Saldo médio</small><strong title={dinheiroCompleto(estado.economia.mediaCentavos)}>{dinheiro(estado.economia.mediaCentavos)}</strong></div>
        <div><small>Inflação</small><strong>{numeroDePainel(estado.economia.inflacao, 2)}%</strong></div>
        <div><small>Juros por {periodosJuros[estado.economia.periodicidadeJuros].toLowerCase()}</small>
          <strong>{(estado.economia.juros * 100).toLocaleString('pt-BR', { maximumFractionDigits: 3 })}%</strong></div>
      </div>
      <div className="botoes espectador-acoes">
        <BotaoPreferencias secaoInicial="tabuleiro" />
        <button type="button" aria-controls={placarId} aria-expanded={!placarRecolhido}
          onClick={() => setPlacarRecolhido((recolhido) => !recolhido)}>
          {placarRecolhido ? 'Mostrar placar' : 'Recolher placar'}
        </button>
        {document.fullscreenEnabled && <button onClick={() => void alternarTelaCheia()}>
          {telaCheia ? 'Sair da tela cheia' : 'Tela cheia'}
        </button>}
        <a href={CAMINHO_BANCO} className="atalho-espectador">Voltar às partidas</a>
      </div>
    </header>

    <PaineisEspectador placarId={placarId} placarRecolhido={placarRecolhido} entradas={ranking} jogadorDaVez={turno?.jogadorId}>
      <section className="painel espectador-tabuleiro">
        <div className="cabecalho-painel"><h2>Tabuleiro</h2><span>{estado.totalTitulos} casas no mapa</span></div>
        {evento && cidadeSede && <p className="selo-olimpiadas">🏅 Olimpíadas em {nomeCasa(bases.get(cidadeSede.tituloBaseId))} · +{numeroDePainel(evento.bonus)}% no aluguel</p>}
        {trilha.controle}
        {mapa ? <Tabuleiro posicaoOlimpiadas={evento?.posicao} key={estado.mapaId} comecarComMapaCompleto casas={casas} bases={bases} grade={mapa}
          selecionada={titular ?? null} jogadores={peoes} seguirPeao={false}
          caminho={trilha.caminho ?? (atual?.jogada?.percurso.length ? numerarPassos(atual.jogada.percurso, 1) : undefined)}
          clicar={(_, posicao) => setSelecionada({ mapaId: estado.mapaId, posicao })} />
          : <p>Aguardando a aprovação do tabuleiro.</p>}
        {casa && titular !== undefined && <p className="espectador-casa">Casa {titular + 1} ·
          {' '}{nomeCasa(bases.get(casa.tituloBaseId), casa.nivel)}{' '}<ResumoCasas titulo={casa} />
          {!!casa.casas && <span> · {rotuloCasas(casa)}</span>}{' '}<ResumoDefesas titulo={casa} />
          {!!casa.defesas && <span> · {rotuloDefesas(casa)}</span>}</p>}
        {!!(casa?.casas || casa?.defesas) && <LegendaIndicadores />}
        {erro && <p role="status" className="erro">{erro}</p>}
      </section>
    </PaineisEspectador>
  </main>
}
