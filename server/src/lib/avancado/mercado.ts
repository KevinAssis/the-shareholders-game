import { channel } from "node:diagnostics_channel";
import { cotasReservadasPelaOrdem, lotesDaTroca, configuracaoPadrao, contagemCasas, cotacaoPorReferencia, desvioPrecoMercado, ehNivelCasa, limiteValorCentavos,
  ehDireitoMovimento, quemOpera, tarifaDireitoMovimento, precoPassagem, precoPassagemMercado, precoReferenciaMercado, regrasMercadoPadrao, servicosDeCompanhia, valorLoteMercado,
  modalidadeSeguroValida, precoServicoCompanhia, tarifaPadraoAeroporto, tarifaReferenciaConstrucao, type ServicoCompanhia, type NivelCasa, type RegrasMercado,
  type Economia, type OfertaMercado, type Ordem, type Produto, type SubtipoTitulo, type Titulo, type TransacaoTributavel } from "@core";
import type { AuditoriaMercado, JogoRecord } from "../../types.ts";
import { cobrar, comJurosPendentes, extrato, jurosPorMinuto, registrarEmprestimo, podeFinanciarCompra, saldoDisponivel, tributo, valorValido } from "../partida/carteira.ts";
import { AcaoInvalida, exigir, geografico, subtipo, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, cotas, economia, FRACOES, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { contextoPara, receita } from "./transacoes.ts";
import { registrarInvestimento, registrarVenda } from "./historicoTitulos.ts";
import { acrescentarAuditoria, caixaAuditado } from "./auditoria.ts";
import { prestarServico } from "./servicos.ts";

const fornecedores: Partial<Record<Produto, SubtipoTitulo>> = {
  MAIS_UM: "COMBUSTIVEL", MENOS_UM: "COMBUSTIVEL", DADO: "COMBUSTIVEL", CASA: "CONSTRUCAO", DEMOLICAO: "CONSTRUCAO",
  ATAQUE: "ATAQUE", DEFESA: "DEFESA", VOO: "AVIACAO", SEGURO: "SEGURO",
};

const tributosDoMercado = {
  MAIS_UM: "DIREITO_MOVIMENTO", MENOS_UM: "DIREITO_MOVIMENTO", COTA: "COTAS", PROPRIEDADE: "PROPRIEDADE", DADO: "DADOS_MERCADO", VOO: "VOO_MERCADO", SEGURO: "PREMIO_SEGURO", EMPRESTIMO: "EMPRESTIMO",
} satisfies Record<Exclude<Produto, ServicoCompanhia>, TransacaoTributavel>;

function auditar(ctx: ContextoPartida, evento: Omit<AuditoriaMercado, "data" | "rodada" | "jogadorId">) {
  if (!ctx.auditarPartida) return;
  acrescentarAuditoria(ctx.jogo.auditoriaMercado ??= [], {
    ...evento, ordem: { ...evento.ordem }, data: ctx.agora, rodada: ctx.jogo.turno?.rodada, jogadorId: ctx.jogador.id,
  });
}

function quadroDeCotas(titulo: Titulo) {
  return { tituloId: titulo.id, jogadorId: titulo.jogadorId, cotas: { ...cotas(titulo) } };
}

function ehServicoCompanhia(produto: Produto): produto is ServicoCompanhia {
  return Object.hasOwn(servicosDeCompanhia, produto);
}

function usaNivelCasa(produto: Produto): boolean {
  return produto === "CASA" || produto === "DEMOLICAO";
}

export function nivelDaOrdem(jogo: JogoRecord, ordem: OfertaMercado, titulos?: ReadonlyMap<number, Titulo>): NivelCasa | undefined {
  if (!usaNivelCasa(ordem.produto)) return;
  const nivel = ordem.nivelCasa ?? (titulos
    ? titulos.get(ordem.companhiaId ?? -1)?.nivel : jogo.titulos.find(({ id }) => id === ordem.companhiaId)?.nivel);
  if (ehNivelCasa(nivel)) return nivel;
}

export function proximoRegistro(jogo: JogoRecord): number {
  const id = jogo.proximoRegistro ?? 1;
  jogo.proximoRegistro = id + 1;
  return id;
}

function destinatario(ordem: Ordem, jogadorId: number): boolean {
  return !ordem.destinatarios?.length || ordem.destinatarios.includes(jogadorId);
}

export function ordemVisivel(ordem: Ordem, jogadorId: number): boolean {
  return ordem.autorId === jogadorId || destinatario(ordem, jogadorId);
}

function precoFixo(jogo: JogoRecord, ordem: OfertaMercado, mercado: Economia): number {
  const base = ordem.precoCentavos;
  if (ordem.produto === "VOO") {
    return precoPassagemMercado(base, mercado.indice, ordem.categoriaVoo ?? 1, jogo.configuracao?.taxaVoo);
  }
  return (ehDireitoMovimento(ordem.produto) || ["DADO", "DEFESA", "ATAQUE", "CASA", "DEMOLICAO"].includes(ordem.produto))
    ? base * mercado.indice : base;
}

export function referenciaOrdem(jogo: JogoRecord, ordem: OfertaMercado, mercado = economia(jogo),
  titulos?: ReadonlyMap<number, Titulo>): number | undefined {
  if (ordem.produto === "SEGURO" || ordem.produto === "PROPRIEDADE" || ordem.produto === "EMPRESTIMO") return;
  const localizar = (id?: number) => id === undefined ? undefined : titulos ? titulos.get(id) : jogo.titulos.find((item) => item.id === id);
  if (ordem.produto === "COTA") {
    const titulo = localizar(ordem.tituloId);
    if (titulo) return precoReferenciaMercado(ordem.produto, { patrimonioCentavos: patrimonioTitulo(titulo, mercado) });
  }
  if (ehDireitoMovimento(ordem.produto)) return corrigir(tarifaDireitoMovimento(ordem.produto, jogo.configuracao), mercado);
  const companhia = localizar(ordem.companhiaId);
  const alvo = localizar(ordem.tituloId);
  if (ordem.produto === "ATAQUE" && jogo.configuracao?.precoAtaquePorNivelCentavos !== undefined && companhia && ehNivelCasa(companhia.nivel))
    return precoServicoCompanhia("ATAQUE", 0, mercado.indice, companhia.nivel, 0, true, jogo.configuracao).precoUnitario;
  if ((ordem.produto === "CASA" || ordem.produto === "DEFESA") && alvo && companhia && ehNivelCasa(companhia.nivel) &&
      (ordem.produto === "CASA" ? jogo.configuracao?.percentualCasa !== undefined : jogo.configuracao?.percentualDefesa !== undefined))
    return precoServicoCompanhia(ordem.produto, 0, mercado.indice, companhia.nivel, alvo.valorCentavos, true, jogo.configuracao).precoUnitario;
  if (ordem.produto === "CASA") {
    const nivel = nivelDaOrdem(jogo, ordem, titulos);
    if (nivel === undefined) return;
    const construtoras = companhia ? [] : jogo.titulos.filter((titulo) => titulo.nivel === nivel && subtipo(titulo) === "CONSTRUCAO");
    return corrigir(tarifaReferenciaConstrucao(construtoras, companhia), mercado);
  }
  if (ordem.produto === "VOO") {
    let tarifa = companhia ? companhia.taxaCentavos ?? tarifaPadraoAeroporto : undefined;
    if (ordem.companhiaId === undefined) {
      for (const titulo of jogo.titulos) {
        if (titulo.jogadorId === null || subtipo(titulo) !== "AVIACAO") continue;
        const valor = titulo.taxaCentavos ?? tarifaPadraoAeroporto;
        if (tarifa !== undefined && tarifa !== valor) return;
        tarifa = valor;
      }
    }
    return tarifa === undefined ? undefined :
      precoPassagem(corrigir(tarifa, mercado), ordem.categoriaVoo ?? 1, jogo.configuracao?.taxaVoo);
  }
  if (companhia && companhia.taxaCentavos !== undefined) return corrigir(companhia.taxaCentavos, mercado);
}

export function precoOrdem(jogo: JogoRecord, ordem: Ordem, mercado = economia(jogo), titulos?: ReadonlyMap<number, Titulo>): number {
  if (ordem.acompanharReferencia && ordem.proporcaoReferencia !== undefined) {
    const cotacao = cotacaoPorReferencia(ordem, referenciaOrdem(jogo, ordem, mercado, titulos));
    if (cotacao) return cotacao.precoCentavos;
  }
  return precoFixo(jogo, ordem, mercado);
}

function seguradoraDoJogador(jogo: JogoRecord, jogadorId: number, companhiaId?: number) {
  return jogo.titulos.find((titulo) => quemOpera(titulo) === jogadorId && subtipo(titulo) === "SEGURO" &&
    (companhiaId === undefined || titulo.id === companhiaId));
}

export function precoJusto(jogo: JogoRecord, ordem: Ordem, referencia = referenciaOrdem(jogo, ordem), preco = precoOrdem(jogo, ordem)): boolean | undefined {
  if (referencia === undefined) return;
  const tolerancia = (jogo.configuracao?.lucroJusto ?? 0) / 100;
  return ordem.lado === "VENDA" ? desvioPrecoMercado(preco, referencia * (1 + tolerancia)) <= 0 :
    desvioPrecoMercado(preco, referencia * Math.max(0, 1 - tolerancia)) >= 0;
}

export function rodadaElegivelMulta(jogo: JogoRecord, ordem: Ordem): number | undefined {
  if (!jogo.turno || ordem.lado !== "VENDA" || ordem.produto !== "COTA" || ordem.destinatarios?.length) return;
  const publicada = ordem.rodadaPublicacao ?? jogo.turno.rodada;
  const carencia = jogo.configuracao?.carenciaOfertaMulta ?? configuracaoPadrao.carenciaOfertaMulta ?? 1;
  return publicada + carencia;
}

export function cotasAnunciadas(jogo: JogoRecord, tituloId: number, autorId: number, exceto?: number): number {
  return (jogo.ordens ?? []).reduce((total, ordem) => total +
    (ordem.id !== exceto && ordem.tituloId === tituloId && ordem.autorId === autorId ? cotasReservadasPelaOrdem(ordem) : 0), 0);
}

function registrarTeste(ctx: ContextoPartida, tituloId: number, tarifa: number, vendeu: boolean) {
  if (!ctx.jogador.bot) return;
  ctx.jogador.testesPrecoBot = [...(ctx.jogador.testesPrecoBot ?? []).slice(-23),
    { tituloId, tarifa, vendeu, rodada: ctx.jogo.turno!.rodada }];
}

function registrarVendaServico(vendedor: ContextoPartida, compradorId: number, companhia: Titulo, venda: Ordem, tarifaBase: number) {
  if (!vendedor.jogador.bot) return;
  const { jogo } = vendedor;
  lembrar(vendedor, compradorId, companhia.id, "SERVICO", tarifaBase);
  if (jogo.precosBots?.[companhia.id]?.ordemId !== venda.id)
    registrarTeste(vendedor, companhia.id, tarifaBase, true);
  (jogo.precosBots ??= {})[companhia.id] = { operadorId: venda.autorId, tarifaBase,
    rodada: jogo.turno!.rodada, ordemId: venda.id, vendeu: true };
}

function lembrar(ctx: ContextoPartida, parceiro: number, tituloId: number, tipo: "VENDA" | "COMPRA" | "SERVICO" | "ACEITE" | "RECUSA" | "EXPIRADA", proporcao = 1, pedidoId?: number) {
  if (!ctx.jogador.bot || ["BASICO", "ESTRATEGICO"].includes(ctx.jogador.bot)) return;
  ctx.jogador.negociacoesBot = [...(ctx.jogador.negociacoesBot ?? []).slice(-31),
    { parceiro, tituloId, tipo, proporcao, ...(pedidoId !== undefined && { pedidoId }), rodada: ctx.jogo.turno!.rodada }];
}

export function lembrarExpiracao(ctx: ContextoPartida, ordem: Ordem) {
  auditar(ctx, { tipo: "EXPIRACAO", ordem });
  const autor = ctx.jogo.jogadores.find(j => j.id === ordem.autorId);
  if (autor?.bot && ordem.troca && ordem.destinatarios?.length)
    lembrar({ ...ctx, jogador: autor }, ordem.destinatarios[0], ordem.tituloId!, "EXPIRADA", 1, ordem.troca.tituloId);
}

export function custoTroca(jogo: JogoRecord, titulo: Titulo, quantidade: number, mercado: Economia) {
  const valor = valorLoteMercado(patrimonioTitulo(titulo, mercado) / FRACOES, quantidade);
  return { valor, imposto: Math.round(valor * taxaImposto(jogo, "COTAS", titulo)) };
}

function validarControle(titulo: Titulo, de: number) {
  exigir(titulo.jogadorId === de && titulo.operadorId === undefined && !["DETENCAO", "INICIO"].includes(subtipo(titulo) ?? ""),
    "só o controlador pode transferir a administração de um título sem contrato ativo");
}

function transferirControle(jogo: JogoRecord, titulo: Titulo, de: number, para: number) {
  titulo.cotas ??= cotas(titulo);
  titulo.jogadorId = para;
  jogo.ordens = jogo.ordens?.filter((ordem) =>
    !(ordem.autorId === de && ordem.lado === "VENDA" &&
      (ordem.companhiaId === titulo.id || (ordem.produto === "PROPRIEDADE" && ordem.tituloId === titulo.id))) &&
    !(ordem.destinatarios?.[0] === de && ordem.troca?.produto === "PROPRIEDADE" && ordem.troca.tituloId === titulo.id));
  jogo.contratosOperacao = jogo.contratosOperacao?.filter(contrato => contrato.tituloId !== titulo.id);
}

function prepararTroca(ctx: ContextoPartida, ordem: Ordem, mercado: Economia) {
  const { jogo } = ctx;
  const autor = contextoPara(ctx, ordem.autorId, true);
  const destino = contextoPara(ctx, ordem.destinatarios![0], true);
  if (ordem.troca?.manterCotas) {
    const titulo = tituloPorId(jogo, ordem.tituloId!);
    const atuais = cotas(titulo)[ordem.autorId] ?? 0;
    exigir(atuais === cotasReservadasPelaOrdem(ordem) && !cotasAnunciadas(jogo, titulo.id, ordem.autorId, ordem.id),
      "a quantidade de cotas para manter mudou");
  }
  return lotesDaTroca(ordem).map(lote => {
    const [de, para] = lote.doAutor ? [autor, destino] : [destino, autor];
    const titulo = tituloPorId(jogo, lote.tituloId);
    if (lote.produto === "PROPRIEDADE") {
      validarControle(titulo, de.jogador.id);
      return { produto: lote.produto, titulo, de, para };
    }
    const partes = { ...cotas(titulo) };
    exigir((partes[de.jogador.id] ?? 0) >= lote.quantidade + cotasAnunciadas(jogo, titulo.id, de.jogador.id, ordem.id),
      "cotas indisponíveis para troca");
    const { valor, imposto } = custoTroca(jogo, titulo, lote.quantidade, mercado);
    exigir(podeFinanciarCompra(para, imposto), "saldo insuficiente para o imposto da troca");
    partes[de.jogador.id] -= lote.quantidade;
    if (!partes[de.jogador.id]) delete partes[de.jogador.id];
    partes[para.jogador.id] = (partes[para.jogador.id] ?? 0) + lote.quantidade;
    return { produto: lote.produto, titulo, partes, valor, imposto, de, para };
  });
}

export function aceitarTroca(ctx: ContextoPartida, ordemId: number) {
  const ordem = ctx.jogo.ordens?.find(o => o.id === ordemId);
  exigir(ordem?.troca && ordem.destinatarios?.[0] === ctx.jogador.id, "troca indisponível");
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const lotes = prepararTroca(ctx, ordem, mercado);
  const administracaoAntes = ctx.auditarPartida ? lotes.map(lote => quadroDeCotas(lote.titulo)) : undefined;
  for (const lote of lotes) {
    const { titulo, de, para } = lote;
    if (lote.produto === "PROPRIEDADE") {
      transferirControle(ctx.jogo, titulo, de.jogador.id, para.jogador.id);
    } else {
      titulo.cotas = lote.partes;
      const vendedor = contextoPara(ctx, de.jogador.id);
      const comprador = contextoPara(ctx, para.jogador.id);
      tributo(comprador, lote.imposto, "Troca de cotas");
      registrarVenda(vendedor, titulo, lote.valor);
      registrarInvestimento(comprador, titulo, lote.valor + lote.imposto);
    }
  }
  const [oferecido, pedido] = lotes;
  const proporcao = oferecido?.valor !== undefined && pedido?.valor !== undefined
    ? oferecido.valor / Math.max(1, pedido.valor) : 1;
  lembrar(contextoPara(ctx, ordem.autorId), ctx.jogador.id, ordem.tituloId!, "ACEITE", proporcao, ordem.troca.tituloId);
  // A contraparte também observa qual título o proponente quis receber.
  lembrar(ctx, ordem.autorId, ordem.troca.tituloId, "ACEITE");
  auditar(ctx, { tipo: "TROCA", ordem, contraparteId: ordem.autorId, administracaoAntes,
    administracao: ctx.auditarPartida ? lotes.map(lote => quadroDeCotas(lote.titulo)) : undefined });
  ordem.quantidade = 0;
  removerPreenchidas(ctx.jogo);
}

function jurosEmprestimoValidos(taxa: unknown): taxa is number {
  return typeof taxa === "number" && Number.isFinite(taxa) && taxa >= 0;
}

function jurosEmprestimoCompativeis(compra: OfertaMercado, venda: OfertaMercado): boolean {
  const maxima = compra.jurosEmprestimoPercentual;
  const taxa = venda.jurosEmprestimoPercentual;
  return jurosEmprestimoValidos(maxima) && jurosEmprestimoValidos(taxa) && taxa <= maxima;
}

function validarOferta(ctx: ContextoPartida, oferta: OfertaMercado): NivelCasa | undefined {
  exigir(oferta && typeof oferta === "object" && (oferta.lado === "COMPRA" || oferta.lado === "VENDA"), "tipo de ordem inválido");
  exigir((ehDireitoMovimento(oferta.produto) && ctx.jogo.configuracao?.direitosMovimento) || ["COTA", "PROPRIEDADE", "DADO", "CASA", "DEMOLICAO", "ATAQUE", "DEFESA", "VOO", "SEGURO", "EMPRESTIMO"].includes(oferta.produto),
    "produto inválido");
  if (oferta.troca !== undefined) {
    const pedido = oferta.troca;
    const produtoPedido = pedido?.produto ?? "COTA";
    exigir(pedido && (oferta.produto === "COTA" || oferta.produto === "PROPRIEDADE") &&
      (produtoPedido === "COTA" || produtoPedido === "PROPRIEDADE") &&
      (oferta.produto === "COTA" || produtoPedido === "COTA") && oferta.lado === "VENDA" && oferta.precoCentavos === 0 &&
      !oferta.acompanharReferencia && Array.isArray(oferta.destinatarios) && oferta.destinatarios.length === 1 &&
      (pedido.manterCotas === undefined || typeof pedido.manterCotas === "boolean") &&
      Number.isSafeInteger(pedido.quantidade) && pedido.quantidade > 0 && pedido.quantidade <= FRACOES &&
      (oferta.produto !== produtoPedido || pedido.tituloId !== oferta.tituloId), "proposta de troca inválida");
    const destino = oferta.destinatarios[0];
    const titulo = tituloPorId(ctx.jogo, pedido.tituloId);
    if (pedido.manterCotas) {
      exigir(oferta.produto === "PROPRIEDADE" && pedido.tituloId === oferta.tituloId, "escolha o próprio título para manter cotas");
      exigir((cotas(titulo)[ctx.jogador.id] ?? 0) >= pedido.quantidade &&
        !cotasAnunciadas(ctx.jogo, titulo.id, ctx.jogador.id), "cotas indisponíveis para manter");
    } else if (produtoPedido === "PROPRIEDADE") {
      exigir(pedido.quantidade === 1, "a administração é negociada por inteiro");
      validarControle(titulo, destino);
    } else {
      exigir((cotas(titulo)[destino] ?? 0) >= pedido.quantidade, "destinatário sem as cotas pedidas");
    }
  }
  const tarifaValida = Number.isFinite(oferta.precoCentavos) && oferta.precoCentavos <= limiteValorCentavos &&
    (oferta.precoCentavos > 0 || ((oferta.produto === "EMPRESTIMO" || oferta.troca) && oferta.precoCentavos === 0));
  exigir(tarifaValida && Number.isSafeInteger(oferta.quantidade) && oferta.quantidade >= 1 &&
    (usaNivelCasa(oferta.produto) || oferta.produto === "DEFESA" || oferta.quantidade <= FRACOES), "informe preço e quantidade válidos");
  exigir(oferta.acompanharReferencia === undefined || typeof oferta.acompanharReferencia === "boolean", "opção de preço inválida");
  exigir(oferta.destinatarios === undefined || (Array.isArray(oferta.destinatarios) &&
    oferta.destinatarios.every((id) => id !== ctx.jogador.id && ctx.jogo.jogadores.some((j) => j.id === id))),
  "destinatários inválidos");
  if (oferta.produto === "COTA" || oferta.tituloId !== undefined) tituloPorId(ctx.jogo, oferta.tituloId!);
  if (oferta.produto === "PROPRIEDADE") {
    const titulo = tituloPorId(ctx.jogo, oferta.tituloId!);
    exigir(oferta.quantidade === 1 && titulo.jogadorId !== null && !["DETENCAO", "INICIO"].includes(subtipo(titulo) ?? ""),
      "selecione um título controlado para negociar sua propriedade");
    if (oferta.lado === "VENDA") {
      exigir(titulo.jogadorId === ctx.jogador.id && titulo.operadorId === undefined, "só o controlador pode vender a propriedade sem contrato ativo");
      exigir(!ctx.jogo.ordens?.some((ordem) => ordem.produto === "PROPRIEDADE" && ordem.lado === "VENDA" && ordem.tituloId === titulo.id),
        "já há uma ordem de venda da propriedade deste título");
    } else exigir(titulo.jogadorId !== ctx.jogador.id, "você já controla este título");
  }
  let companhia;
  if (oferta.companhiaId !== undefined || (fornecedores[oferta.produto] && oferta.lado === "VENDA")) {
    companhia = oferta.produto === "SEGURO" && oferta.companhiaId === undefined
      ? seguradoraDoJogador(ctx.jogo, ctx.jogador.id) : tituloPorId(ctx.jogo, oferta.companhiaId!);
    exigir(companhia, "controle uma seguradora para ofertar seguro");
    exigir(fornecedores[oferta.produto] && fornecedores[oferta.produto] === subtipo(companhia) &&
      (oferta.lado === "COMPRA" || quemOpera(companhia) === ctx.jogador.id), "empresa fornecedora inválida");
  }
  if (oferta.produto === "SEGURO") {
    exigir(modalidadeSeguroValida(oferta.modalidadeSeguro), "modalidade de seguro inválida");
    if (oferta.lado === "COMPRA") exigir(oferta.quantidade === 1, "compre uma apólice por vez");
  }
  if (oferta.produto === "CASA" || oferta.produto === "DEMOLICAO" || oferta.produto === "DEFESA") {
    if (oferta.lado === "COMPRA") exigir(oferta.tituloId !== undefined, "selecione a propriedade");
  }
  if (oferta.produto === "COTA" && oferta.lado === "VENDA") {
    const titulo = tituloPorId(ctx.jogo, oferta.tituloId!);
    const oferecidas = cotasAnunciadas(ctx.jogo, titulo.id, ctx.jogador.id);
    exigir((cotas(titulo)[ctx.jogador.id] ?? 0) >= oferta.quantidade + oferecidas, "cotas insuficientes para oferecer");
  }
  if (oferta.produto === "SEGURO" || oferta.produto === "EMPRESTIMO") {
    exigir(valorValido(oferta.adicional), "informe a cobertura ou principal");
  }
  if (oferta.produto === "EMPRESTIMO") exigir(jurosEmprestimoValidos(oferta.jurosEmprestimoPercentual),
    "informe uma taxa de juros maior ou igual a zero");
  if (oferta.produto === "VOO") {
    exigir([1, 2, 3].includes(oferta.categoriaVoo ?? 0), "categoria de voo inválida");
    const aeroportos = ctx.jogo.titulos.filter((titulo) => subtipo(titulo) === "AVIACAO").length;
    exigir(aeroportos > 0, "a partida não tem aeroportos");
    exigir(oferta.categoriaVoo !== 1 || aeroportos > 1, "a categoria 1 exige outro aeroporto como destino");
  }
  if (usaNivelCasa(oferta.produto)) {
    const nivel = oferta.lado === "VENDA" ? companhia?.nivel : oferta.nivelCasa ?? companhia?.nivel;
    exigir(ehNivelCasa(nivel), "selecione um nível de construção");
    exigir(!companhia || companhia.nivel === nivel, "nível incompatível com o da construtora");
    if (oferta.lado === "COMPRA") {
      const imovel = tituloPorId(ctx.jogo, oferta.tituloId!);
      exigir(geografico(imovel) && imovel.jogadorId === ctx.jogador.id, "selecione uma propriedade sua");
      if (oferta.produto === "DEMOLICAO") exigir(contagemCasas(imovel)[nivel - 1] >= oferta.quantidade, "quantidade de casas desse nível indisponível");
    }
    return nivel;
  }
}

function combina(jogo: JogoRecord, a: Ordem, b: Ordem): boolean {
  const nivelA = nivelDaOrdem(jogo, a);
  const nivelB = nivelDaOrdem(jogo, b);
  return a.autorId !== b.autorId && a.produto === b.produto && a.lado !== b.lado &&
    (a.produto !== "EMPRESTIMO" || (a.lado === "COMPRA" ? jurosEmprestimoCompativeis(a, b) : jurosEmprestimoCompativeis(b, a))) &&
    (a.produto !== "SEGURO" || (a.modalidadeSeguro ?? "LIMITE") === (b.modalidadeSeguro ?? "LIMITE")) &&
    destinatario(a, b.autorId) && destinatario(b, a.autorId) &&
    (a.tituloId === undefined || b.tituloId === undefined || a.tituloId === b.tituloId) &&
    (a.companhiaId === undefined || b.companhiaId === undefined || a.companhiaId === b.companhiaId) &&
    (nivelA === undefined || nivelB === undefined || nivelA === nivelB) && a.adicional === b.adicional && a.categoriaVoo === b.categoriaVoo;
}

interface OpcoesExecucao {
  ordemPublicada?: Ordem;
  alvo?: Titulo; simular?: boolean; limites?: { minimo: number; maximo: number }; mercado?: Economia; titulos?: ReadonlyMap<number, Titulo>;
}

function tarifaObrigatoriaDoVoo(jogo: JogoRecord, compra: Ordem, companhia: Titulo | undefined, mercado: Economia) {
  if (compra.produto !== "VOO" || compra.categoriaVoo !== 1 || !companhia) return;
  const comprador = jogo.jogadores.find(({ id }) => id === compra.autorId);
  if (companhia.id === jogo.titulos[comprador?.partida?.posicao ?? 0]?.id) {
    return corrigir(companhia.taxaCentavos ?? tarifaPadraoAeroporto, mercado);
  }
}

function executar(ctx: ContextoPartida, compra: Ordem, venda: Ordem, quantidade: number, preco: number, opcoes: OpcoesExecucao = {}): void {
  const localizar = (id: number) => {
    if (!opcoes.titulos) return tituloPorId(ctx.jogo, id);
    const titulo = opcoes.titulos.get(id);
    exigir(titulo, "título fora deste jogo");
    return titulo;
  };
  const comprador = contextoPara(ctx, compra.autorId, opcoes.simular);
  const vendedor = contextoPara(ctx, venda.autorId, opcoes.simular);
  const produto = compra.produto;
  const mercado = opcoes.mercado ?? economia(ctx.jogo);
  const companhia = venda.companhiaId !== undefined ? localizar(venda.companhiaId) :
    produto === "SEGURO" ? seguradoraDoJogador(ctx.jogo, vendedor.jogador.id, compra.companhiaId) : undefined;
  exigir(!ehDireitoMovimento(produto) || ctx.jogo.configuracao?.direitosMovimento, "direitos de movimento desativados");
  if (fornecedores[produto]) exigir(companhia && quemOpera(companhia) === vendedor.jogador.id &&
    subtipo(companhia) === fornecedores[produto], "a companhia não pertence mais ao fornecedor ou é de outro tipo");
  const alvoId = compra.tituloId ?? venda.tituloId;
  const imovel = alvoId === undefined ? opcoes.alvo : localizar(alvoId);
  const tarifaAtual = preco;
  const auditarExecucao = ctx.auditarPartida && !opcoes.simular;
  const compradorAntes = auditarExecucao ? caixaAuditado(comprador) : undefined;
  const vendedorAntes = auditarExecucao ? caixaAuditado(vendedor) : undefined;
  const administracaoAntes = auditarExecucao && imovel && (produto === "COTA" || produto === "PROPRIEDADE")
    ? [quadroDeCotas(imovel)] : undefined;
  const registrarExecucao = (precoUnitario = preco) => {
    if (!auditarExecucao) return;
    const ordem = opcoes.ordemPublicada ?? compra;
    const contraparte = ordem.lado === "COMPRA" ? venda : compra;
    auditar(ctx, { tipo: "EXECUCAO", ordem, quantidade, precoUnitario, tituloId: imovel?.id, companhiaId: companhia?.id,
      contraparteId: contraparte.autorId, outraOrdemId: opcoes.ordemPublicada ? undefined : contraparte.id,
      compradorId: comprador.jogador.id, vendedorId: vendedor.jogador.id, compradorAntes, vendedorAntes,
      compradorDepois: caixaAuditado(comprador), vendedorDepois: caixaAuditado(vendedor),
      jurosBanco: mercado.juros, periodicidadeJuros: mercado.periodicidadeJuros, indicePrecos: mercado.indice,
      jurosContratados: venda.jurosEmprestimoPercentual, administracaoAntes,
      administracao: administracaoAntes && [quadroDeCotas(imovel!)] });
  };
  if (ehServicoCompanhia(produto)) {
    exigir(companhia, "selecione a companhia fornecedora");
    if (usaNivelCasa(produto)) {
      const desejado = nivelDaOrdem(ctx.jogo, compra, opcoes.titulos);
      exigir(desejado === undefined || desejado === companhia.nivel, "nível incompatível com o da construtora");
    }
    const pedido = { produto, companhia, imovel, quantidade, tarifaAtual, mercado, balcao: false };
    prestarServico(comprador, pedido, opcoes.simular);
    if (!opcoes.simular && produto !== "DEMOLICAO")
      registrarVendaServico(vendedor, comprador.jogador.id, companhia, venda, preco / mercado.indice);
    registrarExecucao();
    return;
  }
  const tarifa = tarifaObrigatoriaDoVoo(ctx.jogo, compra, companhia, mercado);
  if (tarifa !== undefined) {
    exigir(!opcoes.limites || (desvioPrecoMercado(tarifa, opcoes.limites.minimo) >= 0 &&
      desvioPrecoMercado(tarifa, opcoes.limites.maximo) <= 0), "tarifa original fora dos limites das ordens");
  }
  const valor = valorLoteMercado(tarifa ?? tarifaAtual, quantidade);
  if (produto === "COTA") {
    exigir(imovel && (cotas(imovel)[vendedor.jogador.id] ?? 0) >= quantidade +
      cotasAnunciadas(ctx.jogo, imovel.id, vendedor.jogador.id, venda.id), "cotas indisponíveis");
  }
  if (produto === "PROPRIEDADE") {
    exigir(quantidade === 1 && imovel?.jogadorId === vendedor.jogador.id && imovel.operadorId === undefined, "a propriedade do título não pertence mais ao vendedor");
  }
  if (produto === "SEGURO") {
    exigir(quantidade === 1, "compre uma apólice por vez");
    exigir(compra.companhiaId === undefined || compra.companhiaId === companhia?.id, "a ordem pede outra seguradora");
    exigir(!ctx.jogo.seguros?.some((s) => s.aceita && s.seguradoId === comprador.jogador.id), "o comprador já possui seguro");
  }
  exigir(tarifa === 0 || (produto === "EMPRESTIMO" && valor === 0) || valorValido(valor), "valor do lote inválido");
  const transacao = tributosDoMercado[produto];
  if (produto === "EMPRESTIMO") {
    const juros = venda.jurosEmprestimoPercentual;
    exigir(jurosEmprestimoValidos(juros) && jurosEmprestimoCompativeis(compra, venda),
      "as ordens de empréstimo precisam de juros fixos compatíveis");
    const principal = venda.adicional! * quantidade;
    const imposto = Math.round(principal * taxaImposto(ctx.jogo, transacao));
    exigir(valorValido(principal + valor), "principal e tarifa acima do limite monetário");
    exigir(saldoDisponivel(vendedor) >= principal && podeFinanciarCompra(vendedor, principal + imposto),
      "o credor não dispõe do principal com impostos");
    if (opcoes.simular) return;
    jurosPorMinuto(ctx.jogo, vendedor.carteira, ctx.agora);
    vendedor.carteira.saldoCentavos -= principal;
    extrato(vendedor.carteira, { tipo: "TRANSFERENCIA", data: ctx.agora, valorCentavos: principal,
      contraparte: comprador.jogador.id, motivo: "Principal do empréstimo" });
    tributo(vendedor, imposto, "Empréstimo");
    registrarEmprestimo(comprador, vendedor.jogador.id, principal, valor, juros);
    registrarExecucao();
    return;
  }

  if (produto === "COTA" || produto === "PROPRIEDADE") {
    const imposto = Math.round(valor * taxaImposto(ctx.jogo, transacao, imovel));
    exigir(valorValido(valor + imposto), "valor com impostos inválido");
    exigir(podeFinanciarCompra(comprador, valor + imposto), "saldo insuficiente para o valor com impostos");
    if (!opcoes.simular) {
      cobrar(comprador, vendedor.jogador.id, valor,
        produto === "COTA" ? "Mercado · Cotas" : "Mercado · Controle do título", transacao, imovel);
      registrarInvestimento(comprador, imovel!, valor + imposto);
      registrarVenda(vendedor, imovel!, valor);
    }
  } else {
    receita(comprador, companhia, valor, produto === "SEGURO" ? "Mercado · Seguro" : `Mercado · ${produto}`, transacao,
      { exigirSaldo: true, simular: opcoes.simular });
  }
  if (opcoes.simular) return;
  switch (produto) {
    case "COTA": {
      const proporcao = preco * FRACOES / Math.max(1, patrimonioTitulo(imovel!, mercado));
      lembrar(comprador, vendedor.jogador.id, imovel!.id, "COMPRA", proporcao);
      lembrar(vendedor, comprador.jogador.id, imovel!.id, "VENDA", proporcao);
      const partes = { ...cotas(imovel!) };
      partes[vendedor.jogador.id] -= quantidade;
      if (!partes[vendedor.jogador.id]) delete partes[vendedor.jogador.id];
      partes[comprador.jogador.id] = (partes[comprador.jogador.id] ?? 0) + quantidade;
      imovel!.cotas = partes;
      break;
    }
    case "PROPRIEDADE": {
      // Títulos antigos representam as cotas implicitamente pelo controlador inicial.
      transferirControle(ctx.jogo, imovel!, vendedor.jogador.id, comprador.jogador.id);
      break;
    }
    case "MAIS_UM": case "MENOS_UM": {
      const direitos = comprador.carteira.direitosMovimento ??= {};
      direitos[produto] = (direitos[produto] ?? 0) + quantidade;
      break;
    }
    case "DADO":
      registrarVendaServico(vendedor, comprador.jogador.id, companhia!, venda, preco / mercado.indice);
      (comprador.carteira.dadosAlugados ??= []).push(...Array<number>(quantidade).fill(companhia!.faces ?? 8));
      break;
    case "VOO":
      (comprador.carteira.bilhetes ??= []).push(...Array.from({ length: quantidade }, () =>
        ({ categoria: compra.categoriaVoo!, companhiaId: companhia!.id })));
      break;
    case "SEGURO":
      (ctx.jogo.seguros ??= []).push({ id: ctx.jogo.proximoSeguro ?? 1, companhiaId: companhia!.id, seguradoraId: vendedor.jogador.id,
        seguradoId: comprador.jogador.id, premioCentavos: valor, coberturaCentavos: venda.adicional!, aceita: true,
        modalidadeSeguro: venda.modalidadeSeguro });
      ctx.jogo.proximoSeguro = (ctx.jogo.proximoSeguro ?? 1) + 1;
      break;
  }
  registrarExecucao(tarifa ?? preco);
}

type OrdemCotada = { ordem: Ordem; preco: number };

function quantidadeNegociavel(ctx: ContextoPartida, compra: Ordem, venda: Ordem, preco: number,
  opcoes: OpcoesExecucao): number {
  const testar = (quantidade: number) => {
    try {
      executar(ctx, compra, venda, quantidade, preco, { ...opcoes, simular: true });
      return true;
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida)) throw erro;
      return false;
    }
  };
  const limite = compra.produto === "SEGURO" ? 1 : Math.min(compra.quantidade, venda.quantidade);
  if (testar(limite)) return limite;
  if (limite === 1 || !testar(1)) return 0;
  let viavel = 1;
  let inviavel = limite;
  while (inviavel - viavel > 1) {
    const quantidade = viavel + Math.floor((inviavel - viavel) / 2);
    if (testar(quantidade)) viavel = quantidade;
    else inviavel = quantidade;
  }
  return viavel;
}

// Apenas o produto, sem identificação dos participantes ou dados das ordens.
const execucoesMercado = channel("banco.mercado.execucao");

function removerPreenchidas(jogo: JogoRecord): void {
  jogo.ordens = (jogo.ordens ?? []).filter((ordem) => ordem.quantidade > 0);
}

function cruzarMercado(ctx: ContextoPartida, grupo: Record<Ordem["lado"], Ordem[]>, regras: RegrasMercado,
  titulos: ReadonlyMap<number, Titulo>): boolean {
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const cotar = (lado: Ordem["lado"]) => grupo[lado].filter(({ quantidade }) => quantidade > 0)
    .map((ordem) => ({ ordem, preco: precoOrdem(ctx.jogo, ordem, mercado, titulos) }))
    .sort((a, b) => (regras.prioridade === "PRECO" ? (lado === "COMPRA" ? b.preco - a.preco : a.preco - b.preco) : 0) || a.ordem.id - b.ordem.id);
  const compras = cotar("COMPRA");
  const vendas = cotar("VENDA");
  for (const compra of compras) {
    for (const venda of vendas) {
      if (compra.preco < venda.preco && regras.prioridade === "PRECO") break;
      if (compra.preco !== venda.preco || !combina(ctx.jogo, compra.ordem, venda.ordem) ||
        (compra.ordem.produto === "EMPRESTIMO" && compra.ordem.jurosEmprestimoPercentual !== venda.ordem.jurosEmprestimoPercentual)) continue;
      const preco = compra.preco;
      const opcoes = { mercado, titulos, limites: { minimo: preco, maximo: preco } };
      const quantidade = quantidadeNegociavel(ctx, compra.ordem, venda.ordem, preco, opcoes);
      if (!quantidade) continue;
      executar(ctx, compra.ordem, venda.ordem, quantidade, preco, opcoes);
      execucoesMercado.publish(compra.ordem.produto);
      compra.ordem.quantidade -= quantidade;
      venda.ordem.quantidade -= quantidade;
      return true;
    }
  }
  return false;
}

export function cruzarOrdensPendentes(ctx: ContextoPartida): void {
  const regras = ctx.jogo.configuracao?.mercado ?? regrasMercadoPadrao;
  if (regras.cruzamento === "DESATIVADO") return;
  const grupos = new Map<string, Record<Ordem["lado"], Ordem[]>>();
  for (const ordem of ctx.jogo.ordens ?? []) {
    if (ordem.troca || ordem.contrapropostaDeId !== undefined || ordem.quantidade <= 0) continue;
    const chave = ordem.produto === "COTA" || ordem.produto === "PROPRIEDADE" ? `${ordem.produto}:${ordem.tituloId}` : ordem.produto;
    const grupo = grupos.get(chave) ?? { COMPRA: [], VENDA: [] };
    grupo[ordem.lado].push(ordem);
    grupos.set(chave, grupo);
  }
  const mercados = [...grupos.values()].filter(({ COMPRA, VENDA }) => COMPRA.length && VENDA.length);
  if (!mercados.length) return;
  const titulos = new Map(ctx.jogo.titulos.map((titulo) => [titulo.id, titulo]));
  let cruzou: boolean;
  do {
    cruzou = false;
    for (const grupo of mercados) {
      if (cruzarMercado(ctx, grupo, regras, titulos)) cruzou = true;
    }
  } while (cruzou);
  removerPreenchidas(ctx.jogo);
}

export function publicarOrdem(ctx: ContextoPartida, oferta: OfertaMercado): void {
  const nivelCasa = validarOferta(ctx, oferta);
  let substituida: Ordem | undefined;
  if (oferta.contrapropostaDeId !== undefined) {
    const original = ctx.jogo.ordens?.find(o => o.id === oferta.contrapropostaDeId);
    exigir(original && original.autorId !== ctx.jogador.id && ordemVisivel(original, ctx.jogador.id) &&
      oferta.destinatarios?.length === 1 && oferta.destinatarios[0] === original.autorId,
      "a ordem original mudou ou a contraproposta é incompatível");
    if (original.troca && oferta.troca) {
      exigir(!original.troca.manterCotas && !oferta.troca.manterCotas &&
        oferta.produto === (original.troca.produto ?? "COTA") && oferta.tituloId === original.troca.tituloId &&
        (oferta.troca.produto ?? "COTA") === original.produto && oferta.troca.tituloId === original.tituloId,
        "a contraproposta precisa inverter os títulos e produtos da troca");
      substituida = original;
    } else {
      exigir(!original.troca && !oferta.troca && oferta.produto === original.produto && oferta.lado !== original.lado &&
        (original.tituloId === undefined || oferta.tituloId === original.tituloId), "a ordem original mudou ou a contraproposta é incompatível");
    }
  }
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const referencia = referenciaOrdem(ctx.jogo, oferta, mercado);
  const proporcaoReferencia = referencia && referencia > 0 ? precoFixo(ctx.jogo, oferta, mercado) / referencia : undefined;
  exigir(!oferta.acompanharReferencia || proporcaoReferencia !== undefined, "esta ordem precisa de um preço de referência positivo");
  const ordem: Ordem = {
    id: proximoRegistro(ctx.jogo), autorId: ctx.jogador.id, produto: oferta.produto, lado: oferta.lado,
    contrapropostaDeId: oferta.contrapropostaDeId,
    troca: oferta.troca && { tituloId: oferta.troca.tituloId, quantidade: oferta.troca.quantidade,
      produto: oferta.troca.produto, manterCotas: oferta.troca.manterCotas },
    cotasTransferidas: oferta.troca?.manterCotas
      ? (cotas(tituloPorId(ctx.jogo, oferta.tituloId!))[ctx.jogador.id] ?? 0) - oferta.troca.quantidade : undefined,
    rodadaPublicacao: ctx.jogo.turno?.rodada,
    precoCentavos: oferta.precoCentavos, quantidade: oferta.quantidade, tituloId: oferta.tituloId,
    companhiaId: oferta.companhiaId ?? (oferta.produto === "SEGURO" && oferta.lado === "VENDA"
      ? seguradoraDoJogador(ctx.jogo, ctx.jogador.id)?.id : undefined), adicional: oferta.adicional, nivelCasa,
    jurosEmprestimoPercentual: oferta.produto === "EMPRESTIMO" ? oferta.jurosEmprestimoPercentual : undefined,
    modalidadeSeguro: oferta.produto === "SEGURO" ? oferta.modalidadeSeguro : undefined,
    destinatarios: oferta.destinatarios ? [...new Set(oferta.destinatarios)] : undefined, categoriaVoo: oferta.categoriaVoo,
    acompanharReferencia: oferta.acompanharReferencia, proporcaoReferencia,
  };
  if (ordem.troca && ctx.jogador.bot) ctx.jogador.ultimaTrocaBot = { rodada: ctx.jogo.turno!.rodada, parceiro: ordem.destinatarios![0] };
  if (substituida) {
    ctx.jogo.ordens = ctx.jogo.ordens!.filter(o => o.id !== substituida.id);
    auditar(ctx, { tipo: "CANCELAMENTO", ordem: substituida, outraOrdemId: ordem.id });
  }
  (ctx.jogo.ordens ??= []).push(ordem);
  if (ctx.auditarPartida) auditar(ctx, { tipo: "PUBLICACAO", ordem, jurosBanco: mercado.juros,
    periodicidadeJuros: mercado.periodicidadeJuros, indicePrecos: mercado.indice, precoReferenciaCentavos: referencia,
    precoUnitario: precoOrdem(ctx.jogo, ordem, mercado), ...caixaAuditado(ctx) });
  cruzarOrdensPendentes(ctx);
}

export function acompanharReferenciaDaOrdem(ctx: ContextoPartida, ordemId: number, acompanhar: boolean): void {
  const ordem = ctx.jogo.ordens?.find((item) => item.id === ordemId);
  exigir(ordem?.autorId === ctx.jogador.id, "ordem não pertence ao jogador");
  exigir(!ordem.troca, "trocas têm lotes fixos");
  exigir(typeof acompanhar === "boolean", "opção de preço inválida");
  if (acompanhar && ordem.proporcaoReferencia === undefined) {
    const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
    const referencia = referenciaOrdem(ctx.jogo, ordem, mercado);
    exigir(referencia && referencia > 0, "esta ordem precisa de um preço de referência positivo");
    ordem.proporcaoReferencia = precoFixo(ctx.jogo, ordem, mercado) / referencia;
  }
  ordem.acompanharReferencia = acompanhar;
}

export function cancelarOrdem(ctx: ContextoPartida, ordemId: number): void {
  const ordem = ctx.jogo.ordens?.find((item) => item.id === ordemId);
  exigir(ordem && (ordem.autorId === ctx.jogador.id || (ordem.troca && destinatario(ordem, ctx.jogador.id))), "ordem não pertence ao jogador");
  if (ordem.troca && ordem.autorId !== ctx.jogador.id) {
    const mercado = economia(ctx.jogo);
    const oferecido = custoTroca(ctx.jogo, tituloPorId(ctx.jogo, ordem.tituloId!), ordem.quantidade, mercado).valor;
    const pedido = custoTroca(ctx.jogo, tituloPorId(ctx.jogo, ordem.troca.tituloId), ordem.troca.quantidade, mercado).valor;
    lembrar(contextoPara(ctx, ordem.autorId), ctx.jogador.id, ordem.tituloId!, "RECUSA",
      oferecido / Math.max(1, pedido), ordem.troca.tituloId);
  }
  if (ordem.produto === "COTA" && ordem.lado === "COMPRA" && ordem.proporcaoReferencia !== undefined &&
    ctx.jogo.turno!.rodada - (ordem.rodadaPublicacao ?? ctx.jogo.turno!.rodada) >= 3) {
    lembrar(ctx, ctx.jogador.id, ordem.tituloId!, "EXPIRADA", ordem.proporcaoReferencia);
  }
  if (ctx.jogador.bot && ["CASA", "ATAQUE", "DEFESA", "DADO"].includes(ordem.produto) && ordem.lado === "VENDA" && ordem.companhiaId !== undefined &&
    ctx.jogo.precosBots?.[ordem.companhiaId]?.ordemId !== ordem.id) {
    if (!ctx.jogador.revisarOrdensBot?.includes(ordem.id))
      registrarTeste(ctx, ordem.companhiaId, ordem.precoCentavos, false);
    (ctx.jogo.precosBots ??= {})[ordem.companhiaId] = { operadorId: ordem.autorId, tarifaBase: ordem.precoCentavos,
      rodada: ctx.jogo.turno!.rodada, ordemId: ordem.id, vendeu: false };
  }
  auditar(ctx, { tipo: "CANCELAMENTO", ordem });
  ordem.quantidade = 0;
  removerPreenchidas(ctx.jogo);
}

function partesDaNegociacao(ctx: ContextoPartida, ordem: Ordem): [Ordem, Ordem] {
  let companhiaId = ordem.companhiaId;
  if (ordem.lado === "COMPRA" && !companhiaId && fornecedores[ordem.produto]) {
    const nivel = nivelDaOrdem(ctx.jogo, ordem);
    companhiaId = ctx.jogo.titulos.find((item) => quemOpera(item) === ctx.jogador.id &&
      subtipo(item) === fornecedores[ordem.produto] && (nivel === undefined || item.nivel === nivel))?.id;
  }
  const resposta: Ordem = {
    ...ordem, autorId: ctx.jogador.id, lado: ordem.lado === "COMPRA" ? "VENDA" : "COMPRA", companhiaId,
  };
  return ordem.lado === "COMPRA" ? [ordem, resposta] : [resposta, ordem];
}

export function precoNoBalcaoDaOrdem(ctx: ContextoPartida, ordem: Ordem, mercado: Economia, titulos: ReadonlyMap<number, Titulo>) {
  if (ordem.produto !== "VOO" || ordem.categoriaVoo !== 1 || ordem.autorId === ctx.jogador.id) return;
  const [compra, venda] = partesDaNegociacao(ctx, ordem);
  return tarifaObrigatoriaDoVoo(ctx.jogo, compra, titulos.get(venda.companhiaId ?? -1), mercado);
}

export function podeNegociar(ctx: ContextoPartida, ordem: Ordem, propriedades: Titulo[],
  mercado: Economia, titulos: ReadonlyMap<number, Titulo>): boolean {
  if (ctx.jogo.encerrado || ordem.autorId === ctx.jogador.id || !destinatario(ordem, ctx.jogador.id) || ordem.quantidade < 1) return false;
  if (ordem.troca) {
    try {
      prepararTroca(ctx, ordem, mercado);
      return true;
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida)) throw erro;
      return false;
    }
  }
  const [compra, venda] = partesDaNegociacao(ctx, ordem);
  const preco = precoOrdem(ctx.jogo, ordem, mercado, titulos);
  const testar = (alvo?: Titulo) => {
    try {
      executar(ctx, compra, venda, 1, preco, { alvo, simular: true, mercado, titulos });
      return true;
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida)) throw erro;
      return false;
    }
  };
  const precisaAlvo = ordem.lado === "VENDA" && ordem.tituloId === undefined &&
    (ordem.produto === "CASA" || ordem.produto === "DEFESA" || ordem.produto === "DEMOLICAO");
  return precisaAlvo ? propriedades.some(testar) : testar();
}

export function negociar(ctx: ContextoPartida, ordemId: number, quantidade = 1, tituloId?: number, jurosEmprestimoPercentual?: number, precoUnitarioConfirmado?: number): void {
  const ordem = ctx.jogo.ordens?.find((item) => item.id === ordemId);
  exigir(ordem && ordem.autorId !== ctx.jogador.id && destinatario(ordem, ctx.jogador.id), "ordem indisponível");
  exigir(!ordem.troca, "aceite a proposta de troca integralmente");
  exigir(Number.isSafeInteger(quantidade) && quantidade > 0 && quantidade <= ordem.quantidade, "quantidade indisponível");
  const [compra, venda] = partesDaNegociacao(ctx, ordem);
  if (jurosEmprestimoPercentual !== undefined) {
    exigir(ordem.produto === "EMPRESTIMO" && ordem.lado === "COMPRA" && jurosEmprestimoValidos(jurosEmprestimoPercentual),
      "somente o credor pode definir os juros de uma ordem de compra de empréstimo");
    venda.jurosEmprestimoPercentual = jurosEmprestimoPercentual;
  }
  const alvo = ordem.tituloId === undefined && tituloId !== undefined ? tituloPorId(ctx.jogo, tituloId) : undefined;
  const mercado = economia(comJurosPendentes(ctx.jogo, ctx.agora));
  const preco = precoOrdem(ctx.jogo, ordem, mercado);
  if (precoUnitarioConfirmado !== undefined) {
    const companhia = ordem.produto === "VOO" ? ctx.jogo.titulos.find(t => t.id === venda.companhiaId) : undefined;
    const efetivo = tarifaObrigatoriaDoVoo(ctx.jogo, compra, companhia, mercado) ?? preco;
    exigir(efetivo === precoUnitarioConfirmado, "a cotação mudou; confira o novo preço antes de negociar");
  }
  executar(ctx, compra, venda, quantidade, preco, { alvo, mercado, ordemPublicada: ordem });
  execucoesMercado.publish(ordem.produto);
  ordem.quantidade -= quantidade;
  removerPreenchidas(ctx.jogo);
}
