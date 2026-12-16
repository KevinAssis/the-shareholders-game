import { adicionalConstrucao, contagemCasas, niveisCasas, type CasasPorNivel, type Divida, type HistoricoTitulo,
  type NivelCasa, type Titulo } from "@core";
import { dividaDaCobranca } from "../partida/carteira.ts";
import type { ContextoPartida } from "../partida/estado.ts";

export function historicoDoTitulo(ctx: ContextoPartida, titulo: Titulo): HistoricoTitulo | undefined {
  if (!ctx.jogo.configuracao?.acompanharTitulos) return;
  return titulo.historico ??= {
    chegadas: 0, visitantes: {}, alugueisCentavos: 0, receitasCentavos: 0, obrasCentavos: 0, porJogador: {},
  };
}

function participante(historico: HistoricoTitulo, id: number) {
  return historico.porJogador[id] ??= { receitasCentavos: 0, investimentosCentavos: 0, vendasCentavos: 0 };
}

export function registrarInvestimento(ctx: ContextoPartida, titulo: Titulo, valor: number): void {
  const historico = historicoDoTitulo(ctx, titulo);
  if (historico) participante(historico, ctx.jogador.id).investimentosCentavos += valor;
}

export function registrarVenda(ctx: ContextoPartida, titulo: Titulo, valor: number): void {
  const historico = historicoDoTitulo(ctx, titulo);
  if (historico) participante(historico, ctx.jogador.id).vendasCentavos += valor;
}

export function registrarReceitaTitulo(ctx: ContextoPartida, titulo: Titulo, jogadorId: number, valor: number, aluguel = false): void {
  if (!valor) return;
  const historico = historicoDoTitulo(ctx, titulo);
  if (!historico) return;
  historico.receitasCentavos += valor;
  if (aluguel) historico.alugueisCentavos += valor;
  participante(historico, jogadorId).receitasCentavos += valor;
}

export function registrarCustoObra(titulo: Titulo, nivel: NivelCasa, quantidade: number, valor: number, indice: number, percentualCasa?: number): void {
    const custos = titulo.custoObrasPorNivel ??= contagemCasas(titulo).map((atual, i) =>
      adicionalConstrucao(titulo.valorCentavos, niveisCasas[i]) * (atual - (i === nivel - 1 ? quantidade : 0))) as CasasPorNivel;
    const custoBase = percentualCasa === undefined ? adicionalConstrucao(titulo.valorCentavos, nivel) :
      titulo.valorCentavos * percentualCasa / 100 * nivel;
    custos[nivel - 1] += Math.min(valor / indice, custoBase * quantidade);
}

export function registrarObra(ctx: ContextoPartida, titulo: Titulo, nivel: NivelCasa, quantidade: number, valor: number, indice: number): void {
  if (ctx.jogo.configuracao?.liquidarObrasPorCusto || ctx.jogo.configuracao?.percentualCasa !== undefined) {
    registrarCustoObra(titulo, nivel, quantidade, valor, indice, ctx.jogo.configuracao.percentualCasa);
  }
  const historico = historicoDoTitulo(ctx, titulo);
  if (historico) {
    historico.obrasCentavos += valor;
    registrarInvestimento(ctx, titulo, valor);
  }
}

export function ajustarCustoDasObras(titulo: Titulo, antes: readonly number[]): void {
  if (!titulo.custoObrasPorNivel) return;
  contagemCasas(titulo).forEach((quantidade, i) => {
    if (quantidade < antes[i]) titulo.custoObrasPorNivel![i] *= quantidade / antes[i];
  });
}

export function vincularAluguel(ctx: ContextoPartida, titulo: Titulo, credorId: number, valor: number): void {
  if (!valor || !ctx.jogo.configuracao?.acompanharTitulos) return;
  const divida = dividaDaCobranca(ctx, credorId);
  if (!divida) return;
  const alugueis = divida.alugueisPorTitulo ??= {};
  alugueis[titulo.id] = (alugueis[titulo.id] ?? 0) + valor;
}

export function separarAlugueis(alugueis: Record<number, number> | undefined, quantia: number, total: number) {
  if (!alugueis || !quantia) return;
  const pagos: Record<number, number> = {};
  let acumulado = 0;
  let anteriores = 0;
  for (const [id, valor] of Object.entries(alugueis)) {
    acumulado += valor;
    const ateAqui = Math.round(acumulado * (quantia / total));
    const pago = ateAqui - anteriores;
    anteriores = ateAqui;
    if (pago) pagos[+id] = pago;
    if (pago === valor) delete alugueis[+id];
    else alugueis[+id] -= pago;
  }
  return pagos;
}

export function registrarAluguelPago(ctx: ContextoPartida, tituloId: number, credorId: number, valor: number): void {
  if (!valor) return;
  const historico = ctx.jogo.titulos.find(({ id }) => id === tituloId)?.historico;
  if (!historico) return;
  historico.alugueisPagosCentavos = (historico.alugueisPagosCentavos ?? 0) + valor;
  const pessoa = participante(historico, credorId);
  pessoa.alugueisPagosCentavos = (pessoa.alugueisPagosCentavos ?? 0) + valor;
}

export function pagarAlugueisVinculados(ctx: ContextoPartida, divida: Divida, quantia: number): void {
  if (divida.credorId === null) return;
  const pagos = separarAlugueis(divida.alugueisPorTitulo, quantia, divida.valorCentavos);
  for (const [id, valor] of Object.entries(pagos ?? {})) registrarAluguelPago(ctx, +id, divida.credorId, valor);
}
