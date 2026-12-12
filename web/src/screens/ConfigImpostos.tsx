import { useState } from 'react'
import { companhiasPorNivel, companhiasTributaveis, faixaImpostoAdaptativo, niveisCompanhia, transacoesTributaveis,
  type CompanhiaTributavel, type ImpostosConfigurados, type TaxasCompanhia, type TransacaoTributavel } from '@core'
import { AjudaImpostos } from './AjudaEconomia.tsx'
import { CampoConfiguracao } from './AjudaConfiguracao.tsx'

const transacoes = (Object.keys(transacoesTributaveis) as TransacaoTributavel[]).filter((tipo) => tipo !== 'DIREITO_SEGURO')
const tipos = Object.keys(companhiasTributaveis) as CompanhiaTributavel[]

function Aliquota({ nome, taxa, alterar, padrao }: { nome: string; taxa?: number; alterar?: (taxa?: number) => void; padrao?: number }) {
  const exibida = taxa ?? padrao
  if (!alterar) return <div className="aliquota-consulta">{nome} <strong>{exibida === undefined
    ? 'Herdada' : `${exibida.toLocaleString('pt-BR', { maximumFractionDigits: 20 })}%`}</strong></div>
  return <label>{nome} (%)
    <input type="number" min="0" max="100" step="any" value={taxa ?? ''} placeholder={padrao === undefined ? 'Herdar' : String(padrao)}
      onChange={({ target }) => alterar(target.value === '' ? undefined : target.valueAsNumber)}
      onInvalid={({ currentTarget }) => {
        let secao = currentTarget.closest('details')
        while (secao) {
          secao.open = true
          secao = secao.parentElement?.closest('details') ?? null
        }
      }} />
  </label>
}

export function ConfigImpostos({ impostos = {}, alterar }: {
  impostos?: ImpostosConfigurados; alterar?: (impostos: ImpostosConfigurados) => void
}) {
  const [tipo, setTipo] = useState<CompanhiaTributavel>('CONSTRUCAO')
  const [transacao, setTransacao] = useState<TransacaoTributavel | ''>('')
  const companhia = impostos.companhias?.[tipo] ?? {}
  const faixa = (transacao ? companhia.transacoes?.[transacao] : companhia) ?? {}
  const { minimo, maximo } = faixaImpostoAdaptativo()

  function alterarFaixa(dados: TaxasCompanhia) {
    alterar?.({ ...impostos, companhias: { ...impostos.companhias, [tipo]: transacao
      ? { ...companhia, transacoes: { ...companhia.transacoes, [transacao]: dados } }
      : { ...companhia, ...dados } } })
  }

  return <details><summary>Impostos</summary>
    <AjudaImpostos />
    {alterar ? <p>Deixe o campo vazio para herdar a taxa. Informe 0% para isentar.</p>
      : <p>Uma taxa herdada segue a próxima regra aplicável. Use os filtros para consultar as taxas de cada companhia.</p>}
    <div className="campos">
      <Aliquota nome="Imposto padrão" taxa={impostos.padrao} alterar={alterar && ((padrao) => alterar({ ...impostos, padrao }))} />
      <Aliquota nome="Mínimo do imposto adaptativo" taxa={impostos.minimoAdaptativo} padrao={minimo}
        alterar={alterar && ((minimoAdaptativo) => alterar({ ...impostos, minimoAdaptativo }))} />
      <Aliquota nome="Máximo do imposto adaptativo" taxa={impostos.maximoAdaptativo} padrao={maximo}
        alterar={alterar && ((maximoAdaptativo) => alterar({ ...impostos, maximoAdaptativo }))} />
    </div>
    <p>Com o padrão em branco, o imposto acompanha a inflação da rodada dentro da faixa adaptativa configurada.</p>
    <details><summary>Por transação</summary>
      <div className="campos">
        {transacoes.map((chave) => <Aliquota key={chave} nome={transacoesTributaveis[chave]}
          taxa={impostos.transacoes?.[chave]} alterar={alterar && ((taxa) => alterar({
            ...impostos, transacoes: { ...impostos.transacoes, [chave]: taxa },
          }))} />)}
      </div>
    </details>
    <details><summary>Por companhia e nível</summary>
      <div className="campos">
        <CampoConfiguracao nome="Tipo de companhia"
          ajuda="Uma taxa definida para a companhia prevalece sobre as taxas gerais da transação e da partida. Nas compras com repasse, Materiais pode ter uma taxa própria sobre a sua parcela.">
          <select value={tipo} onChange={(e) => setTipo(e.target.value as CompanhiaTributavel)}>
            {tipos.map((chave) => <option key={chave} value={chave}>{companhiasTributaveis[chave]}</option>)}
          </select>
        </CampoConfiguracao>
        <CampoConfiguracao nome="Transação da companhia"
          ajuda="Uma taxa definida para uma transação da companhia prevalece sobre a taxa da mesma companhia em todas as transações. Dentro de cada opção, a taxa por nível tem prioridade.">
          <select value={transacao} onChange={(e) => setTransacao(e.target.value as TransacaoTributavel | '')}>
            <option value="">Todas as transações</option>
            {transacoes.map((chave) => <option key={chave} value={chave}>{transacoesTributaveis[chave]}</option>)}
          </select>
        </CampoConfiguracao>
        <Aliquota nome="Padrão da companhia" taxa={faixa.padrao}
          alterar={alterar && ((padrao) => alterarFaixa({ ...faixa, padrao }))} />
        {Object.hasOwn(companhiasPorNivel, tipo) && niveisCompanhia.map((nivel) =>
          <Aliquota key={nivel} nome={`Nível ${nivel}`} taxa={faixa.niveis?.[nivel]}
            alterar={alterar && ((taxa) => alterarFaixa({ ...faixa, niveis: { ...faixa.niveis, [nivel]: taxa } }))} />)}
      </div>
    </details>
  </details>
}
