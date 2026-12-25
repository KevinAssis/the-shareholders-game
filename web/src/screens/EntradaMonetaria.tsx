import { useState, type ComponentProps } from 'react'
import { useFormatosNumericos } from './formatos.ts'

/** O valor digitado é sempre inteiro em centavos. */
export function EntradaMonetaria(props: ComponentProps<'input'>) {
  const { dinheiro } = useFormatosNumericos()
  const [interno, setInterno] = useState(props.defaultValue ?? '')
  const atual = props.value ?? interno
  const valor = Number(atual)
  return <span className="entrada-monetaria">
    <input {...props} type="number" step={1} onChange={evento => { setInterno(evento.target.value); props.onChange?.(evento) }} />
    {atual !== '' && Number.isFinite(valor) && <output className="entrada-monetaria-conversao">{dinheiro(valor)}</output>}
  </span>
}
