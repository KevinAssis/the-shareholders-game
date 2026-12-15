import express from "express";
import type http from "node:http";
import type { DataState } from "./storage.ts";
import { createBroadcaster } from "./ws.ts";
import { registerRoutes } from "./routes/index.ts";
import { criarDelegacaoBots } from "./lib/avancado/delegacaoBots.ts";

export function createApp(state: DataState) {
  const app = express();
  app.use(express.json());

  const broadcaster = createBroadcaster((jogoId, jogadorId) =>
    state.jogos.get(jogoId)?.jogadores.some(({ id, bot }) => id === jogadorId && !bot) ?? false);
  const delegacao = criarDelegacaoBots(state, broadcaster.broadcast);
  registerRoutes(app, { state, broadcast: broadcaster.broadcast });

  return {
    app,
    attachWebSocket: ({ server }: { server: http.Server }) =>
      broadcaster.attach({ server, conectarBot: delegacao.conectar }),
    jogarBots: delegacao.jogar,
    broadcast: broadcaster.broadcast,
  };
}
