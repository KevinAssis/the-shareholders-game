import type { RegrasMercado } from '@core'
import { CampoConfiguracao } from './AjudaConfiguracao.tsx'

export function CamposRegrasMercado({ regras, alterar }: { regras: RegrasMercado; alterar?: (regras: RegrasMercado) => void }) {
  return <CampoConfiguracao nome="Cruzamento automático"
    ajuda="Com preço igual, ordens compatíveis podem ser executadas automaticamente por ordem de publicação. Uma contraproposta privada precisa ser aceita pelo destinatário.">
    <select value={regras.cruzamento ?? 'MESMO_PRECO'} disabled={!alterar}
      onChange={e => alterar?.({ prioridade: regras.prioridade, cruzamento: e.target.value as RegrasMercado['cruzamento'] })}>
      <option value="MESMO_PRECO">Só quando os preços forem iguais</option>
      <option value="DESATIVADO">Desativado</option>
    </select>
  </CampoConfiguracao>
}
