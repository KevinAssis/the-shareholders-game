import { ordemVisivel, podeNegociar, precoOrdem } from "./mercado.ts";
import { compraPropriaVaiAoBanco, orcarFornecedor } from "./transacoes.ts";
import { calcularPedagio, tarifaPadraoDados, valorLoteMercado, podeAcessarBalcao, beneficioSocialDoTitulo, cotasDoTitulo, cotasPorTitulo, saldoInicialDaPartida, ordenarRotas, valorDoTrajeto,
  direitosMovimento, ehDireitoMovimento, tarifaDireitoMovimento, quemOpera, valorCobertoPeloSeguro, type DireitoMovimento, type RotaBot, type AcaoPartida } from "@core";
import { aluguel, corrigir, economia, saldoDoTesouroSocial, taxaImposto } from "./economia.ts";
import { direcoes, grafo } from "./movimento.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { acoesDaVisita } from "./visita.ts";
import { cotacaoPassagemNoBalcao } from "./balcao.ts";

function modeloTrajeto(ctx: ContextoPartida, disponivel: number) {
  const { jogo, jogador } = ctx;
  const mercado = economia(jogo);
  const base = saldoInicialDaPartida(jogo.configuracao);
  const seguro = jogo.seguros?.find(({ seguradoId, aceita }) => aceita && seguradoId === jogador.id);
  const tesouro = saldoDoTesouroSocial(jogo);
  const passagem: number[] = [];
  const chegada: number[] = [];
  for (const [posicao, titulo] of jogo.titulos.entries()) {
    const partes = (cotasDoTitulo(titulo)[jogador.id] ?? 0) / cotasPorTitulo;
    const tipo = subtipo(titulo);
    const valor = corrigir(titulo.valorCentavos, mercado);
    passagem[posicao] = 0;
    chegada[posicao] = 0;
    if (tipo === "INICIO") {
      passagem[posicao] = (mercado.bonusInicioAtualCentavos ?? 0) * (1 - taxaImposto(jogo, "BONUS_INICIO"));
    } else if (tipo === "TRANSPORTE") {
      passagem[posicao] = -calcularPedagio(titulo.taxaCentavos, mercado.indice, jogo.configuracao) * (1 - partes);
    } else if (tipo === "BENEFICIO_SOCIAL") {
      const beneficio = beneficioSocialDoTitulo(titulo, mercado.indice, tesouro, jogo.configuracao?.percentualTesouroPorBeneficio);
      passagem[posicao] = (beneficio.visitanteCentavos + beneficio.cotistasCentavos * partes) *
        (1 - taxaImposto(jogo, "BENEFICIO_SOCIAL", titulo));
    }
    if (tipo === "DETENCAO") chegada[posicao] = -base * .15;
    else if (geografico(titulo) && titulo.jogadorId !== null) {
      const renda = aluguel(jogo, titulo, mercado);
      const cobertura = titulo.jogadorId === jogador.id ? 0 : valorCobertoPeloSeguro(renda, seguro);
      chegada[posicao] = -Math.max(0, renda - cobertura) * (1 - partes);
    } else if (titulo.jogadorId === null && tipo !== "INICIO" && titulo.id !== jogo.leilao?.tituloId &&
      valor * (1 + taxaImposto(jogo, "COMPRA_TITULO", titulo)) <= disponivel) {
      chegada[posicao] = geografico(titulo) ? valor * .30 : valor * .07;
    }
  }

  return { passagem, chegada, mercado };
}

export function prepararRotaEconomica(ctx: ContextoPartida, disponivel: number): RotaBot | undefined {
  const turno = ctx.jogo.turno!;
  const origem = ctx.jogador.partida!.posicao;
  const { opcoes, manual } = direcoes(ctx, origem, turno.anterior);
  if (!manual) return;
  const { passagem, chegada } = modeloTrajeto(ctx, disponivel);
  return { origem, opcoes, restantes: Math.max(0, (turno.restantes ?? 1) - 1),
    vizinhos: grafo(ctx.jogo), controla: ctx.jogo.titulos.map(({ jogadorId }) => jogadorId === ctx.jogador.id),
    passagem, chegada };
}

export function rotaPorValorEsperado(ctx: ContextoPartida, disponivel: number): AcaoPartida {
  const rota = prepararRotaEconomica(ctx, disponivel);
  if (!rota) return { tipo: "ROLETA" };
  return { tipo: "DIRECAO", caminho: [rota.opcoes[ordenarRotas(rota)[0]]] };
}

// Cada soma tem uma combinação dupla se for par. Na terceira dupla não há percurso.
function avaliarLancamento(ctx: ContextoPartida, disponivel: number, avaliarRisco = false) {
  const { passagem, chegada, mercado } = modeloTrajeto(ctx, disponivel);
  const continuar = valorDoTrajeto(passagem, chegada, (posicao, anterior) => direcoes(ctx, posicao, anterior));
  const detencao = -saldoInicialDaPartida(ctx.jogo.configuracao) * .15;
  // Confira também se o par se sustenta sem contar com bônus e novas aquisições.
  const perdas = avaliarRisco ? valorDoTrajeto(passagem.map(v => Math.min(0, v)),
    chegada.map(v => Math.min(0, v)), (posicao, anterior) => direcoes(ctx, posicao, anterior)) : undefined;
  function rolar(posicao: number, anterior: number | undefined, faces: number, ajuste = 0, percurso = continuar) {
    let esperado = 0;
    for (let distancia = 2; distancia <= faces * 2; distancia++) {
      const peso = faces - Math.abs(faces + 1 - distancia);
      const preso = ctx.jogo.turno!.duplas === 2 && distancia % 2 === 0 ? 1 : 0;
      const normal = percurso(posicao, anterior, distancia);
      const melhor = ajuste ? Math.max(normal, percurso(posicao, anterior, distancia + ajuste)) : normal;
      esperado += (peso - preso) * melhor + preso * detencao;
    }
    return esperado / (faces * faces);
  }
  return { mercado, rolar, continuar, perdas };
}

export function selecionarDadosBot(ctx: ContextoPartida, disponivel: number, ajuste = 0) {
  const carteira = ctx.jogador.partida!;
  if (carteira.detido || !carteira.dadosAlugados?.length) return undefined;
  const { rolar } = avaliarLancamento(ctx, disponivel);
  const valor = (faces: number) => rolar(carteira.posicao, carteira.posicaoAnterior, faces, ajuste);
  // Em empate ou vantagem marginal, guardar o aluguel para outra jogada.
  let melhor = valor(carteira.dado) + saldoInicialDaPartida(ctx.jogo.configuracao) * .005;
  let indice = -1;
  const vistos = new Set([carteira.dado]);
  for (const [i, faces] of carteira.dadosAlugados.entries()) {
    if (vistos.has(faces)) continue;
    vistos.add(faces);
    const candidato = valor(faces);
    if (candidato > melhor) {
      melhor = candidato;
      indice = i;
    }
  }
  return indice;
}

export function rolagemComDireitoBot(ctx: ContextoPartida, disponivel: number, comprar: boolean): AcaoPartida | undefined {
  const { jogo, jogador, carteira } = ctx;
  if (!jogo.configuracao?.direitosMovimento || carteira.detido || jogo.turno?.cumpriuDetencao ||
    jogo.turno?.ajusteMovimento) return;
  const local = jogo.titulos[jogador.partida!.posicao];
  const produtos = Object.keys(direitosMovimento) as DireitoMovimento[];
  const ofertas = comprar ? (jogo.ordens ?? []).filter(o => ehDireitoMovimento(o.produto) && o.lado === "VENDA" &&
    o.autorId !== jogador.id && ordemVisivel(o, jogador.id)) : [];
  const balcao = comprar && subtipo(local) === "COMBUSTIVEL";
  if (!balcao && !ofertas.length && !produtos.some(produto => carteira.direitosMovimento?.[produto])) return;

  const { rolar, mercado } = avaliarLancamento(ctx, disponivel);
  const base = saldoInicialDaPartida(jogo.configuracao);
  const custoAlugado = base * .005;
  const modos = [{ faces: carteira.dado || 6, indice: -1, custo: 0 }];
  const vistos = new Set([modos[0].faces]);
  for (const [indice, faces] of (carteira.dadosAlugados ?? []).entries()) {
    if (vistos.has(faces)) continue;
    vistos.add(faces);
    modos.push({ faces, indice, custo: custoAlugado });
  }
  const valor = (faces: number, ajuste: number) => rolar(jogador.partida!.posicao, jogador.partida!.posicaoAnterior, faces, ajuste);
  let melhor = Math.max(...modos.map(m => valor(m.faces, 0) - m.custo));
  let escolha: AcaoPartida | undefined;
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  for (const produto of produtos) {
    const referencia = corrigir(tarifaDireitoMovimento(produto, jogo.configuracao), mercado);
    const ajuste = produto === "MAIS_UM" ? 1 : -1;
    const temEstoque = (carteira.direitosMovimento?.[produto] ?? 0) > 0;
    const guardar = Math.max(base * .0025, referencia * .4);
    let compra: { custo: number; acao: AcaoPartida } | undefined;
    if (!temEstoque) {
      if (balcao) {
        const custo = compraPropriaVaiAoBanco(local, jogador.id)
          ? referencia + Math.round(referencia * taxaImposto(jogo, "DIREITO_MOVIMENTO", local))
          : orcarFornecedor(ctx, local, referencia, "", "DIREITO_MOVIMENTO").custo;
        compra = { custo, acao: { tipo: "COMPRAR_DIREITO_BALCAO", companhiaId: local.id, produto } };
      }
      for (const ordem of ofertas) {
        if (ordem.produto !== produto) continue;
        const empresa = titulos.get(ordem.companhiaId!);
        if (!empresa || quemOpera(empresa) !== ordem.autorId || !podeNegociar(ctx, ordem, [], mercado, titulos)) continue;
        const tarifa = valorLoteMercado(precoOrdem(jogo, ordem, mercado, titulos), 1);
        const custo = orcarFornecedor(ctx, empresa, tarifa, "", "DIREITO_MOVIMENTO").custo;
        if (!compra || custo < compra.custo) compra = { custo, acao: { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 } };
      }
      if (!compra || compra.custo > disponivel) continue;
    }
    for (const modo of modos) {
      const resultado = valor(modo.faces, ajuste) - modo.custo - (compra ? compra.custo + guardar : guardar);
      if (resultado <= melhor) continue;
      melhor = resultado;
      escolha = compra?.acao ?? { tipo: "DADO_AJUSTADO", produto, dadoAlugado: modo.indice };
    }
  }
  return escolha;
}

export function usarAjusteBot(ctx: ContextoPartida, disponivel: number) {
  const { jogo } = ctx;
  const carteira = ctx.jogador.partida!;
  const { dados, ajusteMovimento } = jogo.turno!;
  const { continuar } = avaliarLancamento(ctx, disponivel);
  const soma = dados![0] + dados![1];
  const valor = (n: number) => continuar(carteira.posicao, carteira.posicaoAnterior, n);
  return valor(soma + (ajusteMovimento === "MAIS_UM" ? 1 : -1)) > valor(soma);
}

export function viagemPorValorEsperado(ctx: ContextoPartida, disponivel: number, apenasDados = false): AcaoPartida | undefined {
  const { jogo, jogador, carteira } = ctx;
  const partida = jogador.partida!;
  const turno = jogo.turno!;
  const origem = partida.posicao;
  if (carteira.detido || turno.cumpriuDetencao) return;
  const visita = acoesDaVisita(ctx);
  const local = jogo.titulos[origem];
  const passageiros = !apenasDados && visita?.balcao === "AVIACAO" && !turno.vooUsado;
  const aluguelDado = visita?.balcao === "COMBUSTIVEL" && !carteira.ofertasUsadas && !carteira.dadosAlugados?.length;
  const ofertas = !carteira.dadosAlugados?.length ? (jogo.ordens ?? []).filter(o => o.produto === "DADO" &&
    o.lado === "VENDA" && o.autorId !== jogador.id && ordemVisivel(o, jogador.id)) : [];
  const acesso = !carteira.dadosAlugados?.length && jogo.titulos.some(t =>
    subtipo(t) === "COMBUSTIVEL" && podeAcessarBalcao(t, jogador.id, jogo.configuracao));
  if (!passageiros && !aluguelDado && !ofertas.length && !acesso) return;
  const { mercado, rolar, perdas } = avaliarLancamento(ctx, disponivel, apenasDados);
  const indiceAlugado = carteira.dadosAlugados?.length ? selecionarDadosBot(ctx, disponivel) : undefined;
  const faces = indiceAlugado !== undefined && indiceAlugado >= 0 ? carteira.dadosAlugados![indiceAlugado] : carteira.dado;
  const atual = rolar(origem, partida.posicaoAnterior, faces);
  const margem = saldoInicialDaPartida(jogo.configuracao) * (apenasDados ? .06 : .015);
  const expectativas = new Map([[faces, atual]]);
  const semBonus = new Map<number, number>();
  function pessimista(n: number) {
    if (!semBonus.has(n)) semBonus.set(n, rolar(origem, partida.posicaoAnterior, n, 0, perdas));
    return semBonus.get(n)!;
  }
  let escolha: AcaoPartida | undefined;
  let melhorSaldo = atual + margem;
  function comparar(n: number, custo: number, acao: AcaoPartida) {
    if (custo > disponivel || n === faces || custo > saldoInicialDaPartida(jogo.configuracao) * .04) return;
    if (!expectativas.has(n)) expectativas.set(n, rolar(origem, partida.posicaoAnterior, n));
    const saldo = expectativas.get(n)! - custo;
    if (saldo > melhorSaldo && (!apenasDados || pessimista(n) - custo > pessimista(faces))) {
      escolha = acao;
      melhorSaldo = saldo;
    }
  }
  if (acesso || aluguelDado || ofertas.length) {
    const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
    for (const empresa of jogo.titulos) {
      if (subtipo(empresa) !== "COMBUSTIVEL") continue;
      const banco = podeAcessarBalcao(empresa, jogador.id, jogo.configuracao);
      if (!banco && !(aluguelDado && empresa === local)) continue;
      const valor = corrigir(empresa.taxaCentavos ?? tarifaPadraoDados, mercado);
      const custo = compraPropriaVaiAoBanco(empresa, jogador.id)
        ? valor + Math.round(valor * taxaImposto(jogo, "DADOS_BALCAO", empresa))
        : orcarFornecedor(ctx, empresa, valor, "", "DADOS_BALCAO").custo;
      comparar(empresa.faces ?? 8, custo, banco ? { tipo: "COMPRAR_DO_BANCO", produto: "DADO", companhiaId: empresa.id }
        : { tipo: "ALUGAR_DADO", companhiaId: empresa.id });
    }
    for (const ordem of ofertas) {
      const empresa = titulos.get(ordem.companhiaId!);
      if (!empresa || !podeNegociar(ctx, ordem, [], mercado, titulos)) continue;
      const valor = valorLoteMercado(precoOrdem(jogo, ordem, mercado, titulos), 1);
      comparar(empresa.faces ?? 8, orcarFornecedor(ctx, empresa, valor, "", "DADOS_MERCADO").custo,
        { tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 });
    }
  }
  if (escolha) return escolha;
  if (passageiros) {
    const custo = cotacaoPassagemNoBalcao(ctx, local, 1, mercado).totalCentavos;
    if (custo > disponivel) return;
    let melhor = atual + margem;
    let destino: number | undefined;
    for (const [posicao, titulo] of jogo.titulos.entries()) {
      if (posicao === origem || subtipo(titulo) !== "AVIACAO") continue;
      const ganho = rolar(posicao, undefined, faces) - custo;
      if (ganho > melhor) {
        melhor = ganho;
        destino = titulo.id;
      }
    }
    if (destino !== undefined) return { tipo: "VOAR", tituloId: destino };
  }
}
