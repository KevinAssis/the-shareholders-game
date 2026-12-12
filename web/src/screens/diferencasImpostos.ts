import { companhiasTributaveis, faixaImpostoAdaptativo, transacoesTributaveis, type CompanhiaTributavel, type ImpostosConfigurados,
  type TaxasCompanhia, type TransacaoTributavel } from '@core'

function listarImpostos(impostos?: ImpostosConfigurados): Map<string, number> {
  const valores = new Map<string, number>()
  function colocar(nome: string, valor?: number) {
    if (valor !== undefined) valores.set(nome, valor)
  }
  function faixas(nome: string, dados: TaxasCompanhia) {
    colocar(nome, dados.padrao)
    for (const [nivel, taxa] of Object.entries(dados.niveis ?? {})) colocar(`${nome} · N${nivel}`, taxa)
  }
  colocar('Imposto padrão', impostos?.padrao)
  const { minimo, maximo } = faixaImpostoAdaptativo(impostos)
  colocar('Mínimo do imposto adaptativo', minimo)
  colocar('Máximo do imposto adaptativo', maximo)
  for (const [chave, taxa] of Object.entries(impostos?.transacoes ?? {})) {
    colocar(`Transação · ${transacoesTributaveis[chave as TransacaoTributavel]}`, taxa)
  }
  for (const [chave, regra] of Object.entries(impostos?.companhias ?? {})) {
    const nome = `Companhia · ${companhiasTributaveis[chave as CompanhiaTributavel]}`
    faixas(nome, regra)
    for (const [transacao, faixa] of Object.entries(regra.transacoes ?? {})) {
      faixas(`${nome} · ${transacoesTributaveis[transacao as TransacaoTributavel]}`, faixa)
    }
  }
  return valores
}

export function diferencasImpostos(antes?: ImpostosConfigurados, depois?: ImpostosConfigurados) {
  const antigos = listarImpostos(antes)
  const novos = listarImpostos(depois)
  return [...new Set([...antigos.keys(), ...novos.keys()])].filter((nome) => antigos.get(nome) !== novos.get(nome))
    .map((nome) => ({ nome, antes: antigos.get(nome), depois: novos.get(nome) }))
}
