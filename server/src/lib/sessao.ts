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
