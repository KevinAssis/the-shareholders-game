import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import type { Jogo, OpcoesCopiaJogo } from '@core'
import { copiar } from '../repositories/jogo.ts'
import { mensagemErro } from '../repositories/http.ts'
import { useJogo } from '../stores/jogo.ts'

const itens = [
  ['configuracao', 'Configurações'],
  ['tabuleiro', 'Tabuleiro'],
  ['bots', 'Bots'],
  ['jogadores', 'Jogadores'],
] as const

export function CopiarPartida({ jogo, fechar }: { jogo: Jogo; fechar: () => void }) {
  const titulo = useId()
  const dialogo = useRef<HTMLDialogElement>(null)
  const [nome, setNome] = useState(`${jogo.nome} (cópia)`)
  const [opcoes, setOpcoes] = useState<OpcoesCopiaJogo>({
    configuracao: true, tabuleiro: true, bots: true, jogadores: true,
  })
  const [criando, setCriando] = useState(false)
  const [erro, setErro] = useState('')

  useLayoutEffect(() => { dialogo.current?.showModal() }, [])

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    if (!nome.trim() || criando) return
    setCriando(true)
    setErro('')
    try {
      const copia = await copiar(jogo.id, nome.trim(), opcoes)
      dialogo.current?.close()
      useJogo.getState().selecionar(copia)
    } catch (error) {
      setErro(mensagemErro(error))
      setCriando(false)
    }
  }

  return <dialog className="copiar-partida" ref={dialogo} aria-labelledby={titulo} onClose={fechar}
    onCancel={(evento) => { if (criando) evento.preventDefault() }}>
    <h2 id={titulo}>Copiar partida</h2>
    <p>Origem: {jogo.nome} #{jogo.id}</p>
    <form onSubmit={enviar}>
      <label>Nome da nova partida
        <input autoComplete="off" autoFocus required disabled={criando} value={nome}
          onChange={(evento) => setNome(evento.target.value)} />
      </label>
      <fieldset disabled={criando}>
        <legend>O que copiar para o pré-jogo</legend>
        {itens.map(([chave, rotulo]) => <label key={chave}>
          <input type="checkbox" checked={opcoes[chave]}
            onChange={(evento) => setOpcoes({ ...opcoes, [chave]: evento.target.checked })} />
          {rotulo}
        </label>)}
      </fieldset>
      {opcoes.jogadores && <p>Os jogadores podem entrar na cópia com o mesmo nome e senha.</p>}
      {erro && <p role="alert" className="erro">{erro}</p>}
      <div className="botoes">
        <button type="button" disabled={criando} onClick={() => dialogo.current?.close()}>Cancelar</button>
        <button className="primario" disabled={criando || !nome.trim()}>{criando ? 'Criando…' : 'Criar partida'}</button>
      </div>
    </form>
  </dialog>
}
