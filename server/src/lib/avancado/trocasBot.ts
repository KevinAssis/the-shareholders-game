import { companhiasComCompraDireta, duracaoTroca, type AcaoPartida, type Economia, type Titulo } from "@core";
import { liquidando, observarParceiro } from "./adaptacaoBot.ts";
import { subtipo, type ContextoPartida } from "../partida/estado.ts";
import { preverMulta } from "./antimonopolio.ts";
import { aluguel, cotas, FRACOES, patrimonioTitulo } from "./economia.ts";
import { cotasAnunciadas, custoTroca, ordemVisivel, podeNegociar } from "./mercado.ts";

type Lote = { titulo: Titulo; quantidade: number };

function ganho(ctx: ContextoPartida, mercado: Economia, id: number, entrega: Lote, recebe: Lote) {
  const { jogo } = ctx;
  const minimo = jogo.configuracao?.cotasParaBalcao ?? 100;
  function valor({ titulo, quantidade }: Lote, entrando: boolean) {
    const atuais = cotas(titulo)[id] ?? 0;
    const final = atuais + (entrando ? quantidade : -quantidade);
    const base = custoTroca(jogo, titulo, quantidade, mercado);
    const visitas = (titulo.historico?.chegadas ?? 0) / (jogo.turno!.rodada + 8);
    const renda = Math.min(base.valor * .25, aluguel(jogo, titulo, mercado) * visitas * 4 * quantidade / FRACOES);
    const acesso = titulo.jogadorId !== id && titulo.operadorId !== id && companhiasComCompraDireta.has(subtipo(titulo)!) &&
      Math.min(atuais, final) < minimo && Math.max(atuais, final) >= minimo;
    // Valor adicional só quando o lote abre o balcão ou diversifica uma posição concentrada.
    const diversifica = entrando ? atuais === 0 : final === 0;
    return base.valor * (1 + (acesso ? .18 : 0) + (diversifica ? .05 : 0)) + renda - (entrando ? base.imposto : 0);
  }
  return valor(recebe, true) - valor(entrega, false);
}

function aumentaMulta(ctx: ContextoPartida, mercado: Economia, outro: number, entrega: Lote, recebe: Lote) {
  const { jogo, jogador } = ctx;
  const titulos = jogo.titulos.map(t => {
    if (t !== entrega.titulo && t !== recebe.titulo) return t;
    const quantidade = t === entrega.titulo ? -entrega.quantidade : recebe.quantidade;
    const partes = cotas(t);
    return { ...t, cotas: { ...partes, [jogador.id]: (partes[jogador.id] ?? 0) + quantidade,
      [outro]: (partes[outro] ?? 0) - quantidade } };
  });
  return preverMulta({ ...jogo, titulos }, jogador.id, mercado.indice).valorCentavos >
    preverMulta(jogo, jogador.id, mercado.indice).valorCentavos;
}

export function trocaDoBot(ctx: ContextoPartida, mercado: Economia, disponivel: number, lider?: number): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const id = jogador.id;
  const rodada = jogo.turno!.rodada;
  const ordens = (jogo.ordens ?? []).filter(o => ordemVisivel(o, id));
  const recebida = ordens.find(o => o.troca && o.autorId !== id);
  if (recebida?.troca) {
    const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
    const entrega = { titulo: titulos.get(recebida.troca.tituloId)!, quantidade: recebida.troca.quantidade };
    const recebe = { titulo: titulos.get(recebida.tituloId!)!, quantidade: recebida.quantidade };
    if (recebida.autorId !== lider && podeNegociar(ctx, recebida, [], mercado, titulos) &&
        custoTroca(jogo, recebe.titulo, recebe.quantidade, mercado).imposto <= disponivel &&
        ganho(ctx, mercado, id, entrega, recebe) > 0 && !aumentaMulta(ctx, mercado, recebida.autorId, entrega, recebe))
      return { tipo: "ACEITAR_TROCA", ordemId: recebida.id };
    return { tipo: "CANCELAR_ORDEM", ordemId: recebida.id };
  }
  if (liquidando(ctx)) return;
  const ultima = jogador.ultimaTrocaBot;
  const intervalo = jogador.bot === "NEGOCIADOR" ? duracaoTroca : 5;
  if (ordens.some(o => o.troca) || (ultima && rodada - ultima.rodada < intervalo)) return;
  const minimo = jogo.configuracao?.cotasParaBalcao ?? 100;
  const padrao = Math.min(200, minimo || 100);
  const adaptar = jogador.bot === "ESTRATEGISTA" || jogador.bot === "NEGOCIADOR";
  const meus = jogo.titulos.filter(t => (cotas(t)[id] ?? 0) - cotasAnunciadas(jogo, t.id, id) >= 2 * padrao);
  if (!meus.length) return;
  const parceiros = new Map<number, ReturnType<typeof observarParceiro>>();
  const candidatos: { entrega: Lote; recebe: Lote; outro: number; beneficio: number }[] = [];
  for (const titulo of jogo.titulos) {
    const outro = titulo.jogadorId;
    if (outro === lider || outro === null || outro === id) continue;
    const atuais = cotas(titulo)[id] ?? 0;
    const faltam = minimo - atuais;
    const abreBalcao = adaptar && companhiasComCompraDireta.has(subtipo(titulo)!) && faltam > 0 && faltam <= 200;
    if (atuais && !abreBalcao) continue;
    const lote = abreBalcao ? faltam : padrao;
    if ((cotas(titulo)[outro] ?? 0) - cotasAnunciadas(jogo, titulo.id, outro) < 2 * lote) continue;
    if (ultima?.parceiro === outro && rodada - ultima.rodada < 2 * intervalo) continue;
    if (["BASICO", "ESTRATEGICO"].includes(jogo.jogadores.find(p => p.id === outro)?.bot ?? "")) continue;
    const memoria = jogador.negociacoesBot?.filter(n => n.parceiro === outro && rodada - n.rodada <= 12);
    const recusas = memoria?.filter(n => n.tipo === "RECUSA") ?? [];
    if (recusas.length >= 2) continue;
    if (adaptar && !parceiros.has(outro)) parceiros.set(outro, observarParceiro(ctx, outro));
    const parceiro = parceiros.get(outro);
    const recebe = { titulo, quantidade: lote };
    const pedido = custoTroca(jogo, titulo, lote, mercado);
    if (pedido.imposto > disponivel) continue;
    for (const meu of meus) {
      const doOutro = cotas(meu)[outro] ?? 0;
      const completa = adaptar && companhiasComCompraDireta.has(subtipo(meu)!) && doOutro < minimo;
      if ((doOutro && !completa) || recusas.some(n => n.tituloId === meu.id)) continue;
      const preferido = memoria?.some(n => (n.tipo === "ACEITE" || n.tipo === "VENDA") &&
        subtipo(jogo.titulos.find(t => t.id === n.tituloId) ?? meu) === subtipo(meu));
      const equivalente = Math.round(pedido.valor * FRACOES / patrimonioTitulo(meu, mercado));
      const quantidade = completa && Math.abs(minimo - doOutro - equivalente) <= equivalente * .1 ? minimo - doOutro : equivalente;
      if (doOutro && quantidade + doOutro < minimo) continue;
      if (quantidade < 1 || quantidade > 200 || quantidade > (cotas(meu)[id] ?? 0) - cotasAnunciadas(jogo, meu.id, id)) continue;
      const entrega = { titulo: meu, quantidade };
      const beneficio = Math.min(ganho(ctx, mercado, id, entrega, recebe), ganho(ctx, mercado, outro, recebe, entrega));
      const ajuste = parceiro?.negocia ? 1.15 : parceiro?.acumulador ? .8 : 1;
      if (beneficio > 0) candidatos.push({ entrega, recebe, outro, beneficio: beneficio * ajuste * (preferido ? 1.2 : 1) });
    }
  }
  const melhor = candidatos.sort((a, b) => b.beneficio - a.beneficio).slice(0, 5)
    .find(c => !aumentaMulta(ctx, mercado, c.outro, c.entrega, c.recebe));
  if (!melhor) return;
  return { tipo: "ORDEM", oferta: { produto: "COTA", lado: "VENDA", precoCentavos: 0,
    tituloId: melhor.entrega.titulo.id, quantidade: melhor.entrega.quantidade, destinatarios: [melhor.outro],
    troca: { tituloId: melhor.recebe.titulo.id, quantidade: melhor.recebe.quantidade } } };
}
