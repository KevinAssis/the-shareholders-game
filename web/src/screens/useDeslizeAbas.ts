import { useEffect, useRef } from 'react'

const excluir = '.mapa-tabuleiro, .tabuleiro-3d, .divisor-jogada, .abas-partida, dialog, input, textarea, select, [contenteditable]'

export function useDeslizeAbas(navegar: (direcao: -1 | 1) => void) {
  const navegarRef = useRef(navegar)
  useEffect(() => { navegarRef.current = navegar })

  useEffect(() => {
    let inicio: { id: number; x: number; y: number; horizontal: boolean } | null = null

    function iniciar(evento: TouchEvent) {
      const alvo = evento.target
      const toque = evento.touches[0]
      inicio = evento.touches.length === 1 && alvo instanceof Element && !alvo.closest(excluir)
        ? { id: toque.identifier, x: toque.clientX, y: toque.clientY, horizontal: false } : null
    }

    function mover(evento: TouchEvent) {
      if (!inicio) return
      if (evento.touches.length !== 1) {
        inicio = null
        return
      }
      const toque = evento.touches[0]
      const horizontal = Math.abs(toque.clientX - inicio.x)
      const vertical = Math.abs(toque.clientY - inicio.y)
      if (!inicio.horizontal && vertical > 12 && vertical > horizontal) {
        inicio = null
        return
      }
      if (horizontal > 14 && horizontal > vertical * 1.3) inicio.horizontal = true
      if (inicio.horizontal && evento.cancelable) evento.preventDefault()
    }

    function terminar(evento: TouchEvent) {
      const ponto = inicio
      inicio = null
      if (!ponto || evento.touches.length) return
      const toque = Array.from(evento.changedTouches).find((item) => item.identifier === ponto.id)
      if (!toque) return
      const horizontal = toque.clientX - ponto.x
      const vertical = toque.clientY - ponto.y
      if (Math.abs(horizontal) >= 56 && Math.abs(horizontal) > Math.abs(vertical) * 1.35) {
        navegarRef.current(horizontal < 0 ? 1 : -1)
      }
    }

    function cancelar() { inicio = null }

    document.addEventListener('touchstart', iniciar, { passive: true })
    document.addEventListener('touchmove', mover, { passive: false })
    document.addEventListener('touchend', terminar, { passive: true })
    document.addEventListener('touchcancel', cancelar, { passive: true })
    return () => {
      document.removeEventListener('touchstart', iniciar)
      document.removeEventListener('touchmove', mover)
      document.removeEventListener('touchend', terminar)
      document.removeEventListener('touchcancel', cancelar)
    }
  }, [])
}
