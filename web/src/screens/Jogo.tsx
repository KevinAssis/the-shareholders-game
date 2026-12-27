import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BotaoNotificacoes } from '../preferencias/BotaoNotificacoes.tsx'
import { indiceCasa, limiteValorCentavos, pesoCasas, origemAceitaPeloBilhete, valorFianca, type AcaoPartida, type EstadoPartida, type Jogo as DadosJogo,
  type SessaoJogador, type Titulo, type TituloBase } from '@core'
import type { PartidaInicial } from '../repositories/jogador.ts'
import { acao, bases, partida, titulos } from '../repositories/jogo.ts'
import { HttpError, mensagemErro } from '../repositories/http.ts'
import { escutarJogo, executarBotsNoNavegador } from '../repositories/websocket.ts'
import { Chat } from './Chat.tsx'
import { Carteira } from './Carteira.tsx'
import { DetalheTitulo } from './DetalheTitulo.tsx'
import { PainelPartida } from './PainelPartida.tsx'
import { dadosDeVoo } from './Passagens.tsx'
import { Admissoes } from './Admissoes.tsx'
import { Desistencia } from './Desistencia.tsx'
import { RegrasDaPartida } from './RegrasDaPartida.tsx'
import type { EfeitoJogada as Efeito, PassoAnimado } from './animacoes.ts'
import { usePreferencias, visoes3D, type VisaoTabuleiro } from '../preferencias/store.ts'
import { EfeitoJogada } from './EfeitoJogada.tsx'
import { useTrilha } from './Movimentos.tsx'
import { Tabuleiro } from './Tabuleiro.tsx'
import { dadosDaCamada, LegendaCamada } from './CamadasTabuleiro.tsx'
import { InspecaoTitulo } from './Construcoes.tsx'
import { nomeCasa, useFormatosNumericos } from './formatos.ts'

const esperar = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

export function Jogo({ jogo, jogador, sessaoExpirada, aoDesistir, menu, inicial }: {
  jogo: DadosJogo
  jogador: SessaoJogador
  sessaoExpirada: () => void
  aoDesistir: () => void
  menu: ReactNode
  inicial?: PartidaInicial
}) {
  const { dinheiro } = useFormatosNumericos()
  const { animacoes, dadosAutomaticos, roletaAutomatica, encerrarTurnoAutomaticamente } = usePreferencias(({ dados }) => dados)
  const visaoTabuleiro = usePreferencias(({ dados }) => dados.visaoTabuleiro)
  const atualizarPreferencias = usePreferencias(({ atualizar }) => atualizar)
  const preferenciasAbertas = usePreferencias(({ painelAberto }) => painelAberto)
  const [estado, setEstado] = useState<EstadoPartida | undefined>(inicial?.estado)
  const [casas, setCasas] = useState<Titulo[]>(() => inicial?.estado.titulos ?? inicial?.titulos ?? jogo.tabuleiro?.flat() ?? [])
  const [modelos, setModelos] = useState(() => new Map(inicial?.bases.map((base) => [base.id, base])))
  const [selecionado, setSelecionado] = useState<number | null>(null)
  const [inspecao, setInspecao] = useState(false)
  const [travado, setTravado] = useState(false)
  const [erro, setErro] = useState('')
  const [ataquesRecebidos, setAtaquesRecebidos] = useState<{ id: number; tituloId: number; defesas: number; casas: number }[]>([])
  const proximoAviso = useRef(0)
  const [animacao, setAnimacao] = useState<Efeito>()
  const [passoAnimado, setPassoAnimado] = useState<PassoAnimado>()
  const ocupado = useRef(false)
  const geracao = useRef(0)
  const versao = useRef(0)
  const sincronizada = useRef(inicial?.estado.versao)
  const modelosCarregados = useRef<Map<number, TituloBase> | null>(inicial ? modelos : null)
  const atualizarRef = useRef<() => Promise<void>>(async () => {})
  const expirarRef = useRef(sessaoExpirada)
  const temBots = !estado?.placar && estado?.jogadores.some((item) => item.responsavelBotId === jogador.id)

  useEffect(() => {
    if (temBots) return executarBotsNoNavegador(jogo.id, jogador.token)
  }, [jogo.id, jogador.token, temBots])

  useEffect(() => { expirarRef.current = sessaoExpirada }, [sessaoExpirada])
  useEffect(() => {
    let ativo = true
    let consultando = false
    let pendente = false
    async function atualizar() {
      if (!ativo || ocupado.current) return
      if (consultando) {
        pendente = true
        return
      }
      consultando = true
      const pedido = ++versao.current
      try {
        const [novoEstado, novasCasas, novasBases] = await Promise.all([
          partida(jogo.id, jogador.token, sincronizada.current),
          jogo.configuracao ? Promise.resolve([]) : titulos(jogo.id),
          modelosCarregados.current ? Promise.resolve(null) : bases(jogo.id),
        ])
        if (!ativo || pedido !== versao.current || ocupado.current) return
        if (novoEstado.versao !== undefined && sincronizada.current !== undefined && novoEstado.versao < sincronizada.current) return
        sincronizada.current = novoEstado.versao
        setEstado(novoEstado)
        setCasas(novoEstado.titulos ?? novasCasas)
        if (novasBases) {
          modelosCarregados.current = new Map(novasBases.map((base) => [base.id, base]))
          setModelos(modelosCarregados.current)
        }
      } catch (error) {
        if (!ativo || pedido !== versao.current) return
        if (error instanceof HttpError && error.status === 401) expirarRef.current()
        else setErro(mensagemErro(error))
      } finally {
        consultando = false
        if (pendente) {
          pendente = false
          void atualizar()
        }
      }
    }

    atualizarRef.current = atualizar
    if (!inicial) void atualizar()
    const parar = escutarJogo(jogo.id, (evento) => {
      for (const ataque of evento?.ataquesRecebidos ?? []) {
        if (ataque.jogadorId !== jogador.id) continue
        const id = ++proximoAviso.current
        setAtaquesRecebidos((atuais) => [...atuais, { ...ataque, id }].slice(-5))
        setTimeout(() => setAtaquesRecebidos((atuais) => atuais.filter((item) => item.id !== id)), 5000)
      }
      void atualizar()
    })
    const intervalo = setInterval(atualizar, 30_000)
    const invalidarAnimacao = () => { geracao.current++ }
    return () => {
      ativo = false
      invalidarAnimacao()
      clearInterval(intervalo)
      parar()
    }
  }, [inicial, jogo.id, jogo.configuracao, jogador.token])

  async function executar(dados: AcaoPartida): Promise<boolean> {
    if (ocupado.current) return false
    ocupado.current = true
    versao.current++
    setTravado(true)
    setErro('')
    const atual = geracao.current
    try {
      const mudanca = await acao(jogo.id, jogador.token, dados, sincronizada.current)
      if (geracao.current !== atual) return false
      const recebidaEm = Date.now()
      const sorteio = dados.tipo === 'ROLETA'
      const peao = mudanca.jogadores.find((item) => item.id === jogador.id)
      const jogada = peao?.jogada
      if (sorteio) {
        const origem = estado?.jogadores.find((item) => item.id === jogador.id)?.posicao
        const opcoes = estado?.caminhos?.opcoes
        const setores = origem !== undefined && opcoes ? opcoes.map((destino) => {
          const de = casas[origem]
          const para = casas[destino]
          if (!de || !para) return '◇'
          if (de.posX !== para.posX) return de.posX < para.posX ? '→' : '←'
          return de.posY < para.posY ? '↓' : '↑'
        }) : ['×0,5', '×1', '×1,5', '×2']
        const resultado = mudanca.carteira.ultimaRoleta
        const sorteado = Math.max(0, opcoes ? opcoes.indexOf(jogada?.percurso[0] ?? -1) :
          [0.5, 1, 1.5, 2].indexOf(resultado ?? 1))
        setAnimacao({ tipo: 'roleta', texto: 'Girando a roleta…', setores, girando: true })
        await esperar(animacoes.roleta)
        if (geracao.current !== atual) return false
        setAnimacao({ tipo: 'roleta', texto: mudanca.versao === undefined ? `Roleta · ×${resultado}` :
          `Direção sorteada ${setores[sorteado]}`, setores, sorteado, girando: false })
      }
      const movimento = ['DADO', 'DADO_AJUSTADO', 'DECIDIR_AJUSTE', 'VOAR', 'USAR_PASSAGEM', 'DIRECAO'].includes(dados.tipo) ||
        (sorteio && mudanca.versao !== undefined)
      if (movimento) {
        if ((dados.tipo === 'DADO' || dados.tipo === 'DADO_AJUSTADO') && jogada?.resultado !== undefined) {
          const faces = jogada.faces ?? 6
          const valores = jogada.dados ?? [jogada.resultado]
          setAnimacao({ tipo: 'dado', texto: `D${faces} rolando…`, girando: true, faces,
            valores: valores.map((_, i) => i ? Math.min(6, faces) : Math.min(5, faces)) })
          await esperar(animacoes.dado)
          if (geracao.current !== atual) return false
          const total = jogada.dados ? `${jogada.dados.join(' + ')} = ${jogada.resultado}` : String(jogada.resultado)
          setAnimacao({ tipo: 'dado', texto: jogada.tipo === 'DETENCAO' ? `${total} · Três duplas, detenção` :
            `D${faces} · ${total}${mudanca.turno?.fase === 'AJUSTE' ? ' · Decida se usa o direito' : ''}`, girando: false, faces, valores })
        } else if (jogada?.tipo === 'DETENCAO') {
          setAnimacao({ tipo: 'aviso', texto: mudanca.carteira.detido
            ? 'Você cumpriu um turno de detenção.' : 'Você cumpriu a detenção.' })
        }
        if (jogada?.tipo === 'VOO') {
          setAnimacao({ tipo: 'aviso', texto: 'Em voo…', girando: true })
          await esperar(animacoes.passo * 3)
        }
        const percurso = jogada?.percurso ?? []
        let anterior = estado?.jogadores.find((item) => item.id === jogador.id)?.posicao
        for (const [i, posicao] of percurso.entries()) {
          if (geracao.current !== atual) return false
          setPassoAnimado({ posicao, anterior, proxima: percurso[i + 1], duracao: animacoes.passo })
          anterior = posicao
          await esperar(animacoes.passo)
        }
        if (geracao.current !== atual) return false
        setPassoAnimado(undefined)
        setSelecionado(null)
        if (jogada?.tipo === 'VOO') setAnimacao({ tipo: 'aviso', texto: 'Voo concluído' })
      }
      if (dados.tipo === 'PAGAR_FIANCA') setAnimacao({ tipo: 'aviso', texto: 'Fiança paga. Você pode lançar os dados.' })
      if (mudanca.titulos) setCasas(mudanca.titulos)
      sincronizada.current = mudanca.versao
      // As animações também consomem o prazo do turno.
      if (mudanca.agora) mudanca.agora += Date.now() - recebidaEm
      setEstado(mudanca)
      return true
    } catch (error) {
      if (geracao.current !== atual) return false
      if (error instanceof HttpError && error.status === 401) expirarRef.current()
      else setErro(mensagemErro(error))
      return false
    } finally {
      if (geracao.current === atual) {
        ocupado.current = false
        setTravado(false)
        void atualizarRef.current()
      }
    }
  }

  async function desistir() {
    if (await executar({ tipo: 'DESISTIR', confirmado: true })) aoDesistir()
  }

  const executarRef = useRef(executar)
  useEffect(() => { executarRef.current = executar })
  const tentativa = useRef<string | null>(null)
  const trilha = useTrilha(estado?.movimentos, !estado?.dimensoes)
  const turno = estado?.turno
  const opcoesNaCompanhia = !!estado?.acoesDaVisita?.balcao
  const podePagarFianca = estado?.carteira.detido && valorFianca(estado.carteira.detencao) !== undefined
  const precoTitulo = estado?.acoesDaVisita?.precoTituloCentavos
  const tituloParaComprar = precoTitulo !== undefined
  const bilhetes = estado?.carteira.bilhetes
  const voo = estado && bilhetes?.length ? dadosDeVoo(estado, casas, modelos, jogador.id) : undefined
  const passagemDisponivel = voo && !voo.impedimento && bilhetes?.some((bilhete) => origemAceitaPeloBilhete(bilhete, voo.origemId))
  const encerrarAutomatico = encerrarTurnoAutomaticamente && turno?.jogadorId === jogador.id && turno.fase === 'ENCERRAR' &&
    !opcoesNaCompanhia && !tituloParaComprar && !passagemDisponivel
  const podeAjustar = estado?.configuracao?.direitosMovimento && !turno?.ajusteMovimento && !estado.carteira.detido &&
    Object.values(estado.carteira.direitosMovimento ?? {}).some((quantidade) => quantidade > 0)
  const tipoAutomatico = estado?.caminhos && !estado.caminhos.manual && roletaAutomatica ? 'ROLETA' :
    turno?.fase === 'DADO' && dadosAutomaticos && !estado?.carteira.dadosAlugados?.length && precoTitulo === undefined && !opcoesNaCompanhia && !podePagarFianca && !podeAjustar &&
      !(passagemDisponivel && bilhetes?.some(({ categoria }) => categoria === 3)) ? 'DADO' : encerrarAutomatico ? 'ENCERRAR_TURNO' : undefined

  useEffect(() => {
    if (!tipoAutomatico || preferenciasAbertas || turno?.jogadorId !== jogador.id || travado || ocupado.current) return
    const chave = `${tipoAutomatico}:${estado?.versao}`
    if (tentativa.current === chave) return
    const timer = setTimeout(() => {
      if (ocupado.current) return
      tentativa.current = chave
      void executarRef.current({ tipo: tipoAutomatico })
    }, tipoAutomatico === 'ENCERRAR_TURNO' ? 3000 : 420)
    return () => clearTimeout(timer)
  }, [estado?.versao, jogador.id, preferenciasAbertas, tipoAutomatico, travado, turno?.jogadorId])

  if (!estado) return <section className="painel">
    {erro ? <><p className="erro" role="alert">{erro}</p><button onClick={() => void atualizarRef.current()}>Tentar novamente</button></>
      : <p role="status">Carregando partida…</p>}
  </section>

  const avisosAtaque = <div className="avisos-ataque" aria-live="polite">{ataquesRecebidos.map((aviso) => {
    const titulo = casas.find((item) => item.id === aviso.tituloId)
    return <div key={aviso.id}>Você foi atacado em {titulo ? nomeCasa(modelos.get(titulo.tituloBaseId), titulo.nivel) : 'uma propriedade'}: {aviso.defesas} defesa(s) e {aviso.casas} casa(s) destruídas.</div>
  })}</div>
  if (estado.dimensoes) return <>{avisosAtaque}
    {erro && <p className="erro" role="alert">{erro}</p>}
    <PainelPartida menu={menu} chat={<Chat id={jogo.id} jogador={jogador} naBarra />}
      estado={estado} configuracao={estado.configuracao ?? jogo.configuracao} casas={casas} bases={modelos} jogadorId={jogador.id} executar={executar}
      travado={travado} desistir={desistir} encerrandoAutomaticamente={encerrarAutomatico && !preferenciasAbertas} grade={estado.dimensoes} passoAnimado={passoAnimado} animacao={animacao} />
  </>

  const peao = estado.jogadores.find((item) => item.id === jogador.id)
  const posicao = peao?.posicao ?? 0
  const casa = casas.find((item) => indiceCasa(item.posX, item.posY) === (selecionado ?? posicao))
  const jogadores = estado.jogadores.map((item) =>
    item.id === jogador.id && passoAnimado ? { ...item, posicao: passoAnimado.posicao } : item)
  const detalhe = casa && <DetalheTitulo titulo={casa} casas={casas} bases={modelos} estado={estado} meuId={jogador.id}
    estouAqui={indiceCasa(casa.posX, casa.posY) === posicao} travado={travado} executar={executar} mostrarNome={!inspecao} />

  const tridimensional = visaoTabuleiro.startsWith('3d')
  const alugueis = new Map(visaoTabuleiro === '3d-aluguel' ? casas.flatMap((titulo) => {
    const tipo = modelos.get(titulo.tituloBaseId)?.tipo
    return titulo.jogadorId !== null && (tipo === 'CIDADE' || tipo === 'PAIS') ?
      [[titulo.id, { aluguelCentavos: Math.min(limiteValorCentavos, Math.round(titulo.valorCentavos * .1 * (1 + pesoCasas(titulo)))) }] as const] : []
  }) : [])
  const { camada, legenda } = dadosDaCamada(tridimensional ? visaoTabuleiro : 'normal', casas, modelos, alugueis, estado.jogadores, dinheiro)

  return <div className="partida">{avisosAtaque}
    <section className="painel arena">
      <div className="cabecalho-painel">
        <div><h2>Tabuleiro</h2><p>{estado.carteira.detido ? 'Você está em detenção.' :
          `Dado D${estado.carteira.dado} · ${estado.carteira.ataques.length} permissões de ataque`}</p></div>
        <div className="botoes">
          <button className="primario" disabled={travado} onClick={() => void executar({ tipo: 'DADO' })}>
            {estado.carteira.detido ? 'Cumprir detenção' : 'Lançar dado'}
          </button>
          <button disabled={travado || !estado.carteira.roletaDisponivel} onClick={() => void executar({ tipo: 'ROLETA' })}>Girar roleta</button>
        </div>
      </div>
      <EfeitoJogada efeito={animacao} />
      {erro && <p className="erro" role="alert">{erro}</p>}
      <div className="botoes">
        <label>Visualização<select aria-label="Visualização" value={tridimensional ? visaoTabuleiro : 'normal'}
          onChange={(event) => atualizarPreferencias({ visaoTabuleiro: event.target.value as VisaoTabuleiro })}>
          <option value="normal">Mapa padrão</option>
          {visoes3D.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo}</option>)}
        </select></label>
      </div>
      <LegendaCamada marcas={legenda} />
      {trilha.controle}
      <Tabuleiro tridimensional={tridimensional} camada={camada} caminho={trilha.caminho} ajustarTela casas={casas} bases={modelos} selecionada={selecionado ?? posicao} jogadores={jogadores} meuId={jogador.id}
        clicar={(item) => { setSelecionado(indiceCasa(item.posX, item.posY)); setInspecao(true) }} />
    </section>
    <div className="colunas-partida">
      {!inspecao && detalhe}
      <Carteira estado={estado} titulos={casas} bases={modelos} meuId={jogador.id} travado={travado} executar={executar} />
    </div>
    <section className="painel">
      {menu}
      <BotaoNotificacoes />
      <Chat id={jogo.id} jogador={jogador} />
      <RegrasDaPartida configuracao={jogo.configuracao} />
      <Admissoes admissoes={estado.admissoes ?? []} jogadores={estado.jogadores} meuId={jogador.id}
        travado={travado} executar={executar} />
      <Desistencia desistir={desistir} travado={travado} restantes={estado.jogadores.length - 1} />
    </section>
    {inspecao && casa && <InspecaoTitulo nome={nomeCasa(modelos.get(casa.tituloBaseId), casa.nivel)} fechar={() => setInspecao(false)}>
      {detalhe}
    </InspecaoTitulo>}
  </div>
}
