import { saldoInicialDaPartida, type Configuracao, type Distribuicao } from "./avancado";
import { niveisCasas } from "./construcoes";
import { beneficioSocialDoTitulo, calcularAluguel, calcularPedagio, pesoCasasAluguel, pesoNivelAluguel } from "./regras";
import type { Titulo, TituloBase } from "./types";

export interface FaixaEconomica {
  minimo: number;
  media: number;
  maximo: number;
}

export interface LinhaPreviaEconomica {
  id: string;
  nome: string;
  faixa: FaixaEconomica;
}

interface EntradasPrevia {
  titulos?: readonly Titulo[];
  bases?: ReadonlyMap<number, TituloBase>;
  indice?: number;
  caixaSocial?: number;
  casas?: number;
  tituloEmVotacao?: number;
}

function faixa(valores: readonly number[]): FaixaEconomica | undefined {
  if (!valores.length) return;
  let minimo = Infinity, maximo = -Infinity, soma = 0;
  for (const valor of valores) {
    minimo = Math.min(minimo, valor);
    maximo = Math.max(maximo, valor);
    soma += valor;
  }
  return { minimo, media: soma / valores.length, maximo };
}

function faixaSorteio(d: Distribuicao, calcular: (base: number) => number): FaixaEconomica {
  const limitar = (valor: number) => Math.round(Math.max(d.minimo, Math.min(d.maximo, valor)));
  if (d.desvio <= 0) {
    const valor = calcular(limitar(d.media));
    return { minimo: valor, media: valor, maximo: valor };
  }
  // Integra a mesma distribuição normal limitada do sorteio. Usa pontos
  // fixos para a comparação não variar ao digitar ou alternar configurações.
  let soma = 0, pesos = 0;
  for (let i = -160; i <= 160; i++) {
    const z = i / 20;
    const peso = Math.exp(-z * z / 2);
    soma += peso * calcular(limitar(d.media + z * d.desvio));
    pesos += peso;
  }
  return { minimo: calcular(limitar(d.minimo)), media: soma / pesos, maximo: calcular(limitar(d.maximo)) };
}

export function alertaDePedagio(config: Configuracao) {
  if (config.quantidadesCompanhias?.tipos?.TRANSPORTE === 0) return;
  const saldo = saldoInicialDaPartida(config);
  if (saldo <= 0) return;
  const { media, maximo } = faixaSorteio(config.taxa, valor => calcularPedagio(valor, 1, config));
  const fracaoMedia = media / saldo;
  const fracaoMaxima = maximo / saldo;
  return fracaoMedia >= .10 || fracaoMaxima >= .25 ? { media, maximo, fracaoMedia, fracaoMaxima } : undefined;
}

export function previaEconomica(config: Configuracao, opcoes: EntradasPrevia = {}) {
  const { titulos, bases, indice = 1, caixaSocial, casas = 5, tituloEmVotacao } = opcoes;
  const temMapa = !!titulos?.length && !!bases?.size;
  const geograficos: Titulo[] = [], companhias: Titulo[] = [], transportes: Titulo[] = [], sociais: Titulo[] = [];
  if (temMapa) for (const titulo of titulos!) {
    const base = bases!.get(titulo.tituloBaseId);
    if (base?.tipo === "CIDADE" || base?.tipo === "PAIS") geograficos.push(titulo);
    if (base?.tipo === "COMPANHIA" && titulo.taxaCentavos !== undefined) companhias.push(titulo);
    if (base?.tipo === "COMPANHIA" && base.subtipo === "TRANSPORTE") transportes.push(titulo);
    if (base?.tipo === "COMPANHIA" && base.subtipo === "BENEFICIO_SOCIAL") sociais.push(titulo);
  }
  const caixaInicial = config.saldoInicialTesouroSocialCentavos ?? 0;
  const caixaUsado = config.beneficioComArrecadacao ? caixaSocial ?? caixaInicial : undefined;
  const precos = (titulos: Titulo[], d: Distribuicao, calcular: (base: number) => number,
    obter: (titulo: Titulo) => number = t => t.valorCentavos) =>
      temMapa ? faixa(titulos.map(t => calcular(obter(t)))) : faixaSorteio(d, calcular);
  const beneficio = (taxaCentavos?: number) => beneficioSocialDoTitulo({ taxaCentavos, jogadorId: null, repasse: undefined },
    indice, caixaUsado, config.percentualTesouroPorBeneficio).visitanteCentavos;
  const corrigir = (base: number) => Math.round(base * indice);
  const pedagio = (base?: number) => calcularPedagio(base, indice, config);
  const aluguel = (base: number, peso: number) => calcularAluguel(base, peso, config, indice);
  const linhas: LinhaPreviaEconomica[] = [];
  function adicionar(id: string, nome: string, valores?: FaixaEconomica) {
    if (valores) linhas.push({ id, nome, faixa: valores });
  }
  adicionar("valor", "Valor de cidade ou país", precos(geograficos, config.valor, corrigir));
  adicionar("aluguel0", "Aluguel sem casas", precos(geograficos, config.valor, v => aluguel(v, 0)));
  const quantidades = Array.from({ length: casas }, (_, i) => i + 1);
  const progressaoAluguel = !temMapa || geograficos.length ? niveisCasas.map(nivel => ({
    nivel,
    faixas: quantidades.map(quantidade => precos(geograficos, config.valor,
      valor => aluguel(valor, quantidade * pesoNivelAluguel(nivel, config)))!),
  })) : [];
  if (temMapa) adicionar("aluguelAtual", "Aluguel com as obras do tabuleiro",
    faixa(geograficos.map(t => aluguel(t.valorCentavos, pesoCasasAluguel(t, config)))));
  adicionar("tarifa", "Tarifa-base das companhias corrigida", precos(companhias, config.taxa, corrigir, t => t.taxaCentavos!));
  adicionar("pedagio", "Pedágio por passagem", precos(transportes, config.taxa, pedagio, t => t.taxaCentavos ?? 300));
  adicionar("beneficio", "Benefício total por passagem", temMapa
    ? faixa(sociais.map(t => beneficio(t.taxaCentavos))) : faixaSorteio(config.taxa, beneficio));
  const objeto = titulos?.find(t => t.id === tituloEmVotacao);
  if (objeto && bases) {
    const base = bases.get(objeto.tituloBaseId);
    const linha = (id: string, nome: string, valor: number) => adicionar(id, nome, faixa([valor]));
    if (geograficos.includes(objeto))
      linha("aluguelAlvo", "Aluguel do título da proposta", aluguel(objeto.valorCentavos, pesoCasasAluguel(objeto, config)));
    if (base?.tipo !== "ESPECIAL") linha("valorAlvo", "Valor do título da proposta", corrigir(objeto.valorCentavos));
    if (transportes.includes(objeto)) linha("pedagioAlvo", "Pedágio do título da proposta", pedagio(objeto.taxaCentavos));
    if (sociais.includes(objeto)) {
      const repasse = beneficioSocialDoTitulo(objeto, indice, caixaUsado, config.percentualTesouroPorBeneficio);
      linha("beneficioAlvo", "Benefício ao visitante no título da proposta", repasse.visitanteCentavos);
      linha("beneficioCotistas", "Repasse aos cotistas no título da proposta", repasse.cotistasCentavos);
    } else if (objeto.taxaCentavos !== undefined && !transportes.includes(objeto)) {
      linha("tarifaAlvo", "Tarifa-base do título da proposta corrigida", corrigir(objeto.taxaCentavos));
    }
  }
  return { linhas, quantidades, progressaoAluguel, saldoInicial: saldoInicialDaPartida(config), caixaInicial, caixaUsado, temMapa };
}
