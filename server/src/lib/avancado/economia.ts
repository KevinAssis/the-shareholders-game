import { calcularAluguel, pesoCasasAluguel, adicionalPorIdadeDaDivida, bonusInicioPadraoCentavos, companhiasTributaveis, configuracaoPadrao, contagemDefesas, cotasDoTitulo, cotasPorTitulo, faixaImpostoAdaptativo, limiteValorCentavos, pesoCasas, saldoInicialDaPartida, type CompanhiaTributavel,
  type Economia, type NivelCompanhia, type Titulo, type TransacaoTributavel } from "@core";
import type { JogoRecord } from "../../types.ts";
import { geografico, subtipo } from "../partida/estado.ts";

export const FRACOES = cotasPorTitulo;

export function saldoDoTesouroSocial(jogo: JogoRecord): number | undefined {
  if (!jogo.configuracao?.beneficioComArrecadacao) return;
  return saldoContabilDoTesouro(jogo);
}

function saldoContabilDoTesouro(jogo: JogoRecord): number {
  return (jogo.tesouroSocial ?? jogo.configuracao?.saldoInicialTesouroSocialCentavos ?? 0) + (jogo.tributosDaRodada ?? 0);
}

export function arrecadarNoTesouroSocial(jogo: JogoRecord, valor: number): void {
  if (valor <= 0) return;
  jogo.tesouroSocial = saldoContabilDoTesouro(jogo) + valor;
  delete jogo.tributosDaRodada;
}

export function economia(jogo: JogoRecord): Economia {
  const saldoInicial = saldoInicialDaPartida(jogo.configuracao);
  const totalCentavos = jogo.jogadores.reduce((total, j) => total + (j.partida?.saldoCentavos ?? saldoInicial), 0);
  const mediaCentavos = Math.round(totalCentavos / Math.max(1, jogo.jogadores.length));
  const rodada = jogo.turno?.rodada ?? 1;
  let reservasEntreJogadoresCentavos = 0;
  let totalDividasCentavos = 0;
  let totalDividasAntigasCentavos = 0;
  if (jogo.configuracao?.indiceComReservas || jogo.configuracao?.adicionalJurosAntigos) {
    for (const jogador of jogo.jogadores) {
      for (const divida of jogador.partida?.dividas ?? []) {
        totalDividasCentavos += divida.valorCentavos;
        if (divida.credorId !== null) reservasEntreJogadoresCentavos += divida.valorCentavos - (divida.naoReservadoCentavos ?? 0);
        if (adicionalPorIdadeDaDivida(jogo.configuracao, rodada, divida.rodadaOrigem)) totalDividasAntigasCentavos += divida.valorCentavos;
      }
    }
  }
  const mediaMonetariaCentavos = Math.round((totalCentavos + reservasEntreJogadoresCentavos) / Math.max(1, jogo.jogadores.length));
  const mediaDePrecos = jogo.configuracao?.indiceComReservas ? mediaMonetariaCentavos : mediaCentavos;
  const indice = Math.max(0.1, mediaDePrecos / saldoInicial);
  const bonusBase = jogo.configuracao?.bonusInicioCentavos ?? bonusInicioPadraoCentavos;
  const medias = jogo.mediasBonusInicio ?? [];
  const mediaSuavizada = medias.length ? medias.reduce((total, media) => total + media, 0) / medias.length : saldoInicial;
  const fatorBonus = jogo.configuracao?.janelaBonusInicio ? Math.min(3, Math.max(.25, saldoInicial / Math.max(1, mediaSuavizada))) : indice;
  const bonusCalculado = Math.round(bonusBase * fatorBonus);
  const bonusInicioAtualCentavos = jogo.configuracao?.janelaBonusInicio ? Math.min(limiteValorCentavos, bonusCalculado) : bonusCalculado;
  const inflacao = jogo.inflacao ?? 0;
  const diferenca = inflacao - (jogo.configuracao?.metaInflacao ?? 0);
  const excesso = Math.max(0, inflacao - (jogo.configuracao?.limiteInflacao ?? 0));
  const impostos = jogo.configuracao?.impostos;
  const { minimo, maximo } = faixaImpostoAdaptativo(impostos);
  const impostoAdaptativo = Math.min(maximo / 100, Math.max(minimo / 100, 0.025 + diferenca * 0.005 + excesso * 0.01));
  const adaptativo = Math.min(0.05, Math.max(0, 0.0025 + diferenca * 0.0005 + excesso * 0.001));
  const jurosBase = Math.max(0, adaptativo + (jogo.configuracao?.ajusteJurosPercentual ?? 0) / 100);
  const intervalo = jogo.configuracao?.intervaloJurosSazonais ?? 0;
  const adicional = (jogo.configuracao?.adicionalJurosSazonais ?? configuracaoPadrao.adicionalJurosSazonais ?? 0) / 100;
  const sazonal = (r: number) => intervalo > 0 && r % intervalo === 0 ? adicional : 0;
  const variacaoSazonal = sazonal(rodada + 1) - sazonal(rodada);
  return {
    totalCentavos, mediaCentavos, indice, inflacao, bonusInicioAtualCentavos, percentualDefesa: jogo.configuracao?.percentualDefesa,
    reservasEntreJogadoresCentavos: jogo.configuracao?.indiceComReservas ? reservasEntreJogadoresCentavos : undefined,
    mediaMonetariaCentavos: jogo.configuracao?.indiceComReservas ? mediaMonetariaCentavos : undefined,
    totalDividasCentavos: jogo.configuracao?.indiceComReservas || jogo.configuracao?.adicionalJurosAntigos ? totalDividasCentavos : undefined,
    totalDividasAntigasCentavos: jogo.configuracao?.adicionalJurosAntigos ? totalDividasAntigasCentavos : undefined,
    periodicidadeJuros: jogo.configuracao?.periodicidadeJuros ?? configuracaoPadrao.periodicidadeJuros,
    juros: jurosBase + sazonal(rodada),
    avisoJuros: jogo.turno && !jogo.encerrado && variacaoSazonal !== 0 ?
      { rodada: rodada + 1, taxaProjetada: jurosBase + sazonal(rodada + 1), variacaoSazonal } : undefined,
    imposto: impostos?.padrao === undefined ? impostoAdaptativo : impostos.padrao / 100,
  };
}

export function taxaImposto(jogo: JogoRecord, transacao?: TransacaoTributavel, companhia?: Titulo, origem?: Titulo): number {
  const impostos = jogo.configuracao?.impostos;
  function porCompanhia(titulo?: Titulo): number | undefined {
    const tipo = titulo && subtipo(titulo);
    if (!titulo || !tipo || !Object.hasOwn(companhiasTributaveis, tipo)) return;
    const regra = impostos?.companhias?.[tipo as CompanhiaTributavel];
    const especifica = transacao && regra?.transacoes?.[transacao];
    const nivel = titulo.nivel as NivelCompanhia | undefined;
    return (nivel === undefined ? undefined : especifica?.niveis?.[nivel]) ?? especifica?.padrao ??
      (nivel === undefined ? undefined : regra?.niveis?.[nivel]) ?? regra?.padrao;
  }
  const percentual = porCompanhia(companhia) ?? porCompanhia(origem) ?? (transacao && impostos?.transacoes?.[transacao]);
  return percentual === undefined ? economia(jogo).imposto : percentual / 100;
}

export function corrigir(valor: number, mercado: Economia): number {
  return Math.round(valor * mercado.indice);
}

export const cotas = cotasDoTitulo;

export function bonusCor(jogo: JogoRecord, titulo: Titulo, contagens?: Map<string, number>): number {
  if (!titulo.cor || titulo.jogadorId === null) return 1;
  const quantidade = contagens?.get(`${titulo.jogadorId}:${titulo.cor}`) ??
    jogo.titulos.filter((t) => t.cor === titulo.cor && t.jogadorId === titulo.jogadorId).length;
  return 1 + Math.max(0, quantidade - 1) * 0.15;
}

export function aluguel(jogo: JogoRecord, titulo: Titulo, mercado: Economia, cor = bonusCor(jogo, titulo)): number {
  if (!geografico(titulo) || titulo.valorCentavos <= 0) return 0;
  const peso = pesoCasasAluguel(titulo, jogo.configuracao);
  const evento = jogo.olimpiadas;
  const olimpico = !jogo.encerrado && evento?.tituloId === titulo.id ? 1 + evento.bonus / 100 : 1;
  return calcularAluguel(titulo.valorCentavos, peso, jogo.configuracao, mercado.indice, cor, olimpico);
}

export function patrimonioTitulo(titulo: Titulo, mercado: Economia): number {
  const defesa = mercado.percentualDefesa === undefined ? titulo.defesas * 1500 :
    titulo.valorCentavos * mercado.percentualDefesa / 100 * .5 *
      contagemDefesas(titulo).reduce((soma, quantidade, i) => soma + quantidade * (i + 1), 0);
  return Math.min(limiteValorCentavos, corrigir(titulo.valorCentavos * (1 + pesoCasas(titulo) * 0.24) + defesa, mercado));
}
