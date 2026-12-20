import { randomInt } from "node:crypto";
import type { JogoRecord } from "../../types.ts";
import { catalogo } from "../catalogo.ts";
import { cobrar, podeFinanciarCompra, valorValido } from "../partida/carteira.ts";
import { exigir, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, economia, FRACOES, taxaImposto } from "./economia.ts";
import { registrarInvestimento } from "./historicoTitulos.ts";
import { contextoPara } from "./transacoes.ts";

export function abrirLeilao(jogo: JogoRecord, rodada: number): void {
  const intervalo = jogo.configuracao?.intervaloLeiloes ?? 0;
  if (!intervalo || rodada % intervalo) return;
  const livres = jogo.titulos.filter((titulo) => {
    const base = catalogo.get(titulo.tituloBaseId);
    return titulo.jogadorId === null && base && base.tipo !== "ESPECIAL";
  });
  if (!livres.length) return;
  const titulo = livres[randomInt(livres.length)];
  const minimoCentavos = Math.max(1, corrigir(titulo.valorCentavos, economia(jogo)));
  if (valorValido(minimoCentavos)) jogo.leilao = { tituloId: titulo.id, rodada, minimoCentavos, lances: [] };
}

export function darLance(ctx: ContextoPartida, tituloId: number, valorCentavos: number): void {
  const { jogo, jogador } = ctx;
  const leilao = jogo.leilao;
  exigir(leilao?.tituloId === tituloId && leilao.rodada === jogo.turno?.rodada, "leilão indisponível");
  const titulo = jogo.titulos.find(({ id }) => id === tituloId);
  const anterior = leilao.lances.findIndex(({ jogadorId }) => jogadorId === jogador.id);
  if (valorCentavos === 0) {
    if (anterior >= 0) leilao.lances.splice(anterior, 1);
    return;
  }
  exigir(titulo?.jogadorId === null && valorValido(valorCentavos) && valorCentavos >= leilao.minimoCentavos, "lance abaixo do mínimo ou inválido");
  exigir(podeFinanciarCompra(ctx, valorCentavos + Math.round(valorCentavos * taxaImposto(jogo, "COMPRA_TITULO", titulo))),
    "saldo insuficiente para o lance e o imposto");
  if (anterior !== -1) leilao.lances.splice(anterior, 1);
  leilao.lances.push({ jogadorId: jogador.id, valorCentavos });
}

export function fecharLeilao(ctx: ContextoPartida): void {
  const { jogo } = ctx;
  const leilao = jogo.leilao;
  if (!leilao) return;
  delete jogo.leilao;
  jogo.resultadoLeilao = { tituloId: leilao.tituloId, rodada: leilao.rodada };
  const titulo = jogo.titulos.find(({ id }) => id === leilao.tituloId);
  if (titulo?.jogadorId !== null) return;
  // Apenas o resultado público. Lances perdedores e lances ainda fechados ficam fora da memória.
  const resultado: { rodada: number; vencedor?: number; proporcao: number } = { rodada: leilao.rodada, proporcao: 1 };
  jogo.leiloesAnteriores = [...(jogo.leiloesAnteriores ?? []).slice(-11), resultado];
  for (const lance of leilao.lances.sort((a, b) => b.valorCentavos - a.valorCentavos)) {
    if (!jogo.jogadores.some(({ id }) => id === lance.jogadorId)) continue;
    const vencedor = contextoPara(ctx, lance.jogadorId);
    const imposto = Math.round(lance.valorCentavos * taxaImposto(jogo, "COMPRA_TITULO", titulo));
    if (!podeFinanciarCompra(vencedor, lance.valorCentavos + imposto)) continue;
    cobrar(vencedor, null, lance.valorCentavos, "Compra de título em leilão", "COMPRA_TITULO", titulo);
    titulo.jogadorId = lance.jogadorId;
    titulo.cotas = { [lance.jogadorId]: FRACOES };
    registrarInvestimento(vencedor, titulo, lance.valorCentavos + imposto);
    jogo.resultadoLeilao.vencedorId = lance.jogadorId;
    jogo.resultadoLeilao.valorCentavos = lance.valorCentavos;
    resultado.vencedor = lance.jogadorId;
    resultado.proporcao = lance.valorCentavos / leilao.minimoCentavos;
    break;
  }
}
