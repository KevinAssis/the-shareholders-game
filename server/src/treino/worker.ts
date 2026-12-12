import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { createInterface } from "node:readline";
import type { Ambiente as Estado, Pedido } from "./ambiente.ts";

let sorteio = Math.random;
Math.random = () => sorteio();
Object.assign(crypto, {
  randomInt(minimo: number, maximo?: number) {
    const inicio = maximo === undefined ? 0 : minimo;
    return inicio + Math.floor(sorteio() * ((maximo ?? minimo) - inicio));
  },
});
syncBuiltinESMExports();

const ambiente = await import("./ambiente.ts");
sorteio = () => ambiente.sorteio();
const jogos = new Map<number, Estado>();
type Comando = { id: number; pedido: Pedido } | { id: number; acao: number };

for await (const linha of createInterface({ input: process.stdin })) {
  try {
    const comandos = JSON.parse(linha) as Comando[];
    const respostas = comandos.map((comando) => {
      let jogo = jogos.get(comando.id);
      if ("pedido" in comando) {
        jogo = new ambiente.Ambiente(comando.pedido);
        jogos.set(comando.id, jogo);
      }
      if (!jogo) throw new Error(`ambiente inexistente: ${comando.id}`);
      const resposta = jogo.avancar("acao" in comando ? comando.acao : undefined);
      if ("placar" in resposta) jogos.delete(comando.id);
      return resposta;
    });
    process.stdout.write(JSON.stringify(respostas) + "\n");
  } catch (erro) {
    console.error(erro);
    process.stdout.write(JSON.stringify({ erro: String(erro) }) + "\n");
  }
}
