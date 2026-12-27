import { AtaqueLote } from './AtaqueLote.tsx'
import { DestinosDados } from './DestinosDados.tsx'
import { usePreferencias, visoes3D, type VisaoTabuleiro } from '../preferencias/store.ts'
import { corExibida } from '../preferencias/cores.ts'
import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { precoServicoCompanhia, beneficioSocialDoTitulo, bloqueiaCasasDoBancoPorCompanhia, companhiasComCompraDireta, direitosMovimento, escolherBalcao, podeAcessarBalcao,
  niveisCasas, periodosJuros, servicosDeCompanhia, turnosDeDetencao, valorFianca,
  type AcaoPartida, type Configuracao, type EstadoPartida, type DireitoMovimento, type NivelCasa, type Titulo, type TituloBase } from '@core'
import { BalcaoCompanhia, DefesasDoBanco } from './BalcaoCompanhia.tsx'
import { CotasTitulo } from './CotasTitulo.tsx'
import { DivisaoJogada } from './DivisaoJogada.tsx'
import { RetornoTitulo } from './RetornoTitulo.tsx'
import { Carteira } from './Carteira.tsx'
import { Passagens } from './Passagens.tsx'
import { numerarPassos, Relogio, useTrilha } from './Movimentos.tsx'
import { Tabuleiro } from './Tabuleiro.tsx'
import { TabuleiroCelular } from './TabuleiroCelular.tsx'
import { CameraJogada } from './CameraJogada.tsx'
import { PeaoVisual } from './PeaoVisual.tsx'
import { dinheiroCompleto, localCidade, nomeCasa, useFormatosNumericos } from './formatos.ts'
import { ListaTitulos, TitulosDoJogador } from './ListaTitulos.tsx'
import { Placar, coresPeoes, type EntradaPlacar } from './Placar.tsx'
import { BalcoesDisponiveis } from './BalcoesDisponiveis.tsx'
import { SelecionarTitulo } from './SelecionarTitulo.tsx'
import { dadosDaCamada, LegendaCamada } from './CamadasTabuleiro.tsx'
import { Mercado } from './Mercado.tsx'
import { Informacoes } from './Informacoes.tsx'
import { useDeslizeAbas } from './useDeslizeAbas.ts'
import { IconeAba } from './IconeAba.tsx'
import { EfeitoJogada } from './EfeitoJogada.tsx'
import { PreviaConstrucao } from './PreviaConstrucao.tsx'
import { ConstruirCasas, DetalhesMelhorias, InspecaoTitulo } from './Construcoes.tsx'
import type { EfeitoJogada as Efeito, PassoAnimado } from './animacoes.ts'

const abas = ['Tabuleiro', 'Carteira', 'Jogadores', 'Meus títulos', 'Disponíveis', 'Mercado', 'Informações'] as const
type Aba = typeof abas[number]

const avisos = {
  semDefesa: {
    rotulo: 'Sem defesa',
    titulo: 'Títulos com casas e sem defesa',
    descricao: 'Títulos que você controla, com pelo menos uma casa e nenhuma defesa instalada.',
  },
  expostasAMulta: {
    rotulo: 'Risco de multa',
    titulo: 'Títulos expostos à multa antimonopólio',
    descricao: 'Títulos em que suas cotas contribuiriam para uma multa se a rodada terminasse agora. O cálculo considera as ofertas justas de venda que já cumpriram a carência.',
  },
} as const
const indicadores = ['semDefesa', 'expostasAMulta'] as const

const rotulosAbas: Record<Aba, string> = {
  Tabuleiro: 'Tabuleiro', Carteira: 'Carteira', Jogadores: 'Jogadores', 'Meus títulos': 'Meus títulos',
  Disponíveis: 'Livres', Mercado: 'Mercado', Informações: 'Info',
}

export function PainelPartida({ menu, chat, estado, configuracao, casas, bases, jogadorId, executar, desistir, travado, grade,
  passoAnimado, animacao, encerrandoAutomaticamente }: {
  menu: ReactNode
  chat: ReactNode
  estado: EstadoPartida
  configuracao?: Configuracao
  casas: Titulo[]
  bases: Map<number, TituloBase>
  jogadorId: number
  executar: (acao: AcaoPartida) => Promise<boolean>
  desistir: () => Promise<void>
  travado: boolean
  grade: { largura: number; altura: number }
  passoAnimado?: PassoAnimado
  animacao?: Efeito
  encerrandoAutomaticamente: boolean
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const { coresTitulos, coresEspeciais, cameraJogada } = usePreferencias(({ dados }) => dados)
  const visaoTabuleiro = usePreferencias(({ dados }) => dados.visaoTabuleiro)
  const tridimensional = visaoTabuleiro.startsWith('3d')
  const placarCompleto = usePreferencias(({ dados }) => dados.placarCompleto)
  const atualizarPreferencias = usePreferencias(({ atualizar }) => atualizar)
  const [aba, setAba] = useState<Aba>('Tabuleiro')
  const [deslize, setDeslize] = useState<-1 | 1>()
  const [recolhida, setRecolhida] = useState(false)
  const idJogada = useId()
  const painelJogada = useRef<HTMLElement>(null)
  const barraAbas = useRef<HTMLElement>(null)
  const [avisoAberto, setAvisoAberto] = useState<keyof typeof avisos>()
  const [selecionada, setSelecionada] = useState<number | null>(null)
  const [inspecao, setInspecao] = useState(false)
  const [rota, setRota] = useState<{ versao?: number; caminho: number[]; grupoId?: string }>()
  const [dadoEscolhido, setDadoEscolhido] = useState<{ indice: number; faces: number }>()
  const [compararDados, setCompararDados] = useState(false)
  const alugados = estado.carteira.dadosAlugados ?? []
  const dadoAlugado = dadoEscolhido && alugados[dadoEscolhido.indice] === dadoEscolhido.faces ? dadoEscolhido.indice : -1
  const facesEscolhidas = dadoAlugado < 0 ? estado.carteira.dado : alugados[dadoAlugado]
  const tiposAlugados = [...new Set(alugados)]
  const dadosOfertados = compararDados && !recolhida ? (estado.ordens ?? []).flatMap(ordem => {
    if (ordem.produto !== 'DADO' || ordem.lado !== 'VENDA' || ordem.autorId === jogadorId) return []
    const faces = casas.find(c => c.id === ordem.companhiaId)?.faces
    return faces ? [faces] : []
  }) : []
  if (compararDados && !recolhida) for (const companhia of casas) {
    if (subtipo(companhia) === 'COMBUSTIVEL' && companhia.faces &&
      ((companhia.jogadorId !== null && podeAcessarBalcao(companhia, jogadorId, configuracao)) || estado.acoesDaVisita?.tituloId === companhia.id)) dadosOfertados.push(companhia.faces)
  }
  const peao = estado.jogadores.find((item) => item.id === jogadorId)
  const posicao = peao?.posicao ?? 0
  const atual = casas[posicao]
  const visita = estado.acoesDaVisita
  const trilha = useTrilha(estado.movimentos)
  const turno = estado.turno
  const rodada = turno?.rodada
  const minhaVez = turno?.jogadorId === jogadorId
  const final = !!estado.placar
  const bloqueado = travado || final
  const saldo = estado.carteira.saldoCentavos
  const dividaTotal = estado.carteira.dividas.reduce((total, divida) => total + divida.valorCentavos, 0)
  const economia = estado.economia
  const avisoJuros = economia?.avisoJuros
  const dividaVariavel = avisoJuros ? estado.carteira.dividas.reduce((total, divida) =>
    total + (divida.jurosEmprestimoPercentual === undefined ? divida.valorCentavos : 0), 0) : 0
  const periodoJuros = economia && periodosJuros[economia.periodicidadeJuros].toLowerCase()
  const taxaJuros = economia && `${numeroDePainel(economia.juros * 100, 4)}%`
  const temOutroAeroporto = useMemo(() => {
    let aeroportos = 0
    return casas.some((item) => {
      const base = bases.get(item.tituloBaseId)
      return !!base && 'subtipo' in base && base.subtipo === 'AVIACAO' && ++aeroportos > 1
    })
  }, [bases, casas])
  const passagens = <Passagens estado={estado} titulos={casas} bases={bases} jogadorId={jogadorId} travado={bloqueado} executar={executar} />
  const escolhaRota = rota?.versao === estado.versao ? rota : undefined
  const visualizacao = escolhaRota?.caminho
  const caminhos = estado.caminhos
  const destinosCertos = caminhos?.destinos.filter(({ caminho }) => caminho?.length) ?? []
  const destinos = new Set(caminhos?.destinos.map((item) => item.posicao))
  const jogadores = estado.jogadores.map((item) => item.id === jogadorId && passoAnimado
    ? { ...item, posicao: passoAnimado.posicao } : item)
  const camera = cameraJogada && passoAnimado && passoAnimado.duracao > 0 && peao && casas[passoAnimado.posicao]
    ? <CameraJogada passo={passoAnimado} casas={casas} bases={bases} peao={peao} /> : undefined
  const cotacoes = useMemo(() => new Map(estado.cotacoes?.map((item) => [item.tituloId, item])), [estado.cotacoes])
  const posicoes = useMemo(() => new Map(casas.map((item, i) => [item.id, i])), [casas])
  const evento = estado.olimpiadas
  const posicaoOlimpiadas = evento && posicoes.get(evento.tituloId)
  const idsAviso = avisoAberto && estado.avisosPropriedades?.[avisoAberto]
  const titulosAviso = idsAviso ? idsAviso.flatMap((id) => {
    const indice = posicoes.get(id)
    return indice === undefined ? [] : [indice]
  }).sort((a, b) => a - b) : []

  useLayoutEffect(() => {
    const barra = barraAbas.current
    const painel = barra?.parentElement
    if (!barra || !painel) return
    const ajustar = () => painel.style.setProperty('--altura-abas', `${barra.offsetHeight}px`)
    ajustar()
    const observador = new ResizeObserver(ajustar)
    observador.observe(barra)
    return () => observador.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (!minhaVez || final) return
    setRecolhida(false)
    const quadro = requestAnimationFrame(() => {
      const reduzirMovimento = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const { layoutTabuleiro } = usePreferencias.getState().dados
      const empilhado = layoutTabuleiro.controlesPaisagem === 'empilhados' || window.matchMedia('(orientation: portrait)').matches
      const alvo = empilhado && layoutTabuleiro.controlesEmpilhados === 'abaixo'
        ? painelJogada.current?.querySelector('.acoes-jogada') : painelJogada.current
      alvo?.scrollIntoView({ block: 'start', behavior: reduzirMovimento ? 'instant' : 'smooth' })
    })
    return () => cancelAnimationFrame(quadro)
  }, [minhaVez, rodada, final])

  function subtipo(casa?: Titulo) {
    const base = casa && bases.get(casa.tituloBaseId)
    return base && 'subtipo' in base ? base.subtipo : undefined
  }

  function geografico(casa: Titulo) {
    const tipo = bases.get(casa.tituloBaseId)?.tipo
    return tipo === 'CIDADE' || tipo === 'PAIS'
  }

  function compravel(casa: Titulo) {
    const tipo = bases.get(casa.tituloBaseId)?.tipo
    return !!tipo && tipo !== 'ESPECIAL'
  }

  function escolherAba(proxima: Aba, direcao?: -1 | 1) {
    setDeslize(direcao)
    setAba(proxima)
  }

  useDeslizeAbas((direcao) => {
    const proxima = abas[abas.indexOf(aba) + direcao]
    if (proxima) escolherAba(proxima, direcao)
  })

  function irAoTitulo(casa: Titulo) {
    setSelecionada(posicoes.get(casa.id) ?? null)
    escolherAba('Tabuleiro')
  }

  function rotuloDaCasa(indice: number) {
    const casa = casas[indice]
    return `${nomeCasa(casa && bases.get(casa.tituloBaseId), casa?.nivel)} · Casa ${indice + 1}`
  }

  function referenciaDoDestino(indice: number) {
    const titulo = casas[indice]
    if (!titulo) return null
    const dono = estado.jogadores.find(({ id }) => id === titulo.jogadorId)
    const proprietario = dono?.nome ?? (titulo.jogadorId !== null ? `Jogador #${titulo.jogadorId}` : compravel(titulo) ? 'Banco' : 'Sem proprietário')
    return <small className="referencia-destino">
      {dono && <PeaoVisual jogador={dono} />}{proprietario} · Valor-base {dinheiro(titulo.valorCentavos)}
    </small>
  }

  function dadosTitulo(casa: Titulo, comNome = true, detalhado = false) {
    const cotacao = cotacoes.get(casa.id)
    const base = bases.get(casa.tituloBaseId)
    const cor = corExibida(base, casa.cor, coresTitulos, coresEspeciais)
    const local = localCidade(base)
    const beneficio = subtipo(casa) === 'BENEFICIO_SOCIAL' ? beneficioSocialDoTitulo(casa, indicePrecos, estado.tesouroSocial, configuracao?.percentualTesouroPorBeneficio) : undefined
    return <>{comNome && <strong>{nomeCasa(base, casa.nivel)}</strong>}
      {local && <p>{local}</p>}
      <p>Casa {(posicoes.get(casa.id) ?? 0) + 1} · {compravel(casa) ? dinheiro(cotacao?.valorCentavos ?? casa.valorCentavos) : 'Especial'}
        {cor && <> · Cor <span className="amostra-cor" style={{ backgroundColor: cor }} /> {cor.toUpperCase()}</>}</p>
      {evento?.tituloId === casa.id && <p className="selo-olimpiadas">🏅 Olimpíadas · +{numeroDePainel(evento.bonus)}% no aluguel nesta rodada</p>}
      {!!cotacao?.aluguelCentavos && <p>Aluguel {dinheiro(cotacao.aluguelCentavos)} · bônus ×{numeroDePainel(cotacao.bonusCor, 2)}</p>}
      {cotacao?.pedagioCentavos !== undefined ? <p>Pedágio por passagem {dinheiro(cotacao.pedagioCentavos)} antes do imposto.</p> : beneficio ? <p>
        Ao passar ou parar, o jogador recebe {dinheiro(beneficio.visitanteCentavos)} antes do imposto.
        {casa.jogadorId !== null && <> Repasse aos cotistas de {numeroDePainel(beneficio.repasse * 100, 2)}%.</>}
      </p> : cotacao && casa.taxaCentavos !== undefined && <p>Tarifa {dinheiro(cotacao.taxaCentavos)}
        {casa.repasse !== undefined && <> · Repasse {numeroDePainel(casa.repasse * 100, 1)}%</>}
        {casa.faces && <> · Dois dados D{casa.faces}</>}
      </p>}
      {geografico(casa) && <DetalhesMelhorias titulo={casa} />}
      {casa.operadorId !== undefined && <p>Operação contratada por {estado.jogadores.find(({ id }) => id === casa.operadorId)?.nome ?? casa.operadorId}.</p>}
      {compravel(casa) && <RetornoTitulo key={String(detalhado)} abertoInicial={detalhado} titulo={casa} estado={estado} titulos={casas} bases={bases} meuId={jogadorId} />}
    </>
  }

  const ranking: EntradaPlacar[] = aba === 'Jogadores' ? (() => {
    const controle = new Map<number, { titulos: number; defesas: number }>()
    for (const titulo of casas) {
      if (titulo.jogadorId === null) continue
      const total = controle.get(titulo.jogadorId) ?? { titulos: 0, defesas: 0 }
      total.titulos++
      total.defesas += titulo.defesas
      controle.set(titulo.jogadorId, total)
    }
    const patrimonios = new Map((estado.patrimonios ?? []).map((item) => [item.jogadorId, item]))
    return estado.jogadores.map((item, indice) => ({
      ...item, jogadorId: item.id, saldoCentavos: 0, dividasCentavos: 0, patrimonioCentavos: 0, casas: 0,
      ...patrimonios.get(item.id), titulos: 0, defesas: 0, ...controle.get(item.id),
      numero: indice + 1, cor: item.corPeao ?? coresPeoes[indice % coresPeoes.length], local: rotuloDaCasa(item.posicao),
    })).sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos || a.jogadorId - b.jogadorId)
  })() : []

  const entrada = deslize === 1 ? 'direita' : deslize === -1 ? 'esquerda' : undefined
  const fianca = turno?.fase === 'DADO' && estado.carteira.detido ? valorFianca(estado.carteira.detencao) : undefined
  const restantes = estado.carteira.detencao?.turnosRestantes ?? turnosDeDetencao
  const indicePrecos = estado.economia?.indice ?? 1
  const casa = casas[selecionada ?? posicao]
  const catalogo = { bases, cotacoes, jogadores: estado.jogadores, jogadorId }
  const dadosLista = { ...catalogo, casas,
    renderizar: (titulo: Titulo, detalhado: boolean) => dadosTitulo(titulo, false, detalhado), noTabuleiro: irAoTitulo }
  const { camada, legenda } = useMemo(() => dadosDaCamada(visaoTabuleiro, casas, bases, cotacoes, estado.jogadores, dinheiro),
    [visaoTabuleiro, casas, bases, cotacoes, estado.jogadores, dinheiro])
  const alvos = estado.carteira.ataques.length && !final ? casas.filter((titulo) => geografico(titulo) &&
    titulo.jogadorId !== null && titulo.jogadorId !== jogadorId && (titulo.casas > 0 || titulo.defesas > 0) &&
    estado.carteira.ataques.some(({ vendedorId }) => vendedorId !== titulo.jogadorId)) : []
  const meusImoveis = casas.filter((titulo) => titulo.jogadorId === jogadorId && geografico(titulo))
  const botao = (texto: string, acao: AcaoPartida) =>
    <button disabled={bloqueado} onClick={() => void executar(acao)}>{texto}</button>

  function acoesDoTitulo(titulo?: Titulo) {
    if (!titulo || final) return null
    const visitaAqui = visita?.tituloId === titulo.id ? visita : undefined
    const tipo = subtipo(titulo)
    const compraDireta = podeAcessarBalcao(titulo, jogadorId, configuracao) && !!tipo && companhiasComCompraDireta.has(tipo)
    const balcao = compraDireta ? tipo : visitaAqui?.balcao
    const preco = visitaAqui?.precoTituloCentavos
    if (preco === undefined && !balcao) return null
    return <div className="acoes-visita">
      {preco !== undefined && <button disabled={bloqueado || !configuracao?.financiarAcimaDoCaixa && saldo < preco}
        onClick={() => void executar({ tipo: 'COMPRAR_TITULO', tituloId: titulo.id })}>
        Comprar título a prazo · {dinheiro(preco)}{!configuracao?.financiarAcimaDoCaixa && saldo < preco ? ' · Saldo insuficiente' : ''}
      </button>}
      {balcao && <BalcaoCompanhia estado={estado} key={titulo.id} companhia={titulo} tipo={balcao} indice={indicePrecos} compraDireta={compraDireta}
        travado={bloqueado} executar={executar} bases={bases} catalogo={catalogo}
        propriedades={meusImoveis}
        ofertaUsada={estado.carteira.ofertasUsadas} temOutroAeroporto={temOutroAeroporto}
        tarifas={estado.tarifasPassagem?.[titulo.id]} configuracao={configuracao}
        seguroAtivo={estado.seguros.some((seguro) => seguro.seguradoId === jogadorId && seguro.aceita)} />}
    </div>
  }

  function abrirTitulo(indice: number) {
    setSelecionada(indice)
    setInspecao(true)
  }

  const precosBanco: Partial<Record<NivelCasa, number>> = {}
  if (casa?.jogadorId === jogadorId && geografico(casa)) {
    const construtoras = casas.filter((item) => subtipo(item) === 'CONSTRUCAO')
    for (const nivel of niveisCasas) {
      const fornecedores = construtoras.filter((item) => item.nivel === nivel)
      const propria = escolherBalcao(fornecedores, jogadorId, configuracao)
      const tarifaPadrao = servicosDeCompanhia.CASA.tarifaPadrao
      if (propria) {
        precosBanco[nivel] = precoServicoCompanhia('CASA', (propria.taxaCentavos ?? tarifaPadrao) * indicePrecos, indicePrecos, nivel, casa.valorCentavos, true, configuracao).precoUnitario
        continue
      }
      const controlada = fornecedores.find((item) => item.jogadorId !== null)
      if (controlada && bloqueiaCasasDoBancoPorCompanhia(configuracao)) continue
      const fornecedora = controlada ?? fornecedores[0]
      precosBanco[nivel] = precoServicoCompanhia('CASA', (fornecedora?.taxaCentavos ?? tarifaPadrao) * indicePrecos, indicePrecos, nivel, casa.valorCentavos, true, configuracao).precoUnitario
    }
  }

  const detalhe = casa && <article className="registro">{dadosTitulo(casa, !inspecao && visaoTabuleiro !== 'celular')}
    <CotasTitulo titulo={casa} jogadores={estado.jogadores} />
    {acoesDoTitulo(casa)}
    {casa.jogadorId === jogadorId && geografico(casa) &&
      <ConstruirCasas key={casa.id} ocupado={bloqueado} precos={precosBanco}
        previa={(nivel, quantidade, custo) => <PreviaConstrucao {...{ estado, jogadorId, nivel, quantidade, custo }} titulo={casa} />}
        construir={(nivel, quantidade) => executar({ tipo: 'CONSTRUIR', tituloId: casa.id, nivel, quantidade })} />}
    {!final && casa.jogadorId === jogadorId && geografico(casa) && <DefesasDoBanco
      agencias={casas.filter((item) => podeAcessarBalcao(item, jogadorId, configuracao) && subtipo(item) === 'DEFESA')}
      propriedade={casa} bases={bases} catalogo={catalogo} configuracao={configuracao} indice={indicePrecos} travado={bloqueado} executar={executar} />}
    {casa.jogadorId !== null && casa.jogadorId !== jogadorId && (casa.casas > 0 || casa.defesas > 0) &&
      estado.carteira.ataques.length > 0 && <AtaqueLote key={casa.id} alvo={casa} ataques={estado.carteira.ataques}
        configuracao={configuracao} travado={bloqueado} executar={executar} />}
  </article>

  return <div className="partida ampliada">
    {!final && avisoJuros && <p className="aviso-economico" role="status">
      Juros {avisoJuros.variacaoSazonal > 0 ? 'sobem' : 'caem'} por sazonalidade na rodada {avisoJuros.rodada}.
      {' '}Projeção de {numeroDePainel(avisoJuros.taxaProjetada * 100)}% por {periodoJuros}.
      {dividaVariavel > 0 && <> Pela dívida variável atual, seriam {dinheiro(Math.round(dividaVariavel * avisoJuros.taxaProjetada))} por {periodoJuros}.</>}
    </p>}
    {!final && aba !== 'Informações' && (estado.leilao || estado.candidaturasOlimpicas !== undefined ||
      estado.contratosOperacao?.some((contrato) => contrato.operadorId === jogadorId && !contrato.terminaAntesDaRodada)) &&
      <button className="aviso-evento" type="button" onClick={() => escolherAba('Informações')}>
        {[estado.leilao && 'Leilão aberto', estado.candidaturasOlimpicas !== undefined && 'Candidaturas olímpicas',
          estado.contratosOperacao?.some((contrato) => contrato.operadorId === jogadorId && !contrato.terminaAntesDaRodada) && 'Proposta de operação'].filter(Boolean).join(' · ')}
      </button>}
    {final && aba !== 'Informações'  && <section className="painel">
      <h2>Partida encerrada</h2><button onClick={() => escolherAba('Informações')}>Ver placar final</button>
    </section>}
    {!final && <p className="estado-turno" aria-live="polite">Rodada {turno?.rodada} · {minhaVez ? 'Sua vez' :
      `Vez de ${estado.jogadores.find((item) => item.id === turno?.jogadorId)?.nome ?? 'outro jogador'}`}{!minhaVez && <Relogio pausa={turno?.pausaTurno} fim={turno?.expiraEm} agora={estado.agora} />}</p>}
    {(minhaVez || (animacao?.girando && travado)) && <section ref={painelJogada} className="painel jogada">
      <h2><button type="button" className="titulo-jogada" aria-expanded={!recolhida} aria-controls={idJogada}
        onClick={() => setRecolhida((valor) => !valor)}>
        Sua jogada <Relogio pausa={turno?.pausaTurno} fim={turno?.expiraEm} agora={estado.agora} /> <span aria-hidden="true">{recolhida ? '▸' : '▾'}</span>
      </button></h2>
      {recolhida && visita?.precoTituloCentavos !== undefined && atual && <div className="acoes-visita">
        <button disabled={bloqueado || saldo < visita.precoTituloCentavos} onClick={() => void executar({ tipo: 'COMPRAR_TITULO', tituloId: atual.id })}>
          Comprar título · {dinheiro(visita.precoTituloCentavos)}{saldo < visita.precoTituloCentavos ? ' · Saldo insuficiente' : ''}
        </button>
      </div>}
      <div id={idJogada} className="conteudo-jogada" hidden={recolhida}>
        <DivisaoJogada acoes={<>
          <div className="cabecalho-painel"><div>
            {estado.carteira.detido ? <p>Detenção · {restantes} {restantes === 1 ? 'turno restante' : 'turnos restantes'}</p> :
              turno?.cumpriuDetencao ? <p>Detenção cumprida. Você pode encerrar o turno.</p> :
                <p>Dois dados D{facesEscolhidas}
                  {turno?.duplas ? ` · ${turno.duplas} dupla(s) consecutiva(s)` : ''}</p>}
            </div>
            <div className="botoes">
              {turno?.fase === 'DADO' && <button disabled={bloqueado} onClick={() => void executar({ tipo: 'DADO', dadoAlugado }).then(ok => { if (ok) setDadoEscolhido(undefined) })}>{estado.carteira.detido ? 'Cumprir detenção' : 'Lançar dados'}</button>}
              {configuracao?.direitosMovimento && turno?.fase === 'DADO' && !estado.carteira.detido && !turno.ajusteMovimento &&
                (Object.keys(direitosMovimento) as DireitoMovimento[]).map((produto) => {
                  const quantidade = estado.carteira.direitosMovimento?.[produto] ?? 0
                  return quantidade > 0 && <button key={produto} disabled={bloqueado}
                    onClick={() => void executar({ tipo: 'DADO_AJUSTADO', produto, dadoAlugado }).then(ok => { if (ok) setDadoEscolhido(undefined) })}>
                    Declarar {direitosMovimento[produto]} e lançar ({numeroDePainel(quantidade, 0)})
                  </button>
                })}
              {configuracao?.direitosMovimento && turno?.fase === 'DADO' && !estado.carteira.detido && !turno.ajusteMovimento &&
                (estado.carteira.direitosMovimento?.MAIS_UM ?? 0) > 0 && (estado.carteira.direitosMovimento?.MENOS_UM ?? 0) > 0 &&
                <button disabled={bloqueado} onClick={() => void executar({
                  tipo: 'DADO_AJUSTADO', produto: 'MAIS_UM', produtos: ['MAIS_UM', 'MENOS_UM'], dadoAlugado,
                }).then(ok => { if (ok) setDadoEscolhido(undefined) })}>Declarar +1 e −1 e lançar</button>}
              {fianca !== undefined && botao(`Pagar fiança · ${dinheiro(fianca)}`, { tipo: 'PAGAR_FIANCA' })}
              {turno?.fase === 'ENCERRAR' && botao('Encerrar turno', { tipo: 'ENCERRAR_TURNO' })}
            </div>
          </div>
          {turno?.fase === 'DADO' && !estado.carteira.detido && <section className="escolha-dados">
            <label>Dados para este lançamento<select value={dadoAlugado} onChange={evento => {
              const indice = Number(evento.target.value)
              setDadoEscolhido(indice < 0 ? undefined : { indice, faces: alugados[indice] })
            }}>
              <option value={-1}>Dados normais D{estado.carteira.dado}</option>
              {tiposAlugados.map(faces => <option key={faces} value={alugados.indexOf(faces)}>Dados alugados D{faces} · {alugados.filter(f => f === faces).length} par(es)</option>)}
            </select></label>
            <small>O par alugado escolhido é consumido no lançamento. Os outros ficam na carteira.</small>
            <details onToggle={e => setCompararDados(e.currentTarget.open)}><summary>Comparar destinos dos dados</summary>
              {compararDados && !recolhida && <DestinosDados casas={casas} bases={bases} posicao={posicao} anterior={estado.posicaoAnterior}
                jogadorId={jogadorId} normal={estado.carteira.dado} alugados={alugados} ofertas={dadosOfertados}
                duplas={turno.duplas} direitos={estado.carteira.direitosMovimento ?? {}} nome={rotuloDaCasa} />}
            </details>
          </section>}
          {turno?.fase === 'AJUSTE' && turno.dados && <div>
            <p>Os dados deram {turno.dados[0] + turno.dados[1]}. Todos os direitos declarados são consumidos, independentemente da escolha.</p>
            {estado.caminhosAjuste?.map(({ ajuste, caminhos }) => <section key={ajuste ?? 'nenhum'}>
              <h3>{ajuste ? `Usar ${direitosMovimento[ajuste]}` : 'Não usar direito'}</h3>
              <p>Destinos finais possíveis:</p>
              <ul>{caminhos.destinos.map(({ posicao, caminho }) => <li key={posicao}>
                {rotuloDaCasa(posicao)}{referenciaDoDestino(posicao)}{caminho ? ' · alcançável sem sorteio' : ' · depende de sorteio'}
              </li>)}</ul>
              {caminhos.grupos.map(({ id, cruzamento, resultados }) => <div key={id}>
                <p>Sorteio em {rotuloDaCasa(cruzamento)}:</p>
                <ul>{resultados.map(({ posicao, probabilidade, passosParaEscolher }) => <li key={`${posicao}:${passosParaEscolher ?? 0}`}>
                  {numeroDePainel(probabilidade * 100, 2)}% · {rotuloDaCasa(posicao)}{passosParaEscolher !== undefined ? ` · nova escolha com ${passosParaEscolher} passo(s)` : ''}
                </li>)}</ul>
              </div>)}
              {botao(ajuste ? `Usar ${direitosMovimento[ajuste]}` : 'Não usar direito', { tipo: 'DECIDIR_AJUSTE', usar: !!ajuste, ajuste })}
            </section>)}
          </div>}
          {encerrandoAutomaticamente && !travado && <p>O turno será encerrado automaticamente.</p>}
          {turno?.fase === 'DADO' && estado.carteira.detido && fianca === undefined &&
            <p>A fiança fica disponível depois de cumprir o primeiro turno de detenção.</p>}
          {passagens}
          {acoesDoTitulo(atual)}
          <EfeitoJogada efeito={animacao} />
          {caminhos && <div className="opcoes-caminho">
            <p>{caminhos.manual ? 'Escolha um destino final ou um trajeto que dependa de sorteio.' : 'A roleta sorteia a passagem por este cruzamento.'}
              {' '}{turno?.restantes} passo(s) restante(s).</p>
            {!!destinosCertos.length && <><h3>Destinos garantidos</h3><div className="botoes" aria-label="Destinos finais garantidos">{destinosCertos.map(({ posicao, caminho }) =>
              caminho && <button type="button" key={posicao} disabled={bloqueado}
                aria-pressed={visualizacao?.at(-1) === posicao && !escolhaRota?.grupoId}
                onClick={() => setRota({ versao: estado.versao, caminho })}>{rotuloDaCasa(posicao)}</button>)}</div></>}
            {caminhos.grupos?.map(({ id, cruzamento, caminho, resultados }, i) => <section className="grupo-de-rotas" key={id}>
              {caminhos.manual && <button type="button" disabled={bloqueado} aria-pressed={escolhaRota?.grupoId === id}
                onClick={() => setRota({ versao: estado.versao, caminho, grupoId: id })}>
                Opção {i + 1} · Sorteio em {rotuloDaCasa(cruzamento)}
              </button>}
              <ul>{resultados.map(({ posicao, probabilidade, passosParaEscolher }) =>
                <li key={`${posicao}:${passosParaEscolher ?? 0}`}>
                  <strong>{probabilidade < .0001 ? '<0,01' : numeroDePainel(probabilidade * 100, 2)}%</strong> · {rotuloDaCasa(posicao)}
                  {passosParaEscolher !== undefined && <> · Nova escolha com {passosParaEscolher} passo(s) restante(s)</>}
                  {referenciaDoDestino(posicao)}
                </li>)}</ul>
            </section>)}
            {caminhos.destinos.some(({ caminho }) => !caminho) && <details>
              <summary>Todos os destinos finais possíveis</summary>
              <ul>{caminhos.destinos.map(({ posicao }) => <li key={posicao}>{rotuloDaCasa(posicao)}{referenciaDoDestino(posicao)}</li>)}</ul>
            </details>}
            {!caminhos.manual && botao('Girar roleta', { tipo: 'ROLETA' })}
            {!!visualizacao?.length && <>
              <p>{escolhaRota?.grupoId ? 'Trajeto até o sorteio' : 'Destino escolhido'} · {rotuloDaCasa(visualizacao.at(-1)!)}</p>
              {botao(escolhaRota?.grupoId ? 'Confirmar trajeto até o sorteio' : 'Confirmar destino', { tipo: 'DIRECAO', caminho: visualizacao })}
            </>}
          </div>}
        </>} tabuleiro={
          <Tabuleiro tridimensional={tridimensional} camada={camada} posicaoOlimpiadas={posicaoOlimpiadas} ajustarTela visivel={!recolhida} grade={grade} casas={casas} bases={bases} selecionada={passoAnimado?.posicao ?? posicao} jogadores={jogadores} meuId={jogadorId}
            camera={recolhida ? undefined : camera}
            destinos={destinos} caminho={visualizacao && numerarPassos(visualizacao, 1)} clicar={(_, indice) => {
              const caminho = caminhos?.destinos.find((item) => item.posicao === indice)?.caminho
              if (!bloqueado && caminho?.length) setRota({ versao: estado.versao, caminho })
              else abrirTitulo(indice)
            }} />
        } />
      </div>
    </section>}
    {!minhaVez && !final && visita && atual && <section className="painel visita-anterior">
      <h2>{nomeCasa(bases.get(atual.tituloBaseId), atual.nivel)}</h2>
      <p>Ações disponíveis até o próximo jogador iniciar a jogada.</p>
      {acoesDoTitulo(atual)}
    </section>}
    {!final && (!minhaVez || recolhida) && aba !== 'Carteira' && passagens}
    <div className="moldura-aba">
      <div key={aba} className="conteudo-aba" data-entrada={entrada}>
        {aba === 'Tabuleiro' && <section className="painel painel-tabuleiro">
          <h2>Tabuleiro</h2>
          <div className="botoes">
            <label>Visualização<select aria-label="Visualização" value={visaoTabuleiro} onChange={(e) =>
              atualizarPreferencias({ visaoTabuleiro: e.target.value as VisaoTabuleiro })}>
              <option value="normal">Mapa padrão</option>
              <option value="controle">Mapa por proprietário</option>
              <option value="aluguel">Mapa de aluguéis</option>
              {visoes3D.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}
              <option value="lista">Lista de títulos</option>
              <option value="celular">Casa a casa (celular)</option>
            </select></label>
            {alvos.length > 0 && <SelecionarTitulo rotulo="Onde atacar" catalogo={catalogo} opcoes={alvos}
              escolher={(titulo) => abrirTitulo(posicoes.get(titulo.id)!)} travado={bloqueado} />}
          </div>
          <LegendaCamada marcas={legenda} />
          {trilha.controle}
          {visaoTabuleiro === 'celular'
            ? <TabuleiroCelular casas={casas} catalogo={catalogo} grade={grade} indice={selecionada ?? posicao} seguindoPeao={selecionada === null}
              caminho={trilha.caminho} posicaoOlimpiadas={posicaoOlimpiadas}
              selecionar={setSelecionada} seguirPeao={() => setSelecionada(null)}
              proprietario={referenciaDoDestino(selecionada ?? posicao)} detalhe={!inspecao && detalhe} />
            : visaoTabuleiro === 'lista'
            ? <ListaTitulos {...dadosLista} selecionar={(titulo) => abrirTitulo(posicoes.get(titulo.id)!)} />
            : <Tabuleiro tridimensional={tridimensional} camada={camada} caminho={trilha.caminho} posicaoOlimpiadas={posicaoOlimpiadas} ajustarTela
              grade={grade} casas={casas} bases={bases} selecionada={selecionada ?? posicao} jogadores={estado.jogadores}
              meuId={jogadorId} seguirPeao={tridimensional} focoNaSelecao={selecionada !== null} clicar={(_, indice) => abrirTitulo(indice)} />}
          {!inspecao && visaoTabuleiro !== 'lista' && visaoTabuleiro !== 'celular' && detalhe}
        </section>}
        {aba === 'Carteira' && <Carteira estado={estado} titulos={casas} bases={bases} meuId={jogadorId} travado={bloqueado} executar={executar} />}
        {aba === 'Mercado' && <Mercado estado={estado} margem={configuracao?.lucroJusto} bases={bases} jogadorId={jogadorId} travado={bloqueado} executar={executar} />}
        {aba === 'Informações' && <Informacoes menu={menu} estado={estado} configuracao={configuracao} bases={bases}
          meuId={jogadorId} travado={bloqueado} executar={executar} desistir={desistir} />}
        {aba === 'Jogadores' && <>
          <Placar entradas={ranking} jogadorDaVez={turno?.jogadorId} completo={placarCompleto}
            alternar={() => atualizarPreferencias({ placarCompleto: !placarCompleto })}
            visitar={(indice) => { if (casas[indice]) irAoTitulo(casas[indice]) }} />
          <section className="painel"><h2>Títulos por jogador</h2>
            {ranking.map((item) => <TitulosDoJogador key={item.jogadorId} {...dadosLista}
              jogadorId={item.jogadorId} nome={item.nome} />)}
          </section>
        </>}
        {aba === 'Meus títulos' && <BalcoesDisponiveis estado={estado} catalogo={catalogo} travado={bloqueado} executar={executar} />}
        {(aba === 'Meus títulos' || aba === 'Disponíveis') && <section className="painel">
          <h2>Títulos da partida</h2>
          {aba === 'Meus títulos' && !final && meusImoveis.length > 0 && <SelecionarTitulo rotulo="Onde construir ou instalar defesas"
            catalogo={catalogo} opcoes={meusImoveis} escolher={(titulo) => abrirTitulo(posicoes.get(titulo.id)!)} travado={bloqueado} />}
          <ListaTitulos {...dadosLista} jogadorId={jogadorId} escopoFixo escopoInicial={aba === 'Meus títulos' ? 'meus' : 'disponiveis'} />
        </section>}
      </div>
    </div>
    {inspecao && casa && <InspecaoTitulo nome={nomeCasa(bases.get(casa.tituloBaseId), casa.nivel)} fechar={() => setInspecao(false)}>
      {detalhe}
    </InspecaoTitulo>}
    {avisoAberto && <InspecaoTitulo nome={avisos[avisoAberto].titulo} fechar={() => setAvisoAberto(undefined)}>
      <p>{avisos[avisoAberto].descricao}</p>
      {titulosAviso.length ? <ul className="titulos-do-indicador">{titulosAviso.map((indice) => (
        <li key={casas[indice].id}><button type="button" onClick={() => {
          setAvisoAberto(undefined)
          abrirTitulo(indice)
        }}>{rotuloDaCasa(indice)}</button></li>
      ))}</ul> : <p>Nenhum título nesta situação.</p>}
    </InspecaoTitulo>}
    <nav ref={barraAbas} className="abas-partida" aria-label="Abas da partida" data-entrada={entrada}>
      <ul className="resumo-carteira-abas" aria-label="Indicadores da partida">
        <li><span>Saldo</span><strong title={dinheiroCompleto(saldo)}>{dinheiro(saldo)}</strong></li>
        <li><span>Dívidas</span><strong title={dinheiroCompleto(dividaTotal)}>{dinheiro(dividaTotal)}</strong></li>
        <li title={economia && `Média dos saldos dos jogadores: ${dinheiroCompleto(economia.mediaCentavos)}`}>
          <span aria-label="Média dos saldos">Média</span><strong>{economia ? dinheiro(economia.mediaCentavos) : '—'}</strong>
        </li>
        <li title={economia && `Taxa de juros do banco: ${taxaJuros} por ${periodoJuros}`}>
          <span aria-label="Juros do banco">Juros</span><strong>{taxaJuros ? `${taxaJuros}/${periodoJuros}` : '—'}</strong>
        </li>
        {indicadores.map((tipo) => {
          const quantidade = estado.avisosPropriedades?.[tipo]?.length
          const aviso = avisos[tipo]
          return <li key={tipo}><button type="button" aria-haspopup="dialog"
            aria-label={`${aviso.titulo}: ${quantidade ?? 'indisponível'}`} title={aviso.titulo}
            data-alerta={quantidade ? tipo : undefined} disabled={quantidade === undefined} onClick={() => setAvisoAberto(tipo)}>
            <span>{aviso.rotulo}</span><strong>{quantidade === undefined ? '—' : numeroDePainel(quantidade)}</strong>
          </button></li>
        })}
      </ul>
      {abas.map((item) => <button key={item} type="button" aria-current={item === aba ? 'page' : undefined}
        aria-label={item} title={item} onClick={() => escolherAba(item)}>
        <IconeAba aba={item} />
        <span>{rotulosAbas[item]}</span>
      </button>)}
      {chat}
    </nav>
  </div>
}
