import { compararAtaqueDefesaNivel3, type Configuracao } from '@core'
import { useFormatosNumericos } from './formatos.ts'

export function IndicadorNivel3({ config }: { config: Configuracao }) {
  const { dinheiroUnitario } = useFormatosNumericos()
  const { valorTituloCentavos, ataqueCentavos, defesaCentavos } = compararAtaqueDefesaNivel3(config)
  if (ataqueCentavos <= defesaCentavos) return null

  return <aside className="indicador-nivel-3" role="status" aria-live="polite">
    <strong>Ataque N3 custa mais que defesa N3 no balcão.</strong>
    <p>No título de preço médio ({dinheiroUnitario(valorTituloCentavos)}), ataque N3 custa {dinheiroUnitario(ataqueCentavos)} e defesa N3 custa {dinheiroUnitario(defesaCentavos)}.</p>
    <small>Preços de balcão antes do índice de preços e dos impostos. O efeito depende das demais regras da partida.</small>
  </aside>
}
