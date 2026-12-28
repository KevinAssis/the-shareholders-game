import { custoDoFinanciamento } from "./adaptacaoBot.ts";
import { precoServicoCompanhia, saldoInicialDaPartida, adicionalConstrucao, bloqueiaCasasDoBancoPorCompanhia, cotasDoTitulo, cotasPorTitulo, niveisCasas, escolherBalcao,
  servicosDeCompanhia, valorLiquidacaoPeloCusto, ehNivelCasa, type Economia, type AcaoPartida, type Titulo } from "@core";
import { saldoDisponivel } from "../partida/carteira.ts";
import { registrarCustoObra } from "./historicoTitulos.ts";
import { alterarCasas } from "../construcoes.ts";
import { aluguel, bonusCor, corrigir, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { compraPropriaVaiAoBanco, orcarFornecedor } from "./transacoes.ts";
import { direcoes } from "./movimento.ts";
import { valorizacaoEsperada } from "./investimentoBot.ts";

export interface ParametrosRetorno {
  lotes?: readonly number[];
  horizonte?: number;
  multiplicadorCusto?: number;
  valorDivida?: number;
  preverChegadas?: boolean;
}

interface ObraAvaliada {
  beneficio: number;
  prioridade: number;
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
    const propria = escolherBalcao(construtoras.filter((item) => item.nivel === nivel), jogador.id, jogo.configuracao);
    const controlada = construtoras.find((item) => item.nivel === nivel && item.jogadorId !== null);
    if (!propria && controlada && bloqueiaCasasDoBancoPorCompanhia(jogo.configuracao)) return [];
    const fornecedora = propria ?? controlada ?? construtoras.find((item) => item.nivel === nivel);
    return [{ nivel, fornecedora, balcao: !!propria, tarifa: fornecedora?.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao,
      imposto: taxaImposto(jogo, "CONSTRUCAO_BANCO", fornecedora) }];
  });
}

type OrcamentoObra = ReturnType<typeof orcamentosConstrucao>[number];

export function custoObraBot(ctx: ContextoPartida, mercado: Economia, opcao: OrcamentoObra,
  valorBase: number, quantidade: number) {
  const { nivel, tarifa, fornecedora, balcao, imposto } = opcao;
  const config = ctx.jogo.configuracao;
  if (config?.percentualCasa === undefined)
    return corrigir(tarifa + adicionalConstrucao(valorBase, nivel), mercado) * (1 + imposto) * quantidade;
  const total = precoServicoCompanhia("CASA", 0, mercado.indice, nivel, valorBase, true, config).precoUnitario * quantidade;
  const tipo = balcao ? "CONSTRUCAO_BALCAO" : "CONSTRUCAO_BANCO";
  if (balcao && fornecedora && compraPropriaVaiAoBanco(fornecedora, ctx.jogador.id))
    return total + Math.round(total * taxaImposto(ctx.jogo, tipo, fornecedora));
  return orcarFornecedor(ctx, fornecedora, total, "", tipo).custo;
}

export function avaliarObras(ctx: ContextoPartida, mercado: Economia, disponivel: number, parametros?: ParametrosRetorno) {
  return projetarObras(ctx, mercado, disponivel, parametros, false);
}

// Valor para o comprador antes de descontar o custo, inclusive nos níveis bloqueados no banco.
export function valoresBrutos(ctx: ContextoPartida, mercado: Economia, lotes: number[] = [1]) {
  return projetarObras(ctx, mercado, Infinity, { lotes }, true);
}

export function ganhoComConstrutora(ctx: ContextoPartida, mercado: Economia, fornecedora: Titulo, disponivel: number, horizonte: number) {
  if (!ehNivelCasa(fornecedora.nivel)) return 0;
  const orcamento = { nivel: fornecedora.nivel, fornecedora, balcao: true,
    tarifa: fornecedora.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao,
    imposto: taxaImposto(ctx.jogo, "CONSTRUCAO_BALCAO", fornecedora) };
  return projetarObras(ctx, mercado, disponivel, { horizonte, lotes: [1, 2, 5] }, false, [orcamento])[0]?.beneficio ?? 0;
}

function projetarObras(ctx: ContextoPartida, mercado: Economia, disponivel: number,
  { lotes = [1], horizonte = 8, multiplicadorCusto = 1.1, valorDivida = 0, preverChegadas = false }: ParametrosRetorno = {},
  bruto: boolean, fornecimento?: OrcamentoObra[]): ObraAvaliada[] {
  const { jogo, jogador } = ctx;
  if (jogo.votos?.some(v => v.tipo === "LIQUIDAR" && v.situacao === "ABERTO")) horizonte = 1;
  const rodada = jogo.turno!.rodada;
  const valorizacao = valorizacaoEsperada(jogo, horizonte);
  const rivais = jogo.jogadores.filter(({ id }) => id !== jogador.id);
  const caixasRivais = rivais.map(({ partida }) => partida ? Math.max(0, saldoDisponivel({ ...ctx, carteira: partida }) -
    partida.dividas.reduce((soma, divida) => soma + (divida.naoReservadoCentavos ?? 0), 0)) : 0);
  const caixaRival = caixasRivais.reduce((soma, caixa) => soma + caixa, 0) / Math.max(1, caixasRivais.length);
  const baseVisitas = rivais.length / jogo.titulos.length;
  const fornecedores = fornecimento ?? (bruto ? niveisCasas.map(nivel => ({ nivel, tarifa: 0, imposto: 0,
    fornecedora: undefined, balcao: false })) : orcamentosConstrucao(ctx));
  const proximasChegadas = preverChegadas && disponivel > 0 && jogo.titulos.some((titulo) => titulo.jogadorId === jogador.id && geografico(titulo))
    ? estimarChegadas(ctx) : undefined;
  const obras: ObraAvaliada[] = [];
  // Não financiar uma obra contando com dívidas impagáveis do próximo visitante.
  const credito = saldoInicialDaPartida(jogo.configuracao);
  const recebivel = (valor: number) => caixasRivais.reduce((soma, caixa) =>
    soma + Math.min(caixa, valor) + Math.min(credito, Math.max(0, valor - caixa)) * valorDivida, 0) / Math.max(1, caixasRivais.length);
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
    for (const opcao of fornecedores) {
      const { nivel } = opcao;
      for (const quantidade of lotes) {
        const custo = bruto ? 0 : custoObraBot(ctx, mercado, opcao, titulo.valorCentavos, quantidade);
        if (custo > disponivel || !Number.isSafeInteger(titulo.casas + quantidade)) continue;
        const projetado = { ...titulo };
        alterarCasas(projetado, nivel, quantidade);
        const projetadoBruto = aluguel(jogo, projetado, mercado, cor);
        if (horizonte > 1 && projetadoBruto > caixaRival + credito) continue;
        const aluguelNovo = recebivel(projetadoBruto);
        const receita = visitasProjetadas === undefined
          ? (aluguelNovo - aluguelAtual) * visitasPorRodada * horizonte
          : (aluguelNovo - aluguelAtual) * visitasProjetadas;
        if (jogo.configuracao?.liquidarObrasPorCusto) {
          if (titulo.custoObrasPorNivel) projetado.custoObrasPorNivel = [...titulo.custoObrasPorNivel];
          const preco = precoServicoCompanhia("CASA", corrigir(opcao.tarifa, mercado), mercado.indice,
            nivel, titulo.valorCentavos, true, jogo.configuracao).precoUnitario;
          registrarCustoObra(projetado, nivel, quantidade, preco * quantidade, mercado.indice, jogo.configuracao.percentualCasa);
        }
        const revenda = jogo.configuracao?.liquidarObrasPorCusto
          ? valorLiquidacaoPeloCusto(projetado, mercado.indice, jogo.configuracao) -
            valorLiquidacaoPeloCusto(titulo, mercado.indice, jogo.configuracao)
          : patrimonioTitulo(projetado, mercado) - patrimonioTitulo(titulo, mercado);
        const beneficio = participacao * (receita + revenda * valorizacao) -
          (bruto ? 0 : custo * multiplicadorCusto + custoDoFinanciamento(ctx, mercado, custo, horizonte));
        // Entre retornos semelhantes, distribui o risco de detenção, ataque e poucas visitas.
        const concentracao = Math.max(0, aluguelAtual / credito - .15) + custo / credito;
        const prioridade = bruto ? beneficio : beneficio / (1 + .35 * concentracao);
        if (beneficio > 0) obras.push({ beneficio, prioridade, acao: { tipo: "CONSTRUIR", tituloId: titulo.id, nivel,
          ...(quantidade > 1 ? { quantidade } : {}) } });
      }
    }
  }
  return obras.sort((a, b) => b.prioridade - a.prioridade);
}

export function obraPorRetorno(ctx: ContextoPartida, mercado: Economia, disponivel: number,
  parametros?: ParametrosRetorno): AcaoPartida | undefined {
  return avaliarObras(ctx, mercado, disponivel, parametros)[0]?.acao;
}
