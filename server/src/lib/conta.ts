import { createHash } from "node:crypto";
import type { DataState } from "../storage.ts";

export const digestSessaoConta = (token: string) => createHash("sha256").update(token).digest("hex");

export function autenticarConta(state: DataState, authorization: string | undefined) {
  const partes = /^Bearer ([a-f0-9-]{36})\.([a-f0-9]{64})$/.exec(authorization ?? "");
  if (!partes) return;
  const conta = state.contas.get(partes[1]);
  const sessao = digestSessaoConta(partes[2]);
  if (conta?.sessoes.includes(sessao)) return { conta, sessao };
}
