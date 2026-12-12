import { precosMercado, prioridadesMercado, type RegrasMercado } from '@core'
import { CampoConfiguracao } from './AjudaConfiguracao.tsx'

export function CamposRegrasMercado({ regras, alterar }: { regras: RegrasMercado; alterar?: (regras: RegrasMercado) => void }) {
  return <div className="campos">
    <CampoConfiguracao nome="Prioridade das ordens"
      ajuda="Melhor preço dá preferência à compra mais alta e à venda mais baixa. Empates favorecem a ordem enviada primeiro. A prioridade por antiguidade considera só a ordem de envio, entre ofertas compatíveis.">
      <select value={regras.prioridade} disabled={!alterar} onChange={(e) => alterar?.({
        ...regras, prioridade: e.target.value as RegrasMercado['prioridade'],
      })}>
        {Object.entries(prioridadesMercado).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
      </select>
    </CampoConfiguracao>
    <CampoConfiguracao nome="Preço-base no cruzamento"
      ajuda="O preço unitário pode ser o da ordem mais antiga, o mínimo aceito pelo vendedor, o máximo aceito pelo comprador ou a média dos dois. O jogo calcula o total do lote, arredonda ao centavo e aplica os impostos antes de conferir saldo e demais recursos.">
      <select value={regras.preco} disabled={!alterar} onChange={(e) => alterar?.({ ...regras, preco: e.target.value as RegrasMercado['preco'] })}>
        {Object.entries(precosMercado).map(([valor, nome]) => <option key={valor} value={valor}>{nome}</option>)}
      </select>
    </CampoConfiguracao>
  </div>
}
