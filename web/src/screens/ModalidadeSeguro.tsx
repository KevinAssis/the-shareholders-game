import { modalidadesSeguro, type ModalidadeSeguro } from '@core'

export function EscolherModalidadeSeguro({ valor, selecionar }: {
  valor: ModalidadeSeguro
  selecionar: (valor: ModalidadeSeguro) => void
}) {
  return <label>Modalidade do seguro<select value={valor} onChange={(e) => selecionar(e.target.value as ModalidadeSeguro)}>
    {Object.entries(modalidadesSeguro).map(([chave, rotulo]) => <option key={chave} value={chave}>{rotulo}</option>)}
  </select></label>
}
