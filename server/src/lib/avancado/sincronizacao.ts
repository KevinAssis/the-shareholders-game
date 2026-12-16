import type { JogoRecord } from "../../types.ts";
import { saveJogo, type DataState } from "../../storage.ts";
import type { BroadcastMessage } from "../../ws.ts";
import { aplicarJuros, minutosPendentes } from "../partida/carteira.ts";
import { economia } from "./economia.ts";

export function registrar(jogo: JogoRecord, tipo: string, data = Date.now()): number {
  const versao = (jogo.versao ?? 0) + 1;
  jogo.versao = versao;
  (jogo.alteracoes ??= []).push({ versao, tipo, data });
  return versao;
}

export function notificacao(jogo: JogoRecord, anteriores?: JogoRecord): BroadcastMessage {
  return {
    tipo: "partida-atualizada", idJogo: jogo.id, versao: jogo.versao,
    turno: jogo.encerrado ? undefined : jogo.turno, economia: economia(jogo),
    jogadores: jogo.jogadores.map(({ id, partida }) => ({ id, posicao: partida?.posicao ?? 0, jogada: partida?.jogada })),
    titulos: anteriores ? jogo.titulos.filter((atual, i) => {
      const antigo = anteriores.titulos[i];
      return !antigo || antigo.jogadorId !== atual.jogadorId || antigo.operadorId !== atual.operadorId ||
        antigo.comissaoOperador !== atual.comissaoOperador || antigo.casas !== atual.casas ||
        antigo.valorCentavos !== atual.valorCentavos || antigo.taxaCentavos !== atual.taxaCentavos || antigo.repasse !== atual.repasse ||
        atual.casasPorNivel?.some((quantidade, nivel) => quantidade !== antigo.casasPorNivel?.[nivel]) ||
        antigo.defesas !== atual.defesas || atual.defesasPorNivel?.some((quantidade, nivel) => quantidade !== antigo.defesasPorNivel?.[nivel]) ||
        JSON.stringify(antigo.cotas) !== JSON.stringify(atual.cotas);
    }) : [],
    ataquesRecebidos: anteriores && jogo.alteracoes?.at(-1)?.tipo === "ATACAR" ? jogo.titulos.flatMap((titulo, i) => {
      const antes = anteriores.titulos[i];
      if (!antes || antes.jogadorId === null || antes.jogadorId !== titulo.jogadorId) return [];
      const defesas = Math.max(0, antes.defesas - titulo.defesas);
      const casas = Math.max(0, antes.casas - titulo.casas);
      return defesas || casas ? [{ jogadorId: titulo.jogadorId, tituloId: titulo.id, defesas, casas }] : [];
    }) : [],
    votos: jogo.votos, multa: jogo.multa, placar: jogo.placar,
  };
}

export function atualizarJuros(state: DataState, broadcast: (evento: BroadcastMessage) => void, agora = Date.now()): void {
  for (const atual of state.jogos.values()) {
    if (!atual.turno || atual.encerrado || atual.configuracao?.periodicidadeJuros !== "MINUTO" ||
      !atual.jogadores.some((jogador) =>
      jogador.partida?.dividas.some((divida) => minutosPendentes(divida.atualizadoEm, agora) > 0))) continue;
    const jogo = structuredClone(atual);
    const taxa = economia(jogo).juros;
    let mudou = false;
    for (const jogador of jogo.jogadores) {
      const carteira = jogador.partida;
      if (!carteira) continue;
      const antes = carteira.extrato?.length ?? 0;
      aplicarJuros(carteira, agora, taxa, "MINUTO", jogo);
      if ((carteira.extrato?.length ?? 0) > antes) mudou = true;
    }
    if (mudou) registrar(jogo, "JUROS", agora);
    // Também persiste as frações e o horário da última incidência sem emitir notificações vazias.
    saveJogo(state, jogo);
    if (mudou) broadcast(notificacao(jogo));
  }
}
