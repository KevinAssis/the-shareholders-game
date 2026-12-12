import type { DataState } from "../storage.ts";
import type { BroadcastMessage } from "../ws.ts";

// Contexto compartilhado por todos os endpoints: leitura/escrita do estado
// e broadcast para os clientes conectados via WebSocket.
export interface RouteContext {
  state: DataState;
  broadcast: (msg: BroadcastMessage) => void;
}
