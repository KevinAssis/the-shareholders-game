import { configuracaoPadrao, type Configuracao } from '@core'
import { AjudaCalculos } from './AjudaEconomia.tsx'
import { CamposConfiguracaoPartida } from './CamposConfiguracaoPartida.tsx'

export function RegrasDaPartida({ configuracao }: { configuracao?: Configuracao }) {
  const config = configuracao && { ...configuracaoPadrao, ...configuracao }
  return <details className="regras-partida">
    <summary>Regras e configurações da partida</summary>
    {config ? <>
      <p>Consulte os cálculos e a configuração em vigor. As opções de montagem mostram como o tabuleiro foi gerado. Abra os botões de ajuda para ver o efeito de cada opção.</p>
      <AjudaCalculos config={config} />
      <details><summary>Configuração usada</summary>
        <CamposConfiguracaoPartida config={config} />
      </details>
    </> : <p>Esta partida usa as regras clássicas, com tarifas fixas e sem a configuração econômica das partidas com turnos.</p>}
  </details>
}
