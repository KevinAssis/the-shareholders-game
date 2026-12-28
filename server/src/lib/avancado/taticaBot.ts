import { orcamentoDeInvestimento } from "./adaptacaoBot.ts";
import { precoServicoCompanhia, ehNivelCasa, podeAcessarBalcao, simularAtaque, cotasDoTitulo, cotasPorTitulo, podeComprarDaCompanhia, servicosDeCompanhia, type AcaoPartida,
  valorLoteMercado, type Economia, type NivelCasa, type Titulo } from "@core";
import { adicionarDefesas } from "../construcoes.ts";
import { compraPropriaVaiAoBanco, orcarFornecedor } from "./transacoes.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { aluguel, corrigir, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { ordemVisivel, podeNegociar, precoOrdem } from "./mercado.ts";
import { acoesDaVisita } from "./visita.ts";

function pontuarAlvo(ctx: ContextoPartida, mercado: Economia, alvo: Titulo, ataques: { nivel: number }[]): number {
  const nosso = (cotasDoTitulo(alvo)[ctx.jogador.id] ?? 0) / cotasPorTitulo;
  const dono = (cotasDoTitulo(alvo)[alvo.jogadorId!] ?? 0) / cotasPorTitulo;
  const vantagem = dono - nosso;
  if (vantagem <= 0 || !alvo.casas) return 0;
  return dano(ctx, mercado, alvo, ataques) * vantagem;
}

function dano(ctx: ContextoPartida, mercado: Economia, alvo: Titulo, ataques: { nivel: number }[]) {
  const { bloqueado, casas, defesas } = simularAtaque(alvo, ataques, ctx.jogo.configuracao);
  if (bloqueado) return 0;
  const projetado = { ...alvo, casasPorNivel: casas, defesasPorNivel: defesas,
    casas: casas.reduce((s, n) => s + n, 0), defesas: defesas.reduce((s, n) => s + n, 0) };
  if (projetado.casas === alvo.casas && projetado.defesas === alvo.defesas) return 0;
  const visitas = alvo.historico?.chegadas ?? 0;
  const peso = (visitas + 3) / ((ctx.jogo.turno?.rodada ?? 1) + 8);
  const compraEvitada = (aluguel(ctx.jogo, alvo, mercado) - aluguel(ctx.jogo, projetado, mercado)) * peso;
  const perdaPatrimonial = patrimonioTitulo(alvo, mercado) - patrimonioTitulo(projetado, mercado);
  return compraEvitada + perdaPatrimonial;
}

export function taticasDoBot(ctx: ContextoPartida, mercado: Economia, disponivel: number, comprar: boolean) {
  return avaliarTatica(ctx, mercado, disponivel, comprar)?.acao;
}

export function avaliarTatica(ctx: ContextoPartida, mercado: Economia, disponivel: number, comprar: boolean, lider?: number) {
  const { jogo, jogador, carteira } = ctx;
  const alvos = jogo.titulos.filter((titulo) => titulo.jogadorId !== null && titulo.jogadorId !== jogador.id && geografico(titulo) && titulo.casas > 0);
  if (!comprar && !carteira.ataques.length) return;
  let melhor: { acao: AcaoPartida; ganho: number } | undefined;
  if (!comprar) {
    for (const alvo of alvos) {
      const niveis = new Set<number>();
      for (const [permissao, ataque] of carteira.ataques.entries()) {
        if (ataque.vendedorId === alvo.jogadorId || niveis.has(ataque.nivel)) continue;
        niveis.add(ataque.nivel);
        const lote = carteira.ataques.filter(a => a.nivel === ataque.nivel && a.vendedorId !== alvo.jogadorId);
        // Menor lote do nível que produz o mesmo efeito que usar todo o estoque.
        const ganho = pontuarAlvo(ctx, mercado, alvo, lote) * (alvo.jogadorId === lider ? 1.6 : 1);
        if (ganho <= (melhor?.ganho ?? 0)) continue;
        let min = 1, max = lote.length;
        while (min < max) {
          const meio = Math.floor((min + max) / 2);
          if (pontuarAlvo(ctx, mercado, alvo, lote.slice(0, meio)) * (alvo.jogadorId === lider ? 1.6 : 1) >= ganho) max = meio;
          else min = meio + 1;
        }
        melhor = { ganho, acao: { tipo: "ATACAR", tituloId: alvo.id, permissao,
          vendedorId: ataque.vendedorId, nivel: ataque.nivel, quantidade: min, porNivel: true } };
      }
    }
    return melhor;
  }

  return melhorServico(ctx, mercado, disponivel, jogador.id, undefined, lider);
}

type ProdutoTatico = "ATAQUE" | "DEFESA";

export function* oportunidades(ctx: ContextoPartida, mercado: Economia, produto: ProdutoTatico, nivel: NivelCasa,
  vendedor: number | null, limite: number, estoque: boolean) {
  const { jogo, jogador } = ctx;
  for (const alvo of jogo.titulos) {
    if (!alvo.casas || !geografico(alvo) || alvo.jogadorId === null) continue;
    if (produto === "DEFESA") {
      if (alvo.jogadorId !== jogador.id) continue;
      const protegido = { ...alvo };
      adicionarDefesas(protegido, nivel, 1);
      let evitado = 0;
      const ameacas = new Set(jogo.titulos.filter(t => subtipo(t) === "ATAQUE").map(t => t.nivel ?? 1));
      for (const risco of ameacas) {
        for (const quantidade of [1, 2, 4, 8]) {
          const lote = Array.from({ length: quantidade }, () => ({ nivel: risco }));
          const antes = dano(ctx, mercado, alvo, lote);
          const depois = dano(ctx, mercado, protegido, lote);
          evitado = Math.max(evitado, (antes - depois) / quantidade);
        }
      }
      const valor = evitado * (cotasDoTitulo(alvo)[jogador.id] ?? 0) / cotasPorTitulo * .25;
      if (valor > 0) yield { valor, quantidade: 1, tituloId: alvo.id };
    } else {
      if (alvo.jogadorId === jogador.id || alvo.jogadorId === vendedor) continue;
      const lote = estoque ? ctx.carteira.ataques.filter(a => a.nivel === nivel && a.vendedorId !== alvo.jogadorId) : [];
      const antes = lote.length ? pontuarAlvo(ctx, mercado, alvo, lote) : 0;
      for (let quantidade = 1; quantidade <= Math.min(8, limite); quantidade++) {
        lote.push({ nivel, vendedorId: vendedor });
        const valor = (pontuarAlvo(ctx, mercado, alvo, lote) - antes) / 2;
        if (valor > 0) yield { valor, quantidade, tituloId: undefined };
      }
    }
  }
}

function melhorServico(ctx: ContextoPartida, mercado: Economia, disponivel: number, observador = ctx.jogador.id,
  apenas?: ProdutoTatico, lider?: number) {
  const { jogo, jogador } = ctx;
  let melhor: { acao: AcaoPartida; ganho: number } | undefined;
  const local = acoesDaVisita(ctx);
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  for (const companhia of jogo.titulos) {
    const produto = subtipo(companhia);
    if ((produto !== "ATAQUE" && produto !== "DEFESA") || (apenas && apenas !== produto)) continue;
    const banco = podeAcessarBalcao(companhia, jogador.id, jogo.configuracao);
    const avaliar = (preco: number, vendedor: number | null, limite: number, ordemId?: number) => {
      for (const { valor, quantidade, tituloId } of oportunidades(ctx, mercado, produto, ehNivelCasa(companhia.nivel) ? companhia.nivel : 1,
        vendedor, limite, observador === jogador.id)) {
        const imovel = tituloId === undefined ? undefined : titulos.get(tituloId);
        const { precoUnitario } = precoServicoCompanhia(produto, preco, mercado.indice,
          ehNivelCasa(companhia.nivel) ? companhia.nivel : 1, imovel?.valorCentavos ?? 0, ordemId === undefined, jogo.configuracao);
        const total = valorLoteMercado(precoUnitario, quantidade);
        const custo = ordemId === undefined && compraPropriaVaiAoBanco(companhia, jogador.id)
          ? total + Math.round(total * taxaImposto(jogo, produto, companhia))
          : orcarFornecedor(ctx, companhia, total, "", produto).custo;
        const ganho = valor - custo * (lider !== undefined && vendedor === lider ? 1.5 : 1);
        if (custo > disponivel || ganho <= (melhor?.ganho ?? 0)) continue;
        const acao: AcaoPartida = ordemId !== undefined ? { tipo: "NEGOCIAR", ordemId, quantidade, tituloId } :
          { tipo: banco ? "COMPRAR_DO_BANCO" : "COMPRAR_SERVICO_BALCAO", produto, quantidade, companhiaId: companhia.id, tituloId };
        melhor = { ganho, acao };
      }
    };
    if (banco || (local?.balcao === produto && local.tituloId === companhia.id)) {
      const vendedor = podeComprarDaCompanhia(companhia, jogador.id) ? null : companhia.operadorId ?? companhia.jogadorId;
      avaliar(corrigir(companhia.taxaCentavos ?? servicosDeCompanhia[produto].tarifaPadrao, mercado), vendedor, 8);
    }
    for (const ordem of jogo.ordens ?? []) {
      if (ordem.produto !== produto || ordem.lado !== "VENDA" || ordem.companhiaId !== companhia.id ||
        ordem.tituloId !== undefined || !ordemVisivel(ordem, jogador.id) || !ordemVisivel(ordem, observador)) continue;
      const imoveis = produto === "DEFESA" ? jogo.titulos.filter(t => t.jogadorId === jogador.id && geografico(t)) : [];
      if (!podeNegociar(ctx, ordem, imoveis, mercado, titulos)) continue;
      avaliar(precoOrdem(jogo, ordem, mercado, titulos), ordem.autorId, ordem.quantidade, ordem.id);
    }
  }
  return melhor;
}

// O vendedor só usa o tabuleiro e as alternativas visíveis, sem consultar o estoque do rival.
export function demandaTatica(comprador: ContextoPartida, mercado: Economia, produto: ProdutoTatico, nivel: NivelCasa,
  vendedor: number) {
  const caixa = orcamentoDeInvestimento(comprador, mercado, 0);
  const alternativa = melhorServico(comprador, mercado, caixa, vendedor, produto)?.ganho ?? 0;
  let melhor = { limite: 0, quantidade: 1 };
  for (const { valor, quantidade } of oportunidades(comprador, mercado, produto, nivel, vendedor, 8, false)) {
    const limite = Math.min(caixa, valor - alternativa);
    if (limite > melhor.limite) melhor = { limite, quantidade };
  }
  return melhor;
}
