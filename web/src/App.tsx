import './App.scss'
import { useTema } from './preferencias/useTema.ts'
import ListaJogos from './pages/ListaJogos.tsx'
import { Espectador } from './screens/Espectador.tsx'
import { RoteadorJogo } from './screens/RoteadorJogo.tsx'
import { useJogo } from './stores/jogo.ts'

export default function App() {
  useTema()
  const jogo = useJogo((state) => state.jogo)
  const assistir = new URLSearchParams(window.location.search).get('assistir')
  if (assistir !== null) return <Espectador id={Number(assistir)} />
  if (jogo) return <RoteadorJogo key={jogo.id} jogo={jogo} />
  return <ListaJogos />
}
