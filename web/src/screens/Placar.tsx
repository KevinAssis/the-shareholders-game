import { useEffect, useState, type CSSProperties } from 'react'
import type { JogadorEspectador } from '@core'
import { corDoTexto } from '../preferencias/cores.ts'
import { useFormatosNumericos } from './formatos.ts'

export const coresPeoes = ['#4c38b1', '#a63352', '#087282', '#8a4807', '#276046', '#732382', '#175493', '#87412d']
export type EntradaPlacar = JogadorEspectador & { numero: number; cor: string; local: string }

export function Placar({ id, recolhido = false, entradas, jogadorDaVez, completo = false, alternar, visitar }: {
  id?: string; recolhido?: boolean; entradas: EntradaPlacar[]; jogadorDaVez?: number
  completo?: boolean; alternar?: () => void; visitar?: (posicao: number) => void
}) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const [altura, setAltura] = useState(window.innerHeight)
  const [pagina, setPagina] = useState(0)
  const quantidade = completo ? Math.max(1, entradas.length) : Math.max(3, Math.min(12, Math.floor((altura - 265) / 53)))
  const paginas = Math.max(1, Math.ceil(entradas.length / quantidade))
  const exibida = pagina % paginas

  useEffect(() => {
    const redimensionar = () => setAltura(window.innerHeight)
    window.addEventListener('resize', redimensionar)
    return () => window.removeEventListener('resize', redimensionar)
  }, [])

  useEffect(() => {
    if (recolhido || paginas <= 1) return
    const intervalo = setInterval(() => setPagina((anterior) => (anterior + 1) % paginas), 12_000)
    return () => clearInterval(intervalo)
  }, [paginas, recolhido])

  return <section id={id} className="painel espectador-placar" hidden={recolhido}>
    <div className="cabecalho-painel"><h2>Placar</h2>
      <span>{entradas.length} {entradas.length === 1 ? 'jogador' : 'jogadores'}</span>
      {alternar && <button type="button" aria-pressed={completo} onClick={alternar}>Exibir todos os jogadores</button>}
    </div>
    {entradas.length === 0 ? <p>Aguardando jogadores.</p> : <div className="espectador-placar-rolagem">
      <table>
        <thead><tr><th scope="col">Jogador</th><th scope="col">Casas</th><th scope="col">Patrimônio</th>
          <th scope="col">Saldo</th><th scope="col">Dívida total</th></tr></thead>
        <tbody>{entradas.slice(exibida * quantidade, (exibida + 1) * quantidade).map((item, indice) =>
          <tr key={item.jogadorId} className={jogadorDaVez === item.jogadorId ? 'jogador-da-vez' : undefined}>
            <th scope="row"><div className="espectador-jogador">
              <span className="espectador-peao" style={{ '--cor-marcador': item.cor,
                '--texto-marcador': corDoTexto(item.cor) } as CSSProperties}>{item.numero}</span>
              <div>
                <strong>{exibida * quantidade + indice + 1}º · {item.nome}{item.bot && ' · Bot'}</strong>
                {visitar && item.local ? <button type="button" className="espectador-local" onClick={() => visitar(item.posicao)}>
                  {item.local}
                </button> : <span className="espectador-local" title={item.local}>{item.local}</span>}
                <small>{item.titulos} tít. · {numeroDePainel(item.defesas, 0)} def. {item.jogada?.resultado !== undefined && <> · Dado {item.jogada.resultado}</>}</small>
              </div>
            </div></th>
            <td>{numeroDePainel(item.casas, 0)}</td>
            <td className="valor-patrimonio">{dinheiro(item.patrimonioCentavos)}</td>
            <td>{dinheiro(item.saldoCentavos)}</td>
            <td>{dinheiro(item.dividasCentavos)}</td>
          </tr>)}</tbody>
      </table>
    </div>}
    {paginas > 1 && <div className="botoes espectador-paginacao">
      <button aria-label="Página anterior do placar" onClick={() => setPagina((exibida + paginas - 1) % paginas)}>‹</button>
      <span>{exibida + 1} / {paginas}</span>
      <button aria-label="Próxima página do placar" onClick={() => setPagina((exibida + 1) % paginas)}>›</button>
    </div>}
  </section>
}
