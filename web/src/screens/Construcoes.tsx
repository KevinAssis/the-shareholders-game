import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { contagemCasas, contagemDefesas, niveisCasas, valorLoteMercado, type CasaProposta, type NivelCasa, type QuantidadesPorNivel } from '@core'
import { faixasIndicador, rotuloCasas, rotuloDefesas, useFormatosNumericos } from './formatos.ts'

const inteiro = new Intl.NumberFormat('pt-BR')
export type DadosConstrucao = Pick<CasaProposta, 'casas' | 'casasPorNivel'>
type DadosDefesa = Pick<CasaProposta, 'defesas' | 'defesasPorNivel'>
type Melhoria = 'casa' | 'defesa'

function ResumoPorNivel({ quantidade, contagem, rotulo, tipo, compactoNoMapa }: {
  quantidade: number; contagem: QuantidadesPorNivel; rotulo: string; tipo: Melhoria; compactoNoMapa?: boolean
}) {
  const { indicadorQuantidade } = useFormatosNumericos()
  if (quantidade <= 0) return null
  const { texto, cor } = indicadorQuantidade(quantidade)
  return <span className={`resumo-casas resumo-${tipo}`} aria-label={rotulo} title={rotulo}>
    <span className={`icone-${tipo}`} aria-hidden="true" style={{ color: cor }} />
    <span className="contagem-melhoria">{texto}</span>
    {!compactoNoMapa && <span className="niveis-casas-mini" aria-hidden="true">
      {contagem.map((total, i) => total > 0 && <span key={i} data-nivel={i + 1} />)}
    </span>}
  </span>
}

export function ResumoCasas({ titulo, compactoNoMapa }: { titulo: DadosConstrucao; compactoNoMapa?: boolean }) {
  return <ResumoPorNivel tipo="casa" quantidade={titulo.casas ?? 0} contagem={contagemCasas(titulo)}
    rotulo={`Casas: ${rotuloCasas(titulo)}`} compactoNoMapa={compactoNoMapa} />
}

export function ResumoDefesas({ titulo, compactoNoMapa }: { titulo: DadosDefesa; compactoNoMapa?: boolean }) {
  return <ResumoPorNivel tipo="defesa" quantidade={titulo.defesas ?? 0} contagem={contagemDefesas(titulo)}
    rotulo={`Defesas: ${rotuloDefesas(titulo)}`} compactoNoMapa={compactoNoMapa} />
}

function DetalhesPorNivel({ tipo, contagem, quantidade }: { tipo: Melhoria; contagem: QuantidadesPorNivel; quantidade: number }) {
  const { numeroDePainel } = useFormatosNumericos()
  const casa = tipo === 'casa'
  const unidade = casa ? 'casa construída' : 'defesa instalada'
  return <div className="detalhes-casas">
    <p title={inteiro.format(quantidade)}>{numeroDePainel(quantidade, 0)} {quantidade === 1 ? unidade : casa ? 'casas construídas' : 'defesas instaladas'}</p>
    <ol aria-label={casa ? 'Níveis de construção' : 'Níveis das defesas'}>
      {niveisCasas.map((nivel) => <li key={nivel} data-nivel={nivel} data-construida={contagem[nivel - 1] > 0}>
        <span className={`icone-${tipo}`} aria-hidden="true" /> <span title={inteiro.format(contagem[nivel - 1])}>N{nivel} · {numeroDePainel(contagem[nivel - 1], 0)}</span>
      </li>)}
    </ol>
  </div>
}

export function LegendaIndicadores() {
  return <details className="legenda-indicadores">
    <summary>O que significam as cores dos ícones?</summary>
    <ul>
      {faixasIndicador.map(({ inicio, fim, cor, nome }) => <li key={inicio}>
        <span className="legenda-amostra" style={{ backgroundColor: cor }} aria-hidden="true" />
        {nome} · {Number.isFinite(fim) ? `${inteiro.format(inicio)} a ${inteiro.format(fim)}` : `${inteiro.format(inicio)} ou mais`}
      </li>)}
    </ul>
    <p>A cor da casa ou do escudo no tabuleiro indica a faixa da quantidade total. Nas quantidades por nível, as cores identificam N1 a N5.</p>
    <p>O total segue o formato escolhido em Preferências › Jogabilidade › Números grandes. Selecione um título para ver as quantidades por nível.</p>
  </details>
}

export function DetalhesMelhorias({ titulo }: { titulo: DadosConstrucao & DadosDefesa }) {
  return <>
    <DetalhesPorNivel tipo="casa" contagem={contagemCasas(titulo)} quantidade={titulo.casas ?? 0} />
    <DetalhesPorNivel tipo="defesa" contagem={contagemDefesas(titulo)} quantidade={titulo.defesas ?? 0} />
    <LegendaIndicadores />
  </>
}

export function ConstruirCasas({ precos, ocupado, construir, previa }: {
  precos: Partial<Record<NivelCasa, number>>; ocupado: boolean;
  construir: (nivel: NivelCasa, quantidade: number) => Promise<boolean>;
  previa?: (nivel: NivelCasa, quantidade: number, custo: number) => ReactNode;
}) {
  const { dinheiro } = useFormatosNumericos()
  const [nivel, setNivel] = useState<NivelCasa>(1)
  const [quantidade, setQuantidade] = useState(1)
  const escolhido = precos[nivel] !== undefined ? nivel : niveisCasas.find((item) => precos[item] !== undefined)
  if (escolhido === undefined) return <p>Use o mercado ou o balcão das construtoras para construir.</p>
  return <form className="comprar-construcao" onSubmit={(event) => {
    event.preventDefault()
    if (Number.isSafeInteger(quantidade) && quantidade > 0) void construir(escolhido, quantidade)
  }}>
    <div className="campos">
      <label>Nível de construção<select value={escolhido} onChange={(event) => setNivel(Number(event.target.value) as NivelCasa)}>
        {niveisCasas.map((item) => <option key={item} value={item} disabled={precos[item] === undefined}>
          N{item} · {precos[item] === undefined ? 'mercado ou balcão' : `${dinheiro(precos[item]!)} por casa`}
        </option>)}
      </select></label>
      <label>Quantidade de casas<input required type="number" min="1" step="1" value={quantidade || ''}
        onChange={(event) => setQuantidade(event.target.valueAsNumber || 0)} /></label>
    </div>
    {previa?.(escolhido, quantidade, valorLoteMercado(precos[escolhido]!, quantidade))}
    <button disabled={ocupado || !Number.isSafeInteger(quantidade) || quantidade < 1}>Construir pelo banco</button>
  </form>
}

export function InspecaoTitulo({ nome, fechar, children, amplo }: { nome: string; fechar: () => void; children: ReactNode; amplo?: boolean }) {
  const titulo = useId()
  const dialogo = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => { dialogo.current?.showModal() }, [])

  return <dialog ref={dialogo} className={amplo ? "inspecao-titulo selecao-titulos" : "inspecao-titulo"} aria-labelledby={titulo} onClose={fechar}>
    <div className="cabecalho-painel">
      <h2 id={titulo}>{nome}</h2>
      <button type="button" onClick={() => dialogo.current?.close()}>Fechar</button>
    </div>
    {children}
  </dialog>
}
