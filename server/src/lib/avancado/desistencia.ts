import type { Divida } from "@core";
import type { JogadorRecord, JogoRecord } from "../../types.ts";
import { creditar, jurosPorMinuto } from "../partida/carteira.ts";
import { exigir, jogoDoJogador, type ContextoPartida } from "../partida/estado.ts";
import { apurarDoacao } from "./admissoes.ts";
import { cotas, economia } from "./economia.ts";
import { separarAlugueis } from "./historicoTitulos.ts";
import { atualizarOperacoes } from "./operacao.ts";
import { apurarParticipacaoBots } from "./participacaoBots.ts";
import { avancarTurno } from "./governo.ts";

function repartir(total: number, jogadores: JogadorRecord[], inicio: number,
  registrar: (jogador: JogadorRecord, parcela: number) => void): void {
  const base = Math.trunc(total / jogadores.length);
  const resto = total % jogadores.length;
  const quantidade = base ? jogadores.length : Math.abs(resto);
  for (let i = 0; i < quantidade; i++) {
    const parcela = base + (i < Math.abs(resto) ? Math.sign(resto) : 0);
    registrar(jogadores[(inicio + i) % jogadores.length], parcela);
  }
}

const componentes = ["naoReservadoCentavos", "jurosCentavos", "impostosCentavos", "impostosNaoArrecadadosCentavos", "jurosFracao"] as const;

function transferirDivida(ctx: ContextoPartida, credorId: number | null, parcela: Divida): void {
  if (ctx.jogador.id === credorId) {
    // Ao unir credor e devedor, devolvemos só o valor que já estava reservado no saldo.
    creditar(ctx, parcela.valorCentavos - (parcela.naoReservadoCentavos ?? 0), "Reserva liberada na desistência", credorId);
    return;
  }
  const destino = ctx.carteira.dividas.find((item) => item.credorId === credorId &&
    item.jurosEmprestimoPercentual === parcela.jurosEmprestimoPercentual && item.rodadaOrigem === parcela.rodadaOrigem);
  if (!destino) {
    ctx.carteira.dividas.push({ ...parcela, credorId });
    return;
  }
  if (parcela.alugueisPorTitulo) {
    const origem = destino.alugueisPorTitulo ??= {};
    for (const [id, valor] of Object.entries(parcela.alugueisPorTitulo)) origem[+id] = (origem[+id] ?? 0) + valor;
  }
  destino.valorCentavos += parcela.valorCentavos;
  destino.atualizadoEm = Math.max(destino.atualizadoEm, parcela.atualizadoEm);
  for (const campo of componentes) {
    if (parcela[campo] !== undefined) destino[campo] = (destino[campo] ?? 0) + parcela[campo];
  }
}

function repartirDivida(divida: Divida, jogadores: JogadorRecord[], inicio: number,
  registrar: (jogador: JogadorRecord, parcela: Divida) => void): void {
  let anteriores = 0;
  const alugueis = divida.alugueisPorTitulo && { ...divida.alugueisPorTitulo };
  repartir(divida.valorCentavos, jogadores, inicio, (jogador, valorCentavos) => {
    const anterior = anteriores / divida.valorCentavos;
    anteriores += valorCentavos;
    const acumulado = anteriores / divida.valorCentavos;
    const parcela = { ...divida, valorCentavos,
      alugueisPorTitulo: separarAlugueis(alugueis, valorCentavos, divida.valorCentavos - anteriores + valorCentavos) };
    for (const campo of componentes) {
      const total = divida[campo];
      if (total === undefined) continue;
      parcela[campo] = campo === "jurosFracao" ? total * (valorCentavos / divida.valorCentavos)
        : Math.round(total * acumulado) - Math.round(total * anterior);
    }
    registrar(jogador, parcela);
  });
}

function redistribuirTitulos(jogo: JogoRecord, saiu: number, restantes: JogadorRecord[]): void {
  const ordem = new Map(restantes.map(({ id }, i) => [id, i]));
  let inicio = 0;
  for (const titulo of jogo.titulos) {
    const partes = cotas(titulo);
    const quant = partes[saiu] ?? 0;
    if (!quant && titulo.jogadorId !== saiu) continue;
    const novas = { ...partes };
    delete novas[saiu];
    repartir(quant, restantes, inicio, ({ id }, valor) => { novas[id] = (novas[id] ?? 0) + valor; });
    titulo.cotas = novas;
    if (titulo.jogadorId === saiu) {
      // Em empate, alterna a prioridade de controle entre os participantes.
      const prioridade = (id: number) => ((ordem.get(id) ?? 0) + restantes.length - inicio) % restantes.length;
      titulo.jogadorId = restantes.map(({ id }) => id).reduce((melhor, id) => {
        const partes = novas[id] ?? 0;
        const partesMelhor = novas[melhor] ?? 0;
        return partes > partesMelhor || (partes === partesMelhor && prioridade(id) < prioridade(melhor)) ? id : melhor;
      });
    }
    inicio = (inicio + 1) % restantes.length;
  }
}

export function desistir(ctx: ContextoPartida, confirmado: boolean): void {
  const { jogo, jogador, carteira, agora } = ctx;
  const turno = jogo.turno;
  exigir(confirmado === true, "confirme a desistência da partida");
  exigir(jogo.jogadores.length > 1, "é preciso outro jogador para receber os bens e as dívidas");

  const saiu = jogador.id;
  const indice = jogo.jogadores.findIndex(({ id }) => id === saiu);
  const proximo = (indice + 1) % jogo.jogadores.length;
  const sucessor = jogo.jogadores[proximo];
  const restantes = jogo.jogadores.filter(({ id }) => id !== saiu);
  const contextos = new Map(restantes.map((pessoa) =>
    [pessoa.id, { ...ctx, jogador: pessoa, carteira: jogoDoJogador(pessoa) }]));
  const { juros } = economia(jogo);
  for (const participante of contextos.values()) jurosPorMinuto(jogo, participante.carteira, agora, juros);

  repartir(carteira.saldoCentavos, restantes, 0, (pessoa, valor) =>
    creditar(contextos.get(pessoa.id)!, valor, "Saldo recebido na desistência", saiu));

  // Redireciona as dívidas dos demais com o jogador que saiu.
  for (const [i, pessoa] of restantes.entries()) {
    const devedor = contextos.get(pessoa.id)!;
    const redirecionadas = devedor.carteira.dividas.filter(({ credorId }) => credorId === saiu);
    devedor.carteira.dividas = devedor.carteira.dividas.filter(({ credorId }) => credorId !== saiu);
    for (const divida of redirecionadas) {
      repartirDivida(divida, restantes, i, (credor, parcela) => transferirDivida(devedor, credor.id, parcela));
    }
  }
  for (const [i, divida] of carteira.dividas.entries()) {
    repartirDivida(divida, restantes, i % restantes.length, (pessoa, parcela) =>
      transferirDivida(contextos.get(pessoa.id)!, divida.credorId, parcela));
  }

  redistribuirTitulos(jogo, saiu, restantes);
  jogo.ordens = jogo.ordens?.flatMap((ordem) => {
    if (ordem.autorId === saiu) return [];
    if (!ordem.destinatarios?.includes(saiu)) return [ordem];
    const destinatarios = ordem.destinatarios.filter((id) => id !== saiu);
    return destinatarios.length ? [{ ...ordem, destinatarios }] : [];
  });
  jogo.seguros = jogo.seguros?.filter(({ companhiaId, seguradoraId, seguradoId }) =>
    seguradoId !== saiu && (companhiaId !== undefined || seguradoraId !== saiu));
  jogo.admissoes = jogo.admissoes?.filter(({ jogadorId }) => jogadorId !== saiu);
  for (const admissao of jogo.admissoes ?? []) {
    admissao.eleitores = admissao.eleitores.filter((id) => id !== saiu);
    admissao.participantesAnteriores = admissao.participantesAnteriores?.filter((id) => id !== saiu);
    if (admissao.voto?.situacao !== "ABERTO") continue;
    admissao.voto.aFavor = admissao.voto.aFavor.filter((id) => id !== saiu);
    apurarDoacao(jogo, admissao);
  }
  for (const voto of jogo.votos ?? []) {
    if (voto.situacao !== "ABERTO") continue;
    voto.aFavor = voto.aFavor.filter((id) => id !== saiu);
    voto.contra = voto.contra.filter((id) => id !== saiu);
  }
  jogo.jogadores = restantes;
  if (jogo.leilao) jogo.leilao.lances = jogo.leilao.lances.filter(({ jogadorId }) => jogadorId !== saiu);
  jogo.candidaturasOlimpicas = jogo.candidaturasOlimpicas?.filter(({ jogadorId }) => jogadorId !== saiu);
  atualizarOperacoes(ctx, turno?.rodada ?? 1);
  jogo.jogaramNaRodada = jogo.jogaramNaRodada?.filter((id) => id !== saiu);
  if (turno?.jogadorId === saiu) avancarTurno(ctx, sucessor.id, proximo === 0);
  else if (turno?.visitaAnterior?.jogadorId === saiu) delete turno.visitaAnterior;
  if (!jogador.bot) apurarParticipacaoBots(ctx);
}
