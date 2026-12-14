import { createApp } from "./app.ts";
import { expirarTurno } from "./lib/avancado/tempo.ts";
import { atualizarJuros } from "./lib/avancado/sincronizacao.ts";
import { iniciarSessoes } from "./lib/sessao.ts";
import { initStorage } from "./storage.ts";

export function abrirBanco() {
  const state = initStorage();
  iniciarSessoes(state.dir);
  const servico = createApp(state);
  const { broadcast } = servico;
  setInterval(() => {
    try { atualizarJuros(state, broadcast); }
    catch (error) { console.error("Erro ao atualizar juros:", error); }
  }, 5_000).unref();

  setInterval(() => {
    for (const jogo of state.jogos.values()) {
      try { expirarTurno({ state, broadcast }, jogo); }
      catch (error) { console.error("Erro ao passar a vez no jogo", jogo.id, error); }
    }
    try { servico.jogarBots(); }
    catch (error) { console.error("Erro ao executar turno de bot:", error); }
  }, 900).unref();
  return servico;
}
