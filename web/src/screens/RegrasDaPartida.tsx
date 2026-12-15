import { configuracaoPadrao, type Configuracao } from '@core'
import { AjudaCalculos } from './AjudaEconomia.tsx'
import { CamposConfiguracaoPartida } from './CamposConfiguracaoPartida.tsx'

export function RegrasDaPartida({ configuracao }: { configuracao?: Configuracao }) {
  const config = configuracao && { ...configuracaoPadrao, ...configuracao }
  return <details className="regras-partida">
    <summary>Regras e configurações da partida</summary>
    {config ? <>
      <p>Consulte os cálculos e a configuração em vigor. O sorteio inicial, os saldos de partida e as opções de geração do tabuleiro são definidos na preparação. Durante a partida, use as votações para propor mudanças nas regras em vigor.</p>
      <AjudaCalculos config={config} />
      <details><summary>Configuração usada</summary>
        <CamposConfiguracaoPartida config={config} />
      </details>
    </> : <p>Esta partida usa as regras clássicas, com tarifas fixas e sem a configuração econômica das partidas com turnos.</p>}
  </details>
}
