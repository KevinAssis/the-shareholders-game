import { adicionalConstrucao, bloqueiaCasasDoBancoPorCompanhia, contagemCasas, simularAtaque, ehNivelCasa, escolherBalcao, servicosDeCompanhia, type AcaoPartida } from "@core";
import { cobrar, pagar, podeFinanciarCompra, valorValido } from "../partida/carteira.ts";
import { alterarCasas, validarAumentoCasas } from "../construcoes.ts";
import { exigir, geografico, jogoDoJogador, subtipo, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { responderSeguro } from "../partida/seguro.ts";
import { alugarDadosNoBalcao, comprarDireitoNoBalcao, comprarDoBanco, comprarPassagemNoBalcao, comprarSeguroNoBalcao, comprarServicoNoBalcao } from "./balcao.ts";
import { pagarFianca } from "./detencao.ts";
import { observarEconomia } from "./auditoria.ts";
import { aluguel, corrigir, economia, FRACOES, taxaImposto } from "./economia.ts";
import { ajustarCustoDasObras, registrarInvestimento, registrarObra } from "./historicoTitulos.ts";
import { darLance } from "./leiloes.ts";
import { candidatarOlimpiadas } from "./olimpiadas.ts";
import { proporBot, votarBot } from "./participacaoBots.ts";
import { proporOperacao, responderOperacao } from "./operacao.ts";
import { encerrarTurno, proporVoto, votar } from "./governo.ts";
import { aceitarTroca, acompanharReferenciaDaOrdem, cancelarOrdem, negociar, publicarOrdem } from "./mercado.ts";
import { decidirAjuste, resolverCruzamento, rolar, turnoDe, voo } from "./movimento.ts";
import { pagarFornecedor } from "./transacoes.ts";
import { acoesDaVisita } from "./visita.ts";

export function executarAvancado(ctx: ContextoPartida, acao: AcaoPartida): void {
  const partida = jogoDoJogador(ctx.jogador);
  const aqui = ctx.jogo.titulos[partida.posicao];
  const mercado = economia(ctx.jogo);
  switch (acao?.tipo) {
    case "DADO": return rolar(ctx, undefined, undefined, acao.dadoAlugado);
    case "DADO_AJUSTADO":
      exigir(acao.produto === "MAIS_UM" || acao.produto === "MENOS_UM", "direito de movimento inválido");
      return rolar(ctx, undefined, acao.produtos ?? acao.produto, acao.dadoAlugado);
    case "DECIDIR_AJUSTE": return decidirAjuste(ctx, acao.usar, acao.ajuste);
    case "COMPRAR_DIREITO_BALCAO": return comprarDireitoNoBalcao(ctx, acao.companhiaId, acao.produto);
    case "PAGAR_FIANCA": {
      const turno = turnoDe(ctx, "DADO");
      pagarFianca(ctx);
      delete turno.visitaAnterior;
      return;
    }
    case "ROLETA": return resolverCruzamento(ctx);
    case "DIRECAO": return resolverCruzamento(ctx, acao.caminho);
    case "PROPOR_BOT": return proporBot(ctx, acao.proposta);
    case "VOTAR_BOT": return votarBot(ctx, acao.votoId, acao.aFavor);
    case "LANCE_LEILAO": return darLance(ctx, acao.tituloId, acao.valorCentavos);
    case "CANDIDATAR_OLIMPIADAS": return candidatarOlimpiadas(ctx, acao.tituloId, acao.lanceCentavos);
    case "PROPOR_OPERACAO": return proporOperacao(ctx, acao);
    case "RESPONDER_OPERACAO": return responderOperacao(ctx, acao.contratoId, acao.aceitar);
    case "ENCERRAR_TURNO": return encerrarTurno(ctx);
    case "VOAR": return voo(ctx, acao.tituloId);
    case "USAR_PASSAGEM":
      exigir(Number.isInteger(acao.passagem) && acao.passagem >= 0, "passagem inválida");
      return voo(ctx, acao.tituloId, acao.passagem);
    case "ORDEM": return publicarOrdem(ctx, acao.oferta);
    case "ACOMPANHAR_REFERENCIA": return acompanharReferenciaDaOrdem(ctx, acao.ordemId, acao.acompanhar);
    case "CANCELAR_ORDEM": return cancelarOrdem(ctx, acao.ordemId);
    case "ACEITAR_TROCA": return aceitarTroca(ctx, acao.ordemId);
    case "NEGOCIAR": return negociar(ctx, acao.ordemId, acao.quantidade, acao.tituloId, acao.jurosEmprestimoPercentual, acao.precoUnitarioConfirmado);
    case "VOTO": return acao.assunto === "REGRA" ? proporVoto(ctx, "REGRA", undefined, acao.regra)
      : proporVoto(ctx, acao.assunto, acao.multiplicador);
    case "VOTAR": return votar(ctx, acao.votoId, acao.aFavor);
    case "PAGAR": return pagar(ctx, acao.credorId, acao.valorCentavos, acao.priorizarTaxa, acao.priorizarRodada);
    case "ACEITAR_SEGURO": return responderSeguro(ctx, acao.ofertaId, true);
    case "RECUSAR_SEGURO": return responderSeguro(ctx, acao.ofertaId, false);
    case "COMPRAR_TITULO": {
      const visita = acoesDaVisita(ctx);
      const valor = visita?.precoTituloCentavos;
      exigir(valor !== undefined && (acao.tituloId === undefined || acao.tituloId === aqui.id), "título indisponível");
      exigir(valorValido(valor), "preço do título inválido");
      exigir(podeFinanciarCompra(ctx, valor), "saldo insuficiente");
      cobrar(ctx, null, valor, "Compra de título", "COMPRA_TITULO", aqui);
      aqui.jogadorId = ctx.jogador.id;
      aqui.cotas = { [ctx.jogador.id]: FRACOES };
      registrarInvestimento(ctx, aqui, valor + Math.round(valor * taxaImposto(ctx.jogo, "COMPRA_TITULO", aqui)));
      return;
    }
    case "ALUGAR_DADO": return alugarDadosNoBalcao(ctx, acao.companhiaId);
    case "COMPRAR_SERVICO_BALCAO": return comprarServicoNoBalcao(ctx, acao);
    case "COMPRAR_SEGURO_BALCAO": return comprarSeguroNoBalcao(ctx, acao.companhiaId, acao.modalidadeSeguro);
    case "COMPRAR_PASSAGEM_BALCAO": return comprarPassagemNoBalcao(ctx, acao);
    case "COMPRAR_DO_BANCO": return comprarDoBanco(ctx, acao);
    case "CONSTRUIR": {
      const alvo = tituloPorId(ctx.jogo, acao.tituloId);
      const { nivel = 1, quantidade = 1 } = acao;
      exigir(geografico(alvo) && alvo.jogadorId === ctx.jogador.id, "propriedade indisponível");
      exigir(ehNivelCasa(nivel), "nível de construção inválido");
      validarAumentoCasas(alvo, quantidade);
      const construtoras = ctx.jogo.titulos.filter((t) => subtipo(t) === "CONSTRUCAO" && t.nivel === nivel);
      const propria = escolherBalcao(construtoras, ctx.jogador.id, ctx.jogo.configuracao);
      if (propria) {
        return comprarDoBanco(ctx, { tipo: "COMPRAR_DO_BANCO", produto: "CASA", companhiaId: propria.id,
          tituloId: alvo.id, quantidade });
      }
      const controlada = construtoras.find((item) => item.jogadorId !== null);
      exigir(!controlada || !bloqueiaCasasDoBancoPorCompanhia(ctx.jogo.configuracao),
        "negocie esse nível com a construtora no mercado ou no balcão");
      const construtora = controlada ?? construtoras[0];
      const valor = corrigir((ctx.jogo.configuracao?.percentualCasa === undefined ? construtora?.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao : 0) +
        (ctx.jogo.configuracao?.percentualCasa === undefined ? adicionalConstrucao(alvo.valorCentavos, nivel) :
          alvo.valorCentavos * ctx.jogo.configuracao.percentualCasa / 100 * nivel), mercado) * quantidade;
      exigir(valor === 0 || valorValido(valor), "valor inválido");
      const registrar = observarEconomia(ctx, mercado);
      const aluguelAntesCentavos = registrar && aluguel(ctx.jogo, alvo, mercado);
      pagarFornecedor(ctx, construtora, valor, "Construção pelo banco", "CONSTRUCAO_BANCO", { exigirSaldo: true });
      alterarCasas(alvo, nivel, quantidade);
      registrarObra(ctx, alvo, nivel, quantidade, valor, mercado.indice);
      registrar?.({ tipo: "SERVICO", produto: "CASA", via: "BANCO", tituloId: alvo.id, companhiaId: construtora?.id,
        nivel, quantidade, precoBrutoCentavos: valor, casasAntes: alvo.casas - quantidade, casasDepois: alvo.casas,
        aluguelAntesCentavos, aluguelDepoisCentavos: aluguel(ctx.jogo, alvo, mercado) });
      return;
    }
    case "ATACAR": {
      const alvo = tituloPorId(ctx.jogo, acao.tituloId);
      const quantidade = acao.quantidade ?? 1;
      const primeira = partida.ataques[acao.permissao];
      exigir(Number.isInteger(acao.permissao) && acao.permissao >= 0 && Number.isInteger(quantidade) && quantidade > 0 &&
        primeira?.vendedorId === acao.vendedorId && primeira?.nivel === acao.nivel, "permissão inválida");
      exigir(geografico(alvo) && alvo.jogadorId !== null && alvo.jogadorId !== ctx.jogador.id &&
        (alvo.casas > 0 || alvo.defesas > 0), "propriedade indisponível");
      const indices = acao.porNivel ? partida.ataques.flatMap((ataque, i) =>
        ataque.nivel === acao.nivel && ataque.vendedorId !== alvo.jogadorId ? [i] : []).slice(0, quantidade) :
        Array.from({ length: quantidade }, (_, i) => acao.permissao + i);
      const lote = indices.map((i) => partida.ataques[i]).filter((ataque) => ataque !== undefined);
      exigir(lote.length === quantidade && lote.every((ataque) => ataque.vendedorId !== alvo.jogadorId),
        "uma das permissões foi vendida pelo proprietário do alvo");
      const resultado = simularAtaque(alvo, lote, ctx.jogo.configuracao);
      exigir(!resultado.bloqueado, "ataque de nível inferior à proteção");
      const antes = contagemCasas(alvo).slice();
      for (const indice of indices.reverse()) partida.ataques.splice(indice, 1);
      alvo.defesasPorNivel = resultado.defesas;
      alvo.defesas = resultado.defesas.reduce((s, n) => s + n, 0);
      alvo.casasPorNivel = resultado.casas;
      alvo.casas = resultado.casas.reduce((s, n) => s + n, 0);
      ajustarCustoDasObras(alvo, antes);
      return;
    }
    case "DEFENDER": return comprarDoBanco(ctx, { tipo: "COMPRAR_DO_BANCO", produto: "DEFESA",
      companhiaId: acao.companhiaId, tituloId: acao.tituloId, quantidade: 1 });
    case "COMPRAR_ATAQUE": exigir(false, "compre este produto no mercado");
    default: exigir(false, "ação desconhecida");
  }
}
