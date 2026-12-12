import { companhiasPorNivel, companhiasSemNivel, type NivelCompanhia } from "./reservas";

export const transacoesTributaveis = {
  COMPRA_TITULO: "Compra de título", PROPRIEDADE: "Transferência do controle de título",
  COTAS: "Negociação de cotas", ALUGUEL: "Aluguel", PEDAGIO: "Pedágio",
  CONSTRUCAO_BANCO: "Construção pelo banco", CONSTRUCAO_BALCAO: "Construção no balcão", CONSTRUCAO_MERCADO: "Construção no mercado", DEMOLICAO: "Tarifa de demolição",
  DEFESA: "Compra de defesa", ATAQUE: "Compra de ataque", DADOS_BALCAO: "Dados no balcão", DADOS_MERCADO: "Dados no mercado",
  VOO_BALCAO: "Voo no balcão", VOO_MERCADO: "Passagem no mercado", DIREITO_SEGURO: "Direito de oferecer seguro (legado)",
  PREMIO_SEGURO: "Prêmio de seguro", COBERTURA_SEGURO: "Cobertura paga pela seguradora", EMPRESTIMO: "Principal do empréstimo",
  TRANSFERENCIA: "Transferência avulsa", BENEFICIO_SOCIAL: "Benefício social", BONUS_INICIO: "Bônus do Início",
  DIREITO_MOVIMENTO: "Direito de movimento", OPERACAO: "Contrato de operação",
} as const;

export const companhiasTributaveis = { ...companhiasPorNivel, ...companhiasSemNivel, COMBUSTIVEL: "Combustível" } as const;

export type TransacaoTributavel = keyof typeof transacoesTributaveis;
export type CompanhiaTributavel = keyof typeof companhiasTributaveis;

export interface TaxasCompanhia {
  padrao?: number;
  niveis?: Partial<Record<NivelCompanhia, number>>;
}

export interface ImpostoCompanhia extends TaxasCompanhia {
  transacoes?: Partial<Record<TransacaoTributavel, TaxasCompanhia>>;
}

export interface ImpostosConfigurados {
  padrao?: number;
  minimoAdaptativo?: number;
  maximoAdaptativo?: number;
  transacoes?: Partial<Record<TransacaoTributavel, number>>;
  companhias?: Partial<Record<CompanhiaTributavel, ImpostoCompanhia>>;
}

export function faixaImpostoAdaptativo(impostos?: ImpostosConfigurados): { minimo: number; maximo: number } {
  return { minimo: impostos?.minimoAdaptativo ?? 0, maximo: impostos?.maximoAdaptativo ?? 40 };
}
