import type { AcaoPartida, Admissao, EstadoPartida } from '@core'
import { useFormatosNumericos } from './formatos.ts'

interface Dados {
  jogadores: EstadoPartida['jogadores']
  meuId: number
  travado: boolean
  executar: (acao: AcaoPartida) => Promise<boolean>
}

function Entrada({ admissao, jogadores, meuId, travado, executar }: Dados & { admissao: Admissao }) {
  const { dinheiro, numeroDePainel } = useFormatosNumericos()
  const voto = admissao.voto
  const jogador = jogadores.find(({ id }) => id === admissao.jogadorId)
  if (!jogador) return null
  const podeVotar = voto?.situacao === 'ABERTO' && admissao.eleitores.includes(meuId) && !voto.aFavor.includes(meuId)
  return <article className="registro">
    <h4>{jogador.nome}</h4>
    <p>Saldo na entrada: {dinheiro(admissao.saldoInicialCentavos)}</p>
    {voto && <p>
      Proposta de {numeroDePainel(voto.percentual)}% dos títulos elegíveis · {
        voto.situacao === 'ABERTO' ? `${voto.aFavor.length} de ${admissao.eleitores.length} votos a favor` :
          voto.situacao === 'APROVADO' ? `Aprovada. ${voto.titulosDoados} títulos doados.` : 'Rejeitada'
      }</p>}
    {podeVotar && <div className="botoes">
      <button disabled={travado} onClick={() => void executar({ tipo: 'VOTAR_DOACAO', votoId: voto.id, aFavor: true })}>Aprovar doação</button>
      <button disabled={travado} onClick={() => void executar({ tipo: 'VOTAR_DOACAO', votoId: voto.id, aFavor: false })}>Rejeitar doação</button>
    </div>}
    {admissao.eleitores.length > 0 && (!voto || voto.situacao === 'REJEITADO') && <form onSubmit={(e) => {
      e.preventDefault()
      const percentual = Number(new FormData(e.currentTarget).get('percentual'))
      void executar({ tipo: 'PROPOR_DOACAO', jogadorId: jogador.id, percentual })
    }}>
      <label>Percentual a doar (%)<input name="percentual" type="number" required min="0" max="100" step="any" defaultValue="10" /></label>
      <button disabled={travado}>Propor doação</button>
    </form>}
  </article>
}

export function Admissoes({ admissoes, ...dados }: Dados & { admissoes: Admissao[] }) {
  if (!admissoes.length) return null
  return <section aria-label="Entradas e doação de títulos">
    <h3>Entradas e doação de títulos</h3>
    <details><summary>Como funciona a doação</summary>
      <p>Todos os humanos que já estavam na partida quando o participante entrou precisam aprovar a mesma porcentagem. Podem ser sorteados títulos que os participantes antigos controlam e cujas cotas pertencem a eles ou ao destinatário. Cada título sorteado passa por inteiro ao novo jogador. O jogo arredonda a quantidade para baixo. Uma proposta de 0% encerra a votação sem doação se for aprovada.</p>
    </details>
    {admissoes.map((admissao) => <Entrada key={admissao.jogadorId} admissao={admissao} {...dados} />)}
  </section>
}
