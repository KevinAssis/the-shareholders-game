import { medirMalha, medirVazios, type Celula, type GradeProposta } from '@core'
import { useMemo, useState } from 'react'
import { Tabuleiro } from './Tabuleiro.tsx'

export function EditorProposta({ grade, ocupado, salvar, aprovar, preparado, iniciarEdicao, cancelar }: {
  grade: GradeProposta; ocupado: boolean; preparado?: boolean;
  iniciarEdicao: () => Promise<boolean>; cancelar: () => void;
  salvar: (grade: GradeProposta) => void; aprovar: () => void;
}) {
  const [edicao, setEdicao] = useState<Celula[]>()
  const [coluna, setColuna] = useState(1)
  const [linha, setLinha] = useState(1)
  const medidas = useMemo(() => medirMalha(grade), [grade])
  const { maiorVazio, vazios2x2 } = useMemo(() => medirVazios(grade), [grade])
  const celulas = edicao ?? grade.celulas

  function alternar(celulas: readonly Celula[]) {
    if (ocupado) return
    const indice = ({ posX, posY }: Celula) => posY * grade.largura + posX
    const pendentes = new Map(celulas.filter(({ posX, posY }) =>
      Number.isInteger(posX) && Number.isInteger(posY) && posX >= 0 && posY >= 0 &&
      posX < grade.largura && posY < grade.altura).map((celula) => [indice(celula), celula]))
    if (!pendentes.size) return
    setEdicao((atual) => {
      if (!atual) return atual
      const adicionar = new Map(pendentes)
      const manter = atual.filter((celula) => !adicionar.delete(indice(celula)))
      return [...manter, ...adicionar.values()]
    })
  }

  return <>
    <p role={edicao ? 'status' : undefined}>{celulas.length} títulos · {grade.largura * grade.altura - celulas.length} espaços vazios
      {!edicao && maiorVazio > 0 && <> · {vazios2x2} {vazios2x2 === 1 ? 'quadrado vazio' : 'quadrados vazios'} de 2 × 2
        {maiorVazio > 2 && <> · Maior vazio com {maiorVazio} × {maiorVazio} casas</>}</>}</p>
    {edicao ? <>
      <p>Clique, toque ou arraste com o botão esquerdo para alternar a ocupação das casas. Mantenha as casas ligadas pelos lados para que os peões consigam alcançar todo o tabuleiro.</p>
      <form className="editar-coordenadas" onSubmit={(event) => { event.preventDefault(); alternar([{ posX: coluna - 1, posY: linha - 1 }]) }}>
        <label>Coluna<input type="number" required min={1} max={grade.largura} value={coluna || ''} onChange={(event) => setColuna(event.target.valueAsNumber || 0)} /></label>
        <label>Linha<input type="number" required min={1} max={grade.altura} value={linha || ''} onChange={(event) => setLinha(event.target.valueAsNumber || 0)} /></label>
        <button disabled={ocupado}>Alternar casa</button>
      </form>
    </> : <p>{medidas.quarteiroes} quarteirões fechados · {medidas.semSaida} becos sem saída · {medidas.cruzamentos} cruzamentos
      {' · '}Média de {medidas.comprimentoRuas.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} títulos por rua reta · Maior reta com {medidas.ruaMaisLonga} títulos</p>}
    <Tabuleiro grade={grade} casas={celulas.map((celula) => ({ ...celula, tituloBaseId: 0, valorCentavos: 0, cor: null }))}
      bases={new Map()} selecionada={null} clicar={() => {}} modelo editarCelulas={edicao ? alternar : undefined} />
    <div className="botoes">
      {edicao ? <>
        <button className="primario" disabled={ocupado} onClick={() => salvar({ ...grade, celulas: edicao })}>Salvar edição como nova proposta</button>
        <button disabled={ocupado} onClick={() => { setEdicao(undefined); cancelar() }}>Cancelar edição</button>
      </> : <>
        <button className="primario" disabled={ocupado} onClick={aprovar}>{preparado ? 'Substituir tabuleiro' : 'Aprovar tabuleiro'}</button>
        <button disabled={ocupado} onClick={async () => { if (await iniciarEdicao()) setEdicao(grade.celulas) }}>Editar proposta</button>
      </>}
    </div>
  </>
}
