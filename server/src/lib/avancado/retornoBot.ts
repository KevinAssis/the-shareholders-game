import { adicionalConstrucao, bloqueiaCasasDoBancoPorCompanhia, cotasDoTitulo, cotasPorTitulo, custoFisicoDasObras, limiteValorCentavos, niveisCasas, podeComprarDaCompanhia,
  servicosDeCompanhia, valorLiquidacaoPeloCusto, type Economia, type AcaoPartida } from "@core";
import { alterarCasas } from "../construcoes.ts";
import { aluguel, bonusCor, corrigir, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { direcoes } from "./movimento.ts";

export interface ParametrosRetorno {
  lotes?: readonly number[];
  horizonte?: number;
  multiplicadorCusto?: number;
  valorDivida?: number;
  preverChegadas?: boolean;
}

interface ObraAvaliada {
  beneficio: number;
  acao: AcaoPartida & { tipo: "CONSTRUIR" };
}

function estimarChegadas(ctx: ContextoPartida): Float64Array {
  const { jogo } = ctx;
  const total = jogo.titulos.length;
  const chegadas = new Float64Array(total);
  const codificar = (posicao: number, anterior: number | undefined) => posicao * (total + 1) + (anterior ?? total);
  for (const rival of jogo.jogadores) {
    const carteira = rival.partida;
    if (rival.id === ctx.jogador.id || !carteira || carteira.detido) continue;
    const faces = carteira.dadosAlugados?.[0] ?? carteira.dado;
    const rivalCtx = { ...ctx, jogador: rival, carteira };
    let estados = new Map([[codificar(carteira.posicao, carteira.posicaoAnterior), 1]]);
    for (let distancia = 1; distancia <= faces * 2 && estados.size; distancia++) {
      const proximos = new Map<number, number>();
      const pesoDado = distancia >= 2 ? (faces - Math.abs(faces + 1 - distancia)) / (faces * faces) : 0;
      for (const [chave, probabilidade] of estados) {
        const posicao = Math.floor(chave / (total + 1)), anterior = chave % (total + 1);
        const { opcoes } = direcoes(rivalCtx, posicao, anterior === total ? undefined : anterior);
        for (const destino of opcoes) {
          const passo = probabilidade / opcoes.length;
          const novo = codificar(destino, posicao);
          proximos.set(novo, (proximos.get(novo) ?? 0) + passo);
          chegadas[destino] += pesoDado * passo;
        }
      }
      estados = proximos;
    }
  }
  return chegadas;
}

export function orcamentosConstrucao(ctx: ContextoPartida) {
  const { jogo, jogador } = ctx;
  const construtoras = jogo.titulos.filter((titulo) => subtipo(titulo) === "CONSTRUCAO");
  return niveisCasas.flatMap((nivel) => {
    const propria = construtoras.find((item) => item.nivel === nivel && podeComprarDaCompanhia(item, jogador.id));
    const controlada = construtoras.find((item) => item.nivel === nivel && item.jogadorId !== null);
    if (!propria && controlada && bloqueiaCasasDoBancoPorCompanhia(jogo.configuracao)) return [];
    const fornecedora = propria ?? controlada ?? construtoras.find((item) => item.nivel === nivel);
    return [{ nivel, tarifa: fornecedora?.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao,
      imposto: taxaImposto(jogo, "CONSTRUCAO_BANCO", fornecedora) }];
  });
}

export function avaliarObras(ctx: ContextoPartida, mercado: Economia, disponivel: number,
  { lotes = [1], horizonte = 8, multiplicadorCusto = 1.1, valorDivida = 0, preverChegadas = false }: ParametrosRetorno = {}): ObraAvaliada[] {
  const { jogo, jogador } = ctx;
  const rodada = jogo.turno!.rodada;
  const rivais = jogo.jogadores.filter(({ id }) => id !== jogador.id);
  const caixaRival = rivais.reduce((soma, item) => soma + Math.max(0, item.partida?.saldoCentavos ?? 0), 0) / Math.max(1, rivais.length);
  const baseVisitas = rivais.length / jogo.titulos.length;
  const fornecedores = orcamentosConstrucao(ctx);
  const proximasChegadas = preverChegadas && disponivel > 0 && jogo.titulos.some((titulo) => titulo.jogadorId === jogador.id && geografico(titulo))
    ? estimarChegadas(ctx) : undefined;
  const obras: ObraAvaliada[] = [];
  const recebivel = (valor: number) => Math.min(caixaRival, valor) + Math.max(0, valor - caixaRival) * valorDivida;
  for (const [posicao, titulo] of jogo.titulos.entries()) {
    if (titulo.jogadorId !== jogador.id || !geografico(titulo)) continue;
    const participacao = (cotasDoTitulo(titulo)[jogador.id] ?? 0) / cotasPorTitulo;
    if (!participacao) continue;
    const visitas = Math.max(0, (titulo.historico?.chegadas ?? 0) - (titulo.historico?.visitantes[jogador.id] ?? 0));
    const visitasPorRodada = (visitas + 8 * baseVisitas) / (8 + rodada);
    const visitasProjetadas = proximasChegadas
      ? visitasPorRodada * Math.max(0, horizonte - 2) + proximasChegadas[posicao] * 2
      : undefined;
    const cor = bonusCor(jogo, titulo);
    const aluguelAtual = recebivel(aluguel(jogo, titulo, mercado, cor));
    for (const { nivel, tarifa, imposto } of fornecedores) {
      const adicional = adicionalConstrucao(titulo.valorCentavos, nivel);
      const custoUnitario = corrigir(tarifa + adicional, mercado) * (1 + imposto);
      for (const quantidade of lotes) {
        const custo = custoUnitario * quantidade;
        if (custo > disponivel || !Number.isSafeInteger(titulo.casas + quantidade)) continue;
        const projetado = { ...titulo };
        alterarCasas(projetado, nivel, quantidade);
        const aluguelNovo = recebivel(aluguel(jogo, projetado, mercado, cor));
        const receita = visitasProjetadas === undefined
          ? (aluguelNovo - aluguelAtual) * visitasPorRodada * horizonte
          : (aluguelNovo - aluguelAtual) * visitasProjetadas;
        const revenda = jogo.configuracao?.liquidarObrasPorCusto
          ? Math.min(limiteValorCentavos, corrigir(titulo.valorCentavos +
            .8 * (custoFisicoDasObras(titulo) + adicional * quantidade) + 1500 * titulo.defesas, mercado)) -
            valorLiquidacaoPeloCusto(titulo, mercado.indice)
          : patrimonioTitulo(projetado, mercado) - patrimonioTitulo(titulo, mercado);
        const beneficio = participacao * (receita + revenda) - custo * multiplicadorCusto;
        if (beneficio > 0) obras.push({ beneficio, acao: { tipo: "CONSTRUIR", tituloId: titulo.id, nivel,
          ...(quantidade > 1 ? { quantidade } : {}) } });
      }
    }
  }
  return obras.sort((a, b) => b.beneficio - a.beneficio);
}

export function obraPorRetorno(ctx: ContextoPartida, mercado: Economia, disponivel: number,
  parametros?: ParametrosRetorno): AcaoPartida | undefined {
  return avaliarObras(ctx, mercado, disponivel, parametros)[0]?.acao;
}
