import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

let segredo = randomBytes(32);
const duracao = 24 * 60 * 60 * 1000;

export function iniciarSessoes(diretorio: string): void {
  const arquivo = join(diretorio, "sessao.key");
  try {
    writeFileSync(arquivo, randomBytes(32), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
  }
  const chave = readFileSync(arquivo);
  if (chave.length !== 32) throw new Error("Chave de assinatura de sessão inválida");
  segredo = chave;
}

function assinatura(dados: string): Buffer {
  return createHmac("sha256", segredo).update(dados).digest();
}

export function criarSessao(jogoId: number, jogadorId: number): string {
  const dados = `${jogoId}.${jogadorId}.${Date.now() + duracao}`;
  return `${dados}.${assinatura(dados).toString("base64url")}`;
}

export function lerSessao(header: string | undefined, jogoId: number): number | null {
  const token = /^Bearer (\d+)\.(\d+)\.(\d+)\.([\w-]{43})$/.exec(header ?? "");
  if (!token || Number(token[1]) !== jogoId || Number(token[3]) <= Date.now()) return null;
  const recebida = Buffer.from(token[4], "base64url");
  const esperada = assinatura(token.slice(1, 4).join("."));
  return timingSafeEqual(recebida, esperada) ? Number(token[2]) : null;
}

// Credencial de leitura para o Android, sem acesso às ações ou ao chat.
export function criarAviso(jogoId: number, jogadorId: number): string {
  const dados = `vez.${jogoId}.${jogadorId}.${Date.now() + 90 * duracao}`;
  return `${dados}.${assinatura(dados).toString("base64url")}`;
}

export function lerAviso(token: unknown): { jogoId: number; jogadorId: number } | undefined {
  if (typeof token !== "string") return;
  const partes = /^vez\.(\d+)\.(\d+)\.(\d+)\.([\w-]{43})$/.exec(token);
  if (!partes || Number(partes[3]) <= Date.now()) return;
  const esperada = assinatura(token.slice(0, token.lastIndexOf(".")));
  if (!timingSafeEqual(Buffer.from(partes[4], "base64url"), esperada)) return;
  return { jogoId: Number(partes[1]), jogadorId: Number(partes[2]) };
}
