import { BotaoPreferencias } from '../preferencias/BotaoPreferencias.tsx'
import { useEffect, useState, type FormEvent } from 'react'
import { niveisBot, type Jogo } from '@core'
import { indicacoesBots } from '../forcaBots.ts'
import { configuracaoPadraoServidor, criar, enderecoEspectador, excluir, getById, listarTodos } from '../repositories/jogo.ts'
import { HttpError, mensagemErro } from '../repositories/http.ts'
import { CHAVE_JOGO, useJogo } from '../stores/jogo.ts'
import { CopiarPartida } from '../screens/CopiarPartida.tsx'
import { Login } from '../screens/Login.tsx'
import { SairDaConta } from '../screens/SairDaConta.tsx'
import { useConta } from '../stores/conta.ts'

export default function ListaJogos() {
  const selecionar = useJogo((state) => state.selecionar)
  const conta = useConta(state => state.conta)
  const [jogos, setJogos] = useState<Jogo[]>([])
  const [nome, setNome] = useState('')
  const [quantidade, setQuantidade] = useState<number>()
  const [carregando, setCarregando] = useState(true)
  const [criando, setCriando] = useState(false)
  const [excluindo, setExcluindo] = useState<number>()
  const [origemCopia, setOrigemCopia] = useState<Jogo>()
  const [erro, setErro] = useState('')

  useEffect(() => {
    let ativo = true
    async function abrir() {
      const url = new URL(window.location.href)
      const destino = url.searchParams.get('jogo')
      const id = Number(destino ?? localStorage.getItem(CHAVE_JOGO))
      if (id > 0) {
        try {
          const jogo = await getById(id)
          if (ativo) {
            if (destino !== null) {
              url.searchParams.delete('jogo')
              window.history.replaceState(null, '', url)
            }
            selecionar(jogo)
          }
          return
        } catch (error) {
          if (ativo && destino === null && error instanceof HttpError && error.status === 404) localStorage.removeItem(CHAVE_JOGO)
        }
      }
      const [lista, preferencias] = await Promise.all([listarTodos(), configuracaoPadraoServidor().catch(() => undefined)])
      if (ativo) setQuantidade((atual) => atual ?? preferencias?.quantidade ?? 60)
      if (ativo) setJogos(lista)
    }
    abrir().catch((error) => { if (ativo) setErro(mensagemErro(error)) })
      .finally(() => { if (ativo) setCarregando(false) })
    return () => { ativo = false }
  }, [selecionar])

  async function criarJogo(event: FormEvent) {
    event.preventDefault()
    setCriando(true)
    setErro('')
    try {
      const id = await criar(nome.trim(), { quantidade })
      selecionar(await getById(id))
    } catch (error) {
      setErro(mensagemErro(error))
      setCriando(false)
    }
  }

  async function excluirJogo(jogo: Jogo) {
    if (!window.confirm(`Excluir definitivamente a partida “${jogo.nome}” e todos os dados dela?`)) return
    setExcluindo(jogo.id)
    setErro('')
    try {
      await excluir(jogo.id)
      setJogos((lista) => lista.filter(({ id }) => id !== jogo.id))
    } catch (error) {
      if (error instanceof HttpError && error.status === 409) {
        setJogos((lista) => lista.map((item) => item.id === jogo.id ? { ...item, ativo: true } : item))
      }
      setErro(mensagemErro(error))
    } finally {
      setExcluindo(undefined)
    }
  }

  return <main className="pagina inicio">
    <header className="barra-jogo">
      <div className="marca"><span className="selo" aria-hidden="true">S</span><span>The Shareholder’s Game</span></div>
      <div className="botoes"><SairDaConta /><BotaoPreferencias /></div>
    </header>
    {!conta && <Login />}
    <div className="cabecalho-painel">
      <h1>Partidas</h1>
      {import.meta.env.VITE_APK_BANCO && <a className="atalho-espectador" download
        href={import.meta.env.BASE_URL + import.meta.env.VITE_APK_BANCO}>Baixar o jogo para Android (.apk)</a>}
    </div>
    <div className="colunas-inicio">
      <section className="painel">
        <h2>Escolher partida</h2>
        {carregando && <p role="status">Carregando partidas…</p>}
        {!carregando && jogos.length === 0 && !erro && <p>Nenhuma partida criada.</p>}
        <ul className="lista-jogos">
          {jogos.map((jogo) => <li key={jogo.id}>
            <button disabled={criando || excluindo === jogo.id} type="button" onClick={() => selecionar(jogo)}>
              <strong>{jogo.nome}</strong><span>{jogo.encerrado ? 'Finalizada' : jogo.ativo ? 'Em jogo' : 'Montagem'} <span aria-hidden="true">→</span></span>
            </button>
            <div className="acoes-lista-jogos">
              <a className="atalho-espectador" href={enderecoEspectador(jogo.id)} aria-label={`Assistir ${jogo.nome}`}>Assistir</a>
              <button className="atalho-espectador" type="button" aria-haspopup="dialog" disabled={criando || excluindo === jogo.id}
                aria-label={`Copiar ${jogo.nome}`} onClick={() => setOrigemCopia(jogo)}>Copiar</button>
              {(!jogo.ativo || jogo.encerrado) && <button className="atalho-espectador" type="button" disabled={excluindo !== undefined}
                aria-label={`Excluir ${jogo.nome}`} onClick={() => void excluirJogo(jogo)}>
                {excluindo === jogo.id ? 'Excluindo…' : 'Excluir'}
              </button>}
            </div>
          </li>)}
        </ul>
      </section>
      <section className="painel">
        <h2>Nova partida</h2>
        <form onSubmit={criarJogo}>
          <label>Nome da partida<input autoComplete="off" required value={nome} onChange={(event) => setNome(event.target.value)} /></label>
          <label>Número de títulos<input type="number" min="1" max="50011" required value={quantidade ?? ""} onChange={(event) => setQuantidade(event.target.valueAsNumber || 0)} /></label>
          <button className="primario" disabled={criando || carregando || !nome.trim()}>{criando ? 'Criando…' : 'Criar partida'}</button>
        </form>
        <aside className="forca-bots" aria-labelledby="forca-bots-titulo">
          <h3 id="forca-bots-titulo">Bots para completar a mesa</h3>
          <p>Combine estratégias conforme o tamanho do mapa e o tipo de disputa que você quer.</p>
          <ol>
            {indicacoesBots(quantidade).grupos.map(({ rotulo, niveis }) => <li key={rotulo}>
              <strong>{niveis.map((nivel) => niveisBot[nivel]).join(', ')}</strong>
              <span>{rotulo}</span>
            </li>)}
          </ol>
        </aside>
      </section>
    </div>
    {erro && <p className="erro" role="alert">{erro}</p>}
    {origemCopia && <CopiarPartida jogo={origemCopia} fechar={() => setOrigemCopia(undefined)} />}
  </main>
}
