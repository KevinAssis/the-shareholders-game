import { observarParceiro, precoAceitavel } from "./adaptacaoBot.ts";
import { adicionalConstrucao, ehNivelCasa, precoServicoCompanhia, limiteValorCentavos, podeAcessarBalcao, quemOpera, servicosDeCompanhia,
  valorLoteMercado, type AcaoPartida, type Economia, type Titulo } from "@core";
import { subtipo, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, taxaImposto } from "./economia.ts";
import { ordemVisivel, precoOrdem } from "./mercado.ts";
import { orcamentosConstrucao, valoresBrutos } from "./retornoBot.ts";
import { compraPropriaVaiAoBanco, contextoPara, orcarFornecedor } from "./transacoes.ts";
import { demandaTatica } from "./taticaBot.ts";
import { acoesDaVisita } from "./visita.ts";

function custo(ctx: ContextoPartida, empresa: Titulo | undefined, valor: number, via: "BANCO" | "BALCAO" | "MERCADO") {
  const tipo = `CONSTRUCAO_${via}` as const;
  if (via === "BALCAO" && empresa && compraPropriaVaiAoBanco(empresa, ctx.jogador.id))
    return valor + Math.round(valor * taxaImposto(ctx.jogo, tipo, empresa));
  return orcarFornecedor(ctx, empresa, valor, "", tipo).custo;
}

// Compara uma casa de cada nível na mesma cidade. Só usa ofertas visíveis aos dois lados.
function* alternativas(ctx: ContextoPartida, mercado: Economia, observador: number, caixa: number) {
  const { jogo, jogador } = ctx;
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  const banco = orcamentosConstrucao(ctx);
  const visita = acoesDaVisita(ctx);
  const balcoes = jogo.titulos.filter(t => subtipo(t) === "CONSTRUCAO" &&
    (t.id === visita?.tituloId || podeAcessarBalcao(t, jogador.id, jogo.configuracao)));
  const vendas = (jogo.ordens ?? []).filter(o => o.produto === "CASA" && o.lado === "VENDA" &&
    o.autorId !== jogador.id && (observador === jogador.id || o.autorId !== observador) &&
    ordemVisivel(o, jogador.id) && ordemVisivel(o, observador));
  const obras = valoresBrutos(ctx, mercado);
  const melhores = new Map<number, { lucro: number; acao?: AcaoPartida }>();
  for (const { acao, beneficio } of obras) {
    const alvo = titulos.get(acao.tituloId)!;
    const nivel = acao.nivel!;
    const preco = (tarifa: number, balcao: boolean) => precoServicoCompanhia("CASA", tarifa, mercado.indice,
      nivel, alvo.valorCentavos, balcao, jogo.configuracao).precoUnitario;
    const comparar = (preco: number, compra?: AcaoPartida) => {
      const lucro = beneficio - preco * 1.1;
      if (preco <= caixa && lucro > (melhores.get(alvo.id)?.lucro ?? 0))
        melhores.set(alvo.id, { lucro, acao: compra });
    };
    const opcao = banco.find(o => o.nivel === nivel);
    if (opcao && !opcao.balcao) {
      const valor = jogo.configuracao?.percentualCasa === undefined
        ? corrigir(opcao.tarifa + adicionalConstrucao(alvo.valorCentavos, nivel), mercado)
        : preco(0, true);
      comparar(custo(ctx, opcao.fornecedora, valor, "BANCO"));
    }
    for (const empresa of balcoes) {
      if (empresa.nivel !== nivel) continue;
      const tarifa = corrigir(empresa.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao, mercado);
      comparar(custo(ctx, empresa, preco(tarifa, true), "BALCAO"));
    }
    for (const ordem of vendas) {
      const empresa = titulos.get(ordem.companhiaId!);
      if (!empresa || empresa.nivel !== nivel || quemOpera(empresa) !== ordem.autorId ||
        (ordem.tituloId !== undefined && ordem.tituloId !== alvo.id)) continue;
      const valor = valorLoteMercado(preco(precoOrdem(jogo, ordem, mercado, titulos), false), 1);
      comparar(custo(ctx, empresa, valor, "MERCADO"), { tipo: "NEGOCIAR", ordemId: ordem.id, tituloId: alvo.id, quantidade: 1 });
    }
  }
  for (const obra of obras) {
    const alvo = titulos.get(obra.acao.tituloId)!;
    yield { alvo, nivel: obra.acao.nivel!, beneficio: obra.beneficio, melhor: melhores.get(alvo.id) };
  }
}

export function melhorObraMercado(ctx: ContextoPartida, mercado: Economia, caixa: number) {
  if (caixa <= 0 || !ctx.jogo.ordens?.some(o => o.produto === "CASA" && o.lado === "VENDA" &&
    o.autorId !== ctx.jogador.id && ordemVisivel(o, ctx.jogador.id))) return;
  let melhorCompra: { lucro: number; acao?: AcaoPartida } | undefined;
  for (const { melhor } of alternativas(ctx, mercado, ctx.jogador.id, caixa))
    if (melhor && melhor.lucro > (melhorCompra?.lucro ?? 0)) melhorCompra = melhor;
  return melhorCompra;
}

export function comprarObra(ctx: ContextoPartida, mercado: Economia, caixa: number) {
  return melhorObraMercado(ctx, mercado, caixa)?.acao;
}

export function anunciarServico(ctx: ContextoPartida, mercado: Economia): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const rodada = jogo.turno!.rodada;
  const abertas = (jogo.ordens ?? []).filter(o => o.autorId === jogador.id && o.lado === "VENDA" &&
    (o.produto === "CASA" || o.produto === "ATAQUE" || o.produto === "DEFESA"));
  const antiga = abertas.find(o => rodada - (o.rodadaPublicacao ?? rodada) >= 3);
  if (antiga) return { tipo: "CANCELAR_ORDEM", ordemId: antiga.id };
  const minhas = jogo.titulos.filter(t => quemOpera(t) === jogador.id && !abertas.some(o => o.companhiaId === t.id)
    && jogo.precosBots?.[t.id]?.rodada !== rodada);
  const obras = minhas.filter(t => subtipo(t) === "CONSTRUCAO" && t.nivel);
  const agencias = minhas.filter(t => subtipo(t) === "ATAQUE" || subtipo(t) === "DEFESA");
  if (!obras.length && !agencias.length) return;
  let melhor: { receita: number; acao: AcaoPartida } | undefined;
  for (const rival of jogo.jogadores) {
    if (rival.id === jogador.id || !rival.partida || rival.partida.saldoCentavos <= 0) continue;
    const parceiro = jogador.bot === "ESTRATEGISTA" || jogador.bot === "NEGOCIADOR" ? observarParceiro(ctx, rival.id) : undefined;
    const comprador = contextoPara(ctx, rival.id, true);
    const caixa = rival.partida.saldoCentavos;
    function propor(empresa: Titulo, produto: "CASA" | "ATAQUE" | "DEFESA", limite: number, quantidade: number, adicional = 0) {
      if (limite <= 0) return;
      const transacao = produto === "CASA" ? "CONSTRUCAO_MERCADO" : produto;
      const orcar = (tarifa: number) => orcarFornecedor(comprador, empresa, (tarifa + adicional) * quantidade, "", transacao);
      // Inverte o orçamento com os impostos, abatimentos e repasses da partida.
      let min = 0, max = Math.min(Math.floor(limiteValorCentavos / quantidade) - adicional, Math.ceil(limite / quantidade));
      while (min < max) {
        const meio = Math.ceil((min + max) / 2);
        if (orcar(meio).custo < limite) min = meio;
        else max = meio - 1;
      }
      const operadores = new Set(jogo.titulos.filter(t => subtipo(t) === subtipo(empresa) &&
        t.nivel === empresa.nivel && quemOpera(t) !== null).map(quemOpera));
      const anterior = jogo.precosBots?.[empresa.id];
      const inicio = min * (.65 + .25 / operadores.size);
      const tentativa = anterior?.operadorId === jogador.id && rodada - anterior.rodada <= 8
        ? anterior.tarifaBase * mercado.indice * (anterior.vendeu ? 1.1 : .85) : inicio;
      const alvo = parceiro ? precoAceitavel(ctx, parceiro, empresa, tentativa, mercado.indice) : tentativa;
      const tarifa = Math.floor(Math.min(min, alvo));
      if (tarifa < 1 || tarifa / mercado.indice > limiteValorCentavos) return;
      const receita = orcar(tarifa).receitas.reduce((s, r) => s + (r.parcelas.find(([id]) => id === jogador.id)?.[1] ?? 0), 0);
      if (receita > (melhor?.receita ?? 0)) melhor = { receita, acao: { tipo: "ORDEM", oferta: {
        produto, lado: "VENDA", quantidade, companhiaId: empresa.id, precoCentavos: tarifa / mercado.indice,
      } } };
    }
    for (const empresa of agencias) {
      const produto = subtipo(empresa) === "ATAQUE" ? "ATAQUE" : "DEFESA";
      const { limite, quantidade } = demandaTatica(comprador, mercado, produto, ehNivelCasa(empresa.nivel) ? empresa.nivel : 1, jogador.id);
      propor(empresa, produto, limite, quantidade);
    }
    if (!obras.length) continue;
    for (const { alvo, nivel, beneficio, melhor: alternativa } of alternativas(comprador, mercado, jogador.id, caixa)) {
      const limite = Math.min(caixa, (beneficio - (alternativa?.lucro ?? 0)) / 1.1);
      const adicional = precoServicoCompanhia("CASA", 0, mercado.indice, nivel, alvo.valorCentavos,
        false, jogo.configuracao).precoUnitario;
      for (const empresa of obras) if (empresa.nivel === nivel) propor(empresa, "CASA", limite, 1, adicional);
    }
  }
  return melhor?.acao;
}
