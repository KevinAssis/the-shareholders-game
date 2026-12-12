import { useId, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { larguraMaximaTabuleiro, larguraMinimaTabuleiro, larguraPadraoTabuleiro, usePreferencias } from '../preferencias/store.ts'

function limitarLargura(valor: number) {
  return Math.round(Math.max(larguraMinimaTabuleiro, Math.min(larguraMaximaTabuleiro, valor)))
}

export function DivisaoJogada({ acoes, tabuleiro }: { acoes: ReactNode; tabuleiro: ReactNode }) {
  const layout = usePreferencias(({ dados }) => dados.layoutTabuleiro)
  const [previa, setPrevia] = useState<number>()
  const grade = useRef<HTMLDivElement>(null)
  const arraste = useRef<{ id: number; x: number; larguraInicial: number; espaco: number; larguraAtual: number } | null>(null)
  const mapaId = useId()
  const largura = previa ?? layout.larguraPaisagem
  const direcao = layout.controlesPaisagem === 'esquerda' ? -1 : 1

  function salvar(larguraPaisagem: number) {
    const { dados, atualizar } = usePreferencias.getState()
    if (dados.layoutTabuleiro.larguraPaisagem !== larguraPaisagem) {
      atualizar({ layoutTabuleiro: { ...dados.layoutTabuleiro, larguraPaisagem } })
    }
  }

  function limparArraste(id: number) {
    if (arraste.current?.id !== id) return
    arraste.current = null
    setPrevia(undefined)
  }

  return <div ref={grade} className="controle-jogada" data-controles-paisagem={layout.controlesPaisagem}
    data-controles-empilhados={layout.controlesEmpilhados} style={{ '--fracao-tabuleiro': largura / 100 } as CSSProperties}>
    <div className="acoes-jogada">{acoes}</div>
    {layout.controlesPaisagem !== 'empilhados' && <div className="divisor-jogada" role="separator" tabIndex={0}
      aria-label="Largura do tabuleiro" aria-controls={mapaId} aria-orientation="vertical"
      aria-valuemin={larguraMinimaTabuleiro} aria-valuemax={larguraMaximaTabuleiro} aria-valuenow={largura}
      aria-valuetext={`${largura}% da largura`} title="Arraste para ajustar a largura. Clique duas vezes para restaurá-la."
      onKeyDown={(e) => {
        switch (e.key) {
          case 'ArrowLeft': salvar(limitarLargura(largura - 2 * direcao)); break
          case 'ArrowRight': salvar(limitarLargura(largura + 2 * direcao)); break
          case 'Home': salvar(larguraMinimaTabuleiro); break
          case 'End': salvar(larguraMaximaTabuleiro); break
          default: return
        }
        e.preventDefault()
      }}
      onDoubleClick={() => salvar(larguraPadraoTabuleiro)}
      onPointerDown={(e) => {
        const espaco = (grade.current?.clientWidth ?? 0) - e.currentTarget.offsetWidth
        if (!e.isPrimary || e.button !== 0 || espaco <= 0) return
        arraste.current = { id: e.pointerId, x: e.clientX, larguraInicial: largura, espaco, larguraAtual: largura }
        e.currentTarget.setPointerCapture(e.pointerId)
      }}
      onPointerMove={(e) => {
        const inicio = arraste.current
        if (inicio?.id !== e.pointerId) return
        inicio.larguraAtual = limitarLargura(inicio.larguraInicial + (e.clientX - inicio.x) * 100 * direcao / inicio.espaco)
        setPrevia(inicio.larguraAtual)
      }}
      onPointerUp={(e) => {
        if (arraste.current?.id !== e.pointerId) return
        salvar(arraste.current.larguraAtual)
        limparArraste(e.pointerId)
      }}
      onPointerCancel={(e) => limparArraste(e.pointerId)}
      onLostPointerCapture={(e) => limparArraste(e.pointerId)} />}
    <div className="tabuleiro-jogada" id={mapaId}>{tabuleiro}</div>
  </div>
}
