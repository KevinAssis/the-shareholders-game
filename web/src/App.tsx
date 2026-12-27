import './App.scss'
import { useEffect, useRef, useState } from 'react'
import { AndroidApkUpdate } from "./AndroidApkUpdate.tsx"
import { useTema } from './preferencias/useTema.ts'
import ListaJogos from './pages/ListaJogos.tsx'
import { Espectador } from './screens/Espectador.tsx'
import { RoteadorJogo } from './screens/RoteadorJogo.tsx'
import { CHAVE_JOGO, useJogo } from './stores/jogo.ts'
import { useConta } from './stores/conta.ts'
import { useJogador } from './stores/jogador.ts'
import { getById } from './repositories/jogo.ts'
import { HttpError } from './repositories/http.ts'

// Restore browser data saved by earlier public releases.
for (const suffix of ['idJogo', 'preferencias', 'animacoes']) {
  const previous = localStorage.getItem(`shareholders-game:${suffix}`)
  if (previous !== null && localStorage.getItem(`banco:${suffix}`) === null) localStorage.setItem(`banco:${suffix}`, previous)
}
for (let i = 0; i < localStorage.length; i++) {
  const key = localStorage.key(i)
  if (!key?.startsWith('shareholders-game:usuario:')) continue
  const destination = key.replace('shareholders-game:', 'banco:')
  const previous = localStorage.getItem(key)
  if (previous !== null && localStorage.getItem(destination) === null) localStorage.setItem(destination, previous)
}

export default function App() {
  useTema()
  const jogo = useJogo((state) => state.jogo)
  const assistir = new URLSearchParams(window.location.search).get('assistir')
  const [destino] = useState(() => new URL(window.location.href).searchParams.get('jogo'))
  const [id] = useState(() => Number(destino ?? localStorage.getItem(CHAVE_JOGO)))
  const [abrindo, setAbrindo] = useState(assistir === null && id > 0)
  const solicitacao = useRef<Promise<void> | null>(null)

  useEffect(() => {
    if (assistir !== null) return
    let ativo = true
    async function abrir() {
      if (!(id > 0)) {
        await useConta.getState().restaurar()
        return
      }
      const sessao = await useConta.getState().restaurar(id)
      function consumirDestino() {
        const url = new URL(window.location.href)
        if (destino !== null && url.searchParams.get('jogo') === destino) {
          url.searchParams.delete('jogo')
          window.history.replaceState(null, '', url)
        }
      }
      if (sessao) {
        if (!sessao.abertura) {
          if (destino === null && localStorage.getItem(CHAVE_JOGO) === String(id)) localStorage.removeItem(CHAVE_JOGO)
          consumirDestino()
          return
        }
        const { jogo, participacao, partida } = sessao.abertura
        if (useConta.getState().conta?.token === sessao.token) {
          if (participacao) useJogador.getState().login(jogo.id, participacao)
          useJogo.getState().selecionar(jogo, { token: sessao.token, partida })
          consumirDestino()
          return
        }
      }
      try {
        useJogo.getState().selecionar(await getById(id))
      } catch (error) {
        if (destino === null && error instanceof HttpError && error.status === 404 &&
            localStorage.getItem(CHAVE_JOGO) === String(id)) localStorage.removeItem(CHAVE_JOGO)
      }
      consumirDestino()
    }
    solicitacao.current ??= abrir()
    void solicitacao.current.finally(() => { if (ativo) setAbrindo(false) })
    return () => { ativo = false }
  }, [assistir, destino, id])
  return <>
    <AndroidApkUpdate />
    {assistir !== null ? <Espectador id={Number(assistir)} />
      : jogo ? <RoteadorJogo key={jogo.id} jogo={jogo} />
      : abrindo ? <main className="pagina inicio"><p role="status">Abrindo partida…</p></main>
      : <ListaJogos />}
  </>
}
