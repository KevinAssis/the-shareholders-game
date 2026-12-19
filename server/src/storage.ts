import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Configuracao, Jogo } from "@core";
import type { ContaRecord, JogoRecord, JogadorRecord, MetaRecord } from "./types.ts";

export interface DataState {
  dir: string;
  jogos: Map<number, JogoRecord>;
  contas: Map<string, ContaRecord>;
  nextId: number;
}

function loadJson<T>(file: string, fallback: T): T {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8")) as T;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return fallback;
    throw error;
  }
}

function writeAtomic(file: string, data: unknown, mode?: number): void {
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), { encoding: "utf8", mode });
  fs.renameSync(tmp, file);
}

function jogoFile(dir: string, id: number): string {
  return path.join(dir, "jogos", `${id}.json`);
}

function saveMeta(state: DataState, nextId: number): void {
  writeAtomic(path.join(state.dir, "meta.json"), { nextId, formato: 2 });
}

export function initStorage(): DataState {
  const dir = process.env.BANCO_DATA_DIR ?? process.env.SHAREHOLDERS_GAME_DATA_DIR ?? fileURLToPath(new URL("../data", import.meta.url));
  const jogosDir = path.join(dir, "jogos");
  fs.mkdirSync(jogosDir, { recursive: true });

  const meta = loadJson<MetaRecord>(path.join(dir, "meta.json"), { nextId: 1 });
  const contas = loadJson<ContaRecord[]>(path.join(dir, "contas.json"), []);
  const state: DataState = { dir, jogos: new Map(), contas: new Map(contas.map(conta => [conta.id, conta])), nextId: meta.nextId };
  for (const arquivo of fs.readdirSync(jogosDir)) {
    if (!/^\d+\.json$/.test(arquivo)) continue;
    const jogo = loadJson<JogoRecord | null>(path.join(jogosDir, arquivo), null);
    if (jogo) state.jogos.set(jogo.id, jogo);
  }

  if (meta.formato !== 2) {
    const jogos = loadJson<Jogo[]>(path.join(dir, "jogos.json"), []);
    const jogadores = loadJson<JogadorRecord[]>(path.join(dir, "jogadores.json"), []);
    for (const antigo of jogos) {
      if (state.jogos.has(antigo.id)) continue;
      const jogo: JogoRecord = {
        id: antigo.id, nome: antigo.nome, dataCriacao: antigo.dataCriacao, ativo: false,
        jogadores: jogadores.filter((jogador) => jogador.jogoId === antigo.id),
        titulos: [], propostas: [],
      };
      writeAtomic(jogoFile(dir, jogo.id), jogo);
      state.jogos.set(jogo.id, jogo);
    }
  }
  for (const jogo of state.jogos.values()) {
    state.nextId = Math.max(state.nextId, jogo.id + 1);
    for (const registro of [...jogo.jogadores, ...jogo.titulos]) {
      state.nextId = Math.max(state.nextId, registro.id + 1);
    }
  }
  if (meta.formato !== 2 || meta.nextId !== state.nextId) saveMeta(state, state.nextId);
  return state;
}

export function saveJogo(state: DataState, jogo: JogoRecord, nextId = state.nextId): void {
  if (nextId !== state.nextId) {
    saveMeta(state, nextId);
    state.nextId = nextId;
  }
  writeAtomic(jogoFile(state.dir, jogo.id), jogo);
  state.jogos.set(jogo.id, jogo);
}

export function salvarConta(state: DataState, conta: ContaRecord): void {
  const contas = new Map(state.contas).set(conta.id, conta);
  writeAtomic(path.join(state.dir, "contas.json"), [...contas.values()], 0o600);
  state.contas = contas;
}

export function configuracaoPadraoDoServidor(state: DataState): Configuracao | undefined {
  return loadJson<Configuracao | undefined>(path.join(state.dir, "preferencias-jogos.json"), undefined);
}

export function salvarPadraoDoServidor(state: DataState, configuracao: Configuracao): void {
  writeAtomic(path.join(state.dir, "preferencias-jogos.json"), configuracao);
}

export function deleteJogo(state: DataState, id: number): void {
  fs.unlinkSync(jogoFile(state.dir, id));
  state.jogos.delete(id);
}
