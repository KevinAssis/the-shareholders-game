import { channel } from "node:diagnostics_channel";
import crypto from "node:crypto";
import { syncBuiltinESMExports } from "node:module";
import { performance } from "node:perf_hooks";
import type { NivelBot } from "@core";
import type { JogoRecord } from "../types.ts";

// O processo é isolado. As mesmas fontes de sorte do servidor usam a semente do experimento.
let semente = 1;
function aleatorio(): number {
  semente = (Math.imul(semente, 1664525) + 1013904223) >>> 0;
  return semente / 2 ** 32;
}
Math.random = aleatorio;
Object.assign(crypto, {
  randomInt(minimo: number, maximo?: number) {
    const inicio = maximo === undefined ? 0 : minimo;
    return inicio + Math.floor(aleatorio() * ((maximo ?? minimo) - inicio));
  },
});
syncBuiltinESMExports();

const { precosNovos, configuracaoPadrao, cotasDoTitulo, niveisBot, prioridadesMercado, precosMercado } = await import("@core");
const { executarPassoBot, RepetirSimulacao } = await import("../lib/avancado/bots.ts");
const { gerarGrades, selecionarTitulos } = await import("../lib/avancado/grade.ts");
const { validarConfiguracao } = await import("../lib/avancado/configuracao.ts");
const { liquidar, patrimonios } = await import("../lib/avancado/governo.ts");
const { economia } = await import("../lib/avancado/economia.ts");
const { abrirLeilao } = await import("../lib/avancado/leiloes.ts");
const { criarBot } = await import("../lib/avancado/participacaoBots.ts");
const { saldoDisponivel } = await import("../lib/partida/carteira.ts");
const { jogoDoJogador } = await import("../lib/partida/estado.ts");

const [quantidade = 60, rodadas = 24, primeiraSemente = 1] = process.argv.slice(2, 5).map(Number);
const controleMultas = !process.argv.includes("--sem-controle-multas");
const apenasNovos = process.argv.includes("--liga-novos");
if (![quantidade, rodadas, primeiraSemente].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error("use: simular:bots -- <partidas> <rodadas> <primeira semente> [--sem-controle-multas] [--liga-novos] [--matriz|--todos|--selecao|--evolucao|--confirmar|--liga] [--caros] [--grande] [--titulos=N] [--mudancas] [--formulas] [--curvas] [--produtos] [--direitos] [--sinuoso] [--compacto] [--fluxo] [--referencia] [--ajuste-juros=N]");
const { aplicarRegra, validarRegra } = await import("../lib/avancado/regras.ts");
const liga = process.argv.includes("--liga");
const fluxo = process.argv.includes("--fluxo");
const curvas = process.argv.includes("--curvas");
const formulas = curvas || process.argv.includes("--formulas");
const mudar = process.argv.includes("--mudancas");
const tamanho = process.argv.find(arg => arg.startsWith("--titulos="))?.slice(10);
if (tamanho !== undefined && (!Number.isSafeInteger(Number(tamanho)) || Number(tamanho) < 1))
  throw new Error("número de títulos inválido");
const ajusteJuros = process.argv.find(arg => arg.startsWith("--ajuste-juros="))?.slice("--ajuste-juros=".length);
if (ajusteJuros !== undefined && (!ajusteJuros.trim() || !Number.isFinite(Number(ajusteJuros)) ||
    Number(ajusteJuros) < -20 || Number(ajusteJuros) > 20)) throw new Error("ajuste de juros inválido");
const grande = process.argv.includes("--grande");
const evolucao = process.argv.includes("--evolucao");
const confirmar = process.argv.includes("--confirmar");
if (process.env.BANCO_PESOS_SIMULACAO) {
  const { perfisBots } = await import("../lib/avancado/estrategiasBots.ts");
  const { pesosIniciais } = await import("../lib/avancado/estrategista.ts");
  const pesos = JSON.parse(process.env.BANCO_PESOS_SIMULACAO);
  if (!pesos || Object.keys(pesosIniciais).some(k => !Number.isFinite(pesos[k]) || pesos[k] < 0) ||
      !Number.isInteger(pesos.obras) || pesos.obras > 3 || pesos.reserva > 1 ||
      !Number.isInteger(pesos.horizonte) || pesos.horizonte < 1 || pesos.horizonte > 100)
    throw new Error("pesos de simulação inválidos");
  perfisBots.ESTRATEGISTA!.pesos = pesos;
}
const caros = process.argv.includes("--caros");
const selecionados = process.argv.includes("--selecao");
const sexto = process.argv.find(arg => arg.startsWith("--sexto="))?.slice(8);
if (sexto !== undefined && !Object.hasOwn(niveisBot, sexto)) throw new Error("sexto perfil inválido");
const selecao: NivelBot[] = ["FOCO_TITULOS", "RETORNO", "PLANEJADOR", "HIBRIDO", "NEGOCIADOR"];
if (sexto) selecao.push(sexto as NivelBot);
const todos = process.argv.includes("--todos");
const matriz = liga || evolucao || confirmar || selecionados || todos || process.argv.includes("--matriz");
const originais = apenasNovos ? (["INVESTIDOR", "NEGOCIADOR", "PRUDENTE"] as const).flatMap((perfil) => [perfil, perfil])
  : (["BASICO", "ESTRATEGICO", "INVESTIDOR", "NEGOCIADOR", "PRUDENTE"] satisfies NivelBot[]);
const sinuoso = process.argv.includes("--sinuoso");
const compacto = process.argv.includes("--compacto");
const direitos = process.argv.includes("--direitos");
const auditar = process.argv.includes("--produtos");
type Contagem = Record<string, number>;
function contar(contagem: Contagem, produto: string) {
  contagem[produto] = (contagem[produto] ?? 0) + 1;
}
let execucoes: Contagem;
if (auditar) channel("banco.mercado.execucao").subscribe(produto => contar(execucoes, String(produto)));
const tempo = performance.now();

const rapido = matriz && !process.argv.includes("--referencia");
const repeticoes = new Map<string, number>();
for (let indice = 0; indice < quantidade; indice++) {
  try {
    jogar(indice, rapido);
  } catch (erro) {
    if (!rapido || !(erro instanceof RepetirSimulacao)) throw erro;
    repeticoes.set(erro.message, (repeticoes.get(erro.message) ?? 0) + 1);
    jogar(indice, false);
  }
}
if (repeticoes.size) console.error("Repetições com cópia", Object.fromEntries(repeticoes));

function jogar(indice: number, direto: boolean) {
  const id = primeiraSemente + indice;
  semente = Math.imul(id, 0x9e3779b1) >>> 0;
  const n = id - 1;
  const outros = (Object.keys(niveisBot) as NivelBot[]).filter(p => !["HIBRIDO", "PLANEJADOR", "FOCO_TITULOS"].includes(p));
  // Sorteio sem reposição e independente dos sorteios da partida.
  const mesa = Object.keys(niveisBot) as NivelBot[];
  let sorte = Math.imul(id, 0x85ebca6b);
  for (let i = mesa.length - 1; i > 0; i--) {
    sorte = (Math.imul(sorte, 1664525) + 1013904223) >>> 0;
    const j = Math.floor(sorte / 4294967296 * (i + 1));
    [mesa[i], mesa[j]] = [mesa[j], mesa[i]];
  }
  const perfis: NivelBot[] = liga ? mesa.slice(0, 4) : confirmar ? [...selecao, "ESTRATEGISTA"] : evolucao ?
    ["ESTRATEGISTA", "FOCO_TITULOS", "RETORNO", n % 3 ? "NEGOCIADOR" : "PLANEJADOR"] : selecionados ? selecao : todos ? Object.keys(niveisBot) as NivelBot[] : matriz ? ["HIBRIDO", "PLANEJADOR", "FOCO_TITULOS",
    ...Array.from({ length: 4 }, (_, i) => outros[(n + i) % outros.length])] : originais;
  const variante = Math.floor(n / 8);
  const rico = grande || (confirmar ? n % 3 === 0 : !evolucao && !liga && (selecionados || todos || Math.floor(n / 144) % 2 === 1));
  const malha = sinuoso || compacto ? { malha: { ...configuracaoPadrao.malha,
    modelo: sinuoso ? "sinuoso" as const : "sorteio" as const, ocuparTabuleiro: compacto } } : {};
  const regras = matriz ? {
    mercado: { prioridade: (Object.keys(prioridadesMercado) as (keyof typeof prioridadesMercado)[])[n % 2],
      preco: (Object.keys(precosMercado) as (keyof typeof precosMercado)[])[Math.floor(n / 2) % 4] },
    regraNiveisAtaque: (["IGNORAR", "BLOQUEAR", "EQUIVALENCIA"] as const)[variante % 3],
    fatorNiveisAtaque: 2 + Math.floor(variante / 3) % 3, ataqueSuperiorMultiplo: variante % 18 >= 9,
    ...(liga || evolucao || confirmar ? {
      aluguel: (n % 5 < 2 ? "EXPONENCIAL" : "LOGARITMICO") as typeof configuracaoPadrao.aluguel,
      liquidarObrasPorCusto: n % 7 < 3, bloquearCasasDoBancoPorCompanhia: n % 11 < 5,
      intervaloLeiloes: [0, 2, 3, 4, 5][n % 5], impostos: { padrao: [0, 3, 8][Math.floor(n / 5) % 3] },
      periodicidadeJuros: (n % 7 === 0 ? "JOGADA" : "RODADA") as typeof configuracaoPadrao.periodicidadeJuros,
      acompanharTitulos: n % 5 !== 0,
    } : {}),
    ...(rico ? { saldoInicialCentavos: 1_000_000, bonusInicioCentavos: 500_000, quantidade: 166, intervaloLeiloes: 5,
      valor: caros ? { minimo: 50000, maximo: 200000, media: 125000, desvio: 37500 } : { minimo: 10000, maximo: 40000, media: 25000, desvio: 7500 } } : {}),
    ...(tamanho !== undefined ? { quantidade: Number(tamanho) } : {}),
  } : {};
  const concentracao = id % 3 === 0;
  const configuracao = validarConfiguracao({
    ...configuracaoPadrao,
    ...(formulas ? precosNovos : {}),
    ...(direitos ? { direitosMovimento: true } : {}),
    quantidade: tamanho !== undefined ? Number(tamanho) : id % 2 ? 32 : 58,
    propostas: 2,
    acompanharTitulos: true,
    intervaloLeiloes: 3,
    bloquearCasasDoBancoPorCompanhia: false,
    carenciaOfertaMulta: 1 + id % 2,
    cidadesAdjacentes: concentracao ? 2 : 3,
    monopolio: concentracao ? 45 : 60,
    ...regras,
    ...malha,
    ...(curvas ? { aluguel: id % 2 ? "EXPONENCIAL" : "LOGARITMICO", baseAluguelExponencial: 1.35,
      baseAluguelLogaritmico: 2, multiplicadorNiveisAluguel: 2 } : {}),
    ...(ajusteJuros !== undefined ? { ajusteJurosPercentual: Number(ajusteJuros), periodicidadeJuros: "RODADA" } : {}),
  }, 0);
  const grades = gerarGrades(configuracao);
  const grade = grades[id % grades.length];
  const titulos = selecionarTitulos(configuracao, grade, id, 1, 0);
  let jogo: JogoRecord = { id, nome: "Simulação", dataCriacao: "", ativo: true, propostas: [], jogadores: [],
    titulos, dimensoes: { largura: grade.largura, altura: grade.altura }, configuracao };
  // Desloca os assentos entre blocos para variar a posição também dentro de cada tamanho de mapa.
  const rotacao = confirmar ? n + Math.floor(n / 12) : evolucao ? n + Math.floor(n / 4) : matriz ? n : indice;
  const inicio = rotacao % perfis.length;
  const participantes = [...perfis.slice(inicio), ...perfis.slice(0, inicio)];
  for (const [posicao, perfil] of participantes.entries()) {
    const bot = criarBot(jogo, `${perfil} ${posicao + 1}`, perfil);
    jogoDoJogador(bot, configuracao.saldoInicialCentavos);
    jogo.jogadores.push(bot);
  }
  jogo.turno = { jogadorId: jogo.jogadores[0].id, rodada: 1, fase: "DADO", duplas: 0 };
  abrirLeilao(jogo, 1);
  execucoes = {};
  const publicacoes: Contagem = {}, diretas: Contagem = {}, declaracoes: Contagem = {};
  const atividade = new Map(jogo.jogadores.map(({ id }) => [id, {
    trocasPropostas: 0, trocasFechadas: 0, cotasPorTroca: 0, cotasCedidas: 0, parceiros: new Set<number>(),
    ordens: 0, comprasPublicadas: 0, vendasPublicadas: 0, ofertasAntimonopolio: 0,
    ataquesAnunciados: 0, defesasAnunciadas: 0, ataquesComprados: 0, defesasCompradas: 0,
    casasAnunciadas: 0, casasNegociadas: 0, cotasRecebidas: 0, lances: 0, obras: 0,
    ataques: 0, defesas: 0, vitoriasLeilao: 0, controle: 0, primeiroControle: 0,
  }]));
  const virada = Math.floor(rodadas / 2) + 1;
  let mudou = false;
  const exposicoes = jogo.jogadores.map(p => ({ aperto: 0, deficit: 0, menorSaldo: p.partida!.saldoCentavos,
    saldos: fluxo ? [p.partida!.saldoCentavos] : undefined }));
  let passos = 0;
  const jurosObservados: number[] = [];
  while (jogo.turno!.rodada <= rodadas) {
    if (ajusteJuros !== undefined && jurosObservados.length < jogo.turno!.rodada) jurosObservados.push(economia(jogo).juros * 100);
    if (mudar && !mudou && jogo.turno!.rodada >= virada) {
      const jogador = jogo.jogadores[0];
      const ctx = { jogo, jogador, carteira: jogador.partida!, agora: passos };
      for (const regra of [
        { tipo: "IMPOSTOS", valor: { padrao: configuracao.impostos?.padrao ? 0 : 12 } },
        { tipo: "ALUGUEL", valor: configuracao.aluguel === "EXPONENCIAL" ? "LOGARITMICO" : "EXPONENCIAL" },
        { tipo: "NIVEIS_ATAQUE", valor: configuracao.regraNiveisAtaque === "BLOQUEAR" ? "EQUIVALENCIA" : "BLOQUEAR" },
        { tipo: "CASAS_DO_BANCO", valor: !configuracao.bloquearCasasDoBancoPorCompanhia },
        { tipo: "PERIODICIDADE", valor: configuracao.periodicidadeJuros === "JOGADA" ? "RODADA" : "JOGADA" },
      ] as const) {
        if (ajusteJuros === undefined || regra.tipo !== "PERIODICIDADE") aplicarRegra(ctx, validarRegra(jogo, regra));
      }
      if (formulas) {
        const novos = { percentualCasa: 65, percentualAluguel: 12, percentualDefesa: 8, precoAtaquePorNivelCentavos: 2500,
          ...(curvas ? { baseAluguelExponencial: 1.5, baseAluguelLogaritmico: 10, multiplicadorNiveisAluguel: 1.5 } : {}) };
        for (const campo of Object.keys(novos) as (keyof typeof novos)[])
          aplicarRegra(ctx, validarRegra(jogo, { tipo: "NUMERO", campo, valor: novos[campo]! }));
      }
      mudou = true;
    }
    const rodada = jogo.turno!.rodada;
    const jogadorId = jogo.turno!.janelaBotId ?? jogo.turno!.jogadorId;
    const rodadaLeilao = jogo.leilao?.rodada;
    let ordens = jogo.ordens;
    let anteriores: Record<number, number>[] | undefined;
    const passo = executarPassoBot(jogo, passos, controleMultas, direto ? { mutarPartida: true, antesDaAcao(acao) {
      if (acao.tipo === "ACEITAR_TROCA" || acao.tipo === "NEGOCIAR" || acao.tipo === "ORDEM") {
        anteriores = jogo.titulos.map(t => ({ ...cotasDoTitulo(t) }));
        if (acao.tipo !== "ORDEM") ordens = ordens?.filter(o => o.id === acao.ordemId).map(o => ({ ...o }));
      }
    } } : matriz);
    if (!passo || ++passos > rodadas * perfis.length * 150) throw new Error(`partida ${id} interrompida na rodada ${jogo.turno!.rodada}`);
    const eventos = atividade.get(jogadorId)!;
    const { acao } = passo;
    if (auditar) {
      switch (acao.tipo) {
        case "ORDEM": if (!acao.oferta.troca) contar(publicacoes, acao.oferta.produto); break;
        case "COMPRAR_DO_BANCO": case "COMPRAR_SERVICO_BALCAO": case "COMPRAR_DIREITO_BALCAO":
          contar(diretas, acao.produto); break;
        case "DADO_AJUSTADO": contar(declaracoes, acao.produto); break;
        case "ALUGAR_DADO": contar(diretas, "DADO"); break;
        case "COMPRAR_SEGURO_BALCAO": contar(diretas, "SEGURO"); break;
        case "CONSTRUIR": contar(diretas, "CASA"); break;
        case "COMPRAR_PASSAGEM_BALCAO": case "VOAR": contar(diretas, "VOO"); break;
      }
    }
    if (acao.tipo === "ORDEM") {
      eventos.ordens++;
      if (acao.oferta.troca) eventos.trocasPropostas++;
      if (acao.oferta.produto === "ATAQUE") eventos.ataquesAnunciados++;
      if (acao.oferta.produto === "DEFESA") eventos.defesasAnunciadas++;
      if (acao.oferta.produto === "CASA") eventos.casasAnunciadas++;
      if (acao.oferta.lado === "COMPRA") eventos.comprasPublicadas++;
      else {
        eventos.vendasPublicadas++;
        if (passo.jogo.turno?.etapaBot === 3) eventos.ofertasAntimonopolio++;
      }
    }
    if (acao.tipo === "ACEITAR_TROCA") {
      const troca = ordens!.find(o => o.id === acao.ordemId)!;
      eventos.cotasPorTroca += troca.quantidade;
      atividade.get(troca.autorId)!.cotasPorTroca += troca.troca!.quantidade;
      eventos.trocasFechadas++;
      atividade.get(troca.autorId)!.trocasFechadas++;
    }
    if (acao.tipo === "NEGOCIAR") {
      const venda = ordens?.find(o => o.id === acao.ordemId && o.lado === "VENDA");
      if (venda?.produto === "CASA") eventos.casasNegociadas += acao.quantidade ?? 1;
      if (venda?.produto === "ATAQUE") eventos.ataquesComprados += acao.quantidade ?? 1;
      if (venda?.produto === "DEFESA") {
        eventos.defesasCompradas += acao.quantidade ?? 1;
        eventos.defesas++;
      }
    }
    if (matriz && (acao.tipo === "ACEITAR_TROCA" || acao.tipo === "NEGOCIAR" || acao.tipo === "ORDEM")) {
      for (const [i, t] of passo.jogo.titulos.entries()) {
        const antes = anteriores?.[i] ?? cotasDoTitulo(jogo.titulos[i]), depois = cotasDoTitulo(t);
        for (const [id, quantidade] of Object.entries(depois)) {
          const delta = quantidade - (antes[+id] ?? 0);
          if (delta <= 0) continue;
          atividade.get(+id)!.cotasRecebidas += delta;
          for (const [outro, anterior] of Object.entries(antes)) {
            const cedidas = anterior - (depois[+outro] ?? 0);
            if (cedidas !== delta) continue;
            atividade.get(+id)!.parceiros.add(+outro);
            atividade.get(+outro)!.parceiros.add(+id);
          }
        }
        for (const [id, quantidade] of Object.entries(antes))
          atividade.get(+id)!.cotasCedidas += Math.max(0, quantidade - (depois[+id] ?? 0));
      }
    }
    if (acao.tipo === "CONSTRUIR") eventos.obras++;
    if (acao.tipo === "LANCE_LEILAO") eventos.lances++;
    if (acao.tipo === "ATACAR") eventos.ataques++;
    if ("produto" in acao && acao.produto === "DEFESA") eventos.defesas++;
    if (rodadaLeilao !== undefined && passo.jogo.resultadoLeilao?.rodada === rodadaLeilao && passo.jogo.resultadoLeilao.vencedorId)
      atividade.get(passo.jogo.resultadoLeilao.vencedorId)!.vitoriasLeilao++;
    jogo = passo.jogo;
    if (jogo.turno!.rodada !== rodada) for (const t of jogo.titulos) {
      if (t.jogadorId === null) continue;
      const eventos = atividade.get(t.jogadorId)!;
      eventos.primeiroControle ||= rodada;
    }
    if (jogo.turno!.rodada !== rodada) jogo.jogadores.forEach((p, i) => {
      const saldo = p.partida!.saldoCentavos - p.partida!.dividas.reduce((total, d) => total + (d.naoReservadoCentavos ?? 0), 0);
      const e = exposicoes[i];
      e.saldos?.push(saldo);
      e.menorSaldo = Math.min(e.menorSaldo, saldo);
      if (saldo <= 0) e.aperto++;
      if (saldo < 0) e.deficit++;
    });
  }
  for (const t of jogo.titulos) if (t.jogadorId !== null) atividade.get(t.jogadorId)!.controle++;
  const concentracaoControle = [...atividade.values()].reduce((s, a) => s + (a.controle / jogo.titulos.length) ** 2, 0);
  if (matriz) {
    const jogador = jogo.jogadores[0];
    liquidar({ jogo, jogador, carteira: jogador.partida!, agora: passos });
  }
  const placar = (matriz ? jogo.placar! : patrimonios(jogo)).sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos);
  const resultados = placar.map((score, indice) => {
    const bot = jogo.jogadores.find(({ id }) => id === score.jogadorId)!;
    const extrato = bot.partida?.extrato ?? [];
    const multas = extrato.filter(({ motivo, tipo }) => tipo === "COBRANCA" && motivo.startsWith("Multa antimonopólio"));
    const compras = extrato.filter(({ motivo, tipo }) => tipo === "COBRANCA" && motivo === "Mercado · Cotas");
    return {
      perfil: bot.bot, ...exposicoes[jogo.jogadores.indexOf(bot)], colocacao: indice + 1, ...score, ...atividade.get(bot.id), parceiros: atividade.get(bot.id)!.parceiros.size,
      ...(!matriz && { multas: multas.length, multaCentavos: multas.reduce((total, item) => total + item.valorCentavos, 0),
      comprasCotas: compras.length, comprasCentavos: compras.reduce((total, item) => total + item.valorCentavos, 0) }),
    };
  });
  process.stdout.write(JSON.stringify({ id, ...(ajusteJuros !== undefined ? { ajusteJuros: Number(ajusteJuros), jurosObservados } : {}), regras: { ...regras, ...malha }, formulas, curvas, direitos, saldoLiquido: true, virada: mudou ? virada : undefined, controleMultas, apenasNovos, concentracao, concentracaoControle, titulos: titulos.length, rodadas, passos, resultados, produtos: auditar ? { publicacoes, execucoes, diretas, declaracoes } : undefined }) + "\n");
}
console.error(`${quantidade} partidas de ${confirmar ? 6 : liga || evolucao ? 4 : selecionados ? selecao.length : todos ? Object.keys(niveisBot).length : matriz ? 7 : originais.length} bots × ${rodadas} rodadas em ${((performance.now() - tempo) / 1000).toFixed(1)}s`);
