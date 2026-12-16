import { useEffect, useRef, useState } from 'react'

export function EntradaDecimal({ valor, minimo, maximo, mudar }: {
  valor: number; minimo: number; maximo: number; mudar: (valor: number) => void
}) {
  const [texto, setTexto] = useState(String(valor))
  const editando = useRef(false)
  useEffect(() => { if (!editando.current) setTexto(String(valor)) }, [valor])
  return <input type="text" inputMode="decimal" required value={texto} onFocus={() => { editando.current = true }}
    onBlur={() => { editando.current = false }} onChange={evento => {
      const proximo = evento.target.value
      const normalizado = proximo.replace(',', '.')
      const numero = Number(normalizado)
      const valido = /^\d+(?:[.,]\d*)?$/.test(proximo) && Number.isFinite(numero) && numero >= minimo && numero <= maximo
      evento.target.setCustomValidity(valido ? '' : `Informe um número entre ${minimo} e ${maximo}.`)
      setTexto(proximo)
      if (valido) mudar(numero)
    }} />
}
