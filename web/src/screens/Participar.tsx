import { useState, type FormEvent } from 'react'
import { entrarNaPartida, type SessaoPartida } from '../repositories/jogador.ts'
import { mensagemErro } from '../repositories/http.ts'
import { nomeAntigo } from '../stores/jogador.ts'

export function Participar({ idJogo, token, encerrado, emAndamento, aoEntrar }: {
  idJogo: number
  token: string
  encerrado?: boolean
  emAndamento: boolean
  aoEntrar: (sessao: SessaoPartida) => void
}) {
  const [nome, setNome] = useState(() => nomeAntigo(idJogo))
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function entrar(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault()
    setErro('')
    setEnviando(true)
    try {
      aoEntrar(await entrarNaPartida(idJogo, token, event ? { nome: nome.trim(), senha } : undefined))
    } catch (error) {
      setErro(mensagemErro(error))
    } finally {
      setEnviando(false)
    }
  }

  return <section className="painel login">
    <h2>Participação na partida</h2>
    {!encerrado && <>
      {emAndamento && <p>Novos jogadores começam com o saldo médio dos participantes atuais.</p>}
      <button className="primario" type="button" disabled={enviando} onClick={() => void entrar()}>Participar da partida</button>
    </>}
    <details>
      <summary>Vincular jogador antigo</summary>
      <form onSubmit={entrar}>
        <label>Nome usado nesta partida<input required autoComplete="username" value={nome} onChange={event => setNome(event.target.value)} /></label>
        <label>Senha usada nesta partida<input required autoComplete="current-password" type="password" value={senha} onChange={event => setSenha(event.target.value)} /></label>
        <button disabled={enviando || !nome.trim()}>Vincular à minha conta</button>
      </form>
    </details>
    {erro && <p className="erro" role="alert">{erro}</p>}
  </section>
}
