import { companhiasComCompraDireta, duracaoTroca, lotesDaTroca, type AcaoPartida, type Economia, type Ordem, type Titulo } from "@core";
import { liquidando, observarParceiro } from "./adaptacaoBot.ts";
import { saldoDisponivel } from "../partida/carteira.ts";
import { geografico, subtipo, type ContextoPartida } from "../partida/estado.ts";
import { preverMulta } from "./antimonopolio.ts";
import { aluguel, bonusCor, cotas, FRACOES, patrimonioTitulo } from "./economia.ts";
import { cotasAnunciadas, custoTroca, ordemVisivel, podeNegociar } from "./mercado.ts";
import { contextoPara } from "./transacoes.ts";
import { valorCotaBot, valorNaLiquidacao } from "./investimentoBot.ts";
import { cotasParaAbrirBalcao, cotasParaManterBalcao } from "./balcaoBot.ts";

type Lote = { titulo: Titulo; quantidade: number };

function valorDasCotas(ctx: ContextoPartida, mercado: Economia, id: number, { titulo, quantidade }: Lote, entrando: boolean) {
  const { jogo } = ctx;
  const minimo = jogo.configuracao?.cotasParaBalcao ?? 100;
  const atuais = cotas(titulo)[id] ?? 0;
  const final = atuais + (entrando ? quantidade : -quantidade);
  const base = custoTroca(jogo, titulo, quantidade, mercado);
  const valor = valorNaLiquidacao(jogo, titulo, mercado) * quantidade / FRACOES;
  const renda = Math.min(valor * (geografico(titulo) ? .25 : .65),
    Math.max(0, valorCotaBot(jogo, mercado, titulo, id, liquidando(ctx) ? 1 : 8) * quantidade - valor));
  const acesso = titulo.jogadorId !== id && titulo.operadorId !== id && companhiasComCompraDireta.has(subtipo(titulo)!) &&
    minimo > 0 && Math.min(atuais, final) < minimo && Math.max(atuais, final) >= minimo;
  const diversifica = entrando ? atuais === 0 : final === 0;
  return valor * (1 + (acesso ? .18 : 0) + (diversifica ? .05 : 0)) + renda - (entrando ? base.imposto : 0);
}

function ganho(ctx: ContextoPartida, mercado: Economia, id: number, entrega: Lote, recebe: Lote) {
  return valorDasCotas(ctx, mercado, id, recebe, true) - valorDasCotas(ctx, mercado, id, entrega, false);
}

function avaliarAdministracao(ctx: ContextoPartida, mercado: Economia, ordem: Ordem, titulos: ReadonlyMap<number, Titulo>, id: number) {
  const { jogo } = ctx;
  const destino = ordem.destinatarios![0];
  const lotes = lotesDaTroca(ordem);
  const alterados = new Map<number, Titulo>();
  const cores = new Set<string>();
  let beneficio = 0;
  let imposto = 0;
  for (const lote of lotes) {
    const titulo = titulos.get(lote.tituloId)!;
    const atual = alterados.get(titulo.id) ?? { ...titulo, cotas: { ...cotas(titulo) } };
    const [de, para] = lote.doAutor ? [ordem.autorId, destino] : [destino, ordem.autorId];
    const entrando = para === id;
    if (lote.produto === "PROPRIEDADE") {
      atual.jogadorId = para;
      if (titulo.cor) cores.add(titulo.cor);
      // Estima o valor de decidir sobre obras, tarifas e serviços do título.
      beneficio += (entrando ? 1 : -1) * patrimonioTitulo(titulo, mercado) * (geografico(titulo) ? .02 : .10);
    } else {
      const quantidade = lote.quantidade;
      if (!entrando && atual.jogadorId !== id &&
        (atual.cotas![id] ?? 0) - quantidade < cotasParaManterBalcao(ctx, titulo, id))
        return { beneficio: -Infinity, imposto, multa: false };
      atual.cotas![de] = (atual.cotas![de] ?? 0) - quantidade;
      atual.cotas![para] = (atual.cotas![para] ?? 0) + quantidade;
      beneficio += (entrando ? 1 : -1) * valorDasCotas(ctx, mercado, id, { titulo, quantidade }, entrando);
      if (entrando) imposto += custoTroca(jogo, titulo, quantidade, mercado).imposto;
    }
    alterados.set(titulo.id, atual);
  }
  const depois = { ...jogo, titulos: jogo.titulos.map(t => alterados.get(t.id) ?? t) };
  for (const titulo of depois.titulos) {
    if (!titulo.cor || !cores.has(titulo.cor)) continue;
    const partes = cotas(titulo)[id] ?? 0;
    if (!partes) continue;
    const anterior = bonusCor(jogo, titulos.get(titulo.id)!);
    const atual = bonusCor(depois, titulo);
    beneficio += (aluguel(depois, titulo, mercado, atual) - aluguel(depois, titulo, mercado, anterior)) * 3 * partes / FRACOES;
  }
  const multa = preverMulta(depois, id, mercado.indice).valorCentavos > preverMulta(jogo, id, mercado.indice).valorCentavos;
  return { beneficio, imposto, multa };
}

function proporAdministracao(ctx: ContextoPartida, mercado: Economia, lider?: number): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const id = jogador.id;
  const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
  let melhor: { ordem: Ordem; beneficio: number } | undefined;
  for (const titulo of jogo.titulos) {
    if (titulo.jogadorId !== id || titulo.operadorId !== undefined || !titulo.cor || !geografico(titulo) ||
        cotasAnunciadas(jogo, titulo.id, id) || jogo.ordens?.some(o => o.produto === "PROPRIEDADE" && o.lado === "VENDA" && o.tituloId === titulo.id)) continue;
    const minhasCotas = cotas(titulo)[id] ?? 0;
    if (!minhasCotas) continue;
    const parceiros = new Set(jogo.titulos.filter(t => t.cor === titulo.cor && t.jogadorId !== null).map(t => t.jogadorId!));
    for (const parceiro of parceiros) {
      if (parceiro === id || parceiro === lider ||
          jogador.negociacoesBot?.some(n => n.parceiro === parceiro && n.tituloId === titulo.id &&
            (n.tipo === "RECUSA" || (n.tipo === "EXPIRADA" && n.pedidoId === titulo.id)) &&
            jogo.turno!.rodada - n.rodada <= 12)) continue;
      const caixa = saldoDisponivel(contextoPara(ctx, parceiro, true));
      for (const cedidas of [0, 10, 25, 50, 100]) {
        if (cedidas >= minhasCotas) break;
        const ordem: Ordem = { id: 0, autorId: id, produto: "PROPRIEDADE", lado: "VENDA", tituloId: titulo.id,
          quantidade: 1, precoCentavos: 0, destinatarios: [parceiro], cotasTransferidas: cedidas,
          troca: { produto: "COTA", tituloId: titulo.id, quantidade: minhasCotas - cedidas, manterCotas: true } };
        const autor = avaliarAdministracao(ctx, mercado, ordem, titulos, id);
        if (autor.beneficio <= 0) break;
        if (autor.multa) continue;
        const destino = avaliarAdministracao(ctx, mercado, ordem, titulos, parceiro);
        if (destino.beneficio <= 0 || destino.multa || destino.imposto > caixa) continue;
        const beneficio = Math.min(autor.beneficio, destino.beneficio);
        if (!melhor || beneficio > melhor.beneficio) melhor = { ordem, beneficio };
      }
    }
  }
  if (!melhor) return;
  const { produto, lado, tituloId, quantidade, precoCentavos, destinatarios, troca } = melhor.ordem;
  return { tipo: "ORDEM", oferta: { produto, lado, tituloId, quantidade, precoCentavos, destinatarios, troca } };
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

function contrapropor(ctx: ContextoPartida, mercado: Economia, ordem: Ordem, titulos: ReadonlyMap<number, Titulo>,
  disponivel: number, lider?: number): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const id = jogador.id;
  const outro = ordem.autorId;
  const troca = ordem.troca!;
  if (troca.manterCotas || ordem.contrapropostaDeId !== undefined || jogo.ordens?.some(o => o.autorId === id && o.troca &&
      o.destinatarios?.includes(outro))) return;
  const entrega = titulos.get(troca.tituloId);
  const recebe = titulos.get(ordem.tituloId!);
  if (!entrega || !recebe || entrega === recebe) return;
  const produto = troca.produto ?? "COTA";
  const livres = (titulo: Titulo, dono: number) =>
    (cotas(titulo)[dono] ?? 0) - cotasAnunciadas(jogo, titulo.id, dono, ordem.id);
  const maxEntrega = produto === "COTA" ? Math.min(livres(entrega, id) - cotasParaManterBalcao(ctx, entrega, id), troca.quantidade) : 1;
  const maxRecebe = ordem.produto === "COTA" ? Math.min(livres(recebe, outro), Math.ceil(ordem.quantidade * 1.5)) : 1;
  const parceiro = contextoPara(ctx, outro, true);
  const caixaParceiro = saldoDisponivel(parceiro);
  const alternativas: { oferta: Omit<Ordem, "id" | "autorId">; equilibrio: number }[] = [];
  const testar = (cedidas: number, pedidas: number) => {
    if (cedidas < 1 || cedidas > maxEntrega || pedidas < 1 || pedidas > maxRecebe ||
        (cedidas === troca.quantidade && pedidas === ordem.quantidade)) return;
    if (ordem.produto === "COTA" && custoTroca(jogo, recebe, pedidas, mercado).imposto > disponivel) return;
    if (produto === "COTA" && custoTroca(jogo, entrega, cedidas, mercado).imposto > caixaParceiro) return;
    const oferta = { produto, lado: "VENDA" as const, precoCentavos: 0, destinatarios: [outro],
      tituloId: entrega.id, quantidade: cedidas, troca: { produto: ordem.produto as "COTA" | "PROPRIEDADE",
        tituloId: recebe.id, quantidade: pedidas }, contrapropostaDeId: ordem.id };
    const loteEntregue = { titulo: entrega, quantidade: cedidas }, loteRecebido = { titulo: recebe, quantidade: pedidas };
    const candidato = { ...oferta, id: 0, autorId: id };
    const cotasPorCotas = produto === "COTA" && ordem.produto === "COTA";
    const proprio = cotasPorCotas ? ganho(ctx, mercado, id, loteEntregue, loteRecebido) :
      avaliarAdministracao(ctx, mercado, candidato, titulos, id).beneficio;
    if (proprio <= 0) return;
    const alheio = cotasPorCotas ? ganho(ctx, mercado, outro, loteRecebido, loteEntregue) :
      avaliarAdministracao(ctx, mercado, candidato, titulos, outro).beneficio;
    if (alheio <= 0 || (outro === lider && proprio < 1.5 * alheio)) return;
    alternativas.push({ oferta, equilibrio: Math.min(proprio, alheio) });
  };
  const amostrar = (base: number, teto: number, fatores: number[]) =>
    new Set([teto, ...fatores.map(f => Math.min(teto, Math.round(base * f)))]);
  for (const cedidas of amostrar(troca.quantidade, maxEntrega, [.5, .6, .7, .75, .8, .85, .9, .92, .94, .96, .98]))
    testar(cedidas, Math.min(maxRecebe, ordem.quantidade));
  for (const pedidas of amostrar(ordem.quantidade, maxRecebe, [1.02, 1.04, 1.06, 1.08, 1.1, 1.15, 1.2, 1.3, 1.4]))
    testar(maxEntrega, pedidas);
  const jogoSemOriginal = { ...jogo, ordens: jogo.ordens?.filter(o => o.id !== ordem.id) };
  for (const { oferta } of alternativas.sort((a, b) => b.equilibrio - a.equilibrio)) {
    const candidata = { ...oferta, id: 0, autorId: id };
    if (!podeNegociar({ ...parceiro, jogo: jogoSemOriginal }, candidata, [], mercado, titulos)) continue;
    if (oferta.produto === "COTA" && oferta.troca!.produto === "COTA") {
      if (aumentaMulta(ctx, mercado, outro, { titulo: entrega, quantidade: oferta.quantidade },
        { titulo: recebe, quantidade: oferta.troca!.quantidade })) continue;
    } else if (avaliarAdministracao(ctx, mercado, candidata, titulos, id).multa) continue;
    return { tipo: "ORDEM", oferta };
  }
}

export function trocaDoBot(ctx: ContextoPartida, mercado: Economia, disponivel: number, lider?: number): AcaoPartida | undefined {
  const { jogo, jogador } = ctx;
  const id = jogador.id;
  const rodada = jogo.turno!.rodada;
  const ordens = (jogo.ordens ?? []).filter(o => ordemVisivel(o, id));
  const recebidas = ordens.filter(o => o.troca && o.autorId !== id);
  const recebida = recebidas[0];
  if (recebida?.troca) {
    const titulos = new Map(jogo.titulos.map(t => [t.id, t]));
    let melhor: { ordemId: number; ganho: number } | undefined;
    const motivos = new Map<number, string>();
    for (const ordem of recebidas) {
      if (ordem.autorId === lider) {
        motivos.set(ordem.id, "troca direta com o líder");
        continue;
      }
      if (!podeNegociar(ctx, ordem, [], mercado, titulos)) {
        motivos.set(ordem.id, "lote, controle ou saldo indisponível");
        continue;
      }
      if (ordem.produto === "PROPRIEDADE" || ordem.troca!.produto === "PROPRIEDADE") {
        const { beneficio, imposto, multa } = avaliarAdministracao(ctx, mercado, ordem, titulos, id);
        if (imposto > disponivel) motivos.set(ordem.id, "imposto acima do orçamento");
        else if (multa) motivos.set(ordem.id, "risco adicional de multa");
        else if (beneficio <= 0) motivos.set(ordem.id, "administração sem retorno estimado");
        else if (beneficio > (melhor?.ganho ?? 0)) melhor = { ordemId: ordem.id, ganho: beneficio };
        continue;
      }
      const entrega = { titulo: titulos.get(ordem.troca!.tituloId)!, quantidade: ordem.troca!.quantidade };
      const recebe = { titulo: titulos.get(ordem.tituloId!)!, quantidade: ordem.quantidade };
      if ((cotas(entrega.titulo)[id] ?? 0) - entrega.quantidade < cotasParaManterBalcao(ctx, entrega.titulo, id)) {
        motivos.set(ordem.id, "o lote cedido perderia acesso ao balcão");
        continue;
      }
      if (custoTroca(jogo, recebe.titulo, recebe.quantidade, mercado).imposto > disponivel) {
        motivos.set(ordem.id, "imposto acima do orçamento");
        continue;
      }
      const beneficio = ganho(ctx, mercado, id, entrega, recebe);
      if (beneficio <= 0) motivos.set(ordem.id, "lote recebido vale menos após imposto e rendimentos");
      else if (aumentaMulta(ctx, mercado, ordem.autorId, entrega, recebe)) motivos.set(ordem.id, "risco adicional de multa");
      else if (beneficio > (melhor?.ganho ?? 0)) melhor = { ordemId: ordem.id, ganho: beneficio };
    }
    if (melhor) return { tipo: "ACEITAR_TROCA", ordemId: melhor.ordemId };
    if (!liquidando(ctx)) {
      for (const ordem of recebidas) {
        if (jogador.ultimaTrocaBot?.parceiro === ordem.autorId && rodada - jogador.ultimaTrocaBot.rodada < duracaoTroca) continue;
        const contraproposta = contrapropor(ctx, mercado, ordem, titulos, disponivel, lider);
        if (contraproposta) return contraproposta;
      }
    }
    return { tipo: "CANCELAR_ORDEM", ordemId: recebida.id, motivoBot: motivos.get(recebida.id) };
  }
  if (liquidando(ctx)) return;
  const ultima = jogador.ultimaTrocaBot;
  const intervalo = jogador.bot === "NEGOCIADOR" ? duracaoTroca : 5;
  if (ordens.some(o => o.troca) || (ultima && rodada - ultima.rodada < intervalo)) return;
  const administracao = () => proporAdministracao(ctx, mercado, lider);
  const minimo = jogo.configuracao?.cotasParaBalcao ?? 100;
  const padrao = Math.min(200, minimo || 100);
  const adaptar = jogador.bot === "ESTRATEGISTA" || jogador.bot === "NEGOCIADOR" || jogador.bot === "HIBRIDO";
  const livres = (t: Titulo) => (cotas(t)[id] ?? 0) - cotasAnunciadas(jogo, t.id, id) - cotasParaManterBalcao(ctx, t, id);
  const meus = jogo.titulos.filter(t => livres(t) >= padrao);
  if (!meus.length) return administracao();
  const parceiros = new Map<number, ReturnType<typeof observarParceiro>>();
  const candidatos: { entrega: Lote; recebe: Lote; outro: number; beneficio: number; abreBalcao: boolean }[] = [];
  const porId = new Map(jogo.titulos.map(t => [t.id, t]));
  for (const titulo of jogo.titulos) {
    const outro = titulo.jogadorId;
    if (outro === lider || outro === null || outro === id) continue;
    const atuais = cotas(titulo)[id] ?? 0;
    const faltam = cotasParaAbrirBalcao(ctx, titulo);
    const abreBalcao = adaptar && faltam > 0;
    if (atuais && !abreBalcao) continue;
    const lote = abreBalcao ? faltam : padrao;
    if ((cotas(titulo)[outro] ?? 0) - cotasAnunciadas(jogo, titulo.id, outro) -
      cotasParaManterBalcao(ctx, titulo, outro) < lote) continue;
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
      // Silêncio bloqueia só a repetição do par, não outras trocas com o jogador.
      if (memoria?.some(n => n.tipo === "EXPIRADA" && n.tituloId === meu.id && n.pedidoId === titulo.id)) continue;
      const doOutro = cotas(meu)[outro] ?? 0;
      const completa = adaptar && companhiasComCompraDireta.has(subtipo(meu)!) && doOutro < minimo;
      if ((doOutro && !completa) || recusas.some(n => n.tituloId === meu.id)) continue;
      const similares = memoria?.filter(n => n.pedidoId !== undefined &&
        porId.has(n.tituloId) && porId.has(n.pedidoId) &&
        subtipo(porId.get(n.tituloId)!) === subtipo(meu) && subtipo(porId.get(n.pedidoId)!) === subtipo(titulo)) ?? [];
      const aceites = similares.filter(n => n.tipo === "ACEITE");
      const alvo = Math.min(1.08, Math.max(.92, (2 + aceites.reduce((s, n) => s + n.proporcao, 0)) / (2 + aceites.length)));
      const equivalente = pedido.valor * FRACOES / patrimonioTitulo(meu, mercado);
      const quantidades = new Set((adaptar && !abreBalcao ? [.95, 1, 1.05, alvo] : [1]).map(p => Math.round(equivalente * p)));
      if (completa && Math.abs(minimo - doOutro - equivalente) <= equivalente * .1) quantidades.add(minimo - doOutro);
      const disponiveis = livres(meu);
      const ajuste = (parceiro?.negocia ? 1.15 : parceiro?.acumulador ? .8 : 1) *
        (parceiro?.afinidadeTroca ?? 1) * (parceiro?.procura.has(meu.id) ? 1.25 : 1);
      for (const quantidade of quantidades) {
        if (doOutro && quantidade + doOutro < minimo) continue;
        if (quantidade < 1 || quantidade > Math.max(200, minimo) || quantidade > disponiveis) continue;
        const proporcao = custoTroca(jogo, meu, quantidade, mercado).valor / Math.max(1, pedido.valor);
        const entrega = { titulo: meu, quantidade };
        const beneficio = Math.min(ganho(ctx, mercado, id, entrega, recebe), ganho(ctx, mercado, outro, recebe, entrega));
        if (beneficio > 0) candidatos.push({ entrega, recebe, outro, abreBalcao, beneficio: beneficio * ajuste * (abreBalcao ? 1.5 : 1) *
          (aceites.length ? 1.2 - Math.abs(proporcao - alvo) : 1) });
      }
    }
  }
  const melhor = candidatos.sort((a, b) => b.beneficio - a.beneficio).slice(0, 5)
    .find(c => !aumentaMulta(ctx, mercado, c.outro, c.entrega, c.recebe));
  if (!melhor) return administracao();
  if (!melhor.abreBalcao) {
    const proposta = administracao();
    if (proposta) return proposta;
  }
  return { tipo: "ORDEM", oferta: { produto: "COTA", lado: "VENDA", precoCentavos: 0,
    tituloId: melhor.entrega.titulo.id, quantidade: melhor.entrega.quantidade, destinatarios: [melhor.outro],
    troca: { tituloId: melhor.recebe.titulo.id, quantidade: melhor.recebe.quantidade } } };
}
