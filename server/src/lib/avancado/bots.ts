import { seguroParaProximaJogada } from "./seguroBot.ts";
import { ajustarPerfil, liquidando, orcamentoDeInvestimento, quitacoesDoBot, revisarOrdem } from "./adaptacaoBot.ts";
import { perfilAtual, planejar } from "./estrategista.ts";
import { trocaDoBot } from "./trocasBot.ts";
import { contagemCasas, saldoInicialDaPartida, valorFianca, type AcaoPartida, type TrabalhoBot } from "@core";
import { catalogo } from "../catalogo.ts";
import { executarAcao } from "../partida/acoes.ts";
import { AcaoInvalida, geografico, jogoDoJogador, type ContextoPartida } from "../partida/estado.ts";
import type { JogoRecord } from "../../types.ts";
import { saveJogo, type DataState } from "../../storage.ts";
import type { BroadcastMessage } from "../../ws.ts";
import { observarEconomia } from "./auditoria.ts";
import { aluguel, cotas, economia, FRACOES, taxaImposto } from "./economia.ts";
import { ordemVisivel, podeNegociar, precoOrdem, referenciaOrdem } from "./mercado.ts";
import { direcoes, preview } from "./movimento.ts";
import { notificacao, registrar } from "./sincronizacao.ts";
import { custoLance, lanceDoBot, comercioDoBot, multaComCompra, obraDoBot, ofertaAntimonopolio, perfisBots, type PerfilBot } from "./estrategiasBots.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import { acoesDaVisita } from "./visita.ts";
import { anunciarServico, comprarObra, pedirObra } from "./precosBot.ts";
import { avaliarObras, obraPorRetorno } from "./retornoBot.ts";
import { prepararRotaEconomica, rolagemComDireitoBot, rotaPorValorEsperado, selecionarDadosBot, decisaoDeAjusteBot, viagemPorValorEsperado } from "./rotaBot.ts";
import { taticasDoBot } from "./taticaBot.ts";
import { candidatosHibrido, prepararHibrido } from "./hibridoBot.ts";
import { acaoEconomica } from "./opcoesBot.ts";

function caminhoDoBot(ctx: ContextoPartida): AcaoPartida {
  const imediato = direcoes(ctx, ctx.jogador.partida?.posicao ?? 0, ctx.jogo.turno?.anterior);
  if (!imediato.manual) return { tipo: "ROLETA" };
  const simples: AcaoPartida = { tipo: "DIRECAO", caminho: [imediato.opcoes[0]] };
  if (ctx.jogador.bot === "BASICO") return simples;
  const caminhos = preview(ctx);
  if (!caminhos) return simples;
  const mercado = economia(ctx.jogo);
  const caixa = Math.max(0, saldoDisponivel(ctx));
  const disponivel = orcamentoDeInvestimento(ctx, mercado, saldoInicialDaPartida(ctx.jogo.configuracao) * .15);
  function avaliar(posicao: number): number {
    const titulo = ctx.jogo.titulos[posicao];
    const base = catalogo.get(titulo.tituloBaseId);
    if (base && "subtipo" in base && base.subtipo === "DETENCAO") return -caixa / 5 - 10_000;
    if (titulo.jogadorId !== null && titulo.jogadorId !== ctx.jogador.id) return -aluguel(ctx.jogo, titulo, mercado);
    return titulo.jogadorId === null && base?.tipo !== "ESPECIAL" &&
      titulo.id !== ctx.jogo.leilao?.tituloId && titulo.valorCentavos * mercado.indice < disponivel ? 5_000 : 0;
  }
  let melhor = { caminho: [caminhos.opcoes[0]], valor: -Infinity };
  for (const { posicao, caminho } of caminhos.destinos) {
    const valor = avaliar(posicao);
    if (caminho?.length && valor > melhor.valor) melhor = { caminho, valor };
  }
  for (const grupo of caminhos.grupos) {
    const valor = grupo.resultados.reduce((soma, item) => soma + item.probabilidade * avaliar(item.posicao), 0);
    if (grupo.caminho.length && valor > melhor.valor) melhor = { caminho: grupo.caminho, valor };
  }
  return { tipo: "DIRECAO", caminho: melhor.caminho };
}

function* acoesDoBot(ctx: ContextoPartida, controlarMulta: boolean, perfilExperimental?: PerfilBot): Generator<{ acao: AcaoPartida; etapa?: number }> {
  const { jogo, jogador, carteira } = ctx;
  const turno = jogo.turno!;
  const revisar = revisarOrdem(ctx);
  if (revisar && turno.fase !== "CAMINHO" && turno.fase !== "AJUSTE") yield { acao: revisar };
  const base = perfilExperimental ?? (jogador.bot && perfisBots[jogador.bot]);
  const perfil = !base ? undefined : jogador.bot === "ESTRATEGISTA" ? perfilAtual(ctx, base, economia(jogo)) :
    ajustarPerfil(ctx, base, economia(jogo));
  const saldoInicial = saldoInicialDaPartida(jogo.configuracao);
  const reserva = saldoInicial * (perfil?.reserva ?? (jogador.bot === "ESTRATEGICO" ? .25 : .125));
  const lanceReservado = custoLance(ctx);
  const caixaLivre = Math.max(0, saldoDisponivel(ctx) - reserva - lanceReservado);
  const disponivel = Math.max(0, orcamentoDeInvestimento(ctx, economia(jogo), reserva) - lanceReservado);
  const cidadesPrimeiro = perfil?.priorizarCidades && jogo.titulos.filter((titulo) =>
    titulo.jogadorId === jogador.id && geografico(titulo)).length < 3;
  function comprar(mercado?: ReturnType<typeof economia>): AcaoPartida | undefined {
    const visita = acoesDaVisita(ctx);
    if (visita?.precoTituloCentavos === undefined || visita.precoTituloCentavos > disponivel) return;
    const titulo = jogo.titulos[jogador.partida?.posicao ?? 0];
    if (cidadesPrimeiro && !geografico(titulo)) return;
    if (liquidando(ctx) && taxaImposto(jogo, "COMPRA_TITULO", titulo) > 0) return;
    const preco = visita.precoTituloCentavos;
    if (!perfil || !mercado || (preco * (1 + taxaImposto(jogo, "COMPRA_TITULO", titulo)) <= disponivel &&
      (!controlarMulta || multaComCompra(ctx, titulo, FRACOES, mercado) <= preco * perfil.toleranciaMulta))) {
      return { tipo: "COMPRAR_TITULO", tituloId: visita.tituloId };
    }
  }
  if (turno.fase === "DADO") {
    if (perfil?.comprarAntesDeRolar || turno.duplas > 0) {
      const acao = comprar(economia(jogo));
      if (acao) yield { acao };
    }
    if (perfil?.limiteFianca && carteira.detido) {
      const fianca = valorFianca(carteira.detencao);
      if (fianca !== undefined && fianca <= Math.min(caixaLivre, saldoInicial * perfil.limiteFianca)) {
        yield { acao: { tipo: "PAGAR_FIANCA" } };
      }
    }
    if (perfil?.viagens || (perfil?.rotaEconomica && !carteira.dadosAlugados?.length)) {
      const viagem = viagemPorValorEsperado(ctx, disponivel, !perfil.viagens);
      if (viagem) yield { acao: viagem };
    }
    const seguro = perfil?.rotaEconomica && seguroParaProximaJogada(ctx, disponivel);
    if (seguro) yield { acao: seguro };
    const ajuste = rolagemComDireitoBot(ctx, disponivel, !!perfil?.rotaEconomica);
    if (ajuste) yield { acao: ajuste };
    const dadoAlugado = selecionarDadosBot(ctx, disponivel);
    yield { acao: dadoAlugado === undefined ? { tipo: "DADO" } : { tipo: "DADO", dadoAlugado } };
    return;
  }
  if (turno.fase === "AJUSTE") {
    yield { acao: decisaoDeAjusteBot(ctx, disponivel) };
    return;
  }
  if (turno.fase === "CAMINHO") {
    yield { acao: perfil?.rotaEconomica ? rotaPorValorEsperado(ctx, disponivel) : caminhoDoBot(ctx) };
    return;
  }

  if (jogador.bot === "ESTRATEGISTA") {
    yield* planejar(ctx, perfil!, controlarMulta);
    return;
  }
  const etapa = turno.etapaBot ?? 0;
  const mercado = perfil ? economia(jogo) : undefined;
  if (etapa < 1) {
    const acao = comprar(mercado);
    if (acao) yield { acao, etapa: 1 };
  }
  if (etapa < 2) {
    const taxas = mercado ?? economia(jogo);
    const prazo = perfil?.retorno?.horizonte ?? 4;
    const quitar = quitacoesDoBot(ctx, taxas, caixaLivre, prazo, perfil?.jurosMinimosPagamento)[0];
    const obra = quitar && perfil?.retorno ? avaliarObras(ctx, taxas, disponivel, perfil.retorno)[0] : undefined;
    if (quitar && quitar.beneficio >= (obra?.beneficio ?? 0)) yield { acao: quitar.acao, etapa: 2 };
  }
  if (perfil && mercado) {
    if (etapa < 3 && controlarMulta) {
      const oferta = ofertaAntimonopolio(ctx, mercado);
      if (oferta) yield { acao: { tipo: "ORDEM", oferta }, etapa: 3 };
    }
    if (etapa < 4) {
      const acao = lanceDoBot(ctx, mercado, perfil, disponivel, controlarMulta, cidadesPrimeiro);
      if (acao) yield { acao, etapa: 4 };
    }
    if (etapa < 5) {
      const acao = comercioDoBot(ctx, mercado, perfil, disponivel, controlarMulta);
      if (acao) yield { acao, etapa: 5 };
    }
    const ultimaObra = 5 + (perfil.obrasPorTurno ?? 1);
    if (etapa < ultimaObra) {
      const compra = comprarObra(ctx, mercado, disponivel);
      if (compra) yield { acao: compra, etapa: Math.max(6, etapa + 1) };
      if (jogador.bot === "RETORNO" || perfil.retorno) {
        const acao = obraPorRetorno(ctx, mercado, disponivel, perfil.retorno);
        if (acao) yield { acao, etapa: Math.max(6, etapa + 1) };
      } else {
        const titulo = obraDoBot(ctx, mercado, perfil, disponivel);
        if (titulo) yield { acao: { tipo: "CONSTRUIR", tituloId: titulo.id, nivel: 1 }, etapa: 6 };
      }
    }
    if (perfil.taticas ?? !perfilExperimental) {
      if (etapa < ultimaObra + 1) {
        const acao = taticasDoBot(ctx, mercado, disponivel, true);
        if (acao) yield { acao, etapa: ultimaObra + 1 };
      }
      if (etapa < ultimaObra + 2) {
        const acao = taticasDoBot(ctx, mercado, disponivel, false);
        if (acao) yield { acao, etapa: ultimaObra + 2 };
      }
    }
    if (etapa < ultimaObra + 3) {
      const troca = trocaDoBot(ctx, mercado, disponivel);
      if (troca) yield { acao: troca, etapa: ultimaObra + 3 };
    }
    if (etapa < ultimaObra + 4) {
      const anuncio = anunciarServico(ctx, mercado);
      if (anuncio) yield { acao: anuncio, etapa: ultimaObra + 4 };
    }
    if (etapa < ultimaObra + 5) {
      const pedido = pedirObra(ctx, mercado, disponivel);
      if (pedido) yield { acao: pedido, etapa: ultimaObra + 5 };
    }
  }
  if (jogador.bot === "ESTRATEGICO" && disponivel > 0) {
    const leilao = jogo.leilao;
    if (etapa < 3 && !liquidando(ctx) && leilao && !leilao.lances.some(({ jogadorId }) => jogadorId === jogador.id) && leilao.minimoCentavos * 1.1 <= disponivel) {
      const valorCentavos = Math.ceil(leilao.minimoCentavos * 1.03);
      yield { acao: { tipo: "LANCE_LEILAO", tituloId: leilao.tituloId, valorCentavos }, etapa: 3 };
    }
    if (etapa < 4) {
      const mercado = economia(jogo);
      const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
      const ordem = (jogo.ordens ?? []).find((oferta) => {
        if (oferta.troca || oferta.produto !== "COTA" || oferta.lado !== "VENDA" || !ordemVisivel(oferta, jogador.id)) return false;
        const preco = precoOrdem(jogo, oferta, mercado, titulos);
        const referencia = referenciaOrdem(jogo, oferta, mercado, titulos);
        return referencia !== undefined && preco <= referencia && preco * Math.min(10, oferta.quantidade) * 1.1 <= disponivel &&
          podeNegociar(ctx, oferta, [], mercado, titulos);
      });
      if (ordem) yield { acao: { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: Math.min(10, ordem.quantidade) }, etapa: 4 };
    }
    if (etapa < 5 && disponivel > reserva) {
      const titulo = jogo.configuracao?.percentualCasa !== undefined
        ? obraDoBot(ctx, economia(jogo), { ...perfisBots.INVESTIDOR!, obras: 2 }, disponivel)
        : jogo.titulos.find((item) => item.jogadorId === jogador.id && geografico(item) &&
        (cotas(item)[jogador.id] ?? 0) >= 500 && contagemCasas(item)[0] < 2);
      if (titulo) yield { acao: { tipo: "CONSTRUIR", tituloId: titulo.id, nivel: 1 }, etapa: 5 };
    }
  }
  if (!perfil && jogo.ordens?.some(o => o.troca && o.destinatarios?.includes(jogador.id))) {
    const resposta = trocaDoBot(ctx, economia(jogo), disponivel);
    if (resposta) yield { acao: resposta };
  }
  yield { acao: { tipo: "ENCERRAR_TURNO" } };
}

type AcaoBot = { acao: AcaoPartida | { tipo: "PASSAR_JANELA" }; etapa?: number };

function selecionarBot(atual: JogoRecord) {
  const turno = atual.turno;
  if (!atual.ativo || atual.encerrado || !turno) return;
  return atual.jogadores.find(({ id }) => id === (turno.janelaBotId ?? turno.jogadorId));
}

export function responsavelDoProximoBot(atual: JogoRecord) {
  return selecionarBot(atual)?.responsavelBotId;
}

function etapaHibrida(acao: AcaoBot["acao"], economicas: number, foraDoTurno: boolean): AcaoBot {
  return { acao, etapa: !foraDoTurno && acao.tipo !== "PASSAR_JANELA" && acaoEconomica(acao.tipo) ? economicas + 1 : undefined };
}

export function prepararPassoDelegado(atual: JogoRecord, responsavelId: number, agora: number):
  { candidatos: AcaoBot[]; hibrido?: TrabalhoBot["hibrido"]; rota?: TrabalhoBot["rota"] } | undefined {
  const turno = atual.turno;
  const bot = selecionarBot(atual);
  if (!turno || !bot?.bot || !bot.partida || bot.responsavelBotId !== responsavelId) return;
  if (atual.ordens?.some((ordem) => !ordemVisivel(ordem, responsavelId)) ||
      atual.contratosOperacao?.some(({ terminaAntesDaRodada, donoId, operadorId }) =>
        !terminaAntesDaRodada && donoId !== responsavelId && operadorId !== responsavelId)) return;
  const ctx = { jogo: atual, jogador: bot, carteira: bot.partida, agora };
  const foraDoTurno = turno.janelaBotId !== undefined;
  const base = perfisBots[bot.bot];
  const perfil = !base ? undefined : bot.bot === "ESTRATEGISTA" ? perfilAtual(ctx, base, economia(atual)) :
    ajustarPerfil(ctx, base, economia(atual));
  if (!foraDoTurno && turno.fase === "CAMINHO" && (bot.bot === "HIBRIDO" || perfil?.rotaEconomica)) {
    const saldoInicial = saldoInicialDaPartida(atual.configuracao);
    const mercado = economia(atual);
    const reserva = bot.bot === "HIBRIDO" ? ajustarPerfil(ctx, perfisBots.PLANEJADOR!, mercado).reserva + .05 : perfil!.reserva;
    const disponivel = Math.max(0, orcamentoDeInvestimento(ctx, mercado, saldoInicial * reserva) - custoLance(ctx));
    const rota = prepararRotaEconomica(ctx, disponivel);
    if (rota) return { rota, candidatos: rota.opcoes.map((destino) => ({ acao: { tipo: "DIRECAO", caminho: [destino] } })) };
    return;
  }
  if (bot.bot !== "HIBRIDO") {
    if (foraDoTurno) return;
    return { candidatos: [...acoesDoBot(ctx, true)] };
  }
  if (foraDoTurno && turno.fase !== "DADO") return;
  const economicas = turno.etapaBot ?? 0;
  const { acoes, hibrido } = prepararHibrido(ctx, economicas, foraDoTurno);
  return { candidatos: acoes.map((acao) => etapaHibrida(acao, economicas, foraDoTurno)), hibrido };
}

// Somente o simulador isolado pode descartar uma partida e refazê-la pela semente.
export class RepetirSimulacao extends Error {}
interface SimulacaoDireta {
  mutarPartida: true;
  antesDaAcao: (acao: AcaoBot["acao"]) => void;
}

export function executarPassoBot(atual: JogoRecord,
  agora = Date.now(), controlarMulta = true, simulacao: boolean | SimulacaoDireta = false, perfilExperimental?: PerfilBot) {
  const turno = atual.turno;
  if (!atual.ativo || atual.encerrado || !turno) return;
  const janela = turno.janelaBotId;
  const bot = selecionarBot(atual);
  if (janela !== undefined && (turno.fase !== "DADO" || bot?.bot !== "HIBRIDO" || !bot.partida)) {
    const jogo = structuredClone(atual);
    delete jogo.turno!.janelaBotId;
    if (!simulacao) registrar(jogo, "PASSAR_JANELA", agora);
    return { jogo, acao: { tipo: "PASSAR_JANELA" } as const };
  }
  if (!bot?.bot || !bot.partida) return;
  const ctx = { jogo: atual, jogador: bot, carteira: bot.partida, agora };
  const economicas = turno.etapaBot ?? 0;
  function* hibrido(): Generator<AcaoBot> {
    for (const acao of candidatosHibrido(ctx, economicas, janela !== undefined)) {
      yield etapaHibrida(acao, economicas, janela !== undefined);
    }
  }
  const acoes = bot.bot === "HIBRIDO" ? hibrido() : acoesDoBot(ctx, controlarMulta, perfilExperimental);
  return aplicarCandidatos(atual, bot.id, acoes, agora, simulacao);
}

export function aplicarCandidatosDelegados(atual: JogoRecord, acoes: AcaoBot[], agora: number) {
  const bot = selecionarBot(atual);
  if (bot?.bot) return aplicarCandidatos(atual, bot.id, acoes, agora, false);
}

function aplicarCandidatos(atual: JogoRecord, botId: number, acoes: Iterable<AcaoBot>, agora: number, simulacao: boolean | SimulacaoDireta) {
  const janela = atual.turno!.janelaBotId;
  const bot = atual.jogadores.find(j => j.id === botId)!;
  const recusadas: { tipo: AcaoPartida["tipo"]; motivo: string }[] = [];
  const observar = !simulacao && bot.partida && observarEconomia({
    jogo: atual, jogador: bot, carteira: bot.partida, agora, auditarPartida: true,
  });
  for (const { acao, etapa } of acoes) {
    const direto = typeof simulacao === "object" && simulacao.mutarPartida;
    if (direto) simulacao.antesDaAcao(acao);
    const jogo = direto ? atual : structuredClone(atual);
    const jogador = jogo.jogadores.find(({ id }) => id === botId)!;
    if (janela !== undefined) delete jogo.turno!.janelaBotId;
    if (acao.tipo === "PASSAR_JANELA") {
      if (!simulacao) registrar(jogo, acao.tipo, agora);
      if (observar && recusadas.length) observar({ tipo: "DECISAO_BOT", acao, foraDoTurno: true, recusadas }, jogo);
      return { jogo, acao };
    }
    try {
      if (etapa) jogo.turno!.etapaBot = etapa;
      executarAcao(jogo, jogador, acao, agora, !simulacao);
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida)) throw erro;
      if (direto) throw new RepetirSimulacao(acao.tipo);
      if (observar && recusadas.length < 5) recusadas.push({ tipo: acao.tipo, motivo: erro.message });
      continue;
    }
    if (simulacao) {
      for (const participante of jogo.jogadores) {
        if (participante.partida) delete participante.partida.extrato;
      }
    } else {
      registrar(jogo, acao.tipo, agora);
      if (observar && (recusadas.length || (acao.tipo === "DADO"
        ? (acao.dadoAlugado ?? -1) >= 0 : !["ENCERRAR_TURNO", "DIRECAO", "ROLETA"].includes(acao.tipo))))
        observar({ tipo: "DECISAO_BOT", acao, foraDoTurno: janela !== undefined, etapa, recusadas: recusadas.length ? recusadas : undefined }, jogo);
    }
    return { jogo, acao };
  }
}

export function jogarBots(state: DataState, broadcast: (evento: BroadcastMessage) => void, agora = Date.now(),
  delegar?: (jogo: JogoRecord, agora: number) => boolean): void {
  for (const atual of state.jogos.values()) {
    if (delegar?.(atual, agora)) continue;
    const passo = executarPassoBot(atual, agora);
    if (!passo) continue;
    saveJogo(state, passo.jogo);
    broadcast(notificacao(passo.jogo, atual));
  }
}
