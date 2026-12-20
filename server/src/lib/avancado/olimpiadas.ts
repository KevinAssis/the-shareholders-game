import { randomInt } from "node:crypto";
import type { JogoRecord } from "../../types.ts";
import { catalogo } from "../catalogo.ts";
import { cobrar, podeFinanciarCompra, valorValido } from "../partida/carteira.ts";
import { exigir, type ContextoPartida } from "../partida/estado.ts";
import { contextoPara } from "./transacoes.ts";

export function rodadaParaCandidatura(jogo: JogoRecord): number | undefined {
  const intervalo = jogo.configuracao?.intervaloOlimpiadas ?? 0;
  const rodada = (jogo.turno?.rodada ?? 0) + 1;
  if (jogo.rodadaOlimpicaComprometida === rodada) return rodada;
  return jogo.configuracao?.candidaturaOlimpiadas && intervalo > 0 && rodada % intervalo === 0 ? rodada : undefined;
}

export function candidatarOlimpiadas(ctx: ContextoPartida, tituloId: number, lanceCentavos: number): void {
  const { jogo, jogador } = ctx;
  exigir(rodadaParaCandidatura(jogo), "candidaturas indisponíveis nesta rodada");
  const titulo = jogo.titulos.find(({ id }) => id === tituloId);
  exigir(titulo?.jogadorId === jogador.id && catalogo.get(titulo.tituloBaseId)?.tipo === "CIDADE", "candidate uma cidade sua");
  exigir((lanceCentavos === 0 || valorValido(lanceCentavos)) && podeFinanciarCompra(ctx, lanceCentavos), "patrocínio inválido ou acima do saldo");
  jogo.candidaturasOlimpicas = (jogo.candidaturasOlimpicas ?? []).filter(({ jogadorId }) => jogadorId !== jogador.id);
  jogo.candidaturasOlimpicas.push({ jogadorId: jogador.id, tituloId, lanceCentavos });
}

export function abrirOlimpiadas(jogo: JogoRecord, rodada: number, ctx?: ContextoPartida): void {
  const intervalo = jogo.configuracao?.intervaloOlimpiadas ?? 0;
  jogo.olimpiadas = undefined;
  const candidaturas = jogo.candidaturasOlimpicas ?? [];
  jogo.candidaturasOlimpicas = undefined;
  const comprometida = jogo.rodadaOlimpicaComprometida === rodada;
  delete jogo.rodadaOlimpicaComprometida;
  if (!comprometida && (!intervalo || rodada % intervalo)) return;
  const cidades = jogo.titulos.filter((titulo) => catalogo.get(titulo.tituloBaseId)?.tipo === "CIDADE");
  if (!cidades.length) return;
  let sede;
  if (ctx && (comprometida || jogo.configuracao?.candidaturaOlimpiadas)) {
    const porId = new Map(cidades.map((titulo) => [titulo.id, titulo]));
    const validas = candidaturas.flatMap((candidatura) => {
      const titulo = porId.get(candidatura.tituloId);
      if (!titulo || titulo.jogadorId !== candidatura.jogadorId) return [];
      const jogador = contextoPara(ctx, candidatura.jogadorId);
      return podeFinanciarCompra(jogador, candidatura.lanceCentavos) ? [{ ...candidatura, titulo, jogador }] : [];
    }).sort((a, b) => b.lanceCentavos - a.lanceCentavos || b.titulo.defesas - a.titulo.defesas);
    const melhor = validas[0];
    if (melhor) {
      cobrar(melhor.jogador, null, melhor.lanceCentavos, "Patrocínio das Olimpíadas", false);
      sede = melhor.titulo;
    }
  }
  jogo.olimpiadas = { tituloId: (sede ?? cidades[randomInt(cidades.length)]).id, rodada, bonus: jogo.configuracao?.bonusOlimpiadas ?? 50 };
}
