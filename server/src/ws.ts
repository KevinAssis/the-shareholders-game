import type http from "node:http";
import { WebSocketServer, type WebSocket } from "ws";

export type BroadcastMessage = { tipo: string; idJogo?: number } & Record<string, unknown>;

export function createBroadcaster() {
  let wss: WebSocketServer | null = null;
  const salas = new WeakMap<WebSocket, number>();
  const chats = new WeakSet<WebSocket>();
  const avisos = new WeakMap<WebSocket, Set<number>>();
  const executores = new WeakSet<WebSocket>();

  const broadcast = (msg: BroadcastMessage) => {
    if (!wss) return;
    const text = JSON.stringify(msg);
    for (const client of wss.clients) {
      const sala = salas.get(client);
      if (!executores.has(client) && client.readyState === client.OPEN && (sala === undefined || msg.idJogo === sala)) {
        if (chats.has(client) && msg.tipo !== "chat") continue;
        const partidas = avisos.get(client);
        if (partidas) {
          if (msg.tipo !== "chat" && msg.idJogo && partidas.has(msg.idJogo)) {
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
      if (parametros.get("executarBots") === "1") {
        executores.add(client);
        if (id && /^\d+$/.test(id) && conectarBot) conectarBot(client, Number(id));
        else client.close(1008);
        return;
      }
      if (id && /^\d+$/.test(id)) salas.set(client, Number(id));
      if (parametros.get("canal") === "chat") chats.add(client);
      const ids = parametros.get("avisos");
      if (ids) avisos.set(client, new Set(ids.split(",", 50).map(Number)));
    });
    return wss;
  };
  return { attach, broadcast };
}
