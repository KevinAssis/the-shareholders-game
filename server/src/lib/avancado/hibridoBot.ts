import { avaliarObras } from "./retornoBot.ts";
import { seguroParaProximaJogada } from "./seguroBot.ts";
import { ajustarPerfil, liquidando, orcamentoDeInvestimento, quitacoesDoBot, revisarOrdem } from "./adaptacaoBot.ts";
import { valorDoAcessoADados, rolagemComDireitoBot, selecionarDadosBot, decisaoDeAjusteBot, viagemPorValorEsperado } from "./rotaBot.ts";
import { trocaDoBot } from "./trocasBot.ts";
import { readFileSync } from "node:fs";
import { cotasDoTitulo, saldoInicialDaPartida, carregarHibrido, ordenarHibrido, type Titulo } from "@core";
import { geografico, type ContextoPartida } from "../partida/estado.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import { aluguel, corrigir, economia, FRACOES, taxaImposto } from "./economia.ts";
import { custoLance, lanceDoBot, multaComCompra, perfisBots } from "./estrategiasBots.ts";
import { anunciarServico, comprarObra } from "./precosBot.ts";
import { taticasDoBot } from "./taticaBot.ts";
import { adjacencias } from "./grade.ts";
import { vetorEstadoBot } from "./observacaoBot.ts";
import { descrever, necessidadeDeEmprestimo, opcoes, opcoesHibridas } from "./opcoesBot.ts";

const arquivo = readFileSync(new URL("./hibrido-pesos.bin", import.meta.url));
export const pontuarAcoesHibrido = carregarHibrido(new DataView(arquivo.buffer, arquivo.byteOffset, arquivo.byteLength));

export function prepararHibrido(ctx: ContextoPartida, economicas: number, foraDoTurno: boolean) {
  const revisar = revisarOrdem(ctx);
  if (revisar && !foraDoTurno && ctx.jogo.turno?.fase === "DADO") return { acoes: [revisar] };
  const lista = opcoes(ctx, economicas < 4 || foraDoTurno, foraDoTurno);
  const { jogo, jogador } = ctx;
  const responder = !foraDoTurno && jogo.turno?.fase === "DADO" && economicas < 4 &&
    jogo.ordens?.some(o => o.troca && o.destinatarios?.includes(jogador.id));
  if (lista.length === 1 && !responder && !(jogo.configuracao?.direitosMovimento && jogo.turno?.fase === "DADO" && !foraDoTurno) && !ctx.carteira.dadosAlugados?.length && jogo.turno?.fase !== "CAMINHO" && jogo.turno?.fase !== "ENCERRAR")
    return { acoes: [lista[0].acao] };
  const mercado = economia(jogo);
  const perfil = ajustarPerfil(ctx, perfisBots.PLANEJADOR!, mercado);
  const reservado = custoLance(ctx);
  const disponivel = Math.max(0, orcamentoDeInvestimento(ctx, mercado, saldoInicialDaPartida(jogo.configuracao) * perfil.reserva) - reservado);
  if (!foraDoTurno && jogo.turno?.fase === "AJUSTE")
    return { acoes: [decisaoDeAjusteBot(ctx, disponivel)] };
  if (!foraDoTurno && jogo.turno?.fase === "DADO" && ctx.carteira.dadosAlugados?.length) {
    for (const { acao } of lista) {
      if (acao.tipo === "DADO" || acao.tipo === "DADO_AJUSTADO")
        acao.dadoAlugado = selecionarDadosBot(ctx, disponivel, acao.tipo === "DADO" ? 0 : acao.produto === "MAIS_UM" ? 1 : -1);
    }
  }
  const ordens = jogo.ordens ?? [];
  const emprestimoAntigo = ordens.find(o => o.autorId === jogador.id && o.produto === "EMPRESTIMO" && o.lado === "COMPRA" &&
    ((o.adicional ?? Infinity) > necessidadeDeEmprestimo(ctx, mercado.juros) ||
      (o.jurosEmprestimoPercentual ?? Infinity) > mercado.juros * 100));
  if (emprestimoAntigo && (foraDoTurno || economicas < 4))
    return { acoes: [{ tipo: "CANCELAR_ORDEM" as const, ordemId: emprestimoAntigo.id }, lista[0].acao] };
  const compras = ordens.filter(o => o.autorId === jogador.id && o.produto === "COTA" && o.lado === "COMPRA");
  const visita = foraDoTurno ? undefined : lista.find(o => o.acao.tipo === "COMPRAR_TITULO");
  const semControle = !jogo.titulos.some(t => t.jogadorId === jogador.id);
  const buscandoControle = semControle && !liquidando(ctx);
  const emLeilao = jogo.titulos.find(t => t.id === jogo.leilao?.tituloId);
  const disponivelPrimeiro = Math.max(disponivel, orcamentoDeInvestimento(ctx, mercado,
    saldoInicialDaPartida(jogo.configuracao) * Math.max(.08, perfil.reserva - .05)) - reservado);
  const custoVisita = visita?.alvo && visita.preco ? visita.preco * (1 + taxaImposto(jogo, "COMPRA_TITULO", visita.alvo)) : Infinity;
  const mercadoAberto = buscandoControle && jogo.titulos.some(t => t.jogadorId === null && geografico(t) &&
    corrigir(t.valorCentavos, mercado) * (1 + taxaImposto(jogo, "COMPRA_TITULO", t)) <= disponivelPrimeiro);
  const prioridadeVisita = buscandoControle && visita?.alvo && (geografico(visita.alvo) || !mercadoAberto);
  const comprar = !liquidando(ctx) && visita?.alvo && visita.preco && custoVisita <= (prioridadeVisita ? disponivelPrimeiro : disponivel) &&
    multaComCompra(ctx, visita.alvo, FRACOES, mercado) <= visita.preco * perfil.toleranciaMulta;
  // Mantém uma saída válida se o executor recusar a primeira opção.
  if (comprar && (prioridadeVisita || (!foraDoTurno && jogo.turno!.duplas > 0) || visita.preco! <= disponivel * .08)) return { acoes: [visita.acao, lista[0].acao] };
  if (lista.some(o => o.acao.tipo === "LANCE_LEILAO")) {
    const primeiro = buscandoControle && emLeilao && geografico(emLeilao);
    const anteriores = (jogo.leiloesAnteriores ?? []).filter(l => l.vencedor !== undefined && l.vencedor !== jogador.id).slice(-4);
    const faixa = anteriores.map(l => l.proporcao).sort((a, b) => a - b);
    const referencia = faixa[Math.floor(faixa.length / 2)] ?? perfil.lance;
    const lance = primeiro ? lanceDoBot(ctx, mercado, {
      ...perfil, lance: Math.max(perfil.lance, Math.min(perfil.lance + .12, referencia + .025)),
    }, disponivelPrimeiro, true) : lanceDoBot(ctx, mercado, perfil, disponivel, true);
    if (lance) return { acoes: [lance, lista[0].acao] };
  }
  if (responder) {
    const resposta = trocaDoBot(ctx, mercado, disponivel);
    if (resposta) return { acoes: [resposta, lista[0].acao] };
  }
  if (!foraDoTurno && economicas < 4 && jogo.turno?.fase === "ENCERRAR") {
    const base = saldoInicialDaPartida(jogo.configuracao);
    const caixa = saldoDisponivel(ctx) - reservado - base * perfil.reserva;
    const quitar = quitacoesDoBot(ctx, mercado, caixa, perfil.retorno?.horizonte ?? 4)[0];
    if (quitar && quitar.beneficio >= base * .02 &&
      quitar.beneficio >= (avaliarObras(ctx, mercado, disponivel, perfil.retorno)[0]?.beneficio ?? 0))
      return { acoes: [quitar.acao, lista[0].acao] };
    const tatica = trocaDoBot(ctx, mercado, disponivel) ?? anunciarServico(ctx, mercado) ?? comprarObra(ctx, mercado, disponivel) ??
      taticasDoBot(ctx, mercado, disponivel, false) ?? taticasDoBot(ctx, mercado, disponivel, true);
    if (tatica) return { acoes: [tatica, lista[0].acao] };
  }
  if (!foraDoTurno && economicas < 4 && jogo.turno?.fase === "DADO" && !ctx.carteira.dadosAlugados?.length) {
    const dados = viagemPorValorEsperado(ctx, disponivel, true);
    if (dados) return { acoes: [dados, lista[0].acao] };
  }
  if (!foraDoTurno && jogo.turno?.fase === "DADO") {
    const seguro = economicas < 4 && !mercadoAberto && seguroParaProximaJogada(ctx, disponivel);
    if (seguro) return { acoes: [seguro, lista[0].acao] };
    const ajuste = rolagemComDireitoBot(ctx, disponivel, economicas < 4);
    if (ajuste) return { acoes: [ajuste, lista[0].acao] };
  }
  const caixa = saldoDisponivel(ctx) - reservado - saldoInicialDaPartida(jogo.configuracao) * perfil.reserva;
  const quitacoes = lista.some(o => o.acao.tipo === "PAGAR") ? quitacoesDoBot(ctx, mercado, caixa, perfil.retorno?.horizonte ?? 4) : [];
  const candidatas = lista.filter(opcao => {
    const { acao, preco, alvo } = opcao;
    if (acao.tipo === "DADO_AJUSTADO" || acao.tipo === "COMPRAR_DIREITO_BALCAO") return false;
    if (acao.tipo === "CANCELAR_ORDEM" && ordens.some(o => o.id === acao.ordemId && ["CASA", "ATAQUE", "DEFESA", "DADO", "MAIS_UM", "MENOS_UM"].includes(o.produto))) return false;
    if (acao.tipo === "CANCELAR_ORDEM" && compras.some(o => o.id === acao.ordemId &&
      (o.rodadaPublicacao ?? 0) + 3 > jogo.turno!.rodada && compras.length <= 2)) return false;
    if (acao.tipo === "COMPRAR_SERVICO_BALCAO" && (acao.produto === "DEFESA" || jogo.configuracao?.percentualCasa !== undefined)) return false;
    if (acao.tipo === "ALUGAR_DADO") return false;
    if (acao.tipo === "LANCE_LEILAO" || acao.tipo === "ATACAR") return false;
    if (acao.tipo === "COMPRAR_TITULO") return comprar && (!mercadoAberto || prioridadeVisita);
    if (mercadoAberto && acao.tipo === "NEGOCIAR" && ordens.some(o => o.id === acao.ordemId &&
      o.produto === "COTA" && o.lado === "VENDA")) return false;
    if (acao.tipo === "NEGOCIAR" && ordens.some(o => o.id === acao.ordemId && ["ATAQUE", "DEFESA", "DADO", "MAIS_UM", "MENOS_UM", "SEGURO"].includes(o.produto))) return false;
    if (acao.tipo === "PAGAR") {
      const opcaoPagamento = quitacoes.find(q => q.acao.credorId === acao.credorId &&
        q.acao.priorizarTaxa === acao.priorizarTaxa && q.acao.priorizarRodada === acao.priorizarRodada);
      if (!opcaoPagamento) return false;
      acao.valorCentavos = opcaoPagamento.acao.valorCentavos;
      opcao.preco = acao.valorCentavos;
    }
    if (acao.tipo === "ORDEM" && acao.oferta.produto === "COTA" && acao.oferta.lado === "COMPRA") {
      if (mercadoAberto || liquidando(ctx) || !alvo || !preco || compras.length >= 2 || acao.oferta.quantidade > 200) return false;
      // Só oferece prêmio quando há renda observada para compensar o custo.
      const visitas = (alvo.historico?.chegadas ?? 0) / (jogo.turno!.rodada + 8);
      const renda = aluguel(jogo, alvo, mercado) * visitas / FRACOES;
      const faltam = (jogo.configuracao?.cotasParaBalcao ?? 100) - (cotasDoTitulo(alvo)[jogador.id] ?? 0);
      const acesso = faltam > 0 && acao.oferta.quantidade >= faltam
        ? valorDoAcessoADados(ctx, alvo, disponivel) / acao.oferta.quantidade : 0;
      const premio = Math.min(acao.oferta.precoCentavos * .25, Math.min(acao.oferta.precoCentavos * .05, renda) + acesso);
      acao.oferta.precoCentavos += premio;
      const custo = acao.oferta.precoCentavos * acao.oferta.quantidade;
      opcao.preco = custo;
      return custo * (1 + taxaImposto(jogo, "COTAS", alvo)) <= disponivel &&
        multaComCompra(ctx, alvo, acao.oferta.quantidade, mercado) <= custo * perfil.toleranciaMulta;
    }
    return true;
  });
  const escolhas = foraDoTurno ? candidatas : opcoesHibridas(ctx, candidatas,
    { rotaEconomica: true, opcoesEmLote: true, variasOpcoes: true, reservado, reserva: perfil.reserva + .05, horizonte: perfil.retorno?.horizonte, lotes: perfil.retorno?.lotes });
  const acoes = escolhas.map(({ acao }) => acao);
  if (escolhas.length <= 1) return { acoes };

  const grafo = adjacencias(jogo.titulos);
  const vizinhos = new Map<number, Titulo[]>(jogo.titulos.map(({ id }, i) => [id, grafo[i].map((j) => jogo.titulos[j])]));
  return {
    acoes,
    hibrido: {
      estado: vetorEstadoBot(ctx, grafo[jogador.partida!.posicao]?.length ?? 0, economicas, undefined, foraDoTurno),
      acoes: descrever(ctx, escolhas, vizinhos),
      aleatoriedade: escolhas.map(() => Math.random()),
    },
  };
}

export function* candidatosHibrido(ctx: ContextoPartida, economicas: number, foraDoTurno = false) {
  const { acoes, hibrido } = prepararHibrido(ctx, economicas, foraDoTurno);
  if (!hibrido) {
    yield* acoes;
    return;
  }
  const pontos = pontuarAcoesHibrido(hibrido.estado, hibrido.acoes);
  for (const indice of ordenarHibrido(pontos, hibrido.aleatoriedade)) yield acoes[indice];
}
