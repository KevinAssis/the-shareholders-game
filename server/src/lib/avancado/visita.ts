import { servicosDeCompanhia, type AcoesDaVisita, type SubtipoTitulo } from "@core";
import { catalogo } from "../catalogo.ts";
import { subtipo, type ContextoPartida } from "../partida/estado.ts";
import { corrigir, economia } from "./economia.ts";

const balcoes = new Set<SubtipoTitulo>(Object.values(servicosDeCompanhia).map(({ companhia }) => companhia));

export function acoesDaVisita(ctx: ContextoPartida): AcoesDaVisita | undefined {
  const { jogo, jogador, carteira } = ctx;
  const turno = jogo.turno;
  const titulo = jogo.titulos[jogador.partida?.posicao ?? 0];
  if (!turno || jogo.encerrado || carteira.detido || !titulo) return;

  const anterior = turno.visitaAnterior;
  const propriaVez = turno.jogadorId === jogador.id;
  if (propriaVez ? turno.fase === "CAMINHO" || turno.fase === "AJUSTE" || turno.cumpriuDetencao :
    turno.fase !== "DADO" || anterior?.jogadorId !== jogador.id || anterior.tituloId !== titulo.id) return;

  const base = catalogo.get(titulo.tituloBaseId);
  const precoTituloCentavos = titulo.jogadorId === null && jogo.leilao?.tituloId !== titulo.id && base && base.tipo !== "ESPECIAL"
    ? corrigir(titulo.valorCentavos, economia(jogo)) : undefined;
  const tipo = subtipo(titulo);
  const temBalcao = tipo && (balcoes.has(tipo) || (tipo === "COMBUSTIVEL" && (!carteira.ofertasUsadas || jogo.configuracao?.direitosMovimento)) ||
    tipo === "AVIACAO" || tipo === "SEGURO");
  if (precoTituloCentavos !== undefined || temBalcao) return { tituloId: titulo.id, precoTituloCentavos, balcao: temBalcao ? tipo : undefined };
}
