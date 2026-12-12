import { contagemCasas, cotasDoTitulo, cotasPorTitulo, podeComprarDaCompanhia, servicosDeCompanhia, type AcaoPartida,
  type Economia, type Titulo } from "@core";
import { destruirCasas } from "../construcoes.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, corrigir, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { acoesDaVisita } from "./visita.ts";

function pontuarAlvo(ctx: ContextoPartida, mercado: Economia, alvo: Titulo, quantidade: number): number {
  const nosso = (cotasDoTitulo(alvo)[ctx.jogador.id] ?? 0) / cotasPorTitulo;
  const dono = (cotasDoTitulo(alvo)[alvo.jogadorId!] ?? 0) / cotasPorTitulo;
  const vantagem = dono - nosso;
  if (vantagem <= 0 || !alvo.casas) return 0;
  const projetado = { ...alvo };
  destruirCasas(projetado, quantidade);
  const visitas = alvo.historico?.chegadas ?? 0;
  const peso = (visitas + 3) / ((ctx.jogo.turno?.rodada ?? 1) + 8);
  const compraEvitada = (aluguel(ctx.jogo, alvo, mercado) - aluguel(ctx.jogo, projetado, mercado)) * peso;
  const perdaPatrimonial = patrimonioTitulo(alvo, mercado) - patrimonioTitulo(projetado, mercado);
  // Uma defesa exige uma ação anterior antes que as casas possam ser atingidas.
  return (compraEvitada + perdaPatrimonial) * vantagem / (1 + alvo.defesas * 2);
}

export function taticasDoBot(ctx: ContextoPartida, mercado: Economia, disponivel: number, comprar: boolean): AcaoPartida | undefined {
  const { jogo, jogador, carteira } = ctx;
  const alvos = jogo.titulos.filter((titulo) => titulo.jogadorId !== null && titulo.jogadorId !== jogador.id && geografico(titulo) && titulo.casas > 0);
  if (!alvos.length) return;
  let melhor: { acao: AcaoPartida; ganho: number } | undefined;
  if (!comprar) {
    for (const alvo of alvos) {
      for (let i = 0; i < carteira.ataques.length; i++) {
        const permissao = carteira.ataques[i];
        if (permissao.vendedorId === alvo.jogadorId) continue;
        let quantidade = 1;
        if (!alvo.defesas) {
          while (quantidade < Math.min(3, alvo.casas) && carteira.ataques[i + quantidade] &&
            carteira.ataques[i + quantidade].vendedorId !== alvo.jogadorId) quantidade++;
        }
        const ganho = pontuarAlvo(ctx, mercado, alvo, quantidade);
        if (ganho > (melhor?.ganho ?? 0)) melhor = { ganho, acao: { tipo: "ATACAR", tituloId: alvo.id,
          permissao: i, vendedorId: permissao.vendedorId, nivel: permissao.nivel, quantidade } };
      }
    }
    return melhor?.acao;
  }

  if (carteira.ataques.length) return;
  const local = acoesDaVisita(ctx);
  for (const companhia of jogo.titulos) {
    if (subtipo(companhia) !== "ATAQUE") continue;
    const banco = podeComprarDaCompanhia(companhia, jogador.id);
    if (!banco && (local?.balcao !== "ATAQUE" || local.tituloId !== companhia.id)) continue;
    const tarifa = corrigir(companhia.taxaCentavos ?? servicosDeCompanhia.ATAQUE.tarifaPadrao, mercado)
      * (1 + taxaImposto(jogo, "ATAQUE", companhia));
    for (const alvo of alvos) {
      if (!banco && alvo.jogadorId === (companhia.operadorId ?? companhia.jogadorId)) continue;
      const limite = Math.min(3, contagemCasas(alvo).reduce((soma, quantidade) => soma + quantidade, 0));
      for (let quantidade = 1; quantidade <= (alvo.defesas ? 1 : limite); quantidade++) {
        const custo = quantidade * tarifa;
        if (custo > disponivel) continue;
        const ganho = pontuarAlvo(ctx, mercado, alvo, quantidade) - custo * 2;
        if (ganho > (melhor?.ganho ?? 0)) melhor = { ganho, acao: {
          tipo: banco ? "COMPRAR_DO_BANCO" : "COMPRAR_SERVICO_BALCAO", produto: "ATAQUE", quantidade, companhiaId: companhia.id,
        } };
      }
    }
  }
  return melhor?.acao;
}
