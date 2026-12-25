import { abreviarNumero, limitesAbreviacao, prefixos } from './numeros.ts'
import { usePreferencias } from './store.ts'

export function PreferenciasDeNumeros() {
  const numeros = usePreferencias((state) => state.dados.numeros)
  const atualizar = usePreferencias((state) => state.atualizar)
  const minimo = numeros.minimo
  return <fieldset>
    <legend>Números grandes</legend>
    <label>Notação
      <select value={numeros.notacao} onChange={(event) =>
        atualizar({ numeros: { ...numeros, notacao: event.target.value === 'sufixos' ? 'sufixos' : 'cientifica' } })}>
        <option value="cientifica">Científica (1,25 × 10⁶)</option>
        <option value="sufixos">Sufixos (1,25M)</option>
      </select>
    </label>
    <label>Abreviar a partir de
      <select value={minimo} onChange={(event) => {
        const escolhido = limitesAbreviacao.find(({ valor }) => valor === Number(event.target.value))
        if (escolhido) atualizar({ numeros: { ...numeros, minimo: escolhido.valor } })
      }}>
        {limitesAbreviacao.map(({ valor, rotulo }) => <option key={valor} value={valor}>{rotulo} ({valor.toLocaleString('pt-BR')})</option>)}
      </select>
    </label>
    {numeros.notacao === 'sufixos' && <label>A partir de mil yotta
      <select value={numeros.acimaDeYotta} onChange={(event) => {
        const valor = event.target.value
        atualizar({ numeros: { ...numeros, acimaDeYotta: valor === 'agregar' || valor === 'si' ? valor : 'cientifica' } })
      }}>
        <option value="cientifica">Passar para notação científica</option>
        <option value="agregar">Combinar sufixos (1MY = um milhão de yotta)</option>
        <option value="si">Usar ronna (R) e quetta (Q), depois notação científica</option>
      </select>
    </label>}
    <details>
      <summary>Como ler a abreviação</summary>
      <p>{(1.25 * minimo).toLocaleString('pt-BR')} aparece como <strong>{abreviarNumero(1.25 * minimo, numeros)}</strong>.</p>
      {numeros.notacao === 'sufixos' && <>
        <p>k vale mil, M vale um milhão e G vale um bilhão. Cada passo da lista vale mil vezes o anterior.</p>
        <p>{prefixos.map(([simbolo, nome]) => `${simbolo} (${nome})`).join(' · ')}</p>
        {numeros.acimaDeYotta === 'agregar' && <p>Os sufixos combinados multiplicam seus valores. MY vale um milhão de yotta e YY vale yotta vezes yotta.</p>}
      </>}
    </details>
  </fieldset>
}
