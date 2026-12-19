import { lerSessao } from "./lib/sessao.ts";
import type http from "node:http";
import { WebSocketServer, type WebSocket } from "ws";

export type BroadcastMessage = { tipo: string; idJogo?: number } & Record<string, unknown>;

export function createBroadcaster(jogadorNaSala: (jogoId: number, jogadorId: number) => boolean) {
  let wss: WebSocketServer | null = null;
  const salas = new WeakMap<WebSocket, number>();
  const chats = new WeakSet<WebSocket>();
  const avisos = new WeakMap<WebSocket, Set<number>>();
  const avisosGlobais = new WeakSet<WebSocket>();
  const presenca = new Map<WebSocket, { sala: number; token?: string }>();
  function enviarPresenca(sala: number) {
    const conectados = new Set<number>();
    for (const [socket, entrada] of presenca) {
      if (entrada.sala !== sala || socket.readyState !== socket.OPEN) continue;
      const jogadorId = lerSessao(entrada.token, sala);
      if (jogadorId !== null && jogadorNaSala(sala, jogadorId)) conectados.add(jogadorId);
    }
    const mensagem = JSON.stringify({ jogadores: [...conectados] });
    for (const [socket, entrada] of presenca) {
      if (entrada.sala === sala && socket.readyState === socket.OPEN) socket.send(mensagem);
    }
  }

  const executores = new WeakSet<WebSocket>();

  const broadcast = (msg: BroadcastMessage) => {
    if (!wss) return;
    const text = JSON.stringify(msg);
    for (const client of wss.clients) {
      const sala = salas.get(client);
      if (!presenca.has(client) && !executores.has(client) && client.readyState === client.OPEN && (sala === undefined || msg.idJogo === sala)) {
        if (chats.has(client) && msg.tipo !== "chat") continue;
        const partidas = avisos.get(client);
        if (partidas || avisosGlobais.has(client)) {
          if (msg.tipo !== "chat" && msg.idJogo && (!partidas || partidas.has(msg.idJogo))) {
            client.send(JSON.stringify({ tipo: msg.tipo, idJogo: msg.idJogo }));
          }
        } else client.send(text);
      }
    }
  };

  const attach = ({ server, conectarBot }: { server: http.Server; conectarBot?: (client: WebSocket, idJogo: number) => void }) => {
    wss = new WebSocketServer({ server, path: "/api/ws", maxPayload: 16_384 });
    wss.on("connection", (client, req) => {
      const parametros = new URL(req.url ?? "/", "http://localhost").searchParams;
      const id = parametros.get("jogo");
      client.on("error", () => client.terminate());
      if (parametros.get("canal") === "presenca" && id && /^\d+$/.test(id)) {
        const entrada: { sala: number; token?: string } = { sala: Number(id) };
        presenca.set(client, entrada);
        let respondeu = true;
        client.on("pong", () => { respondeu = true; });
        const pulso = setInterval(() => {
          if (!respondeu) return client.terminate();
          respondeu = false;
          client.ping();
          if (entrada.token && lerSessao(entrada.token, entrada.sala) === null) {
            delete entrada.token;
            enviarPresenca(entrada.sala);
          }
        }, 20_000).unref();
        client.on("message", (dados) => {
          try {
            const { token } = JSON.parse(dados.toString());
            entrada.token = typeof token === "string" ? `Bearer ${token}` : undefined;
            enviarPresenca(entrada.sala);
          } catch { client.close(1008); }
        });
        client.on("close", () => {
          clearInterval(pulso);
          presenca.delete(client);
          if (entrada.token) enviarPresenca(entrada.sala);
        });
        enviarPresenca(entrada.sala);
        return;
      }
      if (parametros.get("executarBots") === "1") {
        executores.add(client);
        if (id && /^\d+$/.test(id) && conectarBot) conectarBot(client, Number(id));
        else client.close(1008);
        return;
      }
      if (id && /^\d+$/.test(id)) salas.set(client, Number(id));
      if (parametros.get("canal") === "chat") chats.add(client);
      if (parametros.get("canal") === "avisos") avisosGlobais.add(client);
      const ids = parametros.get("avisos");
      if (ids) avisos.set(client, new Set(ids.split(",", 50).map(Number)));
    });
    return wss;
  };
  return { attach, broadcast };
}
