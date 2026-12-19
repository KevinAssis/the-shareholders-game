import './App.scss'
import { useEffect } from 'react'
import { AndroidApkUpdate } from "./AndroidApkUpdate.tsx"
import { useTema } from './preferencias/useTema.ts'
import ListaJogos from './pages/ListaJogos.tsx'
import { Espectador } from './screens/Espectador.tsx'
import { RoteadorJogo } from './screens/RoteadorJogo.tsx'
import { useJogo } from './stores/jogo.ts'
import { useConta } from './stores/conta.ts'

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
  useEffect(() => { if (assistir === null) void useConta.getState().restaurar() }, [assistir])
  return <>
    <AndroidApkUpdate />
    {assistir !== null ? <Espectador id={Number(assistir)} />
      : jogo ? <RoteadorJogo key={jogo.id} jogo={jogo} />
      : <ListaJogos />}
  </>
}
