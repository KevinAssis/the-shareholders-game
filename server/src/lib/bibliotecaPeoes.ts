import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { DataState } from "../storage.ts";

export const raizPeoesSalvos = "/api/jogadores/peoes-salvos/";
export const maximoModeloPeao = 2 * 1024 * 1024;
const nomeArquivo = /^[a-f\d]{64}\.(png|glb)$/;
const MiB = 1024 ** 2;

function configuracaoMiB(variavel: string, padrao: number) {
  const valor = process.env[variavel];
  const numero = valor?.trim() ? Number(valor) : padrao;
  return Number.isSafeInteger(numero) && numero >= 0 && Number.isSafeInteger(numero * MiB) ? numero * MiB : padrao * MiB;
}

function diretorio(state: DataState) {
  return path.join(state.dir, "peoes-salvos");
}

export function espacoPeoesSalvos(state: DataState) {
  const dir = diretorio(state);
  const nomes = fs.existsSync(dir) ? fs.readdirSync(dir) : [];
  let usoBytes = 0;
  let arquivos = 0;
  for (const nome of nomes) {
    if (!nomeArquivo.test(nome)) continue;
    const info = fs.statSync(path.join(dir, nome), { throwIfNoEntry: false });
    if (!info?.isFile()) continue;
    arquivos++;
    usoBytes += Math.max(info.size, info.blocks * 512);
  }
  const volume = fs.statfsSync(state.dir);
  const livreDiscoBytes = volume.bavail * volume.bsize;
  const limiteBytes = configuracaoMiB("BANCO_PEOES_LIMITE_MIB", 64);
  const reservaDiscoBytes = configuracaoMiB("BANCO_PEOES_RESERVA_DISCO_MIB", 32);
  const restanteBytes = Math.max(0, Math.min(limiteBytes - usoBytes, livreDiscoBytes - reservaDiscoBytes));
  return { arquivos, usoBytes, limiteBytes, reservaDiscoBytes, livreDiscoBytes, restanteBytes, blocoBytes: volume.bsize };
}

export class BibliotecaCheia extends Error {
  constructor() { super("Espaço insuficiente na biblioteca de peões do servidor."); }
}

export function guardarPeao(state: DataState, dados: Buffer, formato: "png" | "glb") {
  const hash = createHash("sha256").update(dados).digest("hex");
  const nome = `${hash}.${formato}`;
  const dir = diretorio(state);
  const destino = path.join(dir, nome);
  if (fs.existsSync(destino)) return raizPeoesSalvos + nome;

  const { restanteBytes, blocoBytes } = espacoPeoesSalvos(state);
  if (Math.ceil(dados.length / blocoBytes) * blocoBytes > restanteBytes) throw new BibliotecaCheia();
  fs.mkdirSync(dir, { recursive: true });
  const temporario = path.join(dir, `.${nome}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(temporario, dados);
    fs.renameSync(temporario, destino);
  } catch (error) {
    fs.rmSync(temporario, { force: true });
    if ((error as NodeJS.ErrnoException).code === "ENOSPC") throw new BibliotecaCheia();
    throw error;
  }
  return raizPeoesSalvos + nome;
}

export function arquivoPeaoSalvo(state: DataState, nome: string) {
  if (!nomeArquivo.test(nome)) return;
  const arquivo = path.resolve(diretorio(state), nome);
  if (fs.statSync(arquivo, { throwIfNoEntry: false })?.isFile()) return arquivo;
}

export function peaoSalvoExiste(state: DataState, url: unknown, formato: "png" | "glb"): url is string {
  return typeof url === "string" && url.startsWith(raizPeoesSalvos) && url.endsWith(`.${formato}`) &&
    !!arquivoPeaoSalvo(state, url.slice(raizPeoesSalvos.length));
}
