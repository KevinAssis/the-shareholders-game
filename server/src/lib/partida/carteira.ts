import { pagarAlugueisVinculados } from "../avancado/historicoTitulos.ts";
import { arrecadarNoTesouroSocial, economia, taxaImposto } from "../avancado/economia.ts";
import { adicionalPorIdadeDaDivida, configuracaoPadrao, type Divida, limiteValorCentavos as LIMITE, periodosJuros, type Carteira, type Economia, type ExtratoItem, type PeriodicidadeJuros,
  type Titulo, type TransacaoTributavel } from "@core";
import type { JogoRecord } from "../../types.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "./estado.ts";

const MINUTO = 60_000;

export function valorValido(valor: unknown): valor is number {
  return typeof valor === "number" && Number.isSafeInteger(valor) && valor > 0 && valor <= LIMITE;
}

export function extrato(carteira: Carteira, item: ExtratoItem): void {
  (carteira.extrato ??= []).push(item);
}

export function minutosPendentes(atualizadoEm: number, agora: number): number {
  return Math.floor(agora / MINUTO) - Math.floor(atualizadoEm / MINUTO);
}

export function aplicarJuros(carteira: Carteira, agora: number, taxa: number, periodicidade: PeriodicidadeJuros,
  partida?: Pick<JogoRecord, "turno" | "configuracao">): void {
  for (const divida of carteira.dividas) {
    const periodos = periodicidade === "MINUTO" ? minutosPendentes(divida.atualizadoEm, agora) : 1;
    if (periodos <= 0) continue;
    const taxaDaDivida = divida.jurosEmprestimoPercentual === undefined
      ? taxa + adicionalPorIdadeDaDivida(partida?.configuracao, partida?.turno?.rodada ?? 1, divida.rodadaOrigem)
      : divida.jurosEmprestimoPercentual / 100;
    const preciso = Math.min(Math.max(LIMITE, divida.valorCentavos),
      (divida.valorCentavos + (divida.jurosFracao ?? 0)) * (1 + taxaDaDivida) ** periodos);
    const total = Math.max(divida.valorCentavos, Math.round(preciso));
    divida.jurosFracao = preciso - total;
    divida.atualizadoEm = periodicidade === "MINUTO" ? Math.floor(agora / MINUTO) * MINUTO : agora;
    if (total <= divida.valorCentavos) continue;
    const valor = total - divida.valorCentavos;
    const naoReservado = Math.round(valor * (divida.naoReservadoCentavos ?? 0) / divida.valorCentavos);
    carteira.saldoCentavos -= valor - naoReservado;
    if (naoReservado) divida.naoReservadoCentavos = (divida.naoReservadoCentavos ?? 0) + naoReservado;
    divida.jurosCentavos = (divida.jurosCentavos ?? 0) + valor;
    extrato(carteira, { tipo: "JUROS", data: agora, valorCentavos: valor, saldoDebitadoCentavos: valor - naoReservado,
      contraparte: divida.credorId, motivo: `Juros por ${periodosJuros[periodicidade].toLowerCase()}` });
    divida.valorCentavos = total;
  }
}

export function aplicarJurosDaPartida(jogo: JogoRecord, agora: number, taxas: Pick<Economia, "juros" | "periodicidadeJuros">): void {
  for (const jogador of jogo.jogadores) {
    if (jogador.partida) aplicarJuros(jogador.partida, agora, taxas.juros, taxas.periodicidadeJuros, jogo);
  }
}

export function jurosPorMinuto(jogo: JogoRecord, carteira: Carteira, agora: number, taxa?: number): void {
  if (jogo.turno && !jogo.encerrado && jogo.configuracao?.periodicidadeJuros === "MINUTO") {
    aplicarJuros(carteira, agora, taxa ?? economia(jogo).juros, "MINUTO", jogo);
  }
}

export function comJurosPendentes(jogo: JogoRecord, agora: number): JogoRecord {
  if (!jogo.turno || jogo.encerrado || jogo.configuracao?.periodicidadeJuros !== "MINUTO") return jogo;
  const { juros } = economia(jogo);
  const jogadores = jogo.jogadores.map((item) => {
    if (!item.partida?.dividas.some((divida) => minutosPendentes(divida.atualizadoEm, agora) > 0)) return item;
    const partida = structuredClone(item.partida);
    jurosPorMinuto(jogo, partida, agora, juros);
    return { ...item, partida };
  });
  return { ...jogo, jogadores };
}

export function saldoDisponivel({ jogo, carteira, agora }: ContextoPartida): number {
  const pendentes = jogo.configuracao?.periodicidadeJuros === "MINUTO" &&
    carteira.dividas.some(divida => minutosPendentes(divida.atualizadoEm, agora) > 0);
  const atualizada = pendentes ? { ...carteira, dividas: carteira.dividas.map(divida => ({ ...divida })), extrato: [] } : carteira;
  if (pendentes) jurosPorMinuto(jogo, atualizada, agora);
  if (jogo.configuracao?.financiarAcimaDoCaixa || (jogo.configuracao?.comprarComDividas ?? configuracaoPadrao.comprarComDividas)) {
    return atualizada.saldoCentavos;
  }
  return atualizada.dividas.reduce((saldo, divida) => divida.jurosEmprestimoPercentual === undefined
    ? saldo - (divida.naoReservadoCentavos ?? 0) : saldo, atualizada.saldoCentavos);
}

export function podeFinanciarCompra(ctx: ContextoPartida, valor: number): boolean {
  return valor === 0 || !!ctx.jogo.configuracao?.financiarAcimaDoCaixa || valor <= saldoDisponivel(ctx);
}

export function dividaDaCobranca(ctx: ContextoPartida, credorId: number | null): Divida | undefined {
  const rodadaOrigem = ctx.jogo.configuracao?.adicionalJurosAntigos ? ctx.jogo.turno?.rodada : undefined;
  return ctx.carteira.dividas.find((item) => item.credorId === credorId &&
    item.jurosEmprestimoPercentual === undefined && item.rodadaOrigem === rodadaOrigem);
}

function debitar(ctx: ContextoPartida, credorId: number | null, valor: number, motivo: string, imposto = false): void {
  if (!valor || credorId === ctx.jogador.id) return;
  const divida = dividaDaCobranca(ctx, credorId);
  if (divida) {
    divida.valorCentavos += valor;
    divida.naoReservadoCentavos = (divida.naoReservadoCentavos ?? 0) + valor;
    if (imposto) {
      divida.impostosCentavos = (divida.impostosCentavos ?? 0) + valor;
      divida.impostosNaoArrecadadosCentavos = (divida.impostosNaoArrecadadosCentavos ?? 0) + valor;
    }
  } else {
    ctx.carteira.dividas.push({ credorId, valorCentavos: valor, atualizadoEm: ctx.agora, naoReservadoCentavos: valor,
      impostosCentavos: imposto ? valor : undefined, impostosNaoArrecadadosCentavos: imposto ? valor : undefined,
      rodadaOrigem: ctx.jogo.configuracao?.adicionalJurosAntigos ? ctx.jogo.turno?.rodada : undefined });
  }
  extrato(ctx.carteira, { tipo: imposto ? "IMPOSTO" : "COBRANCA", data: ctx.agora,
    contraparte: credorId, valorCentavos: valor, saldoDebitadoCentavos: 0, motivo });
}

export function cobrar(ctx: ContextoPartida, credorId: number | null, valor: number,
  motivo = "Cobrança", tributar: TransacaoTributavel | boolean = true, companhia?: Titulo): void {
  if (!valor || credorId === ctx.jogador.id) return;
  const taxas = ctx.jogo.turno && economia(ctx.jogo);
  jurosPorMinuto(ctx.jogo, ctx.carteira, ctx.agora, taxas ? taxas.juros : undefined);
  debitar(ctx, credorId, valor, motivo);
  if (ctx.jogo.turno && tributar) {
    const taxa = taxaImposto(ctx.jogo, tributar === true ? undefined : tributar, companhia);
    tributo(ctx, Math.round(valor * taxa), motivo);
  }
}

export function tributo(ctx: ContextoPartida, valor: number, motivo: string): void {
  if (!valor) return;
  jurosPorMinuto(ctx.jogo, ctx.carteira, ctx.agora);
  debitar(ctx, null, valor, `Imposto · ${motivo}`, true);

}

export function creditar(ctx: ContextoPartida, valor: number, motivo: string, contraparte: number | null = null): void {
  if (!valor) return;
  ctx.carteira.saldoCentavos += valor;
  extrato(ctx.carteira, { tipo: "CREDITO", data: ctx.agora, contraparte, valorCentavos: valor, motivo });
}

// Nos registros antigos, o imposto podia entrar no caixa social na cobrança.
// A parcela marcada como pendente e o restante dos pagamentos ao banco entram na quitação.
export function valorArrecadavelDoBanco(divida: Divida, pagamento: number): number {
  const antigos = Math.max(0, (divida.impostosCentavos ?? 0) - (divida.impostosNaoArrecadadosCentavos ?? 0));
  return pagamento - (antigos - Math.round(antigos * (divida.valorCentavos - pagamento) / divida.valorCentavos));
}

export function pagar(ctx: ContextoPartida, credorId: number | null, valor: number, priorizarTaxa?: number | null, priorizarRodada?: number): void {
  exigir(valorValido(valor), "informe um valor positivo em centavos");
  exigir(credorId !== ctx.jogador.id, "escolha outro credor");
  const credor = ctx.jogo.jogadores.find((jogador) => jogador.id === credorId);
  exigir(credorId === null || credor, "credor fora deste jogo");
  const dividas = ctx.carteira.dividas.filter((item) => item.credorId === credorId);
  dividas.sort((a, b) => (a.rodadaOrigem ?? 0) - (b.rodadaOrigem ?? 0));
  if (priorizarTaxa !== undefined || priorizarRodada !== undefined) {
    const indice = dividas.findIndex((item) => (item.jurosEmprestimoPercentual ?? null) === (priorizarTaxa ?? null) &&
      (priorizarRodada === undefined || item.rodadaOrigem === priorizarRodada));
    exigir(indice >= 0, "a dívida selecionada não está mais disponível");
    const [selecionada] = dividas.splice(indice, 1);
    dividas.unshift(selecionada);
  }
  let restante = valor;
  let saldoReservado = 0;
  const pagamentos = [];
  for (const divida of dividas) {
    const quantia = Math.min(restante, divida.valorCentavos);
    if (!quantia) continue;
    const reservado = Math.min(quantia, divida.valorCentavos - (divida.naoReservadoCentavos ?? 0));
    pagamentos.push({ divida, quantia, reservado });
    restante -= quantia;
    saldoReservado += reservado;
  }
  const adicional = valor - saldoReservado;
  exigir(!adicional || ctx.carteira.saldoCentavos >= adicional, "saldo insuficiente para o valor adicional");
  ctx.carteira.saldoCentavos -= adicional;
  let arrecadado = credorId === null ? restante : 0;
  for (const { divida, quantia, reservado } of pagamentos) {
    const total = divida.valorCentavos;
    pagarAlugueisVinculados(ctx, divida, quantia);
    if (credorId === null) arrecadado += valorArrecadavelDoBanco(divida, quantia);
    divida.valorCentavos -= quantia;
    divida.naoReservadoCentavos = (divida.naoReservadoCentavos ?? 0) - (quantia - reservado);
    divida.jurosFracao = (divida.jurosFracao ?? 0) * divida.valorCentavos / total;
    divida.jurosCentavos = Math.round((divida.jurosCentavos ?? 0) * divida.valorCentavos / total);
    const impostoPendente = divida.impostosNaoArrecadadosCentavos ?? 0;
    const impostoAntigo = (divida.impostosCentavos ?? 0) - impostoPendente;
    const proporcaoRestante = divida.valorCentavos / total;
    const pendenteRestante = Math.round(impostoPendente * proporcaoRestante);
    if (impostoPendente) divida.impostosNaoArrecadadosCentavos = pendenteRestante;
    divida.impostosCentavos = Math.round(impostoAntigo * proporcaoRestante) + pendenteRestante;
    if (!divida.valorCentavos) ctx.carteira.dividas.splice(ctx.carteira.dividas.indexOf(divida), 1);
  }
  arrecadarNoTesouroSocial(ctx.jogo, arrecadado);
  extrato(ctx.carteira, { tipo: "TRANSFERENCIA", data: ctx.agora, contraparte: credorId,
    valorCentavos: valor, saldoDebitadoCentavos: adicional, motivo: "Transferência" });
  if (credor) {
    const carteira = jogoDoJogador(credor);
    carteira.saldoCentavos += valor;
    extrato(carteira, { tipo: "RECEBIMENTO", data: ctx.agora, contraparte: ctx.jogador.id,
      valorCentavos: valor, motivo: "Transferência recebida" });
  }
  if (ctx.jogo.turno && restante > 0) {
    tributo(ctx, Math.round(restante * taxaImposto(ctx.jogo, "TRANSFERENCIA")), "Transferência avulsa");
  }
}

export function registrarEmprestimo(ctx: ContextoPartida, credorId: number, principal: number, tarifa: number, jurosEmprestimoPercentual: number): void {
  jurosPorMinuto(ctx.jogo, ctx.carteira, ctx.agora);
  creditar(ctx, principal, "Empréstimo recebido", credorId);
  const valor = principal + tarifa;
  const divida = ctx.carteira.dividas.find((item) => item.credorId === credorId && item.jurosEmprestimoPercentual === jurosEmprestimoPercentual);
  if (divida) {
    divida.valorCentavos += valor;
    divida.naoReservadoCentavos = (divida.naoReservadoCentavos ?? 0) + valor;
  } else {
    ctx.carteira.dividas.push({ credorId, valorCentavos: valor, atualizadoEm: ctx.agora, naoReservadoCentavos: valor, jurosEmprestimoPercentual });
  }
  extrato(ctx.carteira, { tipo: "COBRANCA", data: ctx.agora, contraparte: credorId,
    valorCentavos: valor, saldoDebitadoCentavos: 0, motivo: "Principal e tarifa do empréstimo" });
}
