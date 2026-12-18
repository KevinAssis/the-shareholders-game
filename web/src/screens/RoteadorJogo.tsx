import { usePreferencias } from '../preferencias/store.ts'
import { BotaoPreferencias } from '../preferencias/BotaoPreferencias.tsx'
import { BotaoNotificacoes } from '../preferencias/BotaoNotificacoes.tsx'
import { useEffect, useState } from 'react'
import type { Jogo as DadosJogo } from '@core'
import { escutarJogo, escutarPresenca } from '../repositories/websocket.ts'
import { enderecoEspectador, getById } from '../repositories/jogo.ts'
import { consultarPeao } from '../repositories/jogador.ts'
import { HttpError, mensagemErro } from '../repositories/http.ts'
import { useJogo } from '../stores/jogo.ts'
import { useJogador } from '../stores/jogador.ts'
import { Chat } from './Chat.tsx'
import { Login } from './Login.tsx'
import { Configuracao } from './Configuracao.tsx'
import { Jogo } from './Jogo.tsx'
import { EscolherPeao } from './EscolherPeao.tsx'
import { PeaoVisual } from './PeaoVisual.tsx'
import { RegrasDaPartida } from './RegrasDaPartida.tsx'
import { CopiarPartida } from './CopiarPartida.tsx'

export function RoteadorJogo({ jogo }: { jogo: DadosJogo }) {
  const mao = usePreferencias(({ dados }) => dados.maoDominante)
  const jogador = useJogador((state) => state.jogador)
  const encerrarSessao = useJogador((state) => state.logoff)
  const [erro, setErro] = useState('')
  const [peao, setPeao] = useState<{ token: string; dados: Awaited<ReturnType<typeof consultarPeao>> }>()
  const token = jogador?.token
  const [conectados, setConectados] = useState<number[]>([])
  const [copiando, setCopiando] = useState(false)

  useEffect(() => {
    if (!jogo.ativo) return escutarPresenca(jogo.id, token, setConectados)
  }, [jogo.id, jogo.ativo, token])

  useEffect(() => {
    if (!token) return
    let ativo = true
    consultarPeao(jogo.id, token).then((dados) => { if (ativo) setPeao({ token, dados }) }).catch(() => {})
    return () => { ativo = false }
  }, [jogo.id, token])

  function sair() {
    encerrarSessao()
    useJogo.getState().sair()
  }

  useEffect(() => {
    if (jogo.ativo) return
    let ativo = true
    let ultimaLeitura = 0
    const parar = escutarJogo(jogo.id, () => {
      const leitura = ++ultimaLeitura
      getById(jogo.id).then((atualizado) => {
        const atual = useJogo.getState().jogo
        if (ativo && atual?.id === jogo.id && (atualizado.ativo || (!atual.ativo && leitura === ultimaLeitura))) {
          useJogo.getState().selecionar(atualizado)
        }
      }).catch((error) => {
        if (!ativo || leitura !== ultimaLeitura) return
        if (error instanceof HttpError && error.status === 404) {
          useJogador.getState().logoff()
          useJogo.getState().sair()
          return
        }
        setErro(mensagemErro(error))
      })
    })
    return () => { ativo = false; parar() }
  }, [jogo.id, jogo.ativo])

  const jogando = jogo.ativo && !!jogador
  const titulo = <>
    {peao && peao.token === token && <PeaoVisual jogador={peao.dados} classe="icone-peao-cabecalho" />}
    {jogo.nome} <small className="id-partida">#{jogo.id}</small>
  </>
  const comandos = <>
    <BotaoPreferencias />
    {jogador && <EscolherPeao key={jogador.id} idJogo={jogo.id} jogador={jogador}
      aoSalvar={(dados) => setPeao({ token: jogador.token, dados })} />}
    <a className="atalho-espectador" href={enderecoEspectador(jogo.id)}>Assistir</a>
    <button type="button" aria-haspopup="dialog" onClick={() => setCopiando(true)}>Copiar partida</button>
    {jogador && <button type="button" onClick={encerrarSessao}>Logout · {jogador.nome}</button>}
    <button type="button" onClick={sair}>← Sair do jogo</button>
  </>

  return <main className="pagina jogo" data-mao={mao}>
    {!jogando && <>
      <header className="barra-jogo">
        {!jogo.ativo && <div className="marca"><span className="selo" aria-hidden="true">S</span><span>The Shareholder’s Game</span></div>}
        <div className="botoes">
          <BotaoNotificacoes />
          {jogador && <Chat key={jogador.id} id={jogo.id} jogador={jogador} />}
          {comandos}
        </div>
      </header>
      <h1>{titulo}</h1>
    </>}
    {erro && <p role="alert" className="erro">{erro}</p>}
    {!jogador && <Login idJogo={jogo.id} cadastroAberto={!jogo.encerrado} emAndamento={jogo.ativo} />}
    {jogo.ativo && !jogador && <section className="painel"><RegrasDaPartida configuracao={jogo.configuracao} /></section>}
    {!jogo.ativo && <section className="painel">
      <h2>Jogadores conectados</h2>
      {conectados.length ? <ul>{(jogo.jogadores ?? []).filter(({ id }) => conectados.includes(id))
        .sort((a, b) => a.nome.localeCompare(b.nome)).map((pessoa) =>
          <li key={pessoa.id}><PeaoVisual jogador={pessoa} /> {pessoa.nome}</li>)}</ul>
        : <p>Nenhum jogador conectado.</p>}
    </section>}
    {!jogo.ativo && <Configuracao key={jogo.id} jogo={jogo} />}
    {jogo.ativo && jogador && <Jogo key={jogador.id} jogo={jogo} jogador={jogador} sessaoExpirada={encerrarSessao}
      menu={<><h2>{titulo}</h2><div className="botoes">{comandos}</div></>} />}
    {copiando && <CopiarPartida jogo={jogo} fechar={() => setCopiando(false)} />}
  </main>
}
