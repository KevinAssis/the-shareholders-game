import { tiposAcoesHibrido as tipos } from "@core";
import { companhiasComCompraDireta, podeAcessarBalcao, cotasDoTitulo, limiteValorCentavos, niveisCasas, saldoInicialDaPartida, valorFianca, type AcaoPartida, type Titulo } from "@core";
import { catalogo } from "../catalogo.ts";
import { rodadaParaCandidatura } from "./olimpiadas.ts";
import { limitePagamentoBot } from "./adaptacaoBot.ts";
import { liquidando, orcamentoDeInvestimento } from "./adaptacaoBot.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { economia, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { avaliarObras, custoObraBot, orcamentosConstrucao } from "./retornoBot.ts";
import { cotasAnunciadas, ordemVisivel, podeNegociar, precoOrdem, referenciaOrdem } from "./mercado.ts";
import { direcoes } from "./movimento.ts";
import { rotaPorValorEsperado } from "./rotaBot.ts";
import { acoesDaVisita } from "./visita.ts";

export { tiposAcoesHibrido as tipos } from "@core";


interface Opcao {
  acao: AcaoPartida | { tipo: "PASSAR_JANELA" };
  alvo?: Titulo;
  preco?: number;
  quantidade?: number;
  variante?: number;
}

export function necessidadeDeEmprestimo(ctx: ContextoPartida, jurosBanco: number) {
  if (!ctx.jogo.configuracao?.contratosOperacao || liquidando(ctx) || jurosBanco <= 0 ||
    ctx.carteira.dividas.some(d => d.jurosEmprestimoPercentual !== undefined)) return 0;
  const inicial = saldoInicialDaPartida(ctx.jogo.configuracao);
  const caixa = Math.min(saldoDisponivel(ctx), ctx.carteira.saldoCentavos -
    ctx.carteira.dividas.reduce((soma, d) => soma + (d.naoReservadoCentavos ?? 0), 0));
  return Math.min(limiteValorCentavos, Math.floor(inicial / 5), Math.max(0, Math.floor(inicial * .15 - caixa)));
}

export function opcoes(ctx: ContextoPartida, economicas: boolean, foraDoTurno = false, obrasEmLote = false): Opcao[] {
  const { jogo, jogador, carteira } = ctx;
  const turno = jogo.turno!;
  const local = jogo.titulos[jogador.partida!.posicao];
  if (!foraDoTurno && turno.fase === "CAMINHO") {
    const { manual, opcoes: caminhos } = direcoes(ctx, jogador.partida!.posicao, turno.anterior);
    return manual ? caminhos.map((alvo) => ({ acao: { tipo: "DIRECAO", caminho: [alvo] }, alvo: jogo.titulos[alvo] }))
      : [{ acao: { tipo: "ROLETA" } }];
  }
  if (!foraDoTurno && turno.fase === "AJUSTE") return [false, true].map((usar) => ({ acao: { tipo: "DECIDIR_AJUSTE", usar }, variante: Number(usar) }));
  const dado = !foraDoTurno && turno.fase === "DADO";
  const lista: Opcao[] = [{ acao: { tipo: foraDoTurno ? "PASSAR_JANELA" : dado ? "DADO" : "ENCERRAR_TURNO" } }];
  if (!economicas) return lista;
  const caixa = saldoDisponivel(ctx);
  const mercado = economia(jogo);
  const saldo = orcamentoDeInvestimento(ctx, mercado, 0);
  if (dado && carteira.detido) {
    const fianca = valorFianca(carteira.detencao);
    if (fianca !== undefined && fianca <= caixa) lista.push({ acao: { tipo: "PAGAR_FIANCA" }, preco: fianca });
    return lista;
  }
  for (const [i, produto] of (["MAIS_UM", "MENOS_UM"] as const).entries()) {
    if (!jogo.configuracao?.direitosMovimento) continue;
    if (dado && (carteira.direitosMovimento?.[produto] ?? 0) > 0 && !turno.ajusteMovimento) {
      lista.push({ acao: { tipo: "DADO_AJUSTADO", produto }, variante: i });
    }
    if (!foraDoTurno && !turno.cumpriuDetencao && subtipo(local) === "COMBUSTIVEL") {
      lista.push({ acao: { tipo: "COMPRAR_DIREITO_BALCAO", companhiaId: local.id, produto }, variante: i });
    }
  }
  if (dado && subtipo(local) === "COMBUSTIVEL" && !carteira.ofertasUsadas) {
    lista.push({ acao: { tipo: "ALUGAR_DADO", companhiaId: local.id }, alvo: local });
  }
  if (!foraDoTurno && !turno.cumpriuDetencao && !turno.vooUsado && !carteira.detido) {
    for (const alvo of jogo.titulos) {
      if (alvo === local || subtipo(alvo) !== "AVIACAO") continue;
      if (subtipo(local) === "AVIACAO") lista.push({ acao: { tipo: "VOAR", tituloId: alvo.id }, alvo });
      for (const [passagem, bilhete] of (carteira.bilhetes ?? []).entries()) {
        if (bilhete.categoria === 1 && bilhete.companhiaId !== local.id) continue;
        lista.push({ acao: { tipo: "USAR_PASSAGEM", passagem, tituloId: alvo.id }, alvo, variante: bilhete.categoria / 3 });
      }
    }
    if (subtipo(local) === "AVIACAO" && (carteira.bilhetes?.length ?? 0) < 3) {
      for (const categoria of [1, 2, 3] as const) lista.push({
        acao: { tipo: "COMPRAR_PASSAGEM_BALCAO", companhiaId: local.id, categoria }, alvo: local, variante: categoria / 3,
      });
    }
  }
  const visita = acoesDaVisita(ctx);
  if (visita?.precoTituloCentavos !== undefined && visita.precoTituloCentavos <= saldo) {
    lista.push({ acao: { tipo: "COMPRAR_TITULO", tituloId: visita.tituloId }, alvo: local, preco: visita.precoTituloCentavos });
  }
  const orcamentos = obrasEmLote ? orcamentosConstrucao(ctx) : [];
  const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
  const leilao = jogo.leilao;
  if (leilao && leilao.rodada === turno.rodada && !leilao.lances.some((lance) => lance.jogadorId === jogador.id)) {
    const alvo = titulos.get(leilao.tituloId);
    if (alvo && alvo.jogadorId === null) {
      const limite = Math.min(limiteValorCentavos, Math.floor(saldo / (1 + taxaImposto(jogo, "COMPRA_TITULO", alvo))));
      if (limite >= leilao.minimoCentavos) {
        for (const valor of new Set([leilao.minimoCentavos, Math.round((leilao.minimoCentavos + limite) / 2), limite])) {
          lista.push({ acao: { tipo: "LANCE_LEILAO", tituloId: alvo.id, valorCentavos: valor }, alvo, preco: valor });
        }
      }
    }
  }
  const ordens = (jogo.ordens ?? []).filter(o => !o.troca);
  const minhas = ordens.filter((ordem) => ordem.autorId === jogador.id);
  for (const ordem of minhas) lista.push({ acao: { tipo: "CANCELAR_ORDEM", ordemId: ordem.id },
    alvo: titulos.get(ordem.tituloId ?? ordem.companhiaId ?? 0), preco: precoOrdem(jogo, ordem, mercado, titulos), quantidade: ordem.quantidade });
  const principalNecessario = necessidadeDeEmprestimo(ctx, mercado.juros);
  for (const ordem of ordens) {
    if (ordem.autorId === jogador.id || !ordemVisivel(ordem, jogador.id)) continue;
    if (!podeNegociar(ctx, ordem, [], mercado, titulos)) continue;
    const alvo = titulos.get(ordem.tituloId ?? ordem.companhiaId ?? 0);
    const preco = precoOrdem(jogo, ordem, mercado, titulos);
    if (ordem.produto === "EMPRESTIMO" && (ordem.lado !== "VENDA" || (ordem.adicional ?? Infinity) > principalNecessario ||
      preco > 0 || (ordem.jurosEmprestimoPercentual ?? Infinity) > mercado.juros * 100)) continue;
    const acesso = ordem.produto === "COTA" && ordem.lado === "VENDA" && alvo && companhiasComCompraDireta.has(subtipo(alvo)!) &&
      !podeAcessarBalcao(alvo, jogador.id, jogo.configuracao)
      ? (jogo.configuracao?.cotasParaBalcao ?? 100) - (cotasDoTitulo(alvo)[jogador.id] ?? 0) : 0;
    const lotes = acesso > 0 && acesso <= ordem.quantidade ? [acesso, ordem.quantidade] : [1, ordem.quantidade];
    for (const quantidade of new Set(lotes)) {
      if (ordem.produto === "EMPRESTIMO" && (ordem.adicional ?? Infinity) * quantidade > principalNecessario) continue;
      if (ordem.lado === "VENDA" && preco * quantidade > saldo && ordem.produto !== "EMPRESTIMO") continue;
      lista.push({ acao: { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade }, alvo, preco, quantidade,
        variante: ordem.lado === "COMPRA" ? -1 : 1 });
    }
  }
  if (jogo.configuracao?.contratosOperacao) {
    for (const contrato of jogo.contratosOperacao ?? []) {
      if (contrato.terminaAntesDaRodada || contrato.operadorId !== jogador.id) continue;
      for (const aceitar of [false, true]) lista.push({
        acao: { tipo: "RESPONDER_OPERACAO", contratoId: contrato.id, aceitar },
        alvo: titulos.get(contrato.tituloId), preco: contrato.valorCentavos, quantidade: contrato.rodadas,
        variante: aceitar ? contrato.comissao / 100 : -1,
      });
    }
  }
  const candidatura = !foraDoTurno && rodadaParaCandidatura(jogo) &&
    !jogo.candidaturasOlimpicas?.some(({ jogadorId }) => jogadorId === jogador.id);
  const exercicio = Math.max(1, jogo.configuracao?.saldoInicialCentavos ?? 150_000);
  for (const alvo of jogo.titulos) {
    if (candidatura && saldo >= 0 && alvo.jogadorId === jogador.id && catalogo.get(alvo.tituloBaseId)?.tipo === "CIDADE") {
      const patrocinio = Math.min(saldo, Math.floor(exercicio / 10), limiteValorCentavos);
      for (const lanceCentavos of new Set([0, patrocinio])) lista.push({
        acao: { tipo: "CANDIDATAR_OLIMPIADAS", tituloId: alvo.id, lanceCentavos }, alvo, preco: lanceCentavos,
      });
    }
    if (!foraDoTurno && jogo.configuracao?.contratosOperacao && alvo.jogadorId === jogador.id &&
        alvo.operadorId === undefined && companhiasComCompraDireta.has(subtipo(alvo)!) &&
        !jogo.contratosOperacao?.some(({ tituloId }) => tituloId === alvo.id)) {
      for (const operador of jogo.jogadores) {
        if (operador.id === jogador.id) continue;
        for (const comissao of [25, 75]) lista.push({
          acao: { tipo: "PROPOR_OPERACAO", tituloId: alvo.id, operadorId: operador.id, rodadas: 3, valorCentavos: 0, comissao },
          alvo, quantidade: 3, variante: comissao / 100,
        });
      }
    }
    if (!foraDoTurno && alvo.jogadorId === jogador.id && geografico(alvo) && saldo > 0) {
      if (obrasEmLote) {
        for (const opcao of orcamentos) {
          const { nivel } = opcao;
          for (const quantidade of [1, 2, 3, 5]) {
            const preco = custoObraBot(ctx, mercado, opcao, alvo.valorCentavos, quantidade);
            if (preco > saldo || !Number.isSafeInteger(alvo.casas + quantidade)) continue;
            lista.push({ acao: { tipo: "CONSTRUIR", tituloId: alvo.id, nivel, quantidade },
              alvo, preco, quantidade, variante: nivel / 5 });
          }
        }
      } else {
        for (const nivel of niveisCasas) lista.push({
          acao: { tipo: "CONSTRUIR", tituloId: alvo.id, nivel }, alvo, variante: nivel / 5,
        });
      }
      if (visita?.balcao === "DEFESA" || visita?.balcao === "CONSTRUCAO") lista.push({
        acao: { tipo: "COMPRAR_SERVICO_BALCAO", companhiaId: local.id, tituloId: alvo.id,
          produto: visita.balcao === "DEFESA" ? "DEFESA" : "CASA", quantidade: 1 }, alvo, variante: -1,
      });
    }
    if (!foraDoTurno && alvo.jogadorId !== null && alvo.jogadorId !== jogador.id && geografico(alvo) && (alvo.casas || alvo.defesas)) {
      for (const [permissao, ataque] of carteira.ataques.entries()) {
        if (ataque.vendedorId !== alvo.jogadorId) lista.push({
          acao: { tipo: "ATACAR", tituloId: alvo.id, permissao, vendedorId: ataque.vendedorId, nivel: ataque.nivel },
          alvo, variante: ataque.nivel / 5,
        });
      }
    }
    if (alvo.jogadorId === null || minhas.length >= 8 || minhas.some((ordem) => ordem.produto === "COTA" && ordem.tituloId === alvo.id)) continue;
    const minhasCotas = cotasDoTitulo(alvo)[jogador.id] ?? 0;
    for (const lado of ["COMPRA", "VENDA"] as const) {
      const referencia = referenciaOrdem(jogo, { produto: "COTA", lado, tituloId: alvo.id, precoCentavos: 1, quantidade: 1 }, mercado, titulos);
      if (!referencia || referencia > limiteValorCentavos) continue;
      const maximo = lado === "VENDA" ? Math.max(0, minhasCotas - cotasAnunciadas(jogo, alvo.id, jogador.id) -
        (alvo.jogadorId === jogador.id && geografico(alvo) ? 1 : 0)) : Math.min(1000 - minhasCotas, Math.floor(saldo / referencia));
      const acesso = lado === "COMPRA" && companhiasComCompraDireta.has(subtipo(alvo)!) &&
        !podeAcessarBalcao(alvo, jogador.id, jogo.configuracao) ? (jogo.configuracao?.cotasParaBalcao ?? 100) - minhasCotas : 0;
      const loteMenor = acesso > 0 && acesso <= maximo ? acesso : Math.ceil(maximo * .1);
      for (const quantidade of new Set([loteMenor, maximo])) {
        if (quantidade < 1) continue;
        lista.push({ acao: { tipo: "ORDEM", oferta: { produto: "COTA", lado, tituloId: alvo.id, precoCentavos: referencia,
          quantidade, acompanharReferencia: true } }, alvo, preco: referencia * quantidade, quantidade, variante: lado === "VENDA" ? -1 : 1 });
      }
    }
  }
  if (principalNecessario > 0 && minhas.length < 8 && !minhas.some(o => o.produto === "EMPRESTIMO" && o.lado === "COMPRA")) {
    const jurosEmprestimoPercentual = mercado.juros * 100;
    lista.push({
      acao: { tipo: "ORDEM", oferta: { produto: "EMPRESTIMO", lado: "COMPRA", precoCentavos: 0,
        quantidade: 1, adicional: principalNecessario, jurosEmprestimoPercentual } },
      preco: principalNecessario, variante: 2 + jurosEmprestimoPercentual / 100,
    });
  }
  for (const divida of carteira.dividas) {
    const limite = limitePagamentoBot(divida, carteira.saldoCentavos, caixa);
    if (limite < 1) continue;
    lista.push({ acao: { tipo: "PAGAR", credorId: divida.credorId, valorCentavos: Math.floor(limite),
      priorizarTaxa: divida.jurosEmprestimoPercentual ?? null, priorizarRodada: divida.rodadaOrigem },
    preco: limite, variante: (divida.jurosEmprestimoPercentual ?? 0) / 100 });
  }
  return lista;
}

export const escala = (valor: number, base: number) => Math.sign(valor) * Math.log1p(Math.abs(valor) / base);
const subtipos = [undefined, "INICIO", "DETENCAO", "SEGURO", "TRANSPORTE", "COMBUSTIVEL", "CONSTRUCAO",
  "MATERIAIS", "DEFESA", "ATAQUE", "AVIACAO", "BENEFICIO_SOCIAL"] as const;

export function descrever(ctx: ContextoPartida, lista: readonly Opcao[], vizinhos: ReadonlyMap<number, readonly Titulo[]>) {
  const { jogo, jogador } = ctx;
  const mercado = economia(jogo);
  const base = Math.max(1, jogo.configuracao?.saldoInicialCentavos ?? 150_000);
  const atributos = new Map<Titulo, number[]>();
  return lista.map(({ acao, alvo, preco, quantidade, variante }) => {
    let titulo = alvo && atributos.get(alvo);
    if (alvo && !titulo) {
      const adjacentes = vizinhos.get(alvo.id) ?? [];
      titulo = [subtipos.indexOf(subtipo(alvo)), escala(patrimonioTitulo(alvo, mercado), base),
        escala(alvo.taxaCentavos ?? 0, base), escala(alvo.casas, 5), escala(alvo.defesas, 5),
        Number(alvo.jogadorId === jogador.id), Number(alvo.jogadorId === null),
        (cotasDoTitulo(alvo)[jogador.id] ?? 0) / 1000,
        escala(alvo.historico?.chegadas ?? 0, 10), adjacentes.length / 4,
        adjacentes.filter((vizinho) => vizinho.jogadorId === jogador.id).length / 4,
        adjacentes.filter((vizinho) => vizinho.jogadorId === alvo.jogadorId && alvo.jogadorId !== null).length / 4,
        Number(alvo === jogo.titulos[jogador.partida!.posicao]), (alvo.nivel ?? 0) / 5];
      atributos.set(alvo, titulo);
    }
    return [tipos.indexOf(acao.tipo as typeof tipos[number]), escala(preco ?? 0, base), escala(quantidade ?? 0, 100),
      variante ?? 0, Number(alvo !== undefined), ...(titulo ?? Array<number>(14).fill(0))];
  });
}

export function opcoesHibridas(ctx: ContextoPartida, lista: Opcao[],
  { rotaEconomica, opcoesEmLote, variasOpcoes, reservado = 0, reserva = .15, horizonte, lotes = [1, 2, 3, 5] }: { rotaEconomica: boolean; opcoesEmLote: boolean; variasOpcoes: boolean; reservado?: number; reserva?: number; horizonte?: number; lotes?: readonly number[] }): Opcao[] {
  const { jogo } = ctx;
  const caixa = Math.max(0, orcamentoDeInvestimento(ctx, economia(jogo), reserva * saldoInicialDaPartida(jogo.configuracao)) - reservado);
  if (rotaEconomica && jogo.turno?.fase === "CAMINHO") return [{ acao: rotaPorValorEsperado(ctx, caixa) }];
  if (!lista.some(({ acao }) => acao.tipo === "CONSTRUIR")) return lista;

  const escolhas = avaliarObras(ctx, economia(jogo), caixa, opcoesEmLote ? { lotes, horizonte } : undefined)
    .slice(0, variasOpcoes ? 3 : 1);
  if (!opcoesEmLote && !variasOpcoes) {
    const obra = escolhas[0]?.acao;
    return lista.filter(({ acao }) => acao.tipo !== "CONSTRUIR" ||
      (acao.tituloId === obra?.tituloId && acao.nivel === obra.nivel));
  }

  const titulos = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
  return [...lista.filter(({ acao }) => acao.tipo !== "CONSTRUIR"),
    ...escolhas.map(({ acao }) => ({ acao, alvo: titulos.get(acao.tituloId),
      quantidade: acao.quantidade, variante: (acao.nivel ?? 1) / 5 }))];
}

export function acaoEconomica(tipo: AcaoPartida["tipo"]): boolean {
  return !["DADO", "DADO_AJUSTADO", "DIRECAO", "ROLETA", "DECIDIR_AJUSTE", "ENCERRAR_TURNO"].includes(tipo);
}
