import { useEffect, useState, type FormEvent } from 'react'
import { cadastrar, login as autenticar } from '../repositories/jogador.ts'
import { HttpError, mensagemErro } from '../repositories/http.ts'
import { useJogo } from '../stores/jogo.ts'
import { lerUsuario, useJogador } from '../stores/jogador.ts'

export function Login({ idJogo, cadastroAberto = true, emAndamento = false }: { idJogo: number; cadastroAberto?: boolean; emAndamento?: boolean }) {
  const login = useJogador((state) => state.login)
  const [cache] = useState(() => lerUsuario(idJogo))
  const [nome, setNome] = useState(typeof cache.nome === 'string' ? cache.nome : '')
  const [senha, setSenha] = useState(typeof cache.senha === 'string' ? cache.senha : '')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  useEffect(() => {
    if (typeof cache.nome !== 'string' || typeof cache.senha !== 'string' || !cache.senha) return
    let ativo = true
    autenticar(idJogo, cache.nome, cache.senha).then((jogador) => {
      if (ativo && useJogo.getState().jogo?.id === idJogo) login(idJogo, jogador)
    }).catch(() => {
      // As credenciais antigas continuam preenchidas para correção manual.
    })
    return () => { ativo = false }
  }, [cache, idJogo, login])

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitter = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    setErro('')
    setEnviando(true)
    try {
      const usuario = nome.trim()
      if (submitter?.value === 'cadastrar') await cadastrar(idJogo, usuario, senha)
      const jogador = await autenticar(idJogo, usuario, senha)
      if (useJogo.getState().jogo?.id !== idJogo) return
      login(idJogo, jogador)
    } catch (error) {
      setErro(error instanceof HttpError && error.status === 401 ? 'Nome ou senha incorretos.' : mensagemErro(error))
    } finally {
      setEnviando(false)
    }
  }

  return <section className="painel login">
    <h2>Entrar na partida</h2>
    {cadastroAberto && emAndamento && <p>Novos jogadores começam com o saldo médio dos participantes atuais.</p>}
    <form onSubmit={enviar}>
      <label>Nome<input required autoComplete="username" value={nome} onChange={(event) => setNome(event.target.value)} /></label>
      <label>Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(event) => setSenha(event.target.value)} /></label>
      <div className="botoes">
        <button className="primario" disabled={enviando || !nome.trim()}>Entrar</button>
        {cadastroAberto && <button value="cadastrar" disabled={enviando || !nome.trim()}>Criar jogador</button>}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </form>
  </section>
}
