import { podeAcessarBalcao, preverDestinosDado, seguroDoBanco, valorCobertoPeloSeguro, valorLoteMercado,
  type AcaoPartida, type ModalidadeSeguro, type Titulo } from "@core";
import { saldoDisponivel } from "../partida/carteira.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, cotas, economia, FRACOES, taxaImposto } from "./economia.ts";
import { ordemVisivel, podeNegociar, precoOrdem } from "./mercado.ts";
import { compraPropriaVaiAoBanco, parcelasDaReceita } from "./transacoes.ts";
import { acoesDaVisita } from "./visita.ts";

export function seguroParaProximaJogada(ctx: ContextoPartida, disponivel: number): AcaoPartida | undefined {
  const { jogo, jogador, carteira } = ctx;
  if (jogo.turno?.fase !== "DADO" || carteira.detido || jogo.turno.cumpriuDetencao || disponivel <= 0 ||
    jogo.seguros?.some(s => s.aceita && s.seguradoId === jogador.id)) return;

  const visita = acoesDaVisita(ctx);
  const local = jogo.titulos[jogador.partida!.posicao];
  const acesso = jogo.titulos.filter(t => subtipo(t) === "SEGURO" &&
    ((t === local && visita?.balcao === "SEGURO") || podeAcessarBalcao(t, jogador.id, jogo.configuracao)));
  const ofertas = (jogo.ordens ?? []).filter(o => o.produto === "SEGURO" && o.lado === "VENDA" &&
    o.autorId !== jogador.id && ordemVisivel(o, jogador.id));
  if (!acesso.length && !ofertas.length) return;

  const mercado = economia(jogo);
  const caixa = saldoDisponivel(ctx);
  const { posicao, posicaoAnterior, dado } = jogador.partida!;
  const previsao = preverDestinosDado(jogo.titulos, posicao, posicaoAnterior, jogador.id, dado || 6, 0,
    { duplas: jogo.turno.duplas });
  const riscos = previsao.destinosAposEscolhas.flatMap(({ posicao, probabilidade }) => {
    const titulo = jogo.titulos[posicao];
    if (!geografico(titulo) || titulo.jogadorId === null || titulo.jogadorId === jogador.id) return [];
    const aluguelBruto = aluguel(jogo, titulo, mercado);
    const fracao = 1 - (cotas(titulo)[jogador.id] ?? 0) / FRACOES;
    return [{ aluguelBruto, fracao, probabilidade }];
  });
  if (!riscos.length) return;

  let melhor: { acao: AcaoPartida; ganho: number } | undefined;
  function considerar(acao: AcaoPartida, custo: number, coberturaCentavos: number, modalidadeSeguro: ModalidadeSeguro,
    fracaoSeguradora = 0) {
    if (custo > disponivel) return;
    // A apólice é consumida no primeiro aluguel rival. Avalia a próxima
    // rolagem e dá valor adicional à redução de um déficit imediato.
    let ganho = -custo;
    for (const { aluguelBruto, fracao, probabilidade } of riscos) {
      const cobertura = valorCobertoPeloSeguro(aluguelBruto, { modalidadeSeguro, coberturaCentavos });
      const poupanca = cobertura * fracao * (1 - fracaoSeguradora);
      const deficitSem = Math.max(0, aluguelBruto * fracao - caixa);
      const deficitCom = Math.max(0, aluguelBruto * fracao - poupanca + custo - caixa);
      ganho += probabilidade * (poupanca + .5 * (deficitSem - deficitCom));
    }
    if (ganho > (melhor?.ganho ?? 0)) melhor = { acao, ganho };
  }

  function calcularCusto(empresa: Titulo, premio: number, direto: boolean) {
    const proprio = direto && compraPropriaVaiAoBanco(empresa, jogador.id)
      ? 0 : parcelasDaReceita(empresa, premio).get(jogador.id) ?? 0;
    const base = premio - proprio;
    return base + Math.round(base * taxaImposto(jogo, "PREMIO_SEGURO", empresa));
  }
  for (const companhia of acesso) {
    const { premioCentavos, coberturaCentavos } = seguroDoBanco(companhia.taxaCentavos, mercado.indice);
    const custo = calcularCusto(companhia, premioCentavos, true);
    for (const modalidadeSeguro of ["LIMITE", "EXCEDENTE"] as const) {
      const acao: AcaoPartida = companhia === local && visita?.balcao === "SEGURO"
        ? { tipo: "COMPRAR_SEGURO_BALCAO", companhiaId: companhia.id, modalidadeSeguro }
        : { tipo: "COMPRAR_DO_BANCO", produto: "SEGURO", companhiaId: companhia.id, modalidadeSeguro };
      considerar(acao, custo, coberturaCentavos, modalidadeSeguro);
    }
  }
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  for (const ordem of ofertas) {
    const companhia = titulos.get(ordem.companhiaId!);
    if (!companhia || !ordem.adicional || !podeNegociar(ctx, ordem, [], mercado, titulos)) continue;
    const premio = valorLoteMercado(precoOrdem(jogo, ordem, mercado, titulos), 1);
    considerar({ tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 }, calcularCusto(companhia, premio, false),
      ordem.adicional, ordem.modalidadeSeguro ?? "LIMITE", (cotas(companhia)[jogador.id] ?? 0) / FRACOES);
  }
  return melhor?.acao;
}
