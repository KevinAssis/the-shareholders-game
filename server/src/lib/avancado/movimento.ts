import { randomInt } from "node:crypto";
import { calcularPedagio, direcoesDoGrafo, ehDireitoMovimento, type DireitoMovimento, origemAceitaPeloBilhete, valorCobertoPeloSeguro,
  type Caminhos, type Jogada, type ResultadoProvavel, type Turno } from "@core";
import type { JogoRecord } from "../../types.ts";
import { creditarBeneficio, pagarBeneficioSocial } from "../partida/beneficios.ts";
import { exigir, geografico, jogoDoJogador, subtipo, tituloPorId, type ContextoPartida } from "../partida/estado.ts";
import { cobrarPassagemNoBalcao } from "./balcao.ts";
import { cumprirDetencao, deter } from "./detencao.ts";
import { observarEconomia } from "./auditoria.ts";
import { aluguel, economia } from "./economia.ts";
import { historicoDoTitulo } from "./historicoTitulos.ts";
import { adjacencias } from "./grade.ts";
import { aluguelComCobertura, contextoPara, receita } from "./transacoes.ts";

const cache = new WeakMap<JogoRecord, number[][]>();

export function grafo(jogo: JogoRecord) {
  let vizinhos = cache.get(jogo);
  if (!vizinhos) {
    vizinhos = adjacencias(jogo.titulos);
    cache.set(jogo, vizinhos);
  }
  return vizinhos;
}

export function direcoes(ctx: ContextoPartida, posicao: number, anterior: number | undefined) {
  return direcoesDoGrafo(grafo(ctx.jogo)[posicao], ctx.jogo.titulos[posicao].jogadorId === ctx.jogador.id, anterior);
}

export function turnoDe(ctx: ContextoPartida, fase?: Turno["fase"]): Turno {
  const turno = ctx.jogo.turno;
  exigir(turno && turno.jogadorId === ctx.jogador.id && (!fase || turno.fase === fase), "ação indisponível nesta fase do turno");
  return turno;
}

function acumularProbabilidade<T extends { probabilidade: number }>(mapa: Map<string, T>, chave: string, resultado: T): void {
  const anterior = mapa.get(chave);
  if (anterior) anterior.probabilidade += resultado.probabilidade;
  else mapa.set(chave, resultado);
}

function calcularProbabilidades(ctx: ContextoPartida, posicao: number, anterior: number | undefined, restantes: number): ResultadoProvavel[] {
  type Passo = { posicao: number; anterior?: number; probabilidade: number };
  let camada: Iterable<Passo> = [{ posicao, anterior, probabilidade: 1 }];
  const resultados = new Map<string, ResultadoProvavel>();
  for (let passos = restantes; passos >= 0; passos--) {
    const proxima = new Map<string, Passo>();
    for (const passo of camada) {
      if (!passos) {
        acumularProbabilidade(resultados, `${passo.posicao}:0`, { posicao: passo.posicao, probabilidade: passo.probabilidade });
        continue;
      }
      const { opcoes, manual } = direcoes(ctx, passo.posicao, passo.anterior);
      if (manual && opcoes.length > 1) {
        acumularProbabilidade(resultados, `${passo.posicao}:${passos}`, {
          posicao: passo.posicao, probabilidade: passo.probabilidade, passosParaEscolher: passos,
        });
        continue;
      }
      for (const destino of opcoes) {
        acumularProbabilidade(proxima, `${passo.posicao}:${destino}`, {
          posicao: destino, anterior: passo.posicao, probabilidade: passo.probabilidade / opcoes.length,
        });
      }
    }
    if (!proxima.size) break;
    camada = proxima.values();
  }
  return [...resultados.values()].sort((a, b) => b.probabilidade - a.probabilidade || a.posicao - b.posicao);
}

export function preview(ctx: ContextoPartida, distancia?: number): Caminhos | undefined {
  const turno = ctx.jogo.turno;
  if (turno?.jogadorId !== ctx.jogador.id || turno.fase !== "CAMINHO" && !(turno.fase === "AJUSTE" && distancia !== undefined)) return;
  const { posicao } = jogoDoJogador(ctx.jogador);
  const atual = direcoes(ctx, posicao, distancia === undefined ? turno.anterior : jogoDoJogador(ctx.jogador).posicaoAnterior);
  const grupos: Caminhos["grupos"] = [];
  type Estado = { pos: number; anterior?: number; caminho?: number[] };
  let camada: Estado[] = [{ pos: posicao, anterior: distancia === undefined ? turno.anterior : jogoDoJogador(ctx.jogador).posicaoAnterior, caminho: [] }];
  const restantes = distancia ?? turno.restantes ?? 0;
  for (let i = 0; i < restantes; i++) {
    const proxima = new Map<string, Estado>();
    for (const passo of camada) {
      const { opcoes, manual } = direcoes(ctx, passo.pos, passo.anterior);
      if (passo.caminho && !manual && opcoes.length > 1) {
        grupos.push({ id: `${passo.pos}:${passo.anterior}:${i}`, cruzamento: passo.pos, caminho: passo.caminho,
          resultados: calcularProbabilidades(ctx, passo.pos, passo.anterior, restantes - i) });
      }
      for (const destino of opcoes) {
        const chave = `${passo.pos}:${destino}`;
        const caminho = passo.caminho && (manual || opcoes.length === 1) ? [...passo.caminho, destino] : undefined;
        if (!proxima.has(chave) || caminho) proxima.set(chave, { pos: destino, anterior: passo.pos, caminho });
      }
    }
    camada = [...proxima.values()];
  }
  const destinos = new Map<number, number[] | undefined>();
  for (const destino of camada) {
    if (!destinos.has(destino.pos) || destino.caminho) destinos.set(destino.pos, destino.caminho);
  }
  return { ...atual, destinos: [...destinos].map(([posicao, caminho]) => ({ posicao, caminho })), grupos };
}

function evento(ctx: ContextoPartida, tipo: Jogada["tipo"], percurso: number[], dados?: [number, number], faces?: number) {
  const partida = jogoDoJogador(ctx.jogador);
  partida.jogada = {
    tipo, numero: (partida.jogada?.numero ?? 0) + 1, percurso, dados,
    resultado: dados ? dados[0] + dados[1] : undefined, faces,
  };
}

function passar(ctx: ContextoPartida, posicao: number): void {
  const titulo = ctx.jogo.titulos[posicao];
  const tipo = subtipo(titulo);
  if (tipo === "INICIO") {
    creditarBeneficio(ctx, economia(ctx.jogo).bonusInicioAtualCentavos ?? 0, "Passagem pelo Início", "BONUS_INICIO");
  }
  if (tipo === "BENEFICIO_SOCIAL") pagarBeneficioSocial(ctx, titulo);
  if (tipo === "TRANSPORTE") receita(ctx, titulo, calcularPedagio(titulo.taxaCentavos, economia(ctx.jogo).indice, ctx.jogo.configuracao), "Pedágio", "PEDAGIO");
}

function chegada(ctx: ContextoPartida): void {
  const partida = jogoDoJogador(ctx.jogador);
  const titulo = ctx.jogo.titulos[partida.posicao];
  const historico = historicoDoTitulo(ctx, titulo);
  if (historico) {
    historico.chegadas++;
    const visitas = historico.visitantes;
    visitas[ctx.jogador.id] = (visitas[ctx.jogador.id] ?? 0) + 1;
  }
  partida.ofertasUsadas = false;
  if (subtipo(titulo) === "DETENCAO") deter(partida);
  if (!geografico(titulo) || titulo.jogadorId === null) return;
  const mercado = economia(ctx.jogo);
  const valor = aluguel(ctx.jogo, titulo, mercado);
  const registrar = observarEconomia(ctx, mercado);
  const apolice = titulo.jogadorId !== ctx.jogador.id
    ? ctx.jogo.seguros?.find(seguro => seguro.aceita && seguro.seguradoId === ctx.jogador.id)
    : undefined;
  const cobertura = apolice ? valorCobertoPeloSeguro(valor, apolice) : 0;
  if (!apolice) {
    receita(ctx, titulo, valor, "Aluguel", "ALUGUEL");
  } else {
    if (apolice.seguradoraId === null || apolice.companhiaId !== undefined) {
      const seguradora = apolice.companhiaId === undefined ? undefined : tituloPorId(ctx.jogo, apolice.companhiaId);
      aluguelComCobertura(ctx, titulo, seguradora, valor, cobertura);
    } else {
      receita(contextoPara(ctx, apolice.seguradoraId), titulo, cobertura, "Cobertura de aluguel", "COBERTURA_SEGURO");
      receita(ctx, titulo, valor - cobertura, "Aluguel", "ALUGUEL");
    }
    ctx.jogo.seguros = ctx.jogo.seguros?.filter(seguro => seguro.id !== apolice.id);
  }
  registrar?.({ tipo: "ALUGUEL", tituloId: titulo.id, administradorId: titulo.jogadorId, casas: titulo.casas,
    aluguelBrutoCentavos: valor, coberturaCentavos: cobertura, apoliceId: apolice?.id });
}

function avancar(ctx: ContextoPartida, escolha: number[] = [], aleatoria = false): number[] {
  const turno = turnoDe(ctx, "CAMINHO");
  const partida = jogoDoJogador(ctx.jogador);
  const percurso: number[] = [];
  while (turno.restantes) {
    const { opcoes, manual } = direcoes(ctx, partida.posicao, turno.anterior);
    let destino = opcoes.length === 1 ? opcoes[0] : undefined;
    if (escolha.length && destino !== undefined && escolha[0] === destino) escolha.shift();
    if (destino === undefined && manual && escolha.length) {
      destino = escolha.shift();
      exigir(destino !== undefined && opcoes.includes(destino), "rota inválida");
    }
    if (destino === undefined && !manual && aleatoria) {
      destino = opcoes[randomInt(opcoes.length)];
      aleatoria = false;
    }
    if (destino === undefined) break;
    turno.anterior = partida.posicao;
    partida.posicaoAnterior = partida.posicao;
    partida.posicao = destino;
    turno.restantes--;
    percurso.push(destino);
    passar(ctx, destino);
  }
  exigir(!escolha.length, "a rota atravessa um cruzamento que depende da roleta");
  if (!turno.restantes) {
    chegada(ctx);
    turno.fase = turno.dados?.[0] === turno.dados?.[1] && !partida.detido ? "DADO" : "ENCERRAR";
  }
  return percurso;
}

export function rolar(ctx: ContextoPartida, dadosFixos?: [number, number], ajuste?: DireitoMovimento | DireitoMovimento[], dadoAlugado?: number): void {
  const turno = turnoDe(ctx, "DADO");
  const partida = jogoDoJogador(ctx.jogador);
  exigir(dadoAlugado === undefined || (Number.isInteger(dadoAlugado) && dadoAlugado >= -1 &&
    (dadoAlugado === -1 || dadoAlugado < (partida.dadosAlugados?.length ?? 0))), "dado selecionado indisponível");
  const declarados = ajuste === undefined ? [] : Array.isArray(ajuste) ? ajuste : [ajuste];
  if (ajuste !== undefined) exigir(ctx.jogo.configuracao?.direitosMovimento && declarados.length > 0 && declarados.length <= 2 &&
    new Set(declarados).size === declarados.length && declarados.every((item) => ehDireitoMovimento(item) && (partida.direitosMovimento?.[item] ?? 0) > 0) &&
    !partida.detido && !turno.ajusteMovimento, "direito de movimento indisponível neste turno");
  delete turno.visitaAnterior;
  if (partida.detido) {
    cumprirDetencao(ctx);
    turno.cumpriuDetencao = true;
    turno.fase = "ENCERRAR";
    evento(ctx, "DETENCAO", []);
    return;
  }
  const alugado = dadoAlugado === -1 ? undefined : dadoAlugado === undefined
    ? partida.dadosAlugados?.shift() : partida.dadosAlugados?.splice(dadoAlugado, 1)[0];
  const faces = alugado ?? (partida.dado || 6);
  if (alugado === undefined) partida.dado = 6;
  const dados = dadosFixos ?? [randomInt(1, faces + 1), randomInt(1, faces + 1)];
  turno.dados = dados;
  const dupla = dados[0] === dados[1];
  turno.duplas = dupla ? turno.duplas + 1 : 0;
  if (ajuste) {
    const direitos = partida.direitosMovimento!;
    for (const item of declarados) direitos[item] = direitos[item]! - 1;
    turno.ajusteMovimento = declarados[0];
    turno.ajustesDeclarados = declarados;
  }
  if (turno.duplas === 3) {
    const destinos = ctx.jogo.titulos.flatMap((item, i) => subtipo(item) === "DETENCAO" ? [i] : []);
    partida.posicao = destinos[randomInt(destinos.length)];
    deter(partida);
    turno.fase = "ENCERRAR";
    turno.anterior = undefined;
    partida.posicaoAnterior = undefined;
    evento(ctx, "DETENCAO", [partida.posicao], dados, faces);
    return;
  }
  if (ajuste) {
    turno.fase = "AJUSTE";
    turno.facesDoAjuste = faces;
    evento(ctx, "DADO", [], dados, faces);
    return;
  }
  andarComDados(ctx, dados, faces);
}

function andarComDados(ctx: ContextoPartida, dados: [number, number], faces: number, ajuste?: DireitoMovimento): void {
  const turno = turnoDe(ctx);
  turno.fase = "CAMINHO";
  turno.anterior = jogoDoJogador(ctx.jogador).posicaoAnterior;
  turno.restantes = dados[0] + dados[1] + (ajuste === "MAIS_UM" ? 1 : ajuste === "MENOS_UM" ? -1 : 0);
  evento(ctx, "DADO", avancar(ctx), dados, faces);
}

export function decidirAjuste(ctx: ContextoPartida, usar: boolean, ajuste?: DireitoMovimento): void {
  const turno = turnoDe(ctx, "AJUSTE");
  exigir(typeof usar === "boolean" && turno.dados && turno.ajusteMovimento && turno.facesDoAjuste, "decisão de movimento inválida");
  const escolhido = usar ? ajuste ?? turno.ajusteMovimento : undefined;
  exigir(!escolhido || (turno.ajustesDeclarados ?? [turno.ajusteMovimento]).includes(escolhido), "direito não declarado");
  const faces = turno.facesDoAjuste;
  delete turno.facesDoAjuste;
  andarComDados(ctx, turno.dados, faces, escolhido);
}

export function resolverCruzamento(ctx: ContextoPartida, caminho?: number[]): void {
  const turno = turnoDe(ctx, "CAMINHO");
  const atual = direcoes(ctx, jogoDoJogador(ctx.jogador).posicao, turno.anterior);
  exigir(atual.opcoes.length > 1 && atual.manual === (caminho !== undefined), "escolha indisponível neste cruzamento");
  if (caminho) exigir(Array.isArray(caminho) && caminho.length > 0 && caminho.length <= (turno.restantes ?? 0) &&
    caminho.every(Number.isInteger), "trajeto inválido");
  const percurso = avancar(ctx, caminho ? [...caminho] : [], !caminho);
  exigir(percurso.length, "trajeto vazio");
  evento(ctx, "DADO", percurso);
}

export function voo(ctx: ContextoPartida, tituloId: number, indiceBilhete?: number): void {
  const turno = turnoDe(ctx);
  const jogador = jogoDoJogador(ctx.jogador);
  exigir(turno.fase !== "CAMINHO" && turno.fase !== "AJUSTE" && !turno.vooUsado && !jogador.detido && !turno.cumpriuDetencao, "voo indisponível neste momento");
  const posicao = ctx.jogo.titulos.findIndex((item) => item.id === tituloId && subtipo(item) === "AVIACAO");
  exigir(posicao >= 0 && posicao !== jogador.posicao, "selecione outro aeroporto");
  const origem = ctx.jogo.titulos[jogador.posicao];
  const bilhete = indiceBilhete === undefined ? undefined : jogador.bilhetes?.[indiceBilhete];
  if (indiceBilhete === undefined) {
    exigir(subtipo(origem) === "AVIACAO", "o voo com tarifa original parte de um aeroporto");
    cobrarPassagemNoBalcao(ctx, origem, 1, "Voo imediato");
  } else {
    exigir(bilhete, "passagem inválida");
    exigir(origemAceitaPeloBilhete(bilhete, origem?.id),
      "use esta passagem no aeroporto emissor");
    jogador.bilhetes!.splice(indiceBilhete, 1);
    if (bilhete.categoria === 3) turno.fase = "ENCERRAR";
  }
  delete turno.visitaAnterior;
  turno.vooUsado = true;
  turno.anterior = undefined;
  jogador.posicao = posicao;
  jogador.posicaoAnterior = undefined;
  chegada(ctx);
  evento(ctx, "VOO", [posicao]);
}
