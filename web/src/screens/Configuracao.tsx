import { useEffect, useRef, useState } from 'react'
import { configuracaoPadrao, limiteGruposDeCidades, type Configuracao as Dados, type Jogo, type OpcoesTabuleiro } from '@core'
import { aprovar, configurar, editarBeneficioSocial, editarProposta, iniciar, propostas, trocarTitulos } from '../repositories/jogo.ts'
import { mensagemErro } from '../repositories/http.ts'
import { useJogo } from '../stores/jogo.ts'
import { CamposConfiguracaoPartida } from './CamposConfiguracaoPartida.tsx'
import { AlertaPedagio, PreviaEconomia } from './PreviaEconomia.tsx'
import { PrepararBots } from './Bots.tsx'
import { useEdicaoPreJogo } from './useEdicaoPreJogo.ts'
import type { GrupoEdicao } from '@core'
import { EditorProposta } from './EditorProposta.tsx'
import { EditorTabuleiroAprovado } from './EditorTabuleiroAprovado.tsx'

function composicaoDiferente(a: Dados, b: Dados) {
  const ordenar = (valor: unknown): unknown => Array.isArray(valor) ? valor.map(ordenar)
    : valor && typeof valor === 'object' ? Object.fromEntries(Object.entries(valor).sort(([x], [y]) => x.localeCompare(y))
      .map(([chave, item]) => [chave, ordenar(item)])) : valor
  const composicao = (config: Dados) => ordenar({ quantidades: config.quantidadesCompanhias,
    reservas: config.reservasCompanhias, proibicoes: config.proibicoesCompanhias, minimo: config.minimoPorCompanhia })
  return JSON.stringify(composicao(a)) !== JSON.stringify(composicao(b))
}

export function Configuracao({ jogo }: { jogo: Jogo }) {
  function ajustarGrupos(dados: Dados): Dados {
    return { ...dados, gruposCidades: Math.min(dados.gruposCidades,
      limiteGruposDeCidades(dados.quantidade, dados.reservasCompanhias, 0, dados.quantidadesCompanhias)) }
  }
  const chaveRascunho = `banco:rascunho-config:${jogo.id}`
  const lerRascunho = (): Dados | undefined => {
    try { return JSON.parse(localStorage.getItem(chaveRascunho) ?? 'null') ?? undefined } catch { return undefined }
  }
  const [config, setConfig] = useState(() => ajustarGrupos(lerRascunho() ?? { ...configuracaoPadrao, ...jogo.configuracao }))
  const configAtual = useRef(config)
  const revisaoRascunho = useRef(0)
  const [pendente, setPendente] = useState(() => !!lerRascunho())
  const [salvamento, setSalvamento] = useState(0)
  const [situacao, setSituacao] = useState('')
  const [reiniciarEditor, setReiniciarEditor] = useState(0)
  const [opcoes, setOpcoes] = useState<OpcoesTabuleiro>()
  const [selecionada, setSelecionada] = useState<number>()
  const [ocupado, setOcupado] = useState(false)
  const [erro, setErro] = useState('')
  const edicao = useEdicaoPreJogo(jogo.id, setErro)
  const possoConfigurar = edicao.estado.configuracao?.minha === true
  const possoEditarPropostas = edicao.estado.propostas?.minha === true
  const possoEditarTitulos = edicao.estado.titulos?.minha === true
  const [salvaId, setSalvaId] = useState<number>()
  const mutacaoOpcoes = useRef(0)
  const operando = useRef(false)
  const operacaoConcluida = useRef<Promise<void>>(Promise.resolve())

  useEffect(() => {
    let ativo = true
    const revisao = mutacaoOpcoes.current
    const leituraValida = () => ativo && revisao === mutacaoOpcoes.current
    propostas(jogo.id).then((dados) => { if (leituraValida()) setOpcoes(dados) })
      .catch((e) => { if (leituraValida()) setErro(mensagemErro(e)) })
    return () => { ativo = false }
  }, [jogo.id, jogo.configuracao])

  async function operar(trabalho: () => Promise<void>, automatico = false) {
    if (operando.current) {
      if (automatico) return
      await operacaoConcluida.current
      return operar(trabalho, automatico)
    }
    operando.current = true
    let concluir!: () => void
    operacaoConcluida.current = new Promise<void>((resolve) => { concluir = resolve })
    if (!automatico) setOcupado(true)
    setErro('')
    if (!automatico) setSalvaId(undefined)
    try { await trabalho() } catch (error) { setErro(mensagemErro(error)) } finally {
      operando.current = false
      if (!automatico) setOcupado(false)
      concluir()
    }
  }

  function mudarConfig(dados: Dados) {
    const novo = ajustarGrupos(dados)
    configAtual.current = novo
    revisaoRascunho.current++
    setConfig(novo)
    setPendente(true)
    setSituacao('Alterações ainda não salvas no servidor')
    try { localStorage.setItem(chaveRascunho, JSON.stringify(novo)) } catch { /* armazenamento indisponível */ }
    if (!edicao.mudancas.current.configuracao?.sujo) void edicao.marcar('configuracao', true)
  }

  function limparRascunho() {
    setPendente(false)
    try { localStorage.removeItem(chaveRascunho) } catch { /* armazenamento indisponível */ }
  }

  async function salvarConfig(modo: 'auto' | 'manual' | 'gerar') {
    const revisaoSalva = revisaoRascunho.current
    const dadosSalvos = configAtual.current
    setSituacao('Salvando…')
    try {
      const resultado = await configurar(jogo.id, dadosSalvos, edicao.sessao, modo)
      mutacaoOpcoes.current++
      setOpcoes(resultado)
      if (modo === 'gerar' && resultado.grades?.length) {
        const novas = resultado.grades.slice(-resultado.configuracao!.propostas)
        setSelecionada(novas[0].id)
      }
      if (revisaoSalva === revisaoRascunho.current) {
        const salva = resultado.configuracao ?? dadosSalvos
        configAtual.current = salva
        setConfig(salva)
        limparRascunho()
        await edicao.marcar('configuracao', false)
        setSituacao(modo === 'auto' ? 'Configuração salva nesta partida' : 'Configuração salva nesta partida e como padrão do servidor')
      } else {
        setSituacao('Configuração salva. Há alterações mais recentes aguardando salvamento.')
        setSalvamento((atual) => atual + 1)
      }
    } catch (erro) {
      setSituacao('Não foi possível salvar no servidor. O rascunho permanece neste navegador.')
      throw erro
    }
  }

  useEffect(() => {
    if (!pendente && !possoConfigurar && jogo.configuracao) {
      configAtual.current = jogo.configuracao
      setConfig(jogo.configuracao)
    }
  }, [pendente, possoConfigurar, jogo.configuracao])

  const salvarAutomaticamente = useRef<() => void>(() => {})
  useEffect(() => { salvarAutomaticamente.current = () => void operar(() => salvarConfig('auto'), true) })
  useEffect(() => {
    if (!pendente || !possoConfigurar || ocupado) return
    const timer = setTimeout(() => salvarAutomaticamente.current(), 3500)
    return () => clearTimeout(timer)
  }, [pendente, possoConfigurar, ocupado, salvamento])

  function controle(grupo: GrupoEdicao) {
    const reserva = edicao.estado[grupo]
    return <p className="botoes">
      <button type="button" disabled={ocupado || !!reserva && !reserva.minha && !reserva.livre} onClick={() => void operar(async () => {
        if (!await edicao.alternar(grupo)) return
        if (reserva?.minha) {
          if (grupo === 'configuracao') {
            limparRascunho()
            const salva = jogo.configuracao ?? configuracaoPadrao
            configAtual.current = salva
            revisaoRascunho.current++
            setConfig(salva)
            setSituacao('')
          } else setReiniciarEditor((n) => n + 1)
        } else if (grupo === 'configuracao' && pendente) {
          await edicao.marcar(grupo, true)
        }
      })}>{reserva?.minha ? 'Liberar edição' : 'Assumir edição'}</button>
      {reserva && <span>{reserva.livre ? 'Edição disponível para retomar' : reserva.minha ? 'Você está editando' : `${reserva.nome} está editando`}
        {reserva.sujo && ' · alterações pendentes'}</span>}
    </p>
  }

  const grades = [...(opcoes?.grades ?? [])].sort((a, b) =>
    Number(!!b.editadaManualmente) - Number(!!a.editadaManualmente) || (a.editadaManualmente ? b.id - a.id : a.id - b.id))
  const indice = Math.max(0, grades.findIndex((item) => item.id === selecionada))
  const grade = grades[indice]
  const pagina = Math.floor(indice / 12)
  const primeira = pagina * 12
  return <section className="painel montagem">
    <div className="cabecalho-painel"><div><h2>Preparar partida</h2>
      <p>Gere as propostas, escolha a grade e cadastre os jogadores antes de iniciar.</p></div>
      {jogo.preparado && <button className="primario" disabled={ocupado} onClick={() => void operar(async () => {
        if (edicao.mudancas.current.propostas?.sujo || edicao.mudancas.current.titulos?.sujo) {
          setErro('Salve ou descarte as alterações antes de iniciar.')
          return
        }
        if (pendente && possoConfigurar) await salvarConfig('manual')
        const iniciado = await iniciar(jogo.id)
        if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(iniciado)
      })}>Iniciar partida</button>}
    </div>
    <PrepararBots quantidade={config.quantidade} key={jogo.id} jogoId={jogo.id} />
    <section>
      <h3>Configuração da partida</h3>
      <AlertaPedagio config={config} />
      <PreviaEconomia config={config} />
      {controle('configuracao')}
      <form onSubmit={(event) => {
        event.preventDefault()
        const botao = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
        void operar(() => salvarConfig(botao.value === 'gerar' ? 'gerar' : 'manual'))
      }}>
        <CamposConfiguracaoPartida config={config} alterar={possoConfigurar && !ocupado ? mudarConfig : undefined}
          maximoTitulos={opcoes?.maximo} />
        <div className="botoes">
          <button disabled={!possoConfigurar || ocupado} value="salvar">Salvar configurações</button>
          <button disabled={!possoConfigurar || ocupado} value="gerar">Gerar propostas</button>
          {situacao && <span role="status">{situacao}</span>}
        </div>
      </form>
    </section>
    <h3>Propostas de tabuleiro</h3>
    {controle('propostas')}
    {erro && <p role="alert" className="erro">{erro}</p>}
    {salvaId !== undefined && <p role="status">Edição salva como proposta #{salvaId}.</p>}
    {grade && <>
      <div className="botoes" aria-label="Propostas">
        {primeira > 0 && <button disabled={ocupado || edicao.mudancas.current.propostas?.sujo} onClick={() => setSelecionada(grades[primeira - 1].id)}>Propostas anteriores</button>}
        {grades.slice(primeira, primeira + 12).map((item, i) => <button key={item.id}
          disabled={ocupado || edicao.mudancas.current.propostas?.sujo} aria-pressed={indice === primeira + i} onClick={() => setSelecionada(item.id)}>
          {item.largura} × {item.altura} · {item.id}{item.editadaManualmente && ' · Editada'}
        </button>)}
        {grades.length > primeira + 12 && <button disabled={ocupado || edicao.mudancas.current.propostas?.sujo} onClick={() => setSelecionada(grades[primeira + 12].id)}>
          Próximas propostas
        </button>}
      </div>
      {grade.configuracaoDaProposta && composicaoDiferente(grade.configuracaoDaProposta, config) &&
        <p role="status">Esta proposta usa uma configuração anterior de companhias. Gere e escolha uma proposta nova para usar a configuração atual.</p>}
      <EditorProposta key={`${grade.id}:${reiniciarEditor}`} grade={grade} ocupado={ocupado || !possoEditarPropostas} preparado={jogo.preparado}
        iniciarEdicao={async () => {
          if (!await edicao.marcar('propostas', true, grade.id)) {
            await edicao.marcar('propostas', false)
            return false
          }
          setSelecionada(grade.id)
          return true
        }}
        cancelar={() => { void edicao.marcar('propostas', false) }}
        salvar={(rascunho) => void operar(async () => {
          const alterada = await editarProposta(jogo.id, rascunho, edicao.sessao)
          await edicao.marcar('propostas', false)
          mutacaoOpcoes.current++
          setOpcoes((atual) => atual && { ...atual,
            grades: [...(atual.grades ?? []).filter((item) => item.id !== alterada.id), alterada] })
          setSelecionada(alterada.id)
          setSalvaId(alterada.id)
        })}
        aprovar={() => void operar(async () => {
          const preparado = await aprovar(jogo.id, grade.id, [], true, edicao.sessao)
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(preparado)
        })} />
    </>}
    {jogo.preparado && <>
      <p role="status">Tabuleiro aprovado com {jogo.mapa?.titulos.length ?? jogo.configuracao?.quantidade} títulos. Quem se cadastrar após o início recebe o saldo médio da partida.</p>
      {jogo.configuracaoDoMapa && composicaoDiferente(jogo.configuracaoDoMapa, config) &&
        <p role="status">O tabuleiro aprovado usa uma configuração anterior de companhias. Para aplicar a configuração atual, gere e aprove uma proposta nova.</p>}
      {controle('titulos')}
      <EditorTabuleiroAprovado key={reiniciarEditor} jogo={jogo} ocupado={ocupado || !possoEditarTitulos}
        marcar={(sujo) => { void edicao.marcar('titulos', sujo) }}
        trocar={(revisao, primeiro, segundo) => operar(async () => {
          const atualizado = await trocarTitulos(jogo.id, revisao, primeiro, segundo, edicao.sessao)
          await edicao.marcar('titulos', false)
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(atualizado)
        })}
        salvarBeneficio={(revisao, tituloId, valorCentavos, repasse) => operar(async () => {
          const atualizado = await editarBeneficioSocial(jogo.id, tituloId, revisao, valorCentavos, repasse, edicao.sessao)
          await edicao.marcar('titulos', false)
          if (useJogo.getState().jogo?.id === jogo.id) useJogo.getState().selecionar(atualizado)
        })} />
    </>}
  </section>
}
