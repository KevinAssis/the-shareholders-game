import { createApp } from "./app.ts";
import { atualizarJuros } from "./lib/avancado/sincronizacao.ts";
import { iniciarSessoes } from "./lib/sessao.ts";
import { initStorage } from "./storage.ts";

export function abrirJogo() {
  const state = initStorage();
  iniciarSessoes(state.dir);
  const servico = createApp(state);
  const { broadcast } = servico;
  setInterval(() => {
    try { atualizarJuros(state, broadcast); }
    catch (error) { console.error("Erro ao atualizar juros:", error); }
  }, 5_000).unref();

  setInterval(() => {
    try { servico.jogarBots(); }
    catch (error) { console.error("Erro ao executar turno de bot:", error); }
  }, 900).unref();
  return servico;
}
