import { useEffect, useRef, useState, type FormEvent } from 'react'
import { limiteTextoChat, type MensagemChat, type SessaoJogador } from '@core'
import { mensagemErro, request } from '../repositories/http.ts'
import { escutarJogo } from '../repositories/websocket.ts'
import { IconeAba } from './IconeAba.tsx'

const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit' })

export function Chat({ id, jogador, naBarra = false }: { id: number; jogador: SessaoJogador; naBarra?: boolean }) {
  const [mensagens, setMensagens] = useState<MensagemChat[]>([])
  const [texto, setTexto] = useState('')
  const [erro, setErro] = useState('')
  const [aberto, setAberto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const chave = `banco:chat:${id}:${jogador.id}`
  const [lida, setLida] = useState(() => Number(localStorage.getItem(chave)))
  const lista = useRef<HTMLDivElement>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const path = `/jogos/${id}/chat`
  const { token } = jogador
  const ultima = mensagens.at(-1)?.id ?? 0
  const novas = mensagens.filter((m) => m.id > lida && m.jogadorId !== jogador.id).length

  function receber(itens: MensagemChat[]) {
    setMensagens((antes) => (itens.at(-1)?.id ?? 0) > (antes.at(-1)?.id ?? 0) ? itens : antes)
  }

  useEffect(() => {
    let ativo = true
    const atualizar = () => {
      request<MensagemChat[]>({ path, token, method: 'GET' }).then((itens) => {
        if (ativo) { receber(itens); setErro('') }
      }).catch((error) => { if (ativo) setErro(mensagemErro(error)) })
    }
    const parar = escutarJogo(id, atualizar, 'chat')
    const intervalo = setInterval(atualizar, 30000)
    atualizar()
    return () => { ativo = false; parar(); clearInterval(intervalo) }
  }, [id, path, token])

  useEffect(() => {
    if (!aberto || !lista.current) return
    lista.current.scrollTop = lista.current.scrollHeight
    localStorage.setItem(chave, String(ultima))
    setLida(ultima)
  }, [aberto, chave, ultima])

  async function enviar(event: FormEvent) {
    event.preventDefault()
    if (!texto.trim() || enviando) return
    setEnviando(true)
    try {
      receber(await request<MensagemChat[]>({ path, token, method: 'POST', body: { texto } }))
      setTexto('')
      setErro('')
    } catch (error) { setErro(mensagemErro(error)) }
    finally { setEnviando(false) }
  }

  return <>
    <button type="button" aria-haspopup="dialog" onClick={() => { dialogo.current?.showModal(); setAberto(true) }}>
      {naBarra && <IconeAba aba="Chat" />}
      <span>Chat{novas > 0 && <span className="novas-chat"> {novas}</span>}</span>
    </button>
    <dialog className="chat" ref={dialogo} aria-label="Chat da partida" onClose={() => setAberto(false)}>
      <header className="cabecalho-painel"><h2>Chat da partida</h2>
        <button type="button" onClick={() => dialogo.current?.close()}>Fechar</button></header>
      <div className="mensagens" role="log" aria-label="Mensagens" ref={lista}>
        {!mensagens.length && <p>Inicie a conversa com os jogadores.</p>}
        {mensagens.map((m) => <div key={m.id} className={m.jogadorId === jogador.id ? 'minha' : ''}>
          <small><b>{m.nome}</b> · {hora.format(m.data)}</small>
          <p>{m.texto}</p>
        </div>)}
      </div>
      {erro && <p className="erro" role="alert">{erro}</p>}
      <form onSubmit={enviar}>
        <input aria-label="Mensagem" placeholder="Escreva uma mensagem" value={texto} maxLength={limiteTextoChat}
          readOnly={enviando} onChange={(e) => setTexto(e.target.value)} />
        <button className="primario" disabled={enviando || !texto.trim()}>Enviar</button>
      </form>
    </dialog>
  </>
}
