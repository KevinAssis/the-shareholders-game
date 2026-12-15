import { useState } from 'react'
import { createPortal } from 'react-dom'
import type { Titulo } from '@core'
import { InspecaoTitulo } from './Construcoes.tsx'
import { ListaTitulos, type CatalogoSelecao } from './ListaTitulos.tsx'
import { nomeCasa } from './formatos.ts'

export function SelecionarTitulo({ rotulo, opcoes, catalogo, selecionado, escolher, travado, vazio, aoLimpar }: {
  rotulo: string
  opcoes: Titulo[]
  catalogo: CatalogoSelecao
  selecionado?: number
  escolher: (titulo: Titulo) => void
  travado?: boolean
  vazio?: string
  aoLimpar?: () => void
}) {
  const [aberto, setAberto] = useState(false)
  const titulo = opcoes.find(({ id }) => id === selecionado)
  return <div className="campo-selecao-titulo">
    <strong>{rotulo}</strong>
    <div className="botoes">
      <button type="button" disabled={travado || !opcoes.length} onClick={() => setAberto(true)}>
        {titulo ? nomeCasa(catalogo.bases.get(titulo.tituloBaseId), titulo.nivel) : vazio ?? 'Escolher título'}
      </button>
      {titulo && aoLimpar && <button type="button" onClick={aoLimpar} disabled={travado}>Limpar escolha</button>}
    </div>
    {!opcoes.length && <small>Nenhum título elegível.</small>}
    {aberto && createPortal(<InspecaoTitulo nome={rotulo} amplo fechar={() => setAberto(false)}>
      <ListaTitulos {...catalogo} casas={opcoes} escopoFixo selecionadoId={selecionado} selecionar={(item) => {
        escolher(item)
        setAberto(false)
      }} />
    </InspecaoTitulo>, document.body)}
  </div>
}
