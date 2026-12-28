import { bloqueiaCasasDoBancoPorCompanhia, companhiasComCompraDireta, ehNivelCasa, podeAcessarBalcao,
  precoServicoCompanhia, saldoInicialDaPartida, servicosDeCompanhia, seguroDoBanco, type Economia, type Titulo } from "@core";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, cotas, corrigir, FRACOES } from "./economia.ts";
import { valorDoAcessoADados, valorDoAcessoAVoo } from "./rotaBot.ts";
import { ganhoComConstrutora } from "./retornoBot.ts";
import { oportunidades } from "./taticaBot.ts";

export function cotasParaAbrirBalcao({ jogo, jogador }: ContextoPartida, titulo: Titulo) {
  const minimo = jogo.configuracao?.cotasParaBalcao ?? 100;
  return minimo > 0 && companhiasComCompraDireta.has(subtipo(titulo)!) && !podeAcessarBalcao(titulo, jogador.id, jogo.configuracao)
    ? minimo - (cotas(titulo)[jogador.id] ?? 0) : 0;
}

export function cotasParaManterBalcao({ jogo }: ContextoPartida, titulo: Titulo, id: number) {
  return companhiasComCompraDireta.has(subtipo(titulo)!) && (cotas(titulo)[id] ?? 0) >= (jogo.configuracao?.cotasParaBalcao ?? 100)
    ? jogo.configuracao?.cotasParaBalcao ?? 100 : 0;
}

export function estimarAcessoBalcao(ctx: ContextoPartida, mercado: Economia, disponivel: number, horizonte: number) {
  const { jogo, jogador } = ctx;
  const inicial = saldoInicialDaPartida(jogo.configuracao);
  const valores = new Map<number, number>();
  function valor(titulo: Titulo) {
    if (horizonte <= 1 || titulo.jogadorId === null || !cotasParaAbrirBalcao(ctx, titulo)) return 0;
    const tipo = subtipo(titulo);
    const nivel = ehNivelCasa(titulo.nivel) ? titulo.nivel : 1;
    if (tipo === "COMBUSTIVEL") return valorDoAcessoADados(ctx, titulo, disponivel) * Math.min(4, horizonte / 2);
    const equivalente = jogo.titulos.some(t => t !== titulo && subtipo(t) === tipo && t.nivel === titulo.nivel &&
      podeAcessarBalcao(t, jogador.id, jogo.configuracao));
    if (equivalente) return 0;
    if (tipo === "AVIACAO") return valorDoAcessoAVoo(ctx, titulo, disponivel, horizonte);
    if (tipo === "CONSTRUCAO" && bloqueiaCasasDoBancoPorCompanhia(jogo.configuracao))
      return ganhoComConstrutora(ctx, mercado, titulo, disponivel, horizonte) * 1.5;
    if (tipo === "DEFESA" || tipo === "ATAQUE") {
      let ganho = 0;
      const tarifa = corrigir(titulo.taxaCentavos ?? servicosDeCompanhia[tipo].tarifaPadrao, mercado);
      for (const opcao of oportunidades(ctx, mercado, tipo, nivel, titulo.operadorId ?? titulo.jogadorId, 8, true)) {
        const alvo = opcao.tituloId === undefined ? undefined : jogo.titulos.find(t => t.id === opcao.tituloId);
        const custo = precoServicoCompanhia(tipo, tarifa, mercado.indice, nivel, alvo?.valorCentavos ?? 0, true, jogo.configuracao)
          .precoUnitario * opcao.quantidade;
        if (custo <= disponivel) ganho = Math.max(ganho, opcao.valor - custo);
      }
      return ganho * .5;
    }
    if (tipo === "SEGURO") {
      const cotacao = seguroDoBanco(titulo.taxaCentavos, mercado.indice);
      const total = jogo.titulos.reduce((s, t) => s + (geografico(t) && t.jogadorId !== null && t.jogadorId !== jogador.id
        ? Math.min(aluguel(jogo, t, mercado) * (1 - (cotas(t)[jogador.id] ?? 0) / FRACOES), cotacao.coberturaCentavos) : 0), 0);
      return Math.max(0, total / jogo.titulos.length - cotacao.premioCentavos) * Math.min(3, horizonte);
    }
    return 0;
  }
  return (titulo: Titulo) => {
    if (!valores.has(titulo.id)) valores.set(titulo.id, Math.min(inicial * .18, disponivel * .25, valor(titulo)));
    return valores.get(titulo.id)!;
  };
}
