import { useLayoutEffect } from 'react'
import { corDoTexto, coresDoCiclo, temas } from './cores.ts'
import { usePreferencias } from './store.ts'

export function useTema() {
  const tema = usePreferencias(({ dados }) => dados.tema)
  const personalizada = usePreferencias(({ dados }) => dados.paleta)
  const animar = usePreferencias(({ dados }) => dados.animar)
  const periodo = usePreferencias(({ dados }) => dados.periodo)
  const ciclo = usePreferencias(({ dados }) => dados.ciclo)
  const paleta = tema === 'customizado' ? personalizada : temas[tema].paleta

  useLayoutEffect(() => {
    const raiz = document.documentElement
    for (const [papel, cor] of Object.entries(paleta)) raiz.style.setProperty(`--cor-${papel}`, cor)
    raiz.style.setProperty('--texto-painel', corDoTexto(paleta.painel))
    raiz.style.setProperty('--texto-fundo', corDoTexto(paleta.fundo))
    raiz.style.setProperty('--texto-acento', corDoTexto(paleta.destaque))
    raiz.style.setProperty('--texto-peao', corDoTexto(paleta.peao))
  }, [paleta])

  useLayoutEffect(() => {
    const raiz = document.documentElement
    const reduzido = window.matchMedia('(prefers-reduced-motion: reduce)')
    const cores = coresDoCiclo(tema, personalizada, ciclo)
    const quadros = [...cores, cores[0]].map((cor, i) => ({
      '--cor-ciclo': cor, offset: i / cores.length, easing: 'ease-in-out',
    }))
    let movimento: Animation | undefined

    function aplicar() {
      movimento?.cancel()
      raiz.dataset.animacoesTema = reduzido.matches ? '' : animar.join(' ')
      if (!reduzido.matches && animar.length) {
        movimento = raiz.animate(quadros, { duration: periodo * 1000, iterations: Infinity })
      }
    }

    aplicar()
    reduzido.addEventListener('change', aplicar)
    return () => {
      movimento?.cancel()
      reduzido.removeEventListener('change', aplicar)
    }
  }, [tema, personalizada, ciclo, periodo, animar])
}
