import { randomUUID } from "node:crypto";
import type { TrabalhoBot } from "@core";
import type { WebSocket } from "ws";
import { saveJogo, type DataState } from "../../storage.ts";
import type { JogoRecord } from "../../types.ts";
import type { BroadcastMessage } from "../../ws.ts";
import { lerSessao } from "../sessao.ts";
import { aplicarCandidatosDelegados, executarPassoBot, jogarBots, prepararPassoDelegado, responsavelDoProximoBot } from "./bots.ts";
import { expirarTurno } from "./tempo.ts";
import { notificacao } from "./sincronizacao.ts";

type Conexao = { socket: WebSocket; jogadorId: number; token: string };
type Trabalho = {
  pedido: TrabalhoBot;
  candidatos: NonNullable<ReturnType<typeof prepararPassoDelegado>>["candidatos"];
  jogo: JogoRecord;
  conexao: Conexao;
  expira: number;
};

export function criarDelegacaoBots(state: DataState, broadcast: (msg: BroadcastMessage) => void) {
  const conexoes = new Map<number, Set<Conexao>>();
  const trabalhos = new Map<number, Trabalho>();

  function autorizado(jogo: JogoRecord, conexao: Conexao): boolean {
    return conexao.socket.readyState === conexao.socket.OPEN &&
      lerSessao(conexao.token, jogo.id) === conexao.jogadorId &&
      jogo.jogadores.some(({ id, bot }) => id === conexao.jogadorId && !bot);
  }

  function executor(jogo: JogoRecord, jogadorId: number): Conexao | undefined {
    for (const conexao of conexoes.get(jogo.id) ?? []) {
      if (conexao.jogadorId === jogadorId && autorizado(jogo, conexao)) return conexao;
    }
  }

  function enviar(trabalho: Trabalho) {
    trabalhos.set(trabalho.jogo.id, trabalho);
    const { socket } = trabalho.conexao;
    socket.send(JSON.stringify(trabalho.pedido), (erro) => { if (erro) socket.terminate(); });
  }

  function concluir(idJogo: number, conexao: Conexao, mensagem: Record<string, unknown>) {
    const trabalho = trabalhos.get(idJogo);
    if (!trabalho || trabalho.conexao !== conexao || mensagem.id !== trabalho.pedido.id ||
        mensagem.versao !== trabalho.pedido.versao || Date.now() >= trabalho.expira ||
        state.jogos.get(idJogo) !== trabalho.jogo || !autorizado(trabalho.jogo, conexao)) return;

    const { ordem } = mensagem;
    const { candidatos, jogo } = trabalho;
    if (!Array.isArray(ordem) || ordem.length !== candidatos.length ||
        !ordem.every((i: unknown) => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < candidatos.length) ||
        new Set(ordem).size !== candidatos.length) return;

    trabalhos.delete(idJogo);
    if (expirarTurno({ state, broadcast }, jogo)) return;
    const passo = aplicarCandidatosDelegados(jogo, ordem.map((i: number) => candidatos[i]), Date.now()) ??
      executarPassoBot(jogo);
    if (!passo) return;
    saveJogo(state, passo.jogo);
    broadcast(notificacao(passo.jogo, jogo));
  }

  function conectar(socket: WebSocket, idJogo: number) {
    let conexao: Conexao | undefined;
    const prazoAutenticacao = setTimeout(() => socket.close(1008), 5_000).unref();
    socket.on("message", (dados, binario) => {
      if (binario || dados.toString().length > 16_384) return;
      try {
        const mensagem = JSON.parse(dados.toString()) as Record<string, unknown> | null;
        if (mensagem?.tipo === "resultado-bot" && conexao) concluir(idJogo, conexao, mensagem);
        if (!conexao && mensagem?.tipo === "autenticar-bot" && typeof mensagem.token === "string") {
          const jogo = state.jogos.get(idJogo);
          const token = `Bearer ${mensagem.token}`;
          const jogadorId = lerSessao(token, idJogo);
          if (!jogo || jogadorId === null || !jogo.jogadores.some(({ id, bot }) => id === jogadorId && !bot)) {
            socket.close(1008);
            return;
          }
          clearTimeout(prazoAutenticacao);
          const lista = conexoes.get(idJogo) ?? new Set<Conexao>();
          conexao = { socket, jogadorId, token };
          lista.add(conexao);
          conexoes.set(idJogo, lista);
          socket.send(JSON.stringify({ tipo: "executor-autenticado" }));
        }
      } catch (erro) {
        if (!(erro instanceof SyntaxError)) console.error("Erro ao concluir jogada delegada:", erro);
      }
    });
    socket.once("close", () => {
      clearTimeout(prazoAutenticacao);
      const lista = conexoes.get(idJogo);
      if (conexao) lista?.delete(conexao);
      if (!lista?.size) conexoes.delete(idJogo);
      const trabalho = trabalhos.get(idJogo);
      if (trabalho && trabalho.conexao === conexao && Date.now() < trabalho.expira && state.jogos.get(idJogo) === trabalho.jogo) {
        const substituta = executor(trabalho.jogo, trabalho.conexao.jogadorId);
        if (substituta) enviar({ ...trabalho, conexao: substituta, pedido: { ...trabalho.pedido, id: randomUUID() } });
      }
    });
  }

  function delegar(jogo: JogoRecord, agora: number): boolean {
    const anterior = trabalhos.get(jogo.id);
    if (anterior) {
      if (anterior.jogo === jogo && agora < anterior.expira && autorizado(jogo, anterior.conexao)) return true;
      trabalhos.delete(jogo.id);
      return false;
    }
    const responsavel = responsavelDoProximoBot(jogo);
    if (responsavel === undefined) return false;
    const conexao = executor(jogo, responsavel);
    if (!conexao) return false;
    const preparado = prepararPassoDelegado(jogo, responsavel, agora);
    if (!preparado?.candidatos.length || preparado.candidatos.length > 1_024) return false;
    const pedido: TrabalhoBot = {
      tipo: "calcular-bot",
      id: randomUUID(),
      versao: jogo.versao ?? 0,
      quantidade: preparado.candidatos.length,
      hibrido: preparado.hibrido,
      rota: preparado.rota,
    };
    enviar({ pedido, candidatos: preparado.candidatos, conexao, jogo, expira: agora + 900 });
    return true;
  }

  function jogar(agora = Date.now()) {
    for (const id of trabalhos.keys()) if (!state.jogos.has(id)) trabalhos.delete(id);
    jogarBots(state, broadcast, agora, delegar);
  }

  return { conectar, jogar };
}
