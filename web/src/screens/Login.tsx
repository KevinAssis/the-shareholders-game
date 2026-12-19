import { useState, type FormEvent } from 'react'
import { autenticar } from '../repositories/jogador.ts'
import { mensagemErro } from '../repositories/http.ts'
import { useConta } from '../stores/conta.ts'
import { nomeAntigo } from '../stores/jogador.ts'

export function Login({ idJogo }: { idJogo?: number }) {
  const { estado, login, restaurar } = useConta()
  const [nome, setNome] = useState(() => nomeAntigo(idJogo))
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const botao = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    const acao = botao?.value === 'cadastro' || botao?.value === 'migrar' ? botao.value : 'login'
    setErro('')
    setEnviando(true)
    try {
      login(await autenticar({ nome: nome.trim(), senha }, acao, idJogo))
      setSenha('')
    } catch (error) {
      setErro(error instanceof Error && error.message.startsWith('Não foi possível') ? error.message : mensagemErro(error))
    } finally {
      setEnviando(false)
    }
  }

  if (estado === 'carregando') return <p role="status">Recuperando sessão…</p>
  if (estado === 'indisponivel') return <section className="painel">
    <p>Não foi possível recuperar sua sessão.</p>
    <button type="button" onClick={() => void restaurar()}>Tentar novamente</button>
  </section>

  return <section className="painel login">
    <h2>Conta do Banco</h2>
    <form onSubmit={enviar}>
      <label>Nome<input required autoComplete="username" value={nome} onChange={(event) => setNome(event.target.value)} /></label>
      <label>Senha<input type="password" autoComplete="current-password" required value={senha} onChange={(event) => setSenha(event.target.value)} /></label>
      <div className="botoes">
        <button className="primario" disabled={enviando || !nome.trim()}>Entrar na conta</button>
        <button value="cadastro" disabled={enviando || !nome.trim()}>Criar conta</button>
        {idJogo !== undefined && <button value="migrar" disabled={enviando || !nome.trim()}>Migrar jogador desta partida</button>}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
    </form>
  </section>
}
