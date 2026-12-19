import { calcularPedagio, beneficioSocialDoTitulo, cotasDoTitulo, cotasPorTitulo, saldoInicialDaPartida, ordenarRotas, valorDoTrajeto,
  valorCobertoPeloSeguro, type RotaBot, type AcaoPartida } from "@core";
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

export function viagemPorValorEsperado(ctx: ContextoPartida, disponivel: number): AcaoPartida | undefined {
  const { jogo, jogador, carteira } = ctx;
  const partida = jogador.partida!;
  const turno = jogo.turno!;
  const origem = partida.posicao;
  if (carteira.detido || turno.cumpriuDetencao) return;
  const visita = acoesDaVisita(ctx);
  const local = jogo.titulos[origem];
  const passageiros = visita?.balcao === "AVIACAO" && !turno.vooUsado;
  const aluguelDado = visita?.balcao === "COMBUSTIVEL" && !carteira.ofertasUsadas && !carteira.dadosAlugados?.length;
  if (!passageiros && !aluguelDado) return;
  const { passagem, chegada, mercado } = modeloTrajeto(ctx, disponivel);
  const continuar = valorDoTrajeto(passagem, chegada, (posicao, anterior) => direcoes(ctx, posicao, anterior));
  function rolar(posicao: number, anterior: number | undefined, faces: number) {
    let esperado = 0;
    for (let distancia = 2; distancia <= faces * 2; distancia++) {
      const peso = faces - Math.abs(faces + 1 - distancia);
      esperado += peso * continuar(posicao, anterior, distancia);
    }
    return esperado / (faces * faces);
  }
  const faces = carteira.dadosAlugados?.[0] ?? carteira.dado;
  const atual = rolar(origem, partida.posicaoAnterior, faces);
  const margem = saldoInicialDaPartida(jogo.configuracao) * .015;
  if (aluguelDado) {
    const custo = corrigir(local.taxaCentavos ?? 1500, mercado) * (1 + taxaImposto(jogo, "DADOS_BALCAO", local));
    if (custo <= disponivel && rolar(origem, partida.posicaoAnterior, local.faces ?? 8) - custo > atual + margem) {
      return { tipo: "ALUGAR_DADO", companhiaId: local.id };
    }
  }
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
