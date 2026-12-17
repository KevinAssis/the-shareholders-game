import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { descricoesBots, niveisBot, type AcaoPartida, type EstadoPartida, type JogadorDTO, type NivelBot } from '@core'
import { adicionarBot, listarBots, listarResponsaveisBot, removerBot } from '../repositories/jogo.ts'
import { mensagemErro } from '../repositories/http.ts'
import { escutarJogo } from '../repositories/websocket.ts'
import { indicacoesBots, outrosBots } from '../forcaBots.ts'
import { useJogador } from '../stores/jogador.ts'

function FormularioBot({ rotulo, travado, humanos, enviar, quantidade }: {
  quantidade?: number
  rotulo: string
  travado: boolean
  humanos: JogadorDTO[]
  enviar: (nome: string, bot: NivelBot, responsavelBotId?: number) => Promise<boolean>
}) {
  const dica = useId()
  const { competitivos, grupos, dica: contexto } = indicacoesBots(quantidade)
  const [nome, setNome] = useState('')
  const [nivel, setNivel] = useState<NivelBot>('FOCO_TITULOS')
  const [mostrarTodos, definirTodos] = useState(false)
  const [responsavel, setResponsavel] = useState<number>()
  const escolhido = humanos.find(({ id }) => id === responsavel)?.id
  async function submeter(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (await enviar(nome.trim(), nivel, escolhido)) {
      setNome('')
      setResponsavel(undefined)
    }
  }
  return <form onSubmit={(evento) => void submeter(evento)}>
    <div className="campos">
      <label>Nome do bot<input placeholder="Nome da estratégia" maxLength={60} value={nome} onChange={(evento) => setNome(evento.target.value)} /></label>
      <label>Estratégia<select aria-describedby={dica} value={nivel} onChange={(evento) => setNivel(evento.target.value as NivelBot)}>
        {grupos.map(({ rotulo, niveis }) => <optgroup key={rotulo} label={rotulo}>
          {niveis.map((chave) => <option key={chave} value={chave}>{niveisBot[chave]}</option>)}
        </optgroup>)}
        {mostrarTodos && <optgroup label="Outras estratégias">
          {outrosBots.map(chave => <option key={chave} value={chave}>{niveisBot[chave]}</option>)}
        </optgroup>}
      </select></label>
      <label>Executar bot em<select value={escolhido ?? ''} onChange={(evento) =>
        setResponsavel(evento.target.value ? Number(evento.target.value) : undefined)}>
        <option value="">Servidor (padrão)</option>
        {humanos.map(({ id, nome }) => <option key={id} value={id}>Navegador de {nome}</option>)}
      </select></label>
    </div>
    <div id={dica}>
      <strong>Para competir, escolha {new Intl.ListFormat('pt-BR', { type: 'disjunction' }).format(competitivos.map(bot => niveisBot[bot]))}.</strong>
      {mostrarTodos && <p>{contexto} Para estimular trocas de cotas, experimente o Negociador.</p>}
      <div><small>{niveisBot[nivel]} · {descricoesBots[nivel]}</small></div>
    </div>
    <label className="check"><input type="checkbox" checked={mostrarTodos} onChange={e => {
      definirTodos(e.target.checked)
      if (!e.target.checked && outrosBots.includes(nivel)) setNivel('FOCO_TITULOS')
    }} />Mostrar todas as estratégias</label>
    <button disabled={travado}>{rotulo}</button>
  </form>
}

export function PrepararBots({ jogoId, quantidade }: { jogoId: number; quantidade: number }) {
  const [bots, setBots] = useState<JogadorDTO[]>([])
  const [lista, setLista] = useState<{ token: string; jogadores: JogadorDTO[] }>()
  const token = useJogador(({ idJogo, jogador }) => idJogo === jogoId ? jogador?.token : undefined)
  const humanos = token && lista?.token === token ? lista.jogadores : []
  const [erro, setErro] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const leitura = useRef(0)
  useEffect(() => {
    let aberto = true
    function atualizar() {
      const versao = ++leitura.current
      listarBots(jogoId).then((dados) => { if (aberto && versao === leitura.current) setBots(dados) })
        .catch((motivo) => { if (aberto && versao === leitura.current) setErro(mensagemErro(motivo)) })
      if (token) listarResponsaveisBot(jogoId, token)
        .then((jogadores) => { if (aberto && versao === leitura.current) setLista({ token, jogadores }) })
        .catch(() => { if (aberto && versao === leitura.current) setLista(undefined) })
    }
    atualizar()
    const parar = escutarJogo(jogoId, atualizar)
    return () => { aberto = false; parar() }
  }, [jogoId, token])

  async function operar(acao: () => Promise<void>) {
    setOcupado(true)
    setErro('')
    try {
      await acao()
      return true
    } catch (motivo) {
      setErro(mensagemErro(motivo))
      return false
    } finally {
      setOcupado(false)
    }
  }

  return <details className="registro">
    <summary>Jogadores controlados pelo computador</summary>
    <FormularioBot quantidade={quantidade} rotulo="Adicionar bot" travado={ocupado} humanos={humanos} enviar={(nome, bot, responsavel) => operar(async () => {
      const adicionado = await adicionarBot(jogoId, nome, bot, responsavel, token)
      leitura.current++
      setBots((atuais) => atuais.some(({ id }) => id === adicionado.id) ? atuais : [...atuais, adicionado])
    })} />
    {erro && <p role="alert" className="erro">{erro}</p>}
    {bots.length > 0 && <ul>{bots.map(({ id, nome, bot, responsavelBotId }) => <li className="botoes" key={id}>
      <span>{nome} · {bot && niveisBot[bot]} · {nomeResponsavel(responsavelBotId, humanos)}</span>
      <button type="button" disabled={ocupado} aria-label={`Remover ${nome}`} onClick={() => void operar(async () => {
        await removerBot(jogoId, id)
        leitura.current++
        setBots((atuais) => atuais.filter((item) => item.id !== id))
      })}>Remover</button>
    </li>)}</ul>}
  </details>
}

function nomeResponsavel(id: number | undefined, humanos: JogadorDTO[]) {
  if (id === undefined) return 'Servidor'
  const jogador = humanos.find((jogador) => jogador.id === id)
  return jogador ? `Navegador de ${jogador.nome}` : 'Navegador com servidor de reserva'
}

export function VotacoesBots({ estado, meuId, travado, executar }: {
  estado: EstadoPartida
  meuId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}) {
  const [selecionado, setSelecionado] = useState('')
  const bots = estado.jogadores.filter(({ bot }) => bot)
  const humanos = estado.jogadores.filter(({ bot }) => !bot)
  return <details className="registro">
    <summary>Bots e votações</summary>
    <p>A entrada e a saída de bots exigem aprovação de todos os humanos que já estavam na partida quando a proposta foi aberta.</p>
    <FormularioBot quantidade={estado.configuracao?.quantidade} rotulo="Propor entrada" travado={travado} humanos={humanos} enviar={(nome, bot, responsavelBotId) =>
      executar({ tipo: 'PROPOR_BOT', proposta: { tipo: 'ENTRADA', nome, bot, responsavelBotId } })} />
    {bots.length > 0 && <form onSubmit={async (evento) => {
      evento.preventDefault()
      if (await executar({ tipo: 'PROPOR_BOT', proposta: { tipo: 'SAIDA', jogadorId: Number(selecionado) } })) setSelecionado('')
    }}>
      <label>Bot para retirar<select required value={selecionado} onChange={(evento) => setSelecionado(evento.target.value)}>
        <option value="">Selecione</option>
        {bots.map(({ id, nome, responsavelBotId }) => <option value={id} key={id}>{nome} · {nomeResponsavel(responsavelBotId, humanos)}</option>)}
      </select></label>
      <button disabled={travado}>Propor saída</button>
    </form>}
    {estado.votacoesBots?.map((voto) => <article key={voto.id} className="registro">
      <p>{voto.tipo === 'ENTRADA' ? `Entrada de ${voto.nome} · ${niveisBot[voto.bot]} · ${nomeResponsavel(voto.responsavelBotId, humanos)}` :
        `Saída de ${voto.nome ?? bots.find(({ id }) => id === voto.jogadorId)?.nome ?? 'bot'}`}
        {' · '}{voto.situacao === 'ABERTO' ? `${voto.aFavor.filter((id) => voto.eleitores.includes(id)).length}/${voto.eleitores.length} a favor` :
          voto.situacao === 'APROVADO' ? 'Aprovada' : 'Rejeitada'}</p>
      {voto.situacao === 'ABERTO' && voto.eleitores.includes(meuId) && !voto.aFavor.includes(meuId) && <div className="botoes">
        <button disabled={travado} onClick={() => void executar({ tipo: 'VOTAR_BOT', votoId: voto.id, aFavor: true })}>Aprovar</button>
        <button disabled={travado} onClick={() => void executar({ tipo: 'VOTAR_BOT', votoId: voto.id, aFavor: false })}>Rejeitar</button>
      </div>}
    </article>)}
  </details>
}
