import { spawnSync } from "node:child_process";
import { closeSync, mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "vitest";
import type { Pedido, Resposta } from "./ambiente.ts";

test("repete placar e decisões após executar outra partida no mesmo simulador", () => {
  const pasta = mkdtempSync(join(tmpdir(), "shareholders-treino-"));
  const entrada = join(pasta, "entrada.ndjson");
  const saida = join(pasta, "saida.ndjson");
  const pedido: Pedido = { semente: 72113, rodadas: 4, quantidade: 44, familia: "credito",
    assentos: ["INVESTIDOR", "NEGOCIADOR", "PRUDENTE", "CONTEXTUAL"] };
  const interativo: Pedido = { ...pedido, assentos: ["ATUAL", "NEGOCIADOR", "PRUDENTE", "INVESTIDOR"] };
  try {
    const comandos = [
      [{ id: 0, pedido }, { id: 1, pedido: interativo }],
      [{ id: 2, pedido: { ...pedido, semente: 91, familia: "mobilidade" } }],
      [{ id: 3, pedido }, { id: 4, pedido: interativo }],
      [{ id: 1, acao: 0 }, { id: 4, acao: 0 }],
    ];
    writeFileSync(entrada, comandos.map((lote) => JSON.stringify(lote)).join("\n") + "\n");
    const stdin = openSync(entrada, "r");
    const stdout = openSync(saida, "w");
    try {
      const worker = spawnSync(process.execPath, ["--import", "tsx", "src/treino/worker.ts"],
        { cwd: fileURLToPath(new URL("../../", import.meta.url)), stdio: [stdin, stdout, "inherit"], timeout: 5000 });
      expect(worker.error).toBeUndefined();
      expect(worker.status).toBe(0);
    } finally {
      closeSync(stdin);
      closeSync(stdout);
    }
    const [primeira, avulsa, repetida, avancou] = readFileSync(saida, "utf8").trim().split("\n")
      .map((linha) => JSON.parse(linha) as Resposta[]);
    expect(repetida).toEqual(primeira);
    expect(avancou[0]).toEqual(avancou[1]);
    expect(avulsa).not.toEqual(primeira.slice(0, 1));
    expect(primeira[0]).toMatchObject({ placar: expect.any(Array), passos: expect.any(Number) });
    const interacao = primeira[1];
    expect("decisao" in interacao && interacao.decisao.estado).toHaveLength(33);
    expect("decisao" in interacao && interacao.decisao.acoes[0]).toHaveLength(19);
  } finally {
    rmSync(pasta, { recursive: true, force: true });
  }
});
