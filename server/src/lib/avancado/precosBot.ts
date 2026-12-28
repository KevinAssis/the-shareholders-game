import { observarParceiro, orcamentoDeInvestimento, precoAceitavel } from "./adaptacaoBot.ts";
import { ehDireitoMovimento, tarifaDireitoMovimento, tarifaPadraoDados, adicionalConstrucao, ehNivelCasa, precoServicoCompanhia, limiteValorCentavos, podeAcessarBalcao, quemOpera, servicosDeCompanhia,
  valorLoteMercado, type AcaoPartida, type Economia, type NivelCasa, type Titulo } from "@core";
import { subtipo, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, taxaImposto } from "./economia.ts";
import { ordemVisivel, podeNegociar, precoOrdem } from "./mercado.ts";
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

const lotesDeObra = [1, 2, 5, 10];

// Compara o mesmo lote na cidade. Só usa ofertas visíveis aos dois lados.
function* alternativas(ctx: ContextoPartida, mercado: Economia, observador: number, caixa: number, lotes: number[],
  aceitaLote: (titulo: Titulo, nivel: NivelCasa, quantidade: number) => boolean) {
  const { jogo, jogador } = ctx;
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  const banco = orcamentosConstrucao(ctx);
  const visita = acoesDaVisita(ctx);
  const balcoes = jogo.titulos.filter(t => subtipo(t) === "CONSTRUCAO" &&
    (t.id === visita?.tituloId || podeAcessarBalcao(t, jogador.id, jogo.configuracao)));
  const vendas = (jogo.ordens ?? []).filter(o => o.produto === "CASA" && o.lado === "VENDA" &&
    o.autorId !== jogador.id && (observador === jogador.id || o.autorId !== observador) &&
    ordemVisivel(o, jogador.id) && ordemVisivel(o, observador));
  const obras = valoresBrutos(ctx, mercado, lotes).filter(({ acao }) =>
    aceitaLote(titulos.get(acao.tituloId)!, acao.nivel!, acao.quantidade ?? 1));
  const melhores = new Map<string, { lucro: number; acao?: AcaoPartida }>();
  for (const { acao, beneficio } of obras) {
    const alvo = titulos.get(acao.tituloId)!;
    const nivel = acao.nivel!;
    const quantidade = acao.quantidade ?? 1;
    const chave = `${alvo.id}:${quantidade}`;
    const preco = (tarifa: number, balcao: boolean) => precoServicoCompanhia("CASA", tarifa, mercado.indice,
      nivel, alvo.valorCentavos, balcao, jogo.configuracao).precoUnitario;
    const comparar = (preco: number, compra?: AcaoPartida) => {
      const lucro = beneficio - preco * 1.1;
      if (preco <= caixa && lucro > (melhores.get(chave)?.lucro ?? 0))
        melhores.set(chave, { lucro, acao: compra });
    };
    const opcao = banco.find(o => o.nivel === nivel);
    if (opcao && !opcao.balcao) {
      const valor = jogo.configuracao?.percentualCasa === undefined
        ? corrigir(opcao.tarifa + adicionalConstrucao(alvo.valorCentavos, nivel), mercado)
        : preco(0, true);
      comparar(custo(ctx, opcao.fornecedora, valorLoteMercado(valor, quantidade), "BANCO"));
    }
    for (const empresa of balcoes) {
      if (empresa.nivel !== nivel) continue;
      const tarifa = corrigir(empresa.taxaCentavos ?? servicosDeCompanhia.CASA.tarifaPadrao, mercado);
      comparar(custo(ctx, empresa, valorLoteMercado(preco(tarifa, true), quantidade), "BALCAO"));
    }
    for (const ordem of vendas) {
      const empresa = titulos.get(ordem.companhiaId!);
      if (ordem.quantidade < quantidade || !empresa || empresa.nivel !== nivel || quemOpera(empresa) !== ordem.autorId ||
        (ordem.tituloId !== undefined && ordem.tituloId !== alvo.id)) continue;
      const valor = valorLoteMercado(preco(precoOrdem(jogo, ordem, mercado, titulos), false), quantidade);
      comparar(custo(ctx, empresa, valor, "MERCADO"), { tipo: "NEGOCIAR", ordemId: ordem.id, tituloId: alvo.id, quantidade });
    }
  }
  for (const obra of obras) {
    const alvo = titulos.get(obra.acao.tituloId)!;
    const quantidade = obra.acao.quantidade ?? 1;
    yield { alvo, quantidade, nivel: obra.acao.nivel!, beneficio: obra.beneficio, melhor: melhores.get(`${alvo.id}:${quantidade}`) };
  }
}

export function melhorObraMercado(ctx: ContextoPartida, mercado: Economia, caixa: number) {
  if (caixa <= 0 || !ctx.jogo.ordens?.some(o => o.produto === "CASA" && o.lado === "VENDA" &&
    o.autorId !== ctx.jogador.id && ordemVisivel(o, ctx.jogador.id))) return;
  let melhorCompra: { lucro: number; acao?: AcaoPartida } | undefined;
  for (const { melhor } of alternativas(ctx, mercado, ctx.jogador.id, caixa, lotesDeObra, () => true))
    if (melhor?.acao && melhor.lucro > (melhorCompra?.lucro ?? 0)) melhorCompra = melhor;
  return melhorCompra;
}

export function comprarObra(ctx: ContextoPartida, mercado: Economia, caixa: number) {
  return melhorObraMercado(ctx, mercado, caixa)?.acao;
}

export function pedirObra(ctx: ContextoPartida, mercado: Economia, disponivel: number): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const ordem = jogo.ordens?.find(o => o.autorId === jogador.id && o.produto === "CASA" && o.lado === "COMPRA");
  if (ordem) {
    if (jogo.turno!.rodada - (ordem.rodadaPublicacao ?? 0) >= 4 || disponivel <= 0 ||
      !jogo.titulos.some(t => t.id === ordem.tituloId && t.jogadorId === jogador.id))
      return { tipo: "CANCELAR_ORDEM", ordemId: ordem.id };
    return;
  }
  const caixa = disponivel * .2;
  if (caixa <= 0) return;
  const banco = new Set(orcamentosConstrucao(ctx).map(o => o.nivel));
  const fornecedoras = jogo.titulos.filter(t => subtipo(t) === "CONSTRUCAO" && ehNivelCasa(t.nivel) &&
    quemOpera(t) !== null && quemOpera(t) !== jogador.id && !banco.has(t.nivel));
  if (!fornecedoras.length) return;
  let melhor: { ganho: number; acao: AcaoPartida } | undefined;
  for (const { alvo, nivel, quantidade, beneficio, melhor: alternativa } of
    alternativas(ctx, mercado, jogador.id, caixa, [1, 2, 5], () => true)) {
    for (const empresa of fornecedoras) {
      if (empresa.nivel !== nivel) continue;
      const adicional = precoServicoCompanhia("CASA", 0, mercado.indice, nivel, alvo.valorCentavos, false, jogo.configuracao).precoUnitario;
      const teto = Math.min(caixa, (beneficio - (alternativa?.lucro ?? 0)) / 1.1);
      if (teto <= adicional * quantidade) continue;
      const tarifa = Math.floor((teto / quantidade - adicional) * .78);
      if (tarifa < 1) continue;
      const gasto = custo(ctx, empresa, (tarifa + adicional) * quantidade, "MERCADO");
      const ganho = beneficio - gasto * 1.1 - (alternativa?.lucro ?? 0);
      if (gasto > caixa || ganho <= (melhor?.ganho ?? 0)) continue;
      melhor = { ganho, acao: { tipo: "ORDEM", oferta: { produto: "CASA", lado: "COMPRA", tituloId: alvo.id,
        companhiaId: empresa.id, nivelCasa: nivel, quantidade, precoCentavos: tarifa / mercado.indice } } };
    }
  }
  return melhor?.acao;
}

export function anunciarServico(ctx: ContextoPartida, mercado: Economia): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const rodada = jogo.turno!.rodada;
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  const operadas = jogo.titulos.filter(t => quemOpera(t) === jogador.id);
  const pedidos = (jogo.ordens ?? []).flatMap(o => {
    if (o.lado !== "COMPRA" || o.autorId === jogador.id || !ordemVisivel(o, jogador.id) ||
      (o.produto !== "CASA" && o.produto !== "ATAQUE" && o.produto !== "DEFESA" && o.produto !== "DADO")) return [];
    const produto = o.produto;
    const tipo = produto === "CASA" ? "CONSTRUCAO" : produto === "DADO" ? "COMBUSTIVEL" : produto;
    const empresa = operadas.find(t => subtipo(t) === tipo && (o.companhiaId === undefined || t.id === o.companhiaId) &&
      (o.nivelCasa === undefined || t.nivel === o.nivelCasa));
    const comprador = jogo.jogadores.find(p => p.id === o.autorId);
    if (!empresa || !comprador?.partida) return [];
    const tarifa = precoOrdem(jogo, o, mercado, titulos);
    const alvo = titulos.get(o.tituloId!);
    const bruto = produto === "DADO" ? tarifa : precoServicoCompanhia(produto, tarifa, mercado.indice,
      ehNivelCasa(empresa.nivel) ? empresa.nivel : 1, alvo?.valorCentavos ?? 0, false, jogo.configuracao).precoUnitario;
    const transacao = produto === "CASA" ? "CONSTRUCAO_MERCADO" : produto === "DADO" ? "DADOS_MERCADO" : produto;
    const contexto = contextoPara(ctx, comprador.id, true);
    const caixa = orcamentoDeInvestimento(contexto, mercado, 0);
    const unitario = orcarFornecedor(contexto, empresa, valorLoteMercado(bruto, 1), "", transacao);
    const quantidade = Math.min(o.quantidade, 10, Math.floor(caixa / Math.max(1, unitario.custo)));
    if (quantidade < 1) return [];
    const brutoLote = valorLoteMercado(bruto, quantidade);
    const orcamento = orcarFornecedor(contexto, empresa, brutoLote, "", transacao);
    const receita = orcamento.receitas.reduce((s, r) => s + (r.parcelas.find(([id]) => id === jogador.id)?.[1] ?? 0), 0);
    return quantidade > 0 && tarifa > 0 && receita > 0 && orcamento.custo <= caixa ? [{ o, quantidade, receita }] : [];
  }).sort((a, b) => b.receita - a.receita);
  for (const { o, quantidade } of pedidos)
    if (podeNegociar(ctx, o, [], mercado, titulos)) return { tipo: "NEGOCIAR", ordemId: o.id, quantidade };
  const abertas = (jogo.ordens ?? []).filter(o => o.autorId === jogador.id && o.lado === "VENDA" &&
    (o.produto === "CASA" || o.produto === "ATAQUE" || o.produto === "DEFESA" || o.produto === "DADO" || ehDireitoMovimento(o.produto)));
  const antiga = abertas.find(o => (!ehDireitoMovimento(o.produto) || jogo.configuracao?.direitosMovimento) && rodada - (o.rodadaPublicacao ?? rodada) >= 3);
  if (antiga) return { tipo: "CANCELAR_ORDEM", ordemId: antiga.id };
  const minhas = operadas.filter(t => !abertas.some(o => o.companhiaId === t.id && !ehDireitoMovimento(o.produto))
    && jogo.precosBots?.[t.id]?.rodada !== rodada);
  const obras = minhas.filter(t => subtipo(t) === "CONSTRUCAO" && t.nivel);
  const agencias = minhas.filter(t => subtipo(t) === "ATAQUE" || subtipo(t) === "DEFESA");
  // Só uma oferta de dados por operador. Ao renovar, testa preços em moeda-base
  // para não interpretar inflação como disposição maior a pagar.
  const distribuidora = !abertas.some(o => o.produto === "DADO") &&
    minhas.find(t => subtipo(t) === "COMBUSTIVEL" && (t.faces ?? 8) !== 6);
  function oferecerDados(): AcaoPartida | undefined {
    if (!distribuidora) return;
    const empresa = distribuidora;
    const referencia = empresa.taxaCentavos ?? tarifaPadraoDados;
    if (!referencia) return;
    const ultima = jogo.precosBots?.[empresa.id];
    const tentativa = ultima?.operadorId === jogador.id && rodada - ultima.rodada <= 8
      ? ultima.tarifaBase * (ultima.vendeu ? 1.1 : .85) : referencia * .9;
    let limite = referencia * 1.5;
    for (const o of jogo.ordens ?? []) {
      if (o.produto !== "DADO" || o.lado !== "VENDA" || o.destinatarios?.length || o.autorId === jogador.id) continue;
      const concorrente = jogo.titulos.find(t => t.id === o.companhiaId);
      if (concorrente && (concorrente.faces ?? 8) === (empresa.faces ?? 8) && quemOpera(concorrente) === o.autorId)
        limite = Math.min(limite, precoOrdem(jogo, o, mercado) / mercado.indice * .98);
    }
    const precoCentavos = Math.min(limiteValorCentavos, Math.max(1, Math.round(Math.max(referencia * .4, Math.min(tentativa, limite)))));
    return { tipo: "ORDEM", oferta: { produto: "DADO", lado: "VENDA", companhiaId: empresa.id, quantidade: 3, precoCentavos } };
  }
  function oferecerDireito(): AcaoPartida | undefined {
    if (!jogo.configuracao?.direitosMovimento) return;
    const empresa = jogo.titulos.find(t => subtipo(t) === "COMBUSTIVEL" && quemOpera(t) === jogador.id);
    if (!empresa) return;
    for (const produto of ["MAIS_UM", "MENOS_UM"] as const) {
      if (abertas.some(o => o.produto === produto)) continue;
      const referencia = tarifaDireitoMovimento(produto, jogo.configuracao);
      if (referencia < 1) continue;
      let tarifa = referencia * .85;
      for (const ordem of jogo.ordens ?? []) {
        if (ordem.produto !== produto || ordem.lado !== "VENDA" || ordem.autorId === jogador.id || ordem.destinatarios?.length) continue;
        tarifa = Math.min(tarifa, precoOrdem(jogo, ordem, mercado) / mercado.indice * .98);
      }
      const precoCentavos = Math.max(1, Math.round(Math.max(referencia * .5, tarifa)));
      return { tipo: "ORDEM", oferta: { produto, lado: "VENDA", companhiaId: empresa.id, quantidade: 3, precoCentavos } };
    }
  }
  if (!obras.length && !agencias.length) return oferecerDados() ?? oferecerDireito();
  let melhor: { receita: number; acao: AcaoPartida } | undefined;
  for (const rival of jogo.jogadores) {
    if (rival.id === jogador.id || !rival.partida) continue;
    const parceiro = jogador.bot === "ESTRATEGISTA" || jogador.bot === "NEGOCIADOR" ? observarParceiro(ctx, rival.id) : undefined;
    const comprador = contextoPara(ctx, rival.id, true);
    const caixa = orcamentoDeInvestimento(comprador, mercado, 0);
    if (caixa <= 0) continue;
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
      const inicio = min * (.58 + .20 / operadores.size);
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
    const pedidos = (jogo.ordens ?? []).filter(o => o.produto === "CASA" && o.lado === "COMPRA" &&
      o.autorId === rival.id && ordemVisivel(o, jogador.id));
    const lotes = new Set([1, ...lotesDeObra, ...pedidos.map(o => o.quantidade)]);
    const aceitaLote = (titulo: Titulo, nivel: NivelCasa, quantidade: number) =>
      quantidade === 1 || quantidade <= Math.ceil(titulo.casas / 10) ||
      pedidos.some(o => o.tituloId === titulo.id && o.nivelCasa === nivel && o.quantidade >= quantidade);
    for (const { alvo, nivel, quantidade, beneficio, melhor: alternativa } of
      alternativas(comprador, mercado, jogador.id, caixa, [...lotes], aceitaLote)) {
      const limite = Math.min(caixa, (beneficio - (alternativa?.lucro ?? 0)) / 1.1);
      const adicional = precoServicoCompanhia("CASA", 0, mercado.indice, nivel, alvo.valorCentavos,
        false, jogo.configuracao).precoUnitario;
      for (const empresa of obras) if (empresa.nivel === nivel) propor(empresa, "CASA", limite, quantidade, adicional);
    }
  }
  return melhor?.acao ?? oferecerDados() ?? oferecerDireito();
}
