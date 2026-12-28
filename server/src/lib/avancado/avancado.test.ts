import { seguroParaProximaJogada } from "./seguroBot.ts";
import { describe, expect, it } from "vitest";
import { projetarConstrucao, alertaDePedagio, beneficioSocialDoTitulo, previaEconomica, configuracaoPadrao, contagemCasas, controlesDaMalha, limiteValorCentavos, medirMalha, medirVazios, pesoCasas, preferenciasMalhaPadrao,
  valorFianca, type Titulo } from "@core";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { executarAcao } from "../partida/acoes.ts";
import { aplicarJuros, cobrar, creditar, jurosPorMinuto, pagar, saldoDisponivel } from "../partida/carteira.ts";
import { consultarPartida, jogoDoJogador } from "../partida/estado.ts";
import { abrirLeilao, darLance, fecharLeilao } from "./leiloes.ts";
import { executarAvancado } from "./acoes.ts";
import { preverMulta } from "./antimonopolio.ts";
import { executarPassoBot, RepetirSimulacao } from "./bots.ts";
import { disputaComLiderAlavancado, limitePagamentoBot, ajustarPerfil, cenariosDeCaixa, observarParceiro, orcamentoDeInvestimento, precoAceitavel, quitacoesDoBot } from "./adaptacaoBot.ts";
import { liderRival, perfilAtual, pesosIniciais, planejar } from "./estrategista.ts";
import { comercioDoBot, ofertaAntimonopolio, perfisBots } from "./estrategiasBots.ts";
import { admitir } from "./admissoes.ts";
import { validarConfiguracao } from "./configuracao.ts";
import { negocios } from "./consulta.ts";
import { aluguel, corrigir, economia, patrimonioTitulo, taxaImposto } from "./economia.ts";
import { catalogo, cidades } from "../catalogo.ts";
import { gerarPropostas } from "../tabuleiro.ts";
import { adjacencias, gerarGrades, selecionarTitulos, temBlocoInvalido } from "./grade.ts";
import { espacarTitulos } from "./distribuicaoTitulos.ts";
import { escolherMalha, metasContorno } from "./malha.ts";
import { avancarTurno, encerrarTurno, liquidar, proporVoto, votar } from "./governo.ts";
import { candidatarOlimpiadas, rodadaParaCandidatura } from "./olimpiadas.ts";
import { aceitarTroca, cancelarOrdem, negociar, publicarOrdem } from "./mercado.ts";
import { decidirAjuste, preview, resolverCruzamento, rolar, voo } from "./movimento.ts";
import { receita } from "./transacoes.ts";
import { avaliarObras, custoObraBot, orcamentosConstrucao } from "./retornoBot.ts";
import { decisaoDeAjusteBot, rolagemComDireitoBot, rotaPorValorEsperado, selecionarDadosBot, viagemPorValorEsperado } from "./rotaBot.ts";
import { trocaDoBot } from "./trocasBot.ts";
import { taticasDoBot } from "./taticaBot.ts";
import { anunciarServico, comprarObra, pedirObra } from "./precosBot.ts";
import { necessidadeDeEmprestimo, opcoes } from "./opcoesBot.ts";
import { prepararHibrido, pontuarAcoesHibrido } from "./hibridoBot.ts";

it("gera um contorno conectado com poucos circuitos e ruas que atravessam o mapa", () => {
  const config = validarConfiguracao({ quantidade: 166, propostas: 2, malha: { modelo: "contorno", metaQuarteiroes: 4, metaBecos: 13 } }, 2);
  for (const grade of gerarGrades(config)) {
    const { celulas, largura, altura } = grade;
    expect(celulas).toHaveLength(166);
    expect(temBlocoInvalido(celulas)).toBe(false);
    const vizinhas = adjacencias(celulas);
    const alcancadas = new Set([0]);
    for (const casa of alcancadas) for (const vizinha of vizinhas[casa]) alcancadas.add(vizinha);
    expect(alcancadas.size).toBe(166);
    const medidas = medirMalha(grade);
    expect(medidas.titulosNaBorda).toBe(2 * (largura + altura - 2));
    expect(medidas.quarteiroes).toBeLessThanOrEqual(8);
    expect(medidas.semSaida).toBeGreaterThanOrEqual(5);
    expect(medidas.ruaMaisLonga).toBe(Math.max(largura, altura));
  }
});

it.each([224, 225])("gera %i casas em um circuito sinuoso com quatro quarteirões", (quantidade) => {
  const config = validarConfiguracao({ quantidade, propostas: 10, malha: { modelo: "sinuoso", metaQuarteiroes: 4 } }, 2);
  for (const grade of gerarGrades(config)) {
    expect(grade.celulas).toHaveLength(quantidade);
    expect(new Set(grade.celulas.map(({ posX, posY }) => `${posX}:${posY}`)).size).toBe(quantidade);
    expect(temBlocoInvalido(grade.celulas)).toBe(false);
    const vizinhas = adjacencias(grade.celulas);
    const alcancadas = new Set([0]);
    for (const casa of alcancadas) for (const vizinha of vizinhas[casa]) alcancadas.add(vizinha);
    expect(alcancadas.size).toBe(quantidade);
    const medidas = medirMalha(grade);
    expect(medidas).toMatchObject({ quarteiroes: 4, semSaida: 0 });
    expect(medidas.cruzamentos).toBeLessThanOrEqual(6);
  }
});

it.each([[224, 2], [225, 0]])("compacta um circuito sinuoso de %i casas com até %i vazios de 2 × 2", (quantidade, maximoVazios) => {
  const config = validarConfiguracao({ quantidade, propostas: 12, espacoExtra: 50,
    malha: { modelo: "sinuoso", metaQuarteiroes: 4, metaBecos: 50, semSaida: 2, ocuparTabuleiro: true } }, 2);
  expect(config.malha.ocuparTabuleiro).toBe(true);
  for (const grade of gerarGrades(config)) {
    expect(grade.largura * grade.altura).toBeLessThanOrEqual(440);
    expect(grade.celulas).toHaveLength(quantidade);
    expect(temBlocoInvalido(grade.celulas)).toBe(false);
    const vizinhas = adjacencias(grade.celulas);
    const alcancadas = new Set([0]);
    for (const casa of alcancadas) for (const vizinha of vizinhas[casa]) alcancadas.add(vizinha);
    expect(alcancadas.size).toBe(quantidade);
    expect(medirMalha(grade)).toMatchObject({ quarteiroes: 4, semSaida: 0 });
    const vazios = medirVazios(grade);
    expect(vazios.vazios2x2).toBeLessThanOrEqual(maximoVazios);
    expect(vazios.maiorVazio).toBeLessThanOrEqual(2);
    expect(vazios.maiorVazioNoCanto).toBeLessThanOrEqual(1);
  }
});

it.each([[224, 6, false], [224, 6, true], [224, 0, true], [225, 0, true], [15, 1, true]] as const)(
  "limita a %i títulos e %i cruzamentos com ocupação compacta %s", (quantidade, maximoCruzamentos, ocuparTabuleiro) => {
    const config = validarConfiguracao({ quantidade, minimoPorCompanhia: false, propostas: 8,
      malha: { modelo: "sinuoso", metaQuarteiroes: 50, maximoCruzamentos, ocuparTabuleiro } }, 2);
    for (const grade of gerarGrades(config)) {
      expect(grade.celulas).toHaveLength(quantidade);
      expect(temBlocoInvalido(grade.celulas)).toBe(false);
      const vizinhas = adjacencias(grade.celulas);
      const alcancadas = new Set([0]);
      for (const casa of alcancadas) for (const vizinha of vizinhas[casa]) alcancadas.add(vizinha);
      expect(alcancadas.size).toBe(quantidade);
      const medidas = medirMalha(grade);
      expect(medidas.cruzamentos).toBeLessThanOrEqual(maximoCruzamentos);
      if (quantidade === 224 && maximoCruzamentos === 6) expect(medidas.quarteiroes).toBe(4);
      if (maximoCruzamentos === 0) expect(medidas.quarteiroes).toBe(quantidade % 2 === 0 ? 1 : 0);
    }
  });

it("favorece a passagem pelo Início nas travessias mais longas de uma rota aberta", () => {
  const config = validarConfiguracao({ quantidade: 20, minimoPorCompanhia: false, especiaisNosBecos: "priorizar",
    priorizarPassagemInicio: true, quantidadesCompanhias: { tipos: { BENEFICIO_SOCIAL: 1 } } }, 2);
  const grade = { id: 1, largura: 20, altura: 1, celulas: Array.from({ length: 20 }, (_, posX) => ({ posX, posY: 0 })) };
  const titulos = selecionarTitulos(config, grade, 1, 100, 2);
  expect(titulos[0].tituloBaseId).toBe(11);
  expect([9, 10]).toContain(titulos[0].posX);
  expect([0, 19]).toContain(titulos.find(({ tituloBaseId }) => tituloBaseId === 10)!.posX);
});

it("mantém desvios longos para contornar o Início no circuito compacto com seis cruzamentos", () => {
  const config = validarConfiguracao({ quantidade: 224, propostas: 6, especiaisNosCruzamentos: true, priorizarPassagemInicio: true,
    malha: { modelo: "sinuoso", ocuparTabuleiro: true, maximoCruzamentos: 6, metaQuarteiroes: 100 } }, 2);
  for (const grade of gerarGrades(config)) {
    const titulos = selecionarTitulos(config, grade, 1, 100, 2);
    const vizinhas = adjacencias(titulos);
    expect(titulos[0].tituloBaseId).toBe(11);
    expect(vizinhas[0]).toHaveLength(3);
    const desvios = vizinhas[0].flatMap((origem, i) => {
      const distancias = new Map([[origem, 0]]);
      for (const [casa, distancia] of distancias) {
        for (const vizinha of vizinhas[casa]) {
          if (vizinha !== 0 && !distancias.has(vizinha)) distancias.set(vizinha, distancia + 1);
        }
      }
      return vizinhas[0].slice(i + 1).map((destino) => distancias.get(destino)!);
    });
    expect(desvios.filter((distancia) => distancia > 100)).toHaveLength(2);
  }
});

it("mede quadrados vazios na grade e nos cantos", () => {
  const largura = 8, altura = 7;
  const celulas = Array.from({ length: altura }, (_, posY) => ({ posX: 3, posY }));
  expect(medirVazios({ largura, altura, celulas })).toEqual({ maiorVazio: 4, vazios2x2: 30, maiorVazioNoCanto: 4 });
});

it("reserva cruzamentos para o Início, a Detenção mais próxima e os Bancos Privados", () => {
  const config = validarConfiguracao({ quantidade: 224, propostas: 2,
    malha: { modelo: "sinuoso", metaQuarteiroes: 4 }, especiaisNosBecos: "priorizar", especiaisNosCruzamentos: true,
    quantidadesCompanhias: { tipos: { BENEFICIO_SOCIAL: 2 } },
    distribuicaoTitulos: { separarCompanhias: true, separarCores: true, aeroportosLonge: true },
  }, 2);
  const [grade] = gerarGrades(config);
  const titulos = selecionarTitulos(config, grade, 1, 100, 2);
  const vizinhas = adjacencias(titulos);
  const detencao = titulos.findIndex(({ tituloBaseId }) => tituloBaseId === 10);
  const bancos = titulos.flatMap(({ tituloBaseId }, i) => tituloBaseId === 9 ? [i] : []);
  expect(titulos[0].tituloBaseId).toBe(11);
  expect(bancos).toHaveLength(2);
  for (const i of [0, detencao, ...bancos]) expect(vizinhas[i].length).toBeGreaterThanOrEqual(3);
  const alcance = new Map([[0, 0]]);
  for (const [i, distancia] of alcance) {
    for (const vizinha of vizinhas[i]) if (!alcance.has(vizinha)) alcance.set(vizinha, distancia + 1);
  }
  const cruzamentos = vizinhas.flatMap((v, i) => i && v.length >= 3 ? [alcance.get(i)!] : []);
  expect(alcance.get(detencao)).toBe(Math.min(...cruzamentos));
});

it("mantém a preferência por casas interligadas quando a proposta não tem cruzamentos", () => {
  const config = validarConfiguracao({ quantidade: 12, minimoPorCompanhia: false, especiaisNosBecos: "priorizar",
    especiaisNosCruzamentos: true, quantidadesCompanhias: { tipos: { BENEFICIO_SOCIAL: 1 } } }, 2);
  const grade = { id: 1, largura: 12, altura: 1, celulas: Array.from({ length: 12 }, (_, posX) => ({ posX, posY: 0 })) };
  const titulos = selecionarTitulos(config, grade, 1, 100, 2);
  expect(titulos).toHaveLength(12);
  for (const titulo of titulos.filter(({ tituloBaseId }) => [9, 10, 11].includes(tituloBaseId))) {
    expect(titulo.posX).toBeGreaterThan(0);
    expect(titulo.posX).toBeLessThan(11);
  }
});

it("coloca o aeroporto mais longe do Início pelas ruas, preservando os títulos", () => {
  const inicio = catalogo.get(11)!;
  const aeroporto = catalogo.get(8)!;
  const cidade = catalogo.get(1001)!;
  const modelos = [{ base: inicio }, { base: aeroporto }, ...Array.from({ length: 7 }, () => ({ base: cidade }))];
  const celulas = modelos.map((_, posX) => ({ posX, posY: 0 }));
  expect(aeroporto).toMatchObject({ subtipo: "AVIACAO" });
  espacarTitulos(modelos, adjacencias(celulas), { separarCompanhias: false, separarCores: false, aeroportosLonge: true });
  expect(modelos[0].base).toBe(inicio);
  expect(modelos.at(-1)?.base).toBe(aeroporto);
  expect(modelos.filter(({ base }) => base === cidade)).toHaveLength(7);
});

function saldoAposDividas(ctx: Parameters<typeof saldoDisponivel>[0]) {
  if (!ctx.jogo.configuracao?.financiarAcimaDoCaixa && !ctx.jogo.configuracao?.comprarComDividas) return saldoDisponivel(ctx);
  return saldoDisponivel(ctx) - ctx.carteira.dividas.reduce((soma, d) => soma + (d.naoReservadoCentavos ?? 0), 0);
}

it("projeta financiamento pelo fluxo de renda e reduz a exposição quando os juros aumentam", () => {
  const { jogo, contexto } = cenario();
  jogo.configuracao!.financiarAcimaDoCaixa = true;
  const ctx = contexto(0);
  const titulo = jogo.titulos[1];
  ctx.carteira.saldoCentavos = 100;
  jogo.configuracao!.percentualAluguel = 40;
  titulo.historico = { chegadas: 6, visitantes: { 3: 6 }, alugueisCentavos: 0, receitasCentavos: 0,
    obrasCentavos: 0, porJogador: {} };
  const decidir = () => orcamentoDeInvestimento(ctx, economia(jogo), 0);
  const barato = decidir();
  expect(barato).toBeGreaterThan(100);
  jogo.configuracao!.ajusteJurosPercentual = 10;
  expect(decidir()).toBeLessThan(barato);
  cobrar(ctx, null, 10_000, "Dívida anterior", false);
  expect(decidir()).toBe(0);
});

function cenario() {
  const jogadores: JogadorRecord[] = ["Ana", "Bea", "Caio"].map((nome, i) => ({
    id: i + 2, nome, senhaHash: "", salt: "", jogoId: 1,
  }));
  const casas = [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1], [2, 2]];
  const titulos: Titulo[] = casas.map(([posX, posY], i) => ({
    id: 10 + i, jogoId: 1, posX, posY, tituloBaseId: [11, 1001, 1002, 1003, 2, 10][i],
    jogadorId: i >= 1 && i <= 3 ? 2 : null, casas: 0, defesas: 0,
    valorCentavos: 20_000, cor: i >= 1 && i <= 3 ? "123456" : null,
  }));
  const jogo: JogoRecord = {
    id: 1, nome: "Teste", dataCriacao: "", ativo: true, propostas: [], jogadores, titulos,
    configuracao: { ...configuracaoPadrao, comprarComDividas: false },
    turno: { jogadorId: 2, fase: "DADO", rodada: 1, duplas: 0 },
  };
  const agora = Date.now();
  const contexto = (i: number) => ({
    jogo, agora, jogador: jogadores[i], carteira: jogoDoJogador(jogadores[i]),
  });
  return { jogo, contexto };
}

it("registra a taxa de referência, o caixa e as condições efetivas de um empréstimo", () => {
  const { jogo, contexto } = cenario();
  const tomador = contexto(0);
  const credor = contexto(1);
  jogo.configuracao!.contratosOperacao = true;
  jogo.configuracao!.ajusteJurosPercentual = 2;
  executarAcao(jogo, tomador.jogador, { tipo: "ORDEM", oferta: { produto: "EMPRESTIMO",
    lado: "COMPRA", quantidade: 1, precoCentavos: 0, adicional: 1000, jurosEmprestimoPercentual: 1 } });
  const ordemId = jogo.ordens![0].id;
  executarAcao(jogo, credor.jogador, { tipo: "NEGOCIAR", ordemId, quantidade: 1, jurosEmprestimoPercentual: .5 });
  expect(jogo.auditoriaMercado).toMatchObject([
    { tipo: "PUBLICACAO", ordem: { id: ordemId, adicional: 1000 }, saldoCentavos: tomador.carteira.saldoCentavos - 1000 },
    { tipo: "EXECUCAO", ordem: { id: ordemId, quantidade: 1 }, quantidade: 1, jurosContratados: .5,
      jurosBanco: economia(jogo).juros, contraparteId: credor.jogador.id },
  ]);
  expect(jogo.ordens).toHaveLength(0);
});

it("o Híbrido só pede principal para cobrir falta de caixa e limita os juros aos do banco", () => {
  const { jogo, contexto } = cenario();
  const ctx = contexto(0);
  jogo.configuracao!.contratosOperacao = true;
  jogo.configuracao!.ajusteJurosPercentual = 2;
  jogo.configuracao!.saldoInicialCentavos = 100_000;
  ctx.carteira.saldoCentavos = 100_000;
  const pedidos = () => opcoes(ctx, true).flatMap(o => o.acao.tipo === "ORDEM" && o.acao.oferta.produto === "EMPRESTIMO" ? [o.acao.oferta] : []);
  expect(pedidos()).toEqual([]);
  ctx.carteira.saldoCentavos = 10_000;
  expect(pedidos()).toMatchObject([{ lado: "COMPRA", adicional: 5000, jurosEmprestimoPercentual: economia(jogo).juros * 100 }]);
  expect(necessidadeDeEmprestimo(ctx, 0)).toBe(0);
  ctx.carteira.dividas.push({ credorId: 3, valorCentavos: 1000, atualizadoEm: ctx.agora, jurosEmprestimoPercentual: .5 });
  expect(pedidos()).toEqual([]);
});

it("estima a recuperação do lote pela parcela incremental das cotas no aluguel", () => {
  const { jogo, contexto } = cenario();
  const titulo = { ...jogo.titulos[1], cotas: { 2: 500, 3: 500 } };
  const config = { ...jogo.configuracao!, aluguel: "EXPONENCIAL" as const, baseAluguelExponencial: 2, percentualAluguel: 10 };
  expect(projetarConstrucao(titulo, contexto(0).jogador.id, 1, 2, 4000, config)).toEqual({
    antes: 2000, depois: 8000, aumentoPorVisita: 3000, visitasParaPagar: 2, saldoPrimeiraVisita: -1000,
  });
  expect(projetarConstrucao(titulo, contexto(2).jogador.id, 1, 2, 4000, config).visitasParaPagar).toBeUndefined();
});

it("propõe reduzir o lote pedido quando a troca passa a favorecer os dois", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0), outro = contexto(1);
  bot.jogador.bot = "NEGOCIADOR";
  jogo.configuracao!.impostos = { padrao: 0 };
  jogo.titulos[2].jogadorId = outro.jogador.id;
  publicarOrdem(outro, { produto: "COTA", lado: "VENDA", tituloId: 12, quantidade: 100, precoCentavos: 0,
    destinatarios: [bot.jogador.id], troca: { tituloId: 11, quantidade: 115 } });
  const contra = trocaDoBot(bot, economia(jogo), 100000);
  expect(contra).toMatchObject({ tipo: "ORDEM", oferta: { tituloId: 11, destinatarios: [outro.jogador.id],
    troca: { tituloId: 12, quantidade: 100 } } });
  if (contra?.tipo !== "ORDEM") throw Error("contraoferta indisponível");
  expect(contra.oferta.quantidade).toBeLessThan(115);
  const original = jogo.ordens![0].id;
  executarAvancado(bot, contra);
  expect(jogo.ordens).toMatchObject([{ autorId: bot.jogador.id, contrapropostaDeId: original }]);
  executarAvancado(outro, { tipo: "ACEITAR_TROCA", ordemId: jogo.ordens![0].id });
  expect(jogo.ordens).toHaveLength(0);
});

it("contrapropõe um lote viável quando a administração foi oferecida em troca de cotas", () => {
  const { jogo, contexto } = cenario();
  const [autor, bot] = jogo.jogadores.map((_, i) => contexto(i));
  bot.jogador.bot = "NEGOCIADOR";
  jogo.configuracao!.impostos = { padrao: 0 };
  jogo.configuracao!.percentualAluguel = 20;
  jogo.configuracao!.monopolio = 100;
  jogo.titulos[2].jogadorId = bot.jogador.id;
  jogo.titulos[3].cor = null;
  publicarOrdem(autor, { produto: "PROPRIEDADE", lado: "VENDA", tituloId: 11, quantidade: 1, precoCentavos: 0,
    destinatarios: [bot.jogador.id], troca: { tituloId: 12, quantidade: 150 } });
  const contra = trocaDoBot(bot, economia(jogo), 100000);
  expect(contra).toMatchObject({ tipo: "ORDEM", oferta: { produto: "COTA", tituloId: 12,
    troca: { produto: "PROPRIEDADE", tituloId: 11, quantidade: 1 } } });
  if (contra?.tipo !== "ORDEM") throw Error("contraoferta indisponível");
  expect(contra.oferta.quantidade).toBeLessThan(150);
  executarAvancado(bot, contra);
  executarAvancado(autor, { tipo: "ACEITAR_TROCA", ordemId: jogo.ordens![0].id });
  expect(jogo.titulos[1].jogadorId).toBe(bot.jogador.id);
});

it("o Híbrido publica um lote maior para renda observada com verba e rejeita um imóvel acima do valor realizável", () => {
  const { jogo, contexto } = cenario();
  contexto(0);
  const bot = contexto(1);
  contexto(2);
  bot.jogador.bot = "HIBRIDO";
  jogo.configuracao!.impostos = { padrao: 0 };
  jogo.configuracao!.liquidarObrasPorCusto = true;
  jogo.configuracao!.percentualCasa = 10;
  jogo.configuracao!.baseAluguelExponencial = 1.01;
  jogo.configuracao!.aluguel = "EXPONENCIAL";
  jogo.configuracao!.monopolio = 100;
  jogo.turno!.rodada = 20;
  const [, cidade, cara] = jogo.titulos;
  cidade.historico = { chegadas: 20, visitantes: { 2: 10, 4: 10 }, alugueisCentavos: 0, receitasCentavos: 0, obrasCentavos: 0, porJogador: {} };
  cara.casas = 20;
  cara.custoObrasPorNivel = [40_000, 0, 0, 0, 0];
  const acao = comercioDoBot(bot, economia(jogo), perfisBots.PLANEJADOR!, 100000, true);
  expect(acao).toMatchObject({ tipo: "ORDEM", oferta: { produto: "COTA", lado: "COMPRA", tituloId: cidade.id, quantidade: 400 } });
});

it("completa de 99 a 100 as cotas de uma construtora bloqueada e preserva o balcão numa venda", () => {
  const { jogo, contexto } = cenario();
  const [bot, operador, rival] = jogo.jogadores.map((_, i) => contexto(i));
  bot.jogador.bot = "HIBRIDO";
  Object.assign(jogo.configuracao!, { impostos: { padrao: 0 }, percentualCasa: 10, percentualAluguel: 20,
    baseAluguelLogaritmico: 2, aluguel: "LOGARITMICO", cotasParaBalcao: 100, bloquearCasasDoBancoPorCompanhia: true });
  const empresa = jogo.titulos[4];
  Object.assign(empresa, { tituloBaseId: 4, nivel: 3, jogadorId: operador.jogador.id, cotas: { 2: 99, 3: 901 } });
  publicarOrdem(operador, { produto: "COTA", lado: "VENDA", tituloId: empresa.id, quantidade: 100, precoCentavos: 20 });
  const compra = comercioDoBot(bot, economia(jogo), perfisBots.PLANEJADOR!, 100_000, false);
  expect(compra).toMatchObject({ tipo: "NEGOCIAR", quantidade: 1 });
  executarAvancado(bot, compra!);
  expect(empresa.cotas?.[bot.jogador.id]).toBe(100);
  cancelarOrdem(operador, jogo.ordens![0].id);
  publicarOrdem(rival, { produto: "COTA", lado: "COMPRA", tituloId: empresa.id, quantidade: 100, precoCentavos: 30 });
  const venda = comercioDoBot(bot, economia(jogo), perfisBots.PLANEJADOR!, 0, false);
  expect(venda).toBeUndefined();
});

it("reserva o caixa do Proprietário e só compra o lote que abre um balcão prioritário", () => {
  const { jogo, contexto } = cenario();
  const [bot, operador] = jogo.jogadores.map((_, i) => contexto(i));
  bot.jogador.bot = "FOCO_TITULOS";
  Object.assign(jogo.configuracao!, { impostos: { padrao: 0 }, saldoInicialCentavos: 150_000, percentualCasa: 10,
    percentualAluguel: 20, baseAluguelLogaritmico: 2, aluguel: "LOGARITMICO", cotasParaBalcao: 100, bloquearCasasDoBancoPorCompanhia: true });
  const [, , , , empresa, banco] = jogo.titulos;
  Object.assign(empresa, { tituloBaseId: 4, nivel: 3, jogadorId: operador.jogador.id });
  Object.assign(banco, { tituloBaseId: 9, jogadorId: operador.jogador.id, taxaCentavos: 100_000, repasse: .5 });
  const proposta = { produto: "COTA", lado: "VENDA", quantidade: 200, precoCentavos: 20 } as const;
  publicarOrdem(operador, { ...proposta, tituloId: banco.id, precoCentavos: 10 });
  publicarOrdem(operador, { ...proposta, tituloId: empresa.id });
  const agir = () => comercioDoBot(bot, economia(jogo), perfisBots.FOCO_TITULOS!, 100_000, false);
  expect(agir()).toMatchObject({ tipo: "NEGOCIAR", ordemId: jogo.ordens![1].id, quantidade: 100 });
  bot.carteira.saldoCentavos = 24_000;
  expect(agir()).toBeUndefined();
});

it("publica demanda de obra bloqueada e a construtora atende se obtiver receita", () => {
  const { jogo, contexto } = cenario();
  const [comprador, operador] = jogo.jogadores.map((_, i) => contexto(i));
  operador.jogador.bot = "NEGOCIADOR";
  Object.assign(jogo.configuracao!, { impostos: { padrao: 0 }, percentualCasa: 10, percentualAluguel: 30,
    baseAluguelLogaritmico: 2, multiplicadorNiveisAluguel: 2, aluguel: "LOGARITMICO", bloquearCasasDoBancoPorCompanhia: true,
    acompanharTitulos: true });
  const empresa = jogo.titulos[4];
  Object.assign(empresa, { tituloBaseId: 4, nivel: 5, jogadorId: operador.jogador.id });
  const pedido = pedirObra(comprador, economia(jogo), 100_000);
  expect(pedido).toMatchObject({ tipo: "ORDEM", oferta: { produto: "CASA", lado: "COMPRA", companhiaId: empresa.id } });
  executarAvancado(comprador, pedido!);
  const venda = anunciarServico(operador, economia(jogo));
  expect(venda).toMatchObject({ tipo: "NEGOCIAR", ordemId: jogo.ordens![0].id });
  executarAvancado(operador, venda!);
  expect(empresa.historico?.porJogador[operador.jogador.id].receitasCentavos).toBeGreaterThan(0);
});

it("disputa com obras maiores quando o líder está alavancado a juros baixos e o bot tem caixa", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0), lider = contexto(1);
  contexto(2);
  jogo.turno!.rodada = 10;
  Object.assign(jogo.configuracao!, { saldoInicialCentavos: 100_000, financiarAcimaDoCaixa: true,
    periodicidadeJuros: "RODADA", aluguel: "EXPONENCIAL", baseAluguelExponencial: 1.01, ajusteJurosPercentual: 0 });
  Object.assign(jogo.titulos[2], { jogadorId: lider.jogador.id, casas: 2000, valorCentavos: 100_000 });
  bot.carteira.saldoCentavos = 110_000;
  lider.carteira.saldoCentavos = 20_000;
  lider.carteira.dividas = [{ credorId: null, valorCentavos: 200_000, naoReservadoCentavos: 200_000, atualizadoEm: bot.agora }];
  expect(disputaComLiderAlavancado(bot, economia(jogo))).toBe(true);
  expect(ajustarPerfil(bot, perfisBots.PLANEJADOR!, economia(jogo)).retorno?.lotes).toContain(20);
  jogo.configuracao!.ajusteJurosPercentual = 10;
  expect(disputaComLiderAlavancado(bot, economia(jogo))).toBe(false);
  jogo.configuracao!.ajusteJurosPercentual = 0;
  bot.carteira.saldoCentavos = 10_000;
  expect(disputaComLiderAlavancado(bot, economia(jogo))).toBe(false);
});

it("contraoferta de cotas a preço fixo não cruza com o lance baixo original pela média", () => {
  const { jogo, contexto } = cenario();
  const vendedor = contexto(0), comprador = contexto(1);
  vendedor.jogador.bot = "NEGOCIADOR";
  jogo.configuracao!.mercado = { prioridade: "PRECO", preco: "MEDIA" };
  publicarOrdem(comprador, { produto: "COTA", lado: "COMPRA", tituloId: 11, quantidade: 100, precoCentavos: 18 });
  const contra = comercioDoBot(vendedor, economia(jogo), perfisBots.NEGOCIADOR!, 100000, true);
  expect(contra).toMatchObject({ tipo: "ORDEM", oferta: { lado: "VENDA", tituloId: 11, destinatarios: [comprador.jogador.id] } });
  if (contra?.tipo !== "ORDEM") throw Error("contraoferta indisponível");
  expect(contra.oferta.precoCentavos).toBeGreaterThan(18);
  executarAvancado(vendedor, contra);
  expect(jogo.ordens).toHaveLength(2);
  expect(jogo.ordens![1].contrapropostaDeId).toBe(jogo.ordens![0].id);
});

it("o bot evita um aluguel N5 impagável após aprovação do multiplicador", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0), primeiro = contexto(1), segundo = contexto(2);
  bot.jogador.bot = "RETORNO";
  Object.assign(jogo.configuracao!, { aluguel: "EXPONENCIAL", baseAluguelExponencial: 1.75,
    percentualCasa: 10, percentualAluguel: 20, multiplicadorNiveisAluguel: 0 });
  const candidatos = () => avaliarObras(bot, economia(jogo), 100000).map(o => o.acao.nivel);
  expect(candidatos()).toContain(5);
  proporVoto(primeiro, "REGRA", undefined, { tipo: "NUMERO", campo: "multiplicadorNiveisAluguel", valor: 2 });
  votar(segundo, jogo.votos!.at(-1)!.id, true);
  expect(candidatos()).not.toContain(5);
  expect(candidatos()).toContain(2);
});

it("o bot preserva a reserva na dupla e pode quitar uma cobrança que já comprometeu o saldo", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0);
  bot.jogador.bot = "PLANEJADOR";
  bot.carteira.posicao = 1;
  jogo.titulos[1].jogadorId = null;
  jogo.turno!.duplas = 1;
  cobrar(bot, null, 129000, "Cobrança anterior", false);
  expect(bot.carteira.saldoCentavos).toBe(150000);
  expect(saldoDisponivel(bot)).toBe(21000);
  expect(executarPassoBot(jogo, bot.agora, true)?.acao.tipo).toBe("DADO");
  jogo.turno!.fase = "ENCERRAR";
  const passo = executarPassoBot(jogo, bot.agora, true)!;
  expect(passo.acao).toMatchObject({ tipo: "PAGAR", valorCentavos: 129000 });
  expect(passo.jogo.jogadores[0].partida).toMatchObject({ saldoCentavos: 21000, dividas: [] });
});

it("separa reservas legadas, cobranças a pagar e principal de empréstimo", () => {
  const divida = { valorCentavos: 10000, credorId: 3, atualizadoEm: 0 };
  expect(limitePagamentoBot(divida, 0, 0)).toBe(10000);
  const parcial = { ...divida, naoReservadoCentavos: 6000 };
  expect(limitePagamentoBot(parcial, 2000, 0)).toBe(6000);
  expect(limitePagamentoBot({ ...parcial, jurosEmprestimoPercentual: 0 }, 8000, 1000)).toBe(5000);
});

it("recalcula o orçamento do bot após votação sem alterar o custo de obras existentes", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0), primeiro = contexto(1), segundo = contexto(2);
  bot.jogador.bot = "RETORNO";
  Object.assign(jogo.configuracao!, { percentualCasa: 5, percentualAluguel: 20, liquidarObrasPorCusto: true, impostos: { padrao: 0 } });
  Object.assign(jogo.titulos[1], { casas: 1, custoObrasPorNivel: [1000, 0, 0, 0, 0] });
  const custo = () => custoObraBot(bot, economia(jogo), orcamentosConstrucao(bot)[0], 20000, 1);
  expect(custo()).toBe(corrigir(1000, economia(jogo)));
  expect(avaliarObras(bot, economia(jogo), custo())).not.toHaveLength(0);
  expect(jogo.titulos[1].custoObrasPorNivel).toEqual([1000, 0, 0, 0, 0]);
  proporVoto(primeiro, "REGRA", undefined, { tipo: "NUMERO", campo: "percentualCasa", valor: 90 });
  votar(segundo, jogo.votos!.at(-1)!.id, true);
  expect(custo()).toBe(corrigir(18000, economia(jogo)));
  expect(avaliarObras(bot, economia(jogo), custo() - 1)).toHaveLength(0);
});

it("só permite reaproveitar o estado ao simular e pede repetição se a ação falhar", () => {
  const { jogo, contexto } = cenario();
  const bot = contexto(0);
  bot.jogador.bot = "ESTRATEGICO";
  jogo.turno!.fase = "ENCERRAR";
  jogo.turno!.etapaBot = 4;
  bot.carteira.saldoCentavos = 80_000;
  Object.assign(jogo.titulos[4], { tituloBaseId: 4, jogadorId: 3, nivel: 1, taxaCentavos: 50000 });
  jogo.configuracao!.bloquearCasasDoBancoPorCompanhia = true;
  const antes = structuredClone(jogo);
  const passo = executarPassoBot(jogo, bot.agora, true, true);
  expect(passo?.acao.tipo).toBe("ENCERRAR_TURNO");
  expect(jogo).toEqual(antes);
  const tentativas: string[] = [];
  expect(() => executarPassoBot(jogo, bot.agora, true, {
    mutarPartida: true, antesDaAcao: a => tentativas.push(a.tipo),
  })).toThrow(RepetirSimulacao);
  expect(tentativas).toEqual(["CONSTRUIR"]);
});

describe("liquidez com reserva de caixa", () => {
  function preparar() {
    const { jogo, contexto } = cenario();
    const vendedor = contexto(0), comprador = contexto(1);
    vendedor.jogador.bot = "FOCO_TITULOS";
    comprador.jogador.bot = "RETORNO";
    jogo.configuracao!.impostos = { padrao: 0, transacoes: { COTAS: 10 } };
    jogo.turno!.fase = "ENCERRAR";
    jogo.turno!.etapaBot = 4;
    vendedor.carteira.saldoCentavos = 0;
    const pedido = { produto: "COTA", lado: "COMPRA", tituloId: 11, quantidade: 200, precoCentavos: 20 } as const;
    const vender = () => comercioDoBot(vendedor, economia(jogo), perfisBots.FOCO_TITULOS!, 0, true);
    return { jogo, vendedor, comprador, pedido, vender };
  }

  it("atende parte de um pedido sem consumir a reserva do comprador com impostos", () => {
    const { jogo, comprador, vendedor, pedido, vender } = preparar();
    publicarOrdem(comprador, pedido);
    comprador.carteira.saldoCentavos = 37500 + 1100;
    vendedor.carteira.saldoCentavos = 300000 - comprador.carteira.saldoCentavos;
    jogo.titulos[1].cotas = { 2: 670, 4: 330 };
    const acao = vender();
    expect(acao).toMatchObject({ tipo: "NEGOCIAR", quantidade: 50 });
    executarAvancado(vendedor, acao!);
    expect(saldoAposDividas(comprador)).toBe(37500);
    expect(jogo.titulos[1].cotas?.[2]).toBe(620);
    expect(vender()?.tipo).not.toBe("NEGOCIAR");
  });

  it("desconta as cotas anunciadas e preserva o acesso ao balcão de terceiros", () => {
    const { jogo, comprador, vendedor, pedido, vender } = preparar();
    comprador.carteira.saldoCentavos = 300000;
    const empresa = jogo.titulos[4];
    jogo.configuracao!.cotasParaBalcao = 250;
    Object.assign(empresa, { tituloBaseId: 4, nivel: 2, jogadorId: 4, cotas: { 2: 400, 4: 600 } });
    publicarOrdem(vendedor, { ...pedido, tituloId: empresa.id, lado: "VENDA", quantidade: 100, precoCentavos: 25 });
    publicarOrdem(comprador, { ...pedido, tituloId: empresa.id });
    const acao = vender();
    expect(acao).toMatchObject({ tipo: "NEGOCIAR", quantidade: 50 });
    executarAvancado(vendedor, acao!);
    expect(empresa.cotas?.[2]).toBe(350);
  });

  it("vende com caixa zerado, preservando 600 cotas de controle", () => {
    const { jogo, comprador, pedido, vendedor } = preparar();
    comprador.carteira.saldoCentavos = 300000;
    jogo.titulos[1].cotas = { 2: 640, 4: 360 };
    publicarOrdem(comprador, pedido);
    const passo = executarPassoBot(jogo, vendedor.agora)!;
    expect(passo.acao).toMatchObject({ tipo: "NEGOCIAR", quantidade: 40 });
    expect(passo.jogo.titulos[1].cotas?.[2]).toBe(600);
  });

  it("não assume um pedido privado de terceiros nem vende barato uma cidade construída", () => {
    const { jogo, comprador, pedido, vender } = preparar();
    comprador.carteira.saldoCentavos = 300000;
    publicarOrdem(comprador, { ...pedido, destinatarios: [4] });
    expect(vender()?.tipo).not.toBe("NEGOCIAR");
    jogo.titulos[1].casas = 1;
    publicarOrdem(comprador, { ...pedido, precoCentavos: 24 });
    expect(vender()?.tipo).not.toBe("NEGOCIAR");
  });

  it("desconsidera lotes cuja renda projetada excede o caixa rival mais um saldo inicial", () => {
    const { jogo, vendedor } = preparar();
    jogo.configuracao!.aluguel = "EXPONENCIAL";
    vendedor.carteira.saldoCentavos = 150000;
    const obras = avaliarObras(vendedor, economia(jogo), 150000, { lotes: [1, 5], horizonte: 12, valorDivida: .06 });
    expect(obras.length).toBeGreaterThan(0);
    expect(obras.some(o => o.acao.nivel === 5 && o.acao.quantidade === 5)).toBe(false);
  });
});

describe("adaptação dos bots", () => {
  it.each(["PLANEJADOR", "RETORNO", "NEGOCIADOR", "FOCO_TITULOS", "INVESTIDOR", "EXPANSAO", "PRUDENTE", "OBRAS"] as const)(
    "%s reavalia compras e liquidação sem mudar o perfil global", nivel => {
      const { jogo, contexto } = cenario();
      const bot = contexto(0), a = contexto(1), b = contexto(2);
      bot.jogador.bot = nivel;
      const base = perfisBots[nivel]!;
      const antes = structuredClone(base);
      jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
      jogo.titulos[2].jogadorId = a.jogador.id;
      publicarOrdem(bot, { produto: "COTA", lado: "COMPRA", tituloId: 12, quantidade: 20, precoCentavos: 18 });
      const id = jogo.ordens![0].id;
      publicarOrdem(a, { produto: "COTA", lado: "VENDA", tituloId: 12, quantidade: 20, precoCentavos: 22 });
      proporVoto(a, "REGRA", undefined, { tipo: "IMPOSTOS", valor: { padrao: 20 } });
      expect(bot.jogador.revisarOrdensBot).toBeUndefined();
      votar(b, jogo.votos![0].id, true);
      const passo = executarPassoBot(jogo, bot.agora)!;
      expect(passo.acao).toEqual({ tipo: "CANCELAR_ORDEM", ordemId: id });
      expect(passo.jogo.ordens?.map(o => o.autorId)).toEqual([a.jogador.id]);
      expect(jogo.ordens).toHaveLength(2);
      proporVoto(a, "LIQUIDAR");
      expect(ajustarPerfil(bot, base, economia(jogo)).retorno?.horizonte).toBe(1);
      expect(base).toEqual(antes);
    });

  it("simula gastos sem alterar o tabuleiro e desconta a participação nos aluguéis", () => {
    const { jogo, contexto } = cenario();
    for (const titulo of jogo.titulos) if (titulo.tituloBaseId === 2) titulo.taxaCentavos = 0;
    const bot = contexto(1);
    const copia = structuredClone(jogo);
    const simular = () => cenariosDeCaixa(bot, economia(jogo), 3);
    const risco = simular();
    expect(risco.perdas).toHaveLength(24);
    expect(risco.risco(0)).toBeGreaterThan(0);
    expect(risco.risco(100_000)).toBe(0);
    expect(simular().perdas).toEqual(risco.perdas);
    expect(jogo).toEqual(copia);
    for (const t of jogo.titulos) if (t.jogadorId !== null) t.cotas = { [bot.jogador.id]: 1000 };
    expect(simular().risco(0)).toBe(0);
  });

  it("usa somente ordens visíveis e reduz a tarifa se preços altos não venderam", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(1), rival = contexto(0);
    bot.jogador.bot = "NEGOCIADOR";
    publicarOrdem(rival, { produto: "COTA", lado: "VENDA", tituloId: 11, precoCentavos: 20,
      quantidade: 50, destinatarios: [4] });
    expect(observarParceiro(bot, rival.jogador.id).negocia).toBe(false);
    const empresa = jogo.titulos[4];
    const preco = () => precoAceitavel(bot, observarParceiro(bot, rival.jogador.id), empresa, 100, 1);
    const inicial = preco();
    bot.jogador.testesPrecoBot = [80, 85, 110, 120].map(tarifa => ({
      tarifa, tituloId: empresa.id, vendeu: tarifa < 100, rodada: 1,
    }));
    expect(preco()).toBeLessThan(inicial);
    jogo.turno!.rodada = 20;
    expect(preco()).toBe(inicial);
  });

  it("avalia a compra após uma dupla mesmo sem comprar antes da primeira rolagem", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0);
    bot.jogador.bot = "PLANEJADOR";
    bot.carteira.posicao = 1;
    jogo.titulos[1].jogadorId = null;
    jogo.turno!.duplas = 1;
    expect(executarPassoBot(jogo, 0, true)?.acao).toMatchObject({ tipo: "COMPRAR_TITULO", tituloId: 11 });
  });

  it("guarda o aluguel sem vantagem e escolhe o segundo par se puder alcançar o Início", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0);
    bot.jogador.bot = "PLANEJADOR";
    jogo.titulos = Array.from({ length: 36 }, (_, i) => ({ ...jogo.titulos[4],
      id: i + 1, posX: i, posY: 0, tituloBaseId: 2, taxaCentavos: 0, jogadorId: 2 }));
    bot.carteira.dadosAlugados = [8, 16, 16];
    expect(selecionarDadosBot(bot, 100000)).toBe(-1);
    jogo.titulos[17].tituloBaseId = 11;
    jogo.configuracao!.bonusInicioCentavos = 100000;
    expect(selecionarDadosBot(bot, 100000)).toBe(1);
    expect(bot.carteira.dadosAlugados).toEqual([8, 16, 16]);
  });

  it("negocia um ajuste vantajoso e volta ao dado normal quando a regra é desativada", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0), operador = contexto(1);
    jogo.titulos = Array.from({ length: 24 }, (_, i) => ({ ...jogo.titulos[4],
      id: i + 1, posX: i, posY: 0, tituloBaseId: 2, taxaCentavos: 0, jogadorId: 2 }));
    jogo.titulos[8].tituloBaseId = 11;
    Object.assign(jogo.titulos[19], { tituloBaseId: 3, faces: 6, jogadorId: 3 });
    Object.assign(jogo.configuracao!, { direitosMovimento: true, tarifaMaisUmCentavos: 100, bonusInicioCentavos: 100000 });

    const anuncio = anunciarServico(operador, economia(jogo))!;
    expect(anuncio).toMatchObject({ tipo: "ORDEM", oferta: { produto: "MAIS_UM", companhiaId: 20 } });
    executarAvancado(operador, anuncio);
    const ordem = jogo.ordens![0];
    const escolher = () => rolagemComDireitoBot(bot, 100000, true);
    ordem.destinatarios = [4];
    expect(escolher()).toBeUndefined();
    ordem.destinatarios = [2];
    expect(rolagemComDireitoBot(bot, 1, true)).toBeUndefined();
    expect(escolher()).toEqual({ tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 });
    executarAvancado(bot, escolher()!);
    expect(escolher()).toEqual({ tipo: "DADO_AJUSTADO", produto: "MAIS_UM", dadoAlugado: -1 });
    jogo.configuracao!.direitosMovimento = false;
    expect(escolher()).toBeUndefined();
  });

  it("escolhe o melhor dos dois direitos depois de ver a soma", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0);
    Object.assign(jogo.turno!, { fase: "AJUSTE", dados: [1, 2], ajusteMovimento: "MAIS_UM",
      ajustesDeclarados: ["MAIS_UM", "MENOS_UM"] });
    jogo.titulos = Array.from({ length: 12 }, (_, i) => ({ ...jogo.titulos[4],
      id: i + 1, posX: i, posY: 0, tituloBaseId: 2, taxaCentavos: 0, jogadorId: 2 }));
    for (const i of [3, 4]) Object.assign(jogo.titulos[i], { tituloBaseId: 1001, jogadorId: 3, valorCentavos: 1_000_000 });
    expect(decisaoDeAjusteBot(bot, 100000)).toEqual({ tipo: "DECIDIR_AJUSTE", usar: true, ajuste: "MENOS_UM" });
  });

  it("compra seguro só quando a cobertura esperada compensa o prêmio atualizado", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0), operador = contexto(1);
    jogo.titulos = Array.from({ length: 20 }, (_, i) => ({ ...jogo.titulos[1],
      id: i + 1, posX: i, posY: 0, tituloBaseId: 1001, casas: 0, valorCentavos: 20_000, jogadorId: 3 }));
    const seguradora = jogo.titulos[15];
    Object.assign(seguradora, { tituloBaseId: 1, taxaCentavos: 1_000 });
    jogo.configuracao!.impostos = { padrao: 0 };
    publicarOrdem(operador, { produto: "SEGURO", lado: "VENDA", quantidade: 1, companhiaId: seguradora.id,
      precoCentavos: 1_000, adicional: 5_000 });
    const escolher = () => seguroParaProximaJogada(bot, 1_500);
    jogo.configuracao!.percentualAluguel = 1;
    expect(escolher()).toBeUndefined();
    jogo.configuracao!.percentualAluguel = 50;
    const acao = escolher();
    expect(acao).toMatchObject({ tipo: "NEGOCIAR", quantidade: 1 });
    executarAvancado(bot, acao!);
    expect(escolher()).toBeUndefined();
  });

  it("aluga um único par vantajoso, respeita privacidade e aprende com a venda", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0), operador = contexto(1);
    operador.jogador.bot = "NEGOCIADOR";
    jogo.titulos = Array.from({ length: 36 }, (_, i) => ({ ...jogo.titulos[4],
      id: i + 1, posX: i, posY: 0, tituloBaseId: 2, taxaCentavos: 0, jogadorId: 2 }));
    jogo.titulos[17].tituloBaseId = 11;
    jogo.configuracao!.bonusInicioCentavos = 100000;
    Object.assign(jogo.titulos[19], { tituloBaseId: 3, faces: 16, taxaCentavos: 1000, jogadorId: 3 });
    const venda = anunciarServico(operador, economia(jogo))!;
    expect(venda).toMatchObject({ tipo: "ORDEM", oferta: { produto: "DADO" } });
    executarAvancado(operador, venda);
    const ordem = jogo.ordens![0];
    const escolher = () => viagemPorValorEsperado(bot, 100000, true);
    ordem.destinatarios = [4];
    expect(escolher()).toBeUndefined();
    ordem.destinatarios = [2];
    // O par maior pode se pagar com o bônus do Início sem aumentar a exposição a aluguel.
    expect(escolher()).toMatchObject({ tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 });
    jogo.configuracao!.bonusInicioCentavos = 0;
    expect(escolher()).toBeUndefined();
    Object.assign(jogo.titulos[7], { jogadorId: 3, tituloBaseId: 1001, valorCentavos: 1000000 });
    expect(viagemPorValorEsperado(bot, 1, true)).toBeUndefined();
    expect(escolher()).toMatchObject({ tipo: "NEGOCIAR", ordemId: ordem.id, quantidade: 1 });
    executarAvancado(bot, escolher()!);
    expect(bot.carteira.dadosAlugados).toEqual([16]);
    expect(escolher()).toBeUndefined();
    expect(operador.jogador.testesPrecoBot?.at(-1)?.vendeu).toBe(true);
  });

  it("pede apenas as cotas que faltam para o balcão quando a outra parte também ganha", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0), rival = contexto(1);
    bot.jogador.bot = "ESTRATEGISTA";
    jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
    jogo.configuracao!.cotasParaBalcao = 100;
    Object.assign(jogo.titulos[4], { tituloBaseId: 4, jogadorId: rival.jogador.id, nivel: 3, cotas: { 2: 60, 3: 940 } });
    const acao = trocaDoBot(bot, economia(jogo), 10_000);
    expect(acao).toMatchObject({ tipo: "ORDEM", oferta: { quantidade: 40, troca: { tituloId: 14, quantidade: 40 } } });
    executarAvancado(bot, acao!);
    aceitarTroca(rival, jogo.ordens![0].id);
    expect(jogo.titulos[4].cotas?.[2]).toBe(100);
  });
});

describe("Estrategista", () => {
  function preparar() {
    const { jogo, contexto } = cenario();
    const [bot, rival, terceiro] = jogo.jogadores.map((_, i) => contexto(i));
    bot.jogador.bot = "ESTRATEGISTA";
    const perfil = () => perfilAtual(bot, perfisBots.ESTRATEGISTA!, economia(jogo));
    return { jogo, bot, rival, terceiro, perfil };
  }

  it("aprende só com resultados públicos do leilão e respeita o teto", () => {
    const { jogo, bot, rival, terceiro } = preparar();
    const perfil = () => perfilAtual(bot, { ...perfisBots.ESTRATEGISTA!, pesos: pesosIniciais }, economia(jogo));
    const inicial = perfil().lance;
    jogo.leilao = { tituloId: 14, minimoCentavos: 20_000, rodada: 1, lances: [] };
    darLance(rival, 14, 40_000);
    darLance(terceiro, 14, 30_000);
    expect(perfil().lance).toBe(inicial);
    fecharLeilao(bot);
    expect(jogo.leiloesAnteriores).toEqual([{ rodada: 1, vencedor: 3, proporcao: 2 }]);
    expect(perfil().lance).toBeGreaterThan(inicial);
    expect(perfil().lance).toBeLessThanOrEqual(perfil().pesos.tetoLance);
    expect(preparar().jogo.leiloesAnteriores).toBeUndefined();
  });

  it("reavalia juros, dívida cara e horizonte de liquidação na mesma partida", () => {
    const { jogo, bot, rival, perfil } = preparar();
    jogo.turno!.fase = "ENCERRAR";
    const alto = perfilAtual(bot, perfisBots.ESTRATEGISTA!, { ...economia(jogo), juros: .2 });
    expect(alto.reserva).toBeGreaterThan(perfil().reserva);
    expect(alto.retorno.horizonte).toBeLessThan(perfil().retorno.horizonte);
    bot.carteira.dividas.push({ credorId: 3, valorCentavos: 100_000, jurosEmprestimoPercentual: 50, atualizadoEm: bot.agora });
    expect([...planejar(bot, perfil(), false)][0].acao.tipo).toBe("PAGAR");
    proporVoto(rival, "LIQUIDAR");
    expect(perfil().retorno.horizonte).toBe(2);
  });

  it("reconsidera o leilão após aprovação de um imposto durante a partida", () => {
    const { jogo, bot, rival, terceiro, perfil } = preparar();
    jogo.turno!.fase = "ENCERRAR";
    jogo.titulos[1].jogadorId = null;
    jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
    jogo.leilao = { tituloId: 11, minimoCentavos: 20_000, rodada: 1, lances: [] };
    const disputa = () => [...planejar(bot, perfil(), false)].some(o => o.acao.tipo === "LANCE_LEILAO");
    expect(disputa()).toBe(true);
    proporVoto(rival, "REGRA", undefined, { tipo: "IMPOSTOS", valor: { padrao: 80 } });
    votar(terceiro, jogo.votos![0].id, true);
    expect(disputa()).toBe(false);
  });

  it("guarda o preço somente quando a negociação de cotas se concretiza", () => {
    const { jogo, bot, rival } = preparar();
    publicarOrdem(bot, { lado: "VENDA", produto: "COTA", tituloId: 11, precoCentavos: 22, quantidade: 100 });
    expect(bot.jogador.negociacoesBot).toBeUndefined();
    negociar(rival, jogo.ordens![0].id, 100);
    expect(bot.jogador.negociacoesBot).toEqual([{ rodada: 1, parceiro: 3, tipo: "VENDA", tituloId: 11, proporcao: 1.1 }]);
    expect(rival.jogador.negociacoesBot).toBeUndefined();
  });
});

describe("trocas privadas", () => {
  function mesa() {
    const { jogo, contexto } = cenario();
    const [autor, destino, terceiro] = jogo.jogadores.map((_, i) => contexto(i));
    const [, a, b] = jogo.titulos;
    b.jogadorId = destino.jogador.id;
    jogo.configuracao!.impostos = { padrao: 0, transacoes: { COTAS: 10 } };
    const proposta = { produto: "COTA", lado: "VENDA", tituloId: a.id, quantidade: 100, precoCentavos: 0,
      destinatarios: [destino.jogador.id], troca: { tituloId: b.id, quantidade: 150 } } as const;
    return { jogo, autor, destino, terceiro, a, b, oferta: { ...proposta, destinatarios: [...proposta.destinatarios] } };
  }

  it("aprende com a contraparte nos dois lados e esquece a preferência antiga", () => {
    const { jogo, autor, destino, terceiro, oferta, a, b } = mesa();
    autor.jogador.bot = "NEGOCIADOR";
    destino.jogador.bot = "HIBRIDO";
    publicarOrdem(autor, oferta);
    expect(observarParceiro(terceiro, autor.jogador.id).negocia).toBe(false);
    aceitarTroca(destino, jogo.ordens![0].id);
    expect(autor.jogador.negociacoesBot?.[0]).toMatchObject({ tipo: "ACEITE", tituloId: a.id });
    expect(destino.jogador.negociacoesBot?.[0]).toMatchObject({ tipo: "ACEITE", tituloId: b.id });
    const afinidade = () => observarParceiro(destino, autor.jogador.id).afinidadeTroca;
    expect(afinidade()).toBeGreaterThan(1);
    jogo.turno!.rodada += 13;
    expect(afinidade()).toBe(1);
  });

  it("distingue silêncio de recusa e muda a proposta em vez de repetir o par expirado", () => {
    const { jogo, autor, destino, oferta, a, b } = mesa();
    autor.jogador.bot = "NEGOCIADOR";
    jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
    publicarOrdem(autor, oferta);
    for (let i = 0; i < 3; i++) avancarTurno(autor, 2, true);
    expect(autor.jogador.negociacoesBot).toMatchObject([{ tipo: "EXPIRADA", tituloId: a.id, pedidoId: b.id }]);
    expect(observarParceiro(autor, destino.jogador.id).afinidadeTroca).toBe(1);
    jogo.turno!.rodada += 5;
    expect(trocaDoBot(autor, economia(jogo), 100000)).toMatchObject({ tipo: "ORDEM", oferta: { tituloId: 13 } });
  });

  it("distingue retirada de recusa e evita repetir o título recusado pelo parceiro", () => {
    const { jogo, autor, destino, oferta, a } = mesa();
    autor.jogador.bot = "ESTRATEGISTA";
    jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
    publicarOrdem(autor, oferta);
    cancelarOrdem(autor, jogo.ordens![0].id);
    expect(autor.jogador.negociacoesBot).toBeUndefined();
    publicarOrdem(autor, oferta);
    cancelarOrdem(destino, jogo.ordens![0].id);
    expect(autor.jogador.negociacoesBot).toMatchObject([{ parceiro: 3, tituloId: a.id, tipo: "RECUSA" }]);
    jogo.turno!.rodada += 10;
    const decidir = () => trocaDoBot(autor, economia(jogo), 100_000, liderRival(autor));
    expect(decidir()).toMatchObject({ tipo: "ORDEM", oferta: { tituloId: 13 } });
    destino.carteira.saldoCentavos *= 2;
    expect(liderRival(autor)).toBe(3);
    expect(decidir()).toBeUndefined();
  });

  it("reserva a oferta, ignora o cruzamento e tributa cada lote recebido sem transferir controle", () => {
    const { jogo, autor, destino, terceiro, a, b, oferta } = mesa();
    publicarOrdem(autor, oferta);
    const ordem = jogo.ordens![0];
    expect(negocios(jogo, terceiro.jogador).ordens).toEqual([]);
    expect(negocios(jogo, destino.jogador).ordens?.[0]).toMatchObject({
      podeNegociar: true, impostosTroca: { autor: 300, destinatario: 200 },
    });
    expect(() => aceitarTroca(terceiro, ordem.id)).toThrow();
    expect(() => cancelarOrdem(terceiro, ordem.id)).toThrow();
    expect(() => negociar(destino, ordem.id, 100)).toThrow();
    expect(() => publicarOrdem(autor, { ...oferta, quantidade: 901 })).toThrow();
    publicarOrdem(destino, { produto: "COTA", lado: "COMPRA", tituloId: a.id, quantidade: 100, precoCentavos: 100 });
    expect(jogo.ordens).toHaveLength(2);
    aceitarTroca(destino, ordem.id);
    expect(a).toMatchObject({ jogadorId: 2, cotas: { 2: 900, 3: 100 } });
    expect(b).toMatchObject({ jogadorId: 3, cotas: { 2: 150, 3: 850 } });
    expect(saldoAposDividas(autor)).toBe(149_700);
    expect(saldoAposDividas(destino)).toBe(149_800);
    expect(() => aceitarTroca(destino, ordem.id)).toThrow();
  });

  it("revalida os dois lados sem transferência parcial e libera a reserva na recusa ou expiração", () => {
    const { jogo, autor, destino, a, b, oferta } = mesa();
    expect(() => publicarOrdem(autor, { ...oferta, destinatarios: [] })).toThrow();
    expect(() => publicarOrdem(autor, { ...oferta, destinatarios: [3, 4] })).toThrow();
    expect(() => publicarOrdem(autor, { ...oferta, troca: { tituloId: a.id, quantidade: 1 } })).toThrow();
    publicarOrdem(autor, oferta);
    const ordem = jogo.ordens![0];
    publicarOrdem(destino, { produto: "COTA", lado: "VENDA", tituloId: b.id, quantidade: 900, precoCentavos: 10 });
    expect(() => aceitarTroca(destino, ordem.id)).toThrow("cotas indisponíveis");
    cancelarOrdem(destino, jogo.ordens![1].id);
    expect(a.cotas).toBeUndefined();
    expect(b.cotas).toBeUndefined();
    expect(autor.carteira.saldoCentavos).toBe(150_000);
    cancelarOrdem(destino, ordem.id);
    publicarOrdem(autor, { ...oferta, quantidade: 1000 });
    for (let i = 0; i < 3; i++) avancarTurno(autor, 2, true);
    expect(jogo.ordens).toHaveLength(0);
    publicarOrdem(autor, { ...oferta, quantidade: 1000 });
  });

  it("cede a administração, conserva 900 cotas e aplica o bônus de cor ao novo administrador", () => {
    const { jogo, autor, destino, terceiro, a, b, oferta } = mesa();
    jogo.titulos[3].cor = null;
    const proposta = { ...oferta, produto: "PROPRIEDADE", quantidade: 1,
      troca: { tituloId: a.id, quantidade: 900, manterCotas: true } } as const;
    const aluguelAntes = aluguel(jogo, b, economia(jogo));
    executarAvancado(autor, { tipo: "ORDEM", oferta: proposta });
    const ordem = jogo.ordens![0];
    expect(negocios(jogo, terceiro.jogador).ordens).toEqual([]);
    expect(negocios(jogo, destino.jogador).ordens?.[0]).toMatchObject({
      cotasTransferidas: 100, podeNegociar: true, impostosTroca: { autor: 0, destinatario: 200 },
    });
    expect(() => publicarOrdem(autor, { ...oferta, troca: undefined, precoCentavos: 1 })).toThrow("cotas insuficientes");
    a.operadorId = terceiro.jogador.id;
    expect(() => aceitarTroca(destino, ordem.id)).toThrow("contrato ativo");
    delete a.operadorId;
    destino.carteira.saldoCentavos = 0;
    expect(() => aceitarTroca(destino, ordem.id)).toThrow("imposto");
    expect(a).toMatchObject({ jogadorId: autor.jogador.id });
    expect(a.cotas).toBeUndefined();
    destino.carteira.saldoCentavos = 150_000;
    executarAvancado(destino, { tipo: "ACEITAR_TROCA", ordemId: ordem.id });
    expect(a).toMatchObject({ jogadorId: destino.jogador.id, cotas: { 2: 900, 3: 100 } });
    expect(b.cotas).toBeUndefined();
    expect(aluguel(jogo, b, economia(jogo))).toBe(Math.round(aluguelAntes * 1.15));
    expect(saldoDisponivel(destino)).toBe(149_800);
    expect(jogo.ordens).toHaveLength(0);
  });

  it.each([true, false])("troca administração por cotas de outro título (oferece administração: %s)", ofereceControle => {
    const { jogo, autor, destino, a, b, oferta } = mesa();
    publicarOrdem(autor, ofereceControle
      ? { ...oferta, produto: "PROPRIEDADE", quantidade: 1 }
      : { ...oferta, troca: { produto: "PROPRIEDADE", tituloId: b.id, quantidade: 1 } });
    aceitarTroca(destino, jogo.ordens![0].id);
    if (ofereceControle) {
      expect(a).toMatchObject({ jogadorId: 3, cotas: { 2: 1000 } });
      expect(b).toMatchObject({ jogadorId: 3, cotas: { 2: 150, 3: 850 } });
    } else {
      expect(a).toMatchObject({ jogadorId: 2, cotas: { 2: 900, 3: 100 } });
      expect(b).toMatchObject({ jogadorId: 2, cotas: { 3: 1000 } });
    }
  });

  it("os bots negociam administração da mesma cor e recusam ceder controle por uma cota", () => {
    const { jogo, autor, destino, a, b, oferta } = mesa();
    jogo.titulos[3].cor = null;
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.configuracao!.monopolio = 100;
    jogo.configuracao!.percentualAluguel = 15;
    autor.jogador.bot = "NEGOCIADOR";
    destino.jogador.bot = "ESTRATEGISTA";
    const decidir = (ctx: typeof autor) => trocaDoBot(ctx, economia(jogo), saldoDisponivel(ctx))!;
    b.cor = "abcdef";
    publicarOrdem(autor, { ...oferta, quantidade: 1, troca: { produto: "PROPRIEDADE", tituloId: b.id, quantidade: 1 } });
    expect(decidir(destino).tipo).toBe("CANCELAR_ORDEM");
    executarAvancado(destino, decidir(destino));
    autor.jogador.ultimaTrocaBot = undefined;
    autor.jogador.negociacoesBot = undefined;
    b.cor = a.cor;
    const proposta = decidir(autor);
    expect(proposta).toMatchObject({ tipo: "ORDEM", oferta: { produto: "PROPRIEDADE", tituloId: a.id,
      troca: { manterCotas: true, tituloId: a.id } } });
    executarAvancado(autor, proposta);
    const mantidas = jogo.ordens![0].troca!.quantidade;
    expect(mantidas).toBeGreaterThanOrEqual(900);
    expect(decidir(destino).tipo).toBe("ACEITAR_TROCA");
    executarAvancado(destino, decidir(destino));
    expect(a).toMatchObject({ jogadorId: destino.jogador.id, cotas: { 2: mantidas } });
  });

  it("aceita diversificação equilibrada e rejeita ceder um lote valioso por uma cota", () => {
    const { jogo, autor, destino, oferta } = mesa();
    jogo.configuracao!.impostos = { padrao: 0, minimoAdaptativo: 0, maximoAdaptativo: 0 };
    destino.jogador.bot = "NEGOCIADOR";
    publicarOrdem(autor, { ...oferta, quantidade: 1 });
    const decidir = () => trocaDoBot(destino, economia(jogo), 100_000)!;
    expect(decidir().tipo).toBe("CANCELAR_ORDEM");
    executarAvancado(destino, decidir());
    publicarOrdem(autor, { ...oferta, quantidade: 150 });
    expect(decidir().tipo).toBe("ACEITAR_TROCA");
    executarAvancado(destino, decidir());
    expect(jogo.ordens).toHaveLength(0);
  });
});

it("transfere a propriedade pelo mercado com imposto e mantém as cotas separadas", () => {
  const { jogo, contexto } = cenario();
  const [vendedor, comprador, terceiro] = jogo.jogadores.map((_, i) => contexto(i));
  const titulo = jogo.titulos[1];
  jogo.configuracao!.impostos = { padrao: 0, transacoes: { PROPRIEDADE: 10 } };
  const oferta = { produto: "PROPRIEDADE", lado: "VENDA", quantidade: 1, tituloId: titulo.id, precoCentavos: 1_000 } as const;
  expect(() => publicarOrdem(terceiro, oferta)).toThrow("só o controlador");
  publicarOrdem(vendedor, oferta);
  expect(() => publicarOrdem(vendedor, oferta)).toThrow("já há uma ordem");
  comprador.carteira.saldoCentavos = 1_099;
  expect(negocios(jogo, comprador.jogador).ordens?.[0].podeNegociar).toBe(false);
  expect(() => negociar(comprador, jogo.ordens![0].id)).toThrow("saldo insuficiente");
  comprador.carteira.saldoCentavos = 1_100;
  publicarOrdem(comprador, { ...oferta, lado: "COMPRA" });
  expect(jogo.ordens).toHaveLength(0);
  expect(saldoDisponivel(comprador)).toBe(0);
  expect(comprador.carteira.extrato?.at(-1)).toMatchObject({ tipo: "IMPOSTO", valorCentavos: 100 });
  expect(titulo).toMatchObject({ jogadorId: comprador.jogador.id, cotas: { [vendedor.jogador.id]: 1_000 } });

  publicarOrdem(vendedor, { ...oferta, produto: "COTA", quantidade: 1_000, precoCentavos: 1 });
  negociar(terceiro, jogo.ordens![0].id, 1_000);
  expect(titulo.jogadorId).toBe(comprador.jogador.id);
  expect(titulo.cotas).toEqual({ [terceiro.jogador.id]: 1_000 });
  executarAcao(jogo, comprador.jogador, { tipo: "DESISTIR", confirmado: true });
  expect(titulo.jogadorId).toBe(terceiro.jogador.id);
  expect(titulo.cotas).toEqual({ [terceiro.jogador.id]: 1_000 });
});

it("transfere a propriedade pelo mercado com imposto e mantém as cotas separadas com financiamento", () => {
  const { jogo, contexto } = cenario();
  jogo.configuracao!.financiarAcimaDoCaixa = true;
  const [vendedor, comprador, terceiro] = jogo.jogadores.map((_, i) => contexto(i));
  const titulo = jogo.titulos[1];
  jogo.configuracao!.impostos = { padrao: 0, transacoes: { PROPRIEDADE: 10 } };
  const oferta = { produto: "PROPRIEDADE", lado: "VENDA", quantidade: 1, tituloId: titulo.id, precoCentavos: 1_000 } as const;
  expect(() => publicarOrdem(terceiro, oferta)).toThrow("só o controlador");
  publicarOrdem(vendedor, oferta);
  expect(() => publicarOrdem(vendedor, oferta)).toThrow("já há uma ordem");
  comprador.carteira.saldoCentavos = 1_099;
  expect(negocios(jogo, comprador.jogador).ordens?.[0].podeNegociar).toBe(true);
  publicarOrdem(comprador, { ...oferta, lado: "COMPRA" });
  expect(jogo.ordens).toHaveLength(0);
  expect(saldoAposDividas(comprador)).toBe(-1);
  expect(comprador.carteira.extrato?.at(-1)).toMatchObject({ tipo: "IMPOSTO", valorCentavos: 100 });
  expect(titulo).toMatchObject({ jogadorId: comprador.jogador.id, cotas: { [vendedor.jogador.id]: 1_000 } });

  publicarOrdem(vendedor, { ...oferta, produto: "COTA", quantidade: 1_000, precoCentavos: 1 });
  negociar(terceiro, jogo.ordens![0].id, 1_000);
  expect(titulo.jogadorId).toBe(comprador.jogador.id);
  expect(titulo.cotas).toEqual({ [terceiro.jogador.id]: 1_000 });
  executarAcao(jogo, comprador.jogador, { tipo: "DESISTIR", confirmado: true });
  expect(titulo.jogadorId).toBe(terceiro.jogador.id);
  expect(titulo.cotas).toEqual({ [terceiro.jogador.id]: 1_000 });
});

it("aplica regras votadas aos próximos turnos e honra candidaturas já abertas", () => {
  const { jogo, contexto } = cenario();
  const primeiro = contexto(0);
  const segundo = contexto(1);
  jogo.configuracao!.intervaloOlimpiadas = 2;
  jogo.configuracao!.candidaturaOlimpiadas = true;
  jogo.turno!.expiraEm = primeiro.agora + 60_000;
  const titulo = jogo.titulos[1];
  candidatarOlimpiadas(primeiro, titulo.id, 100);

  proporVoto(primeiro, "REGRA", undefined, { tipo: "NUMERO", campo: "segundosPorTurno", valor: 30 });
  votar(segundo, jogo.votos!.at(-1)!.id, true);
  expect(jogo.turno!.expiraEm).toBe(primeiro.agora + 60_000);
  avancarTurno(primeiro, segundo.jogador.id, false);
  expect(jogo.turno!.expiraEm).toBe(primeiro.agora + 30_000);

  proporVoto(primeiro, "REGRA", undefined, { tipo: "OPCAO", campo: "candidaturaOlimpiadas", valor: false });
  votar(segundo, jogo.votos!.at(-1)!.id, true);
  expect(jogo.configuracao!.candidaturaOlimpiadas).toBe(false);
  expect(rodadaParaCandidatura(jogo)).toBe(2);
  avancarTurno(segundo, primeiro.jogador.id, true);
  expect(jogo.olimpiadas?.tituloId).toBe(titulo.id);
  expect(rodadaParaCandidatura(jogo)).toBeUndefined();
});

it("configura a faixa adaptativa e supera 100% na meta e no limite de inflação por votação", () => {
  const { jogo, contexto } = cenario();
  const config = validarConfiguracao({ metaInflacao: 250, limiteInflacao: 800,
    impostos: { minimoAdaptativo: 3, maximoAdaptativo: 60, transacoes: { ALUGUEL: 1 } } }, 3);
  expect(config).toMatchObject({ metaInflacao: 250, limiteInflacao: 800 });
  jogo.configuracao = config;
  expect(economia(jogo).imposto).toBe(.03);
  jogo.inflacao = 950;
  expect(economia(jogo).imposto).toBe(.60);
  expect(taxaImposto(jogo, "ALUGUEL")).toBe(.01);
  expect(() => validarConfiguracao({ impostos: { minimoAdaptativo: 50 } }, 2)).toThrow("menor ou igual");
  expect(() => validarConfiguracao({ metaInflacao: 1_000, limiteInflacao: 900 }, 2)).toThrow("meta de inflação");

  const proporEValidar = (regra: Parameters<typeof proporVoto>[3]) => {
    proporVoto(contexto(0), "REGRA", undefined, regra);
    votar(contexto(1), jogo.votos!.at(-1)!.id, true);
  };
  proporEValidar({ tipo: "NUMERO", campo: "metaInflacao", valor: 250_000 });
  proporEValidar({ tipo: "IMPOSTOS", valor: { minimoAdaptativo: 7, maximoAdaptativo: 90 } });
  expect(jogo.configuracao).toMatchObject({ metaInflacao: 250_000, limiteInflacao: 250_000 });
  expect(economia(jogo).imposto).toBe(.07);
  jogo.inflacao = 250_600;
  expect(economia(jogo).imposto).toBe(.90);
});

describe("tabuleiro configurável", () => {
  it("gera a quantidade exata de cada companhia, nível e dado inclusive acima de metade do tabuleiro", () => {
    const entrada = { quantidade: 16, quantidadesCompanhias: {
      niveis: { CONSTRUCAO: { 3: 3 }, MATERIAIS: { 3: 2 }, DEFESA: { 3: 1 } },
      tipos: { AVIACAO: 1, BENEFICIO_SOCIAL: 2, SEGURO: 0 },
      combustivel: { 16: 2 },
    } };
    const config = validarConfiguracao(entrada, 2);
    const grade = gerarGrades(config)[0];
    const titulos = selecionarTitulos(config, grade, 1, 1, 2);
    const tipo = (titulo: Titulo) => {
      const base = catalogo.get(titulo.tituloBaseId);
      return base && "subtipo" in base ? base.subtipo : undefined;
    };
    const companhias = titulos.filter((titulo) => catalogo.get(titulo.tituloBaseId)?.tipo === "COMPANHIA");
    const materias = companhias.filter((titulo) => tipo(titulo) === "MATERIAIS");
    expect(companhias.map((titulo) => [tipo(titulo), titulo.nivel ?? titulo.faces]).sort()).toEqual([
      ["CONSTRUCAO", 3], ["CONSTRUCAO", 3], ["CONSTRUCAO", 3], ["MATERIAIS", 3], ["MATERIAIS", 3], ["DEFESA", 3],
      ["AVIACAO", undefined], ["BENEFICIO_SOCIAL", undefined], ["BENEFICIO_SOCIAL", undefined], ["COMBUSTIVEL", 16], ["COMBUSTIVEL", 16],
    ].sort());
    expect(new Set(companhias.filter((titulo) => ["CONSTRUCAO", "DEFESA"].includes(tipo(titulo) ?? ""))
      .map(({ materialId }) => materialId))).toEqual(new Set(materias.map(({ id }) => id)));
    expect(titulos.filter((titulo) => catalogo.get(titulo.tituloBaseId)?.tipo === "CIDADE")).toHaveLength(3);
    expect(() => validarConfiguracao({ ...entrada, quantidade: 14 }, 2)).toThrow("número de títulos");
    expect(() => validarConfiguracao({ ...entrada, quantidadesCompanhias: { niveis: { ATAQUE: { 3: 2 } } } }, 2))
      .toThrow("Materiais N3");
    expect(() => validarConfiguracao({ ...entrada, quantidadesCompanhias: { tipos: { AVIACAO: 1.5 } } }, 2))
      .toThrow("quantidade de companhias");
    expect(() => validarConfiguracao({ ...entrada, proibicoesCompanhias: { tipos: { CONSTRUCAO: [3] } } }, 2))
      .toThrow("Construção N3 está proibida");
  });

  it("gera quadrados e retângulos conectados, com vazios, mesmo na proporção mínima", () => {
    const config = validarConfiguracao({ quantidade: 25, proporcao: 1.1 }, 2);
    const grades = gerarGrades(config);
    expect(grades.some((grade) => grade.largura === grade.altura)).toBe(true);
    expect(grades.some((grade) => grade.largura !== grade.altura)).toBe(true);
    for (const grade of grades) {
      expect(grade.celulas).toHaveLength(25);
      expect(grade.largura / grade.altura).toBeLessThanOrEqual(1.1);
      const vizinhos = adjacencias(grade.celulas);
      const vistos = new Set([0]);
      for (const i of vistos) vizinhos[i].forEach((j) => vistos.add(j));
      expect(vistos.size).toBe(25);
      expect(temBlocoInvalido(grade.celulas)).toBe(false);
      expect(grade.largura * grade.altura).toBeGreaterThan(25);
      const titulos = selecionarTitulos(config, grade, 1, 100, 2);
      expect(titulos.every((titulo) => catalogo.get(titulo.tituloBaseId)?.tipo !== "PAIS")).toBe(true);
      expect(titulos[0].tituloBaseId).toBe(11);
      expect(titulos.some((titulo) => titulo.tituloBaseId === 10)).toBe(true);
      expect(titulos.filter((titulo) => titulo.tituloBaseId >= 1 && titulo.tituloBaseId < 10)).toHaveLength(12);
      const quantidades = [4, 5, 6, 7].map((id) => titulos.filter((titulo) => titulo.tituloBaseId === id).length);
      expect(new Set(quantidades).size).toBe(1);
    }
  });
});

it("bloqueia blocos cheios e vizinhança só pelo canto, preservando as curvas", () => {
  const origem = { posX: 0, posY: 0 };
  const diagonal = { posX: 1, posY: 1 };
  const apoio = { posX: 1, posY: 0 };
  expect(temBlocoInvalido([origem, diagonal])).toBe(true);
  expect(temBlocoInvalido([origem, diagonal, apoio])).toBe(false);
  expect(temBlocoInvalido([origem, diagonal, apoio, { posX: 0, posY: 1 }])).toBe(true);
  expect(adjacencias([origem, diagonal, apoio])).toEqual([[2], [2], [0, 1]]);

  for (const quantidade of [4, 18, 31, 60, 121, 801]) {
    const configuracao = validarConfiguracao({ quantidade, propostas: 5, minimoPorCompanhia: false }, 1);
    const grades = gerarGrades(configuracao);
    expect(grades.every(({ celulas }) => celulas.length === quantidade && !temBlocoInvalido(celulas))).toBe(true);
    for (const { largura, altura, celulas } of grades) {
      const ocupadas = new Set(celulas.map(({ posX, posY }) => posY * largura + posX));
      for (let y = 1; y < altura; y++) {
        for (let x = 1; x < largura; x++) {
          const canto = y * largura + x;
          expect([canto, canto - 1, canto - largura, canto - largura - 1].every((i) => ocupadas.has(i))).toBe(false);
        }
      }
    }
  }
});

it("aumenta a área de cada formato sem aumentar o número de títulos", () => {
  for (const quantidade of [4, 60, 801]) {
    const config = validarConfiguracao({ quantidade, proporcao: 1.1, minimoPorCompanhia: false }, 1);
    const compactas = gerarGrades(config);
    const ampliadas = gerarGrades({ ...config, espacoExtra: 75 });
    expect(config.espacoExtra).toBe(0);
    expect(ampliadas[0].largura).toBe(ampliadas[0].altura);
    expect(ampliadas[1].largura).toBeGreaterThan(ampliadas[1].altura);
    for (const grade of ampliadas) {
      const base = compactas[grade.largura === grade.altura ? 0 : 1];
      expect(grade.largura * grade.altura).toBeGreaterThanOrEqual(base.largura * base.altura * 1.75);
      expect(grade.largura / grade.altura).toBeLessThanOrEqual(config.proporcao);
      expect(grade.celulas).toHaveLength(quantidade);
      expect(temBlocoInvalido(grade.celulas)).toBe(false);
      if (quantidade >= grade.largura + grade.altura - 1) {
        expect(Math.max(...grade.celulas.map(({ posX }) => posX))).toBe(grade.largura - 1);
        expect(Math.max(...grade.celulas.map(({ posY }) => posY))).toBe(grade.altura - 1);
      }
    }
  }
  expect(() => validarConfiguracao({ espacoExtra: 101 }, 1)).toThrow("espaço extra");
});

it("concentra o espaço extra no interior e preserva as vagas permitidas nas bordas", () => {
  const config = validarConfiguracao({ quantidade: 100, espacoExtra: 75, proporcao: 1.2, propostas: 6 }, 1);
  for (const { largura, altura, celulas } of gerarGrades(config)) {
    const bordas = celulas.filter(({ posX, posY }) =>
      posX === 0 || posY === 0 || posX === largura - 1 || posY === altura - 1);
    const vaziosObrigatorios = (largura % 2 === 0 ? Math.floor(altura / 2) : 0) +
      (altura % 2 === 0 ? Math.floor(largura / 2) : 0) - Number(largura % 2 === 0 && altura % 2 === 0);
    expect(bordas).toHaveLength(2 * (largura + altura) - 4 - vaziosObrigatorios);
    expect(celulas).toHaveLength(config.quantidade);
    expect(temBlocoInvalido(celulas)).toBe(false);
    const redes = adjacencias(celulas);
    const visitadas = new Set([0]);
    for (const i of visitadas) redes[i].forEach((j) => visitadas.add(j));
    expect(visitadas.size).toBe(celulas.length);
  }
});

it("mede quarteirões, becos e retas e seleciona de acordo com a preferência", () => {
  const fechada = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]].map(([posX, posY]) => ({ posX, posY }));
  const aberta = [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [4, 3]].map(([posX, posY]) => ({ posX, posY }));
  expect(medirMalha({ largura: 5, altura: 4, celulas: fechada })).toMatchObject({ quarteiroes: 1, semSaida: 0, ruaMaisLonga: 3 });
  expect(medirMalha({ largura: 5, altura: 4, celulas: aberta })).toMatchObject({ quarteiroes: 0, semSaida: 2, ruaMaisLonga: 5 });
  const candidatas = [fechada, aberta];
  expect(escolherMalha(5, 4, candidatas, { ...preferenciasMalhaPadrao, quarteiroes: 2 })).toBe(fechada);
  expect(escolherMalha(5, 4, candidatas, { ...preferenciasMalhaPadrao, quarteiroes: -2, semSaida: 2 })).toBe(aberta);
  expect(escolherMalha(5, 4, candidatas, { ...preferenciasMalhaPadrao, comprimentoRuas: -2 })).toBe(fechada);
  expect(escolherMalha(5, 4, candidatas, { ...preferenciasMalhaPadrao,
    metaQuarteiroes: 1, quarteiroes: -2, metaBecos: 0, semSaida: 2 })).toBe(fechada);
  expect(escolherMalha(5, 4, candidatas, { ...preferenciasMalhaPadrao,
    metaQuarteiroes: 0, quarteiroes: 2, metaBecos: 2, semSaida: -2 })).toBe(aberta);
});

it("aplica preferências relativas aos alvos automáticos do contorno", () => {
  expect(metasContorno(500, preferenciasMalhaPadrao)).toEqual({ quarteiroes: 12, becos: 40 });
  expect(metasContorno(500, { ...preferenciasMalhaPadrao, quarteiroes: 2, semSaida: -2 })).toEqual({ quarteiroes: 21, becos: 15 });
  expect(metasContorno(500, { ...preferenciasMalhaPadrao, quarteiroes: 2, semSaida: -2, metaQuarteiroes: 4, metaBecos: 5 }))
    .toEqual({ quarteiroes: 4, becos: 5 });
});

it("disponibiliza os controles de becos e bordas conforme o modelo", () => {
  expect(controlesDaMalha(preferenciasMalhaPadrao)).toEqual({
    metaBecos: true, preferirBecos: true, preferirQuarteiroes: true, bordas: true,
  });
  expect(controlesDaMalha({ ...preferenciasMalhaPadrao, modelo: "contorno", metaBecos: 0 })).toEqual({
    metaBecos: true, preferirBecos: false, preferirQuarteiroes: true, bordas: false,
  });
  expect(controlesDaMalha({ ...preferenciasMalhaPadrao, modelo: "sinuoso", metaQuarteiroes: 4 })).toEqual({
    metaBecos: false, preferirBecos: false, preferirQuarteiroes: false, bordas: false,
  });
});

it("sorteia apenas cidades como lugares e disponibiliza a região administrativa", () => {
  expect(cidades).toHaveLength(50_000);
  expect(catalogo.get(1_003)).toMatchObject({ tipo: "CIDADE", nome: "Shenzhen", regiaoAdministrativa: "Guangdong" });
  expect(catalogo.get(100_252)?.tipo).toBe("PAIS");
  for (const proposta of gerarPropostas()) {
    expect(proposta.tabuleiro.flat().every((casa) => catalogo.get(casa.tituloBaseId)?.tipo !== "PAIS")).toBe(true);
  }
});

it("gera o número configurado de grupos com quantidades balanceadas", () => {
  const config = validarConfiguracao({ quantidade: 34, gruposCidades: 8 }, 2);
  const [grade] = gerarGrades(config);
  const cores = new Map<string, number>();
  for (const titulo of selecionarTitulos(config, grade, 1, 500, 2)) {
    if (catalogo.get(titulo.tituloBaseId)?.tipo !== "CIDADE") continue;
    expect(titulo.cor).toMatch(/^[\dA-F]{6}$/);
    cores.set(titulo.cor!, (cores.get(titulo.cor!) ?? 0) + 1);
  }
  expect(cores.size).toBe(8);
  const contagens = [...cores.values()];
  expect(Math.max(...contagens) - Math.min(...contagens)).toBeLessThanOrEqual(1);
  expect(validarConfiguracao({ quantidade: 4, minimoPorCompanhia: false }, 1).gruposCidades).toBe(1);
  expect(() => validarConfiguracao({ quantidade: 4, minimoPorCompanhia: false, gruposCidades: 4 }, 1))
    .toThrow("grupos de cidades");
});

describe("reservas por tipo e nível", () => {
  const reservas = {
    niveis: { CONSTRUCAO: [2, 5], ATAQUE: [5] },
    tipos: ["AVIACAO"], combustivel: [16],
  };

  it("exclui níveis do sorteio automático e do preenchimento personalizado", () => {
    const proibicoesCompanhias = { niveis: [2], tipos: { MATERIAIS: [3], CONSTRUCAO: [4] } };
    for (const reservasCompanhias of [undefined, { niveis: { DEFESA: [5] }, completar: true }]) {
      const config = validarConfiguracao({ quantidade: 60, reservasCompanhias, proibicoesCompanhias }, 2);
      const [grade] = gerarGrades(config);
      const titulos = selecionarTitulos(config, grade, 1, 100, 2);
      expect(titulos).toHaveLength(60);
      expect(titulos.some(({ nivel }) => nivel === 2 || nivel === 3)).toBe(false);
      expect(titulos.some(({ tituloBaseId, nivel }) => tituloBaseId === 4 && nivel === 4)).toBe(false);
      expect(titulos.some(({ tituloBaseId, nivel }) => tituloBaseId === 4 && nivel === 5)).toBe(true);
      expect(titulos.some(({ tituloBaseId, nivel }) => tituloBaseId === 6 && nivel === 5)).toBe(true);
      for (const titulo of titulos.filter(({ tituloBaseId, nivel }) => [4, 6, 7].includes(tituloBaseId) && nivel)) {
        expect(titulos.find(({ id }) => id === titulo.materialId)).toMatchObject({ tituloBaseId: 5, nivel: titulo.nivel });
      }
    }
  });

  it("rejeita reservas proibidas e permite bloquear todos os níveis de uma vez", () => {
    expect(() => validarConfiguracao({ reservasCompanhias: { niveis: { DEFESA: [3] } },
      proibicoesCompanhias: { tipos: { MATERIAIS: [3] } } }, 2)).toThrow("conflita com uma proibição");
    expect(() => validarConfiguracao({ proibicoesCompanhias: { niveis: [6] } }, 2)).toThrow("proibição de nível");
    const config = validarConfiguracao({ proibicoesCompanhias: { niveis: [1, 2, 3, 4, 5] } }, 2);
    const [grade] = gerarGrades(config);
    const titulos = selecionarTitulos(config, grade, 1, 100, 2);
    expect(titulos.some(({ tituloBaseId }) => [4, 5, 6, 7].includes(tituloBaseId))).toBe(false);
    expect(titulos.some(({ tituloBaseId }) => tituloBaseId === 3)).toBe(true);
  });

  it("reserva níveis escolhidos, aeroportos e os fornecedores necessários", () => {
    const config = validarConfiguracao({ quantidade: 18, reservasCompanhias: reservas }, 2);
    const [grade] = gerarGrades(config);
    const titulos = selecionarTitulos(config, grade, 1, 500, 2);
    const empresas = titulos.filter((item) => catalogo.get(item.tituloBaseId)?.tipo === "COMPANHIA");
    expect(empresas).toHaveLength(8);
    expect(empresas.filter((item) => item.tituloBaseId === 4).map((item) => item.nivel).sort()).toEqual([2, 5]);
    expect(empresas.filter((item) => item.tituloBaseId === 5).map((item) => item.nivel).sort()).toEqual([2, 5]);
    expect(empresas.filter((item) => item.tituloBaseId === 8)).toHaveLength(2);
    expect(empresas.filter((item) => item.tituloBaseId === 3).map((item) => item.faces)).toEqual([16]);
    for (const fornecedor of empresas.filter((item) => [4, 7].includes(item.tituloBaseId))) {
      expect(empresas.find((item) => item.id === fornecedor.materialId)).toMatchObject({
        tituloBaseId: 5, nivel: fornecedor.nivel,
      });
    }
  });

  it("valida o espaço e preserva as reservas quando completa as demais vagas", () => {
    expect(() => validarConfiguracao({ quantidade: 12, reservasCompanhias: reservas }, 2)).toThrow("número de títulos");
    expect(() => validarConfiguracao({ reservasCompanhias: { niveis: { ATAQUE: [6] } } }, 2)).toThrow("reservas");
    const config = validarConfiguracao({ quantidade: 30, reservasCompanhias: { ...reservas, completar: true } }, 2);
    const [grade] = gerarGrades(config);
    const titulos = selecionarTitulos(config, grade, 1, 500, 2);
    const empresas = titulos.filter((item) => catalogo.get(item.tituloBaseId)?.tipo === "COMPANHIA");
    expect(empresas).toHaveLength(15);
    for (const titulo of empresas.filter((item) => [4, 6, 7].includes(item.tituloBaseId))) {
      expect(empresas.find((item) => item.id === titulo.materialId)).toMatchObject({ tituloBaseId: 5, nivel: titulo.nivel });
    }
    expect(empresas.some((item) => item.tituloBaseId === 4 && item.nivel === 5)).toBe(true);
  });
});

describe("periodicidade dos juros", () => {
  it.each(["RODADA", "JOGADA"] as const)("cobra %s apenas na virada correspondente", (periodicidade) => {
    const { jogo, contexto } = cenario();
    expect(validarConfiguracao({}, 3).periodicidadeJuros).toBe("RODADA");
    jogo.configuracao = { ...configuracaoPadrao, periodicidadeJuros: periodicidade, metaInflacao: 0 };
    const ana = contexto(0);
    const divida = { credorId: 3, valorCentavos: 100_000, atualizadoEm: ana.agora - 600_000 };
    ana.carteira.dividas = [divida];
    jurosPorMinuto(jogo, ana.carteira, ana.agora);
    expect(divida.valorCentavos).toBe(100_000);
    for (let turno = 0; turno < 3; turno++) {
      jogo.turno!.fase = "ENCERRAR";
      encerrarTurno(contexto(turno));
      const periodos = periodicidade === "JOGADA" ? turno + 1 : Number(turno === 2);
      expect(divida.valorCentavos).toBe(Math.round(100_000 * 1.0025 ** periodos));
    }
  });

  it("fecha uma rodada nas partidas antigas só depois que cada jogador lança", () => {
    const { jogo, contexto } = cenario();
    jogo.turno = undefined;
    jogo.configuracao = undefined;
    jogo.titulos = gerarPropostas()[0].tabuleiro.flat().map((casa, i) => ({
      ...casa, id: 10 + i, jogoId: jogo.id, jogadorId: null, casas: 0, defesas: 0,
    }));
    const ana = contexto(0);
    const divida = { credorId: 3, valorCentavos: 100_000, atualizadoEm: ana.agora - 600_000 };
    ana.carteira.dividas = [divida];
    executarAcao(jogo, ana.jogador, { tipo: "DADO" });
    executarAcao(jogo, ana.jogador, { tipo: "DADO" });
    executarAcao(jogo, contexto(1).jogador, { tipo: "DADO" });
    expect(divida.valorCentavos).toBe(100_000);
    executarAcao(jogo, contexto(2).jogador, { tipo: "DADO" });
    expect(divida.valorCentavos).toBe(100_250);
  });

  it("aplica cada minuto uma vez e separa a cobrança do encerramento da jogada", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao = { ...configuracaoPadrao, periodicidadeJuros: "MINUTO", metaInflacao: 0 };
    const ana = contexto(0);
    const atualizadoEm = Math.floor(ana.agora / 60_000) * 60_000;
    const divida = { credorId: 3, valorCentavos: 100_000, atualizadoEm };
    ana.carteira.dividas = [divida];
    jogo.turno!.fase = "ENCERRAR";
    encerrarTurno(ana);
    expect(divida.valorCentavos).toBe(100_000);
    jurosPorMinuto(jogo, ana.carteira, atualizadoEm + 120_001);
    jurosPorMinuto(jogo, ana.carteira, atualizadoEm + 120_002);
    expect(divida.valorCentavos).toBe(Math.round(100_000 * 1.0025 ** 2));
    expect(ana.carteira.extrato?.filter((item) => item.tipo === "JUROS")).toHaveLength(1);
  });
});

describe("turnos e cruzamentos", () => {
  it("expõe destinos certos e grupos sorteados alcançados a partir de uma esquina controlada", () => {
    const { jogo, contexto } = cenario();
    const jogador = contexto(0);
    jogador.jogador.partida!.posicao = 1;
    Object.assign(jogo.turno!, { fase: "CAMINHO", anterior: 0, restantes: 3 });

    const caminhos = preview(jogador)!;

    expect(caminhos.destinos.map(({ posicao }) => posicao).sort()).toEqual([0, 2, 3, 5]);
    expect(caminhos.destinos.find(({ posicao }) => posicao === 0)?.caminho).toEqual([0, 1, 0]);
    expect(caminhos.grupos).toHaveLength(2);
    const grupo = caminhos.grupos.find(({ caminho }) => caminho[0] === 2)!;
    expect(grupo).toMatchObject({ cruzamento: 4, caminho: [2, 4], resultados: [
      { posicao: 3, probabilidade: .5 }, { posicao: 5, probabilidade: .5 },
    ] });
    resolverCruzamento(jogador, grupo.caminho);
    expect(jogador.jogador.partida!.posicao).toBe(4);
    expect(preview(jogador)).toMatchObject({ manual: false, grupos: [{ caminho: [], resultados: grupo.resultados }] });
  });

  it("separa as chances de chegar ao destino das chances de voltar a escolher a rota", () => {
    const { jogo, contexto } = cenario();
    const jogador = contexto(0);
    jogador.jogador.partida!.posicao = 4;
    Object.assign(jogo.turno!, { fase: "CAMINHO", anterior: 2, restantes: 3 });

    expect(preview(jogador)?.grupos[0].resultados).toEqual([
      { posicao: 1, probabilidade: .5, passosParaEscolher: 1 },
      { posicao: 2, probabilidade: .25 }, { posicao: 3, probabilidade: .25 },
    ]);
  });

  it("impede jogar fora do turno, mostra retornos controlados e processa trajetos", () => {
    const { jogo, contexto } = cenario();
    expect(() => rolar(contexto(1), [1, 2])).toThrow("fase do turno");
    rolar(contexto(0), [1, 2]);
    expect(jogo.turno).toMatchObject({ fase: "CAMINHO", restantes: 2 });
    const caminhos = preview(contexto(0))!;
    expect(caminhos.manual).toBe(true);
    expect(caminhos.opcoes).toContain(0);
    const destino = caminhos.destinos.find((item) => item.posicao === 1 && item.caminho);
    expect(destino?.caminho).toEqual([0, 1]);
    resolverCruzamento(contexto(0), destino?.caminho);
    expect(jogo.turno?.fase).toBe("ENCERRAR");
    encerrarTurno(contexto(0));
    expect(jogo.turno?.jogadorId).toBe(3);
  });

  it("proíbe retorno na roleta pública e leva três duplas à detenção", () => {
    const { jogo, contexto } = cenario();
    jogo.titulos[1].jogadorId = null;
    rolar(contexto(0), [1, 2]);
    expect(preview(contexto(0))).toMatchObject({ manual: false });
    expect(preview(contexto(0))?.opcoes).not.toContain(0);
    expect(() => resolverCruzamento(contexto(0), [0])).toThrow("escolha indisponível");
    resolverCruzamento(contexto(0));
    jogo.turno = { jogadorId: 2, rodada: 1, fase: "DADO", duplas: 2 };
    rolar(contexto(0), [2, 2]);
    expect(jogo.jogadores[0].partida).toMatchObject({ detido: true, posicao: 5, detencao: { turnosRestantes: 3 } });
    expect(jogo.turno.fase).toBe("ENCERRAR");
  });
});

describe("detenção e fiança", () => {
  it("exige três turnos completos sem lançar dados ou usar passagens", () => {
    const { jogo, contexto } = cenario();
    const jogador = contexto(0);
    jogador.carteira.detido = true; // Partida salva antes de existir o contador.
    jogador.jogador.partida!.posicao = 5;
    jogo.titulos[4].tituloBaseId = 8;
    jogador.carteira.bilhetes = [{ categoria: 2, companhiaId: jogo.titulos[4].id }];
    jogador.carteira.dadosAlugados = [8];

    expect(() => executarAvancado(jogador, { tipo: "PAGAR_FIANCA" })).toThrow("segundo turno");
    for (const [rodada, restante] of [[2, 2], [3, 1], [4, 0]]) {
      jogo.turno = { jogadorId: jogador.jogador.id, rodada, fase: "DADO", duplas: 0 };
      rolar(jogador);
      expect(jogo.turno).toMatchObject({ fase: "ENCERRAR", cumpriuDetencao: true });
      expect(jogador.jogador.partida!.posicao).toBe(5);
      expect(jogador.carteira.detencao?.turnosRestantes ?? 0).toBe(restante);
      expect(() => rolar(jogador)).toThrow("indisponível");
      expect(() => voo(jogador, jogo.titulos[4].id, 0)).toThrow("voo indisponível");
    }
    expect(jogador.carteira.dadosAlugados).toEqual([8]);
    expect(jogador.carteira.bilhetes).toHaveLength(1);
    expect(jogador.carteira.detido).toBe(false);
    expect(jogador.carteira.extrato ?? []).toHaveLength(0);
  });

  it("cobra a fiança com desconto mesmo que os índices subam e não lança imposto nem dívida em separado", () => {
    const { jogo, contexto } = cenario();
    for (const i of [0, 1, 2]) contexto(i).carteira.saldoCentavos = 225_000;
    const jogador = contexto(0);
    jogador.carteira.detido = true;
    jogo.inflacao = 20;
    jogo.configuracao!.impostos = { padrao: 10 };
    rolar(jogador);
    expect(valorFianca(jogador.carteira.detencao)).toBe(29_700);

    jogo.turno = { jogadorId: jogador.jogador.id, rodada: 2, fase: "DADO", duplas: 0 };
    jogador.carteira.saldoCentavos = 29_699;
    expect(() => executarAvancado(jogador, { tipo: "PAGAR_FIANCA" })).toThrow("saldo insuficiente");
    expect(jogador.carteira.detido).toBe(true);
    expect(jogador.carteira.extrato ?? []).toHaveLength(0);
    rolar(jogador);
    jogo.inflacao = 500;
    jogo.configuracao!.impostos = { padrao: 100 };
    jogador.carteira.saldoCentavos = 225_000;
    expect(valorFianca(jogador.carteira.detencao)).toBe(14_850);

    jogo.turno = { jogadorId: jogador.jogador.id, rodada: 3, fase: "DADO", duplas: 0 };
    executarAvancado(jogador, { tipo: "PAGAR_FIANCA" });
    expect(jogo.turno.fase).toBe("DADO");
    expect(jogador.carteira.detido).toBe(false);
    expect(jogador.carteira.saldoCentavos).toBe(210_150);
    expect(jogador.carteira.dividas).toEqual([]);
    expect(jogador.carteira.extrato).toMatchObject([
      { tipo: "TRANSFERENCIA", contraparte: null, motivo: "Fiança", valorCentavos: 14_850 },
    ]);
  });
});

describe("mercado e economia", () => {
  it("oferece negociação só a quem pode vender cotas livres ou fornecer o nível solicitado", () => {
    const { jogo, contexto } = cenario();
    const [ana, bea, caio] = [contexto(0), contexto(1), contexto(2)];
    const cidade = jogo.titulos[1];
    cidade.cotas = { [ana.jogador.id]: 950, [bea.jogador.id]: 50 };
    publicarOrdem(caio, { produto: "COTA", lado: "COMPRA", tituloId: cidade.id, precoCentavos: 100, quantidade: 100 });
    publicarOrdem(bea, { produto: "COTA", lado: "VENDA", tituloId: cidade.id, precoCentavos: 200, quantidade: 50 });
    expect(negocios(jogo, ana.jogador).ordens?.[0].podeNegociar).toBe(true);
    expect(negocios(jogo, bea.jogador).ordens?.[0].podeNegociar).toBe(false);

    const empresa = jogo.titulos[4];
    Object.assign(empresa, { tituloBaseId: 4, nivel: 2, jogadorId: bea.jogador.id });
    publicarOrdem(ana, { produto: "CASA", lado: "COMPRA", tituloId: cidade.id, nivelCasa: 3, precoCentavos: 100, quantidade: 1 });
    const id = jogo.ordens!.at(-1)!.id;
    const permite = () => negocios(jogo, bea.jogador).ordens?.find((ordem) => ordem.id === id)?.podeNegociar;
    expect(permite()).toBe(false);
    empresa.nivel = 3;
    expect(permite()).toBe(true);
    ana.carteira.saldoCentavos = 0;
    expect(permite()).toBe(false);
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    expect(permite()).toBe(true);
  });

  it("oferece demolição só quando há uma propriedade elegível, sem alterar o estado na consulta", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const vendedor = contexto(1);
    const empresa = jogo.titulos[4];
    Object.assign(empresa, { tituloBaseId: 4, nivel: 3, jogadorId: vendedor.jogador.id });
    publicarOrdem(vendedor, { produto: "DEMOLICAO", lado: "VENDA", companhiaId: empresa.id, precoCentavos: 10, quantidade: 4 });
    expect(negocios(jogo, comprador.jogador).ordens?.[0].podeNegociar).toBe(false);
    Object.assign(jogo.titulos[1], { casas: 1, casasPorNivel: [0, 0, 1, 0, 0] });
    const antes = structuredClone(jogo);
    expect(negocios(jogo, comprador.jogador).ordens?.[0].podeNegociar).toBe(true);
    expect(jogo).toEqual(antes);
  });

  it("vende apólices em ordens de mercado apenas enquanto o vendedor controla uma seguradora", () => {
    const { jogo, contexto } = cenario();
    const vendedor = contexto(0);
    const cotista = contexto(1);
    const comprador = contexto(2);
    const seguradora = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 0 };
    seguradora.tituloBaseId = 1;
    const oferta = { lado: "VENDA", produto: "SEGURO", quantidade: 5, precoCentavos: 100, adicional: 1_000 } as const;
    expect(() => publicarOrdem(vendedor, oferta)).toThrow("controle uma seguradora");
    seguradora.jogadorId = vendedor.jogador.id;
    seguradora.cotas = { [vendedor.jogador.id]: 600, [cotista.jogador.id]: 400 };
    publicarOrdem(vendedor, oferta);
    expect(jogo.ordens![0]).toMatchObject({ companhiaId: seguradora.id, quantidade: 5 });
    const compra = { ...oferta, lado: "COMPRA", quantidade: 1 } as const;
    publicarOrdem(cotista, compra);
    publicarOrdem(comprador, compra);
    expect(jogo.seguros?.map(({ seguradoraId, seguradoId, aceita }) => [seguradoraId, seguradoId, aceita]))
      .toEqual([[2, 3, true], [2, 4, true]]);
    expect(cotista.carteira.dividas).toMatchObject([{ credorId: vendedor.jogador.id, valorCentavos: 60 }]);
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: vendedor.jogador.id, valorCentavos: 60 },
      { credorId: cotista.jogador.id, valorCentavos: 40 },
    ]);
    expect(jogo.ordens![0].quantidade).toBe(3);
    seguradora.jogadorId = 3;
    expect(() => negociar(contexto(2), jogo.ordens![0].id)).toThrow("não pertence");
    expect(jogo.seguros).toHaveLength(2);
  });

  it("permite anunciar uma compra de seguro e a seguradora aceitar a ordem", () => {
    const { jogo, contexto } = cenario();
    Object.assign(jogo.titulos[4], { tituloBaseId: 1, jogadorId: 2 });
    publicarOrdem(contexto(1), { produto: "SEGURO", lado: "COMPRA", quantidade: 1, precoCentavos: 100, adicional: 1_000 });
    expect(() => negociar(contexto(2), jogo.ordens![0].id)).toThrow();
    negociar(contexto(0), jogo.ordens![0].id);
    expect(jogo.seguros?.[0]).toMatchObject({ companhiaId: jogo.titulos[4].id, seguradoraId: 2,
      seguradoId: 3, aceita: true, coberturaCentavos: 1_000 });
  });

  it("cruza apenas ordens com a mesma modalidade e cobra o excedente dos cotistas da seguradora", () => {
    const { jogo, contexto } = cenario();
    const [vendedor, cotista, comprador] = jogo.jogadores.map((_, i) => contexto(i));
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.turno!.jogadorId = comprador.jogador.id;
    jogo.titulos = jogo.titulos.slice(0, 5).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
    const cidade = jogo.titulos[3];
    const seguradora = jogo.titulos[4];
    Object.assign(seguradora, { tituloBaseId: 1, jogadorId: 2, cotas: { 2: 600, 3: 400 } });
    const oferta = { produto: "SEGURO", lado: "VENDA", quantidade: 1, precoCentavos: 100,
      adicional: 500, modalidadeSeguro: "EXCEDENTE" } as const;
    publicarOrdem(vendedor, oferta);
    publicarOrdem(comprador, { ...oferta, lado: "COMPRA", modalidadeSeguro: undefined });
    expect(jogo.ordens).toHaveLength(2);
    expect(jogo.seguros).toBeUndefined();
    publicarOrdem(comprador, { ...oferta, lado: "COMPRA" });
    expect(jogo.ordens).toHaveLength(1);
    expect(jogo.seguros).toMatchObject([{ seguradoId: 4, coberturaCentavos: 500, modalidadeSeguro: "EXCEDENTE" }]);

    const excedente = aluguel(jogo, cidade, economia(jogo)) - 500;
    expect(excedente).toBeGreaterThan(0);
    rolar(comprador, [1, 2]);
    expect(jogo.seguros).toHaveLength(0);
    expect(cotista.carteira.dividas).toMatchObject([{ credorId: 2, valorCentavos: excedente - Math.round(excedente * .6) }]);
    expect(comprador.carteira.dividas).toMatchObject([{ credorId: 2, valorCentavos: 560 }, { credorId: 3, valorCentavos: 40 }]);
  });

  it("cruza ordens automaticamente com prioridade de preço e move apenas as cotas negociadas", () => {
    const { jogo, contexto } = cenario();
    publicarOrdem(contexto(0), { lado: "VENDA", produto: "COTA", tituloId: 11, quantidade: 100, precoCentavos: 20 });
    publicarOrdem(contexto(1), { lado: "COMPRA", produto: "COTA", tituloId: 11, quantidade: 60, precoCentavos: 20 });
    expect(jogo.titulos[1].cotas).toEqual({ 2: 940, 3: 60 });
    expect(jogo.ordens).toMatchObject([{ quantidade: 40 }]);
    expect(contexto(1).carteira.dividas.find((item) => item.credorId === 2)?.valorCentavos).toBe(1200);
    expect(contexto(1).carteira.extrato?.some((item) => item.tipo === "IMPOSTO")).toBe(true);
  });

  it("a negociação direta exige a cotação atual e não executa uma cotação desatualizada", () => {
    const { jogo, contexto } = cenario();
    const vendedor = contexto(0), comprador = contexto(1);
    publicarOrdem(vendedor, { produto: "COTA", tituloId: 11, lado: "VENDA", quantidade: 60,
      precoCentavos: 20, acompanharReferencia: true });
    const ordemId = jogo.ordens![0].id;
    const precoUnitarioConfirmado = negocios(jogo, comprador.jogador).ordens![0].precoAtualCentavos!;
    jogo.titulos[1].valorCentavos = 24_000;
    const acao = { tipo: "NEGOCIAR", ordemId, quantidade: 60, precoUnitarioConfirmado } as const;
    expect(() => executarAcao(jogo, comprador.jogador, acao)).toThrow("cotação mudou");
    expect(comprador.carteira.dividas).toHaveLength(0);
    expect(jogo.ordens![0].quantidade).toBe(60);
    executarAcao(jogo, comprador.jogador, { ...acao, precoUnitarioConfirmado: 24 });
    expect(jogo.ordens).toHaveLength(0);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(1440);
  });

  it("uma contraproposta de preço igual permanece privada e exige aceitação direta", () => {
    const { jogo, contexto } = cenario();
    const [vendedor, comprador, terceiro] = jogo.jogadores.map((_, i) => contexto(i));
    const oferta = { produto: "COTA", tituloId: 11, quantidade: 5, precoCentavos: 20 } as const;
    publicarOrdem(vendedor, { ...oferta, lado: "VENDA" });
    const contrapropostaDeId = jogo.ordens![0].id;
    const contra = { ...oferta, lado: "COMPRA", contrapropostaDeId } as const;
    expect(() => publicarOrdem(comprador, contra)).toThrow("contraproposta é incompatível");
    publicarOrdem(comprador, { ...contra, destinatarios: [vendedor.jogador.id] });
    const id = jogo.ordens![1].id;
    expect(jogo.ordens).toHaveLength(2);
    expect(negocios(jogo, terceiro.jogador).ordens?.map(o => o.id)).toEqual([contrapropostaDeId]);
    expect(() => negociar(terceiro, id, 5, undefined, undefined, 20)).toThrow("ordem indisponível");
    cancelarOrdem(vendedor, contrapropostaDeId);
    negociar(vendedor, id, 5, undefined, undefined, 20);
    expect(jogo.titulos[1].cotas).toEqual({ 2: 995, 3: 5 });
    expect(jogo.ordens).toHaveLength(0);
  });

  it("mantém a proporção publicada ao ligar e desligar o reajuste de uma ordem em aberto", () => {
    const { jogo, contexto } = cenario();
    const vendedor = contexto(0);
    const comprador = contexto(1);
    publicarOrdem(vendedor, { produto: "COTA", lado: "VENDA", tituloId: 11, quantidade: 2, precoCentavos: 22 });
    const ordem = jogo.ordens![0];
    expect(ordem.proporcaoReferencia).toBe(1.1);
    jogo.titulos[1].valorCentavos = 30_000;
    const alterar = { tipo: "ACOMPANHAR_REFERENCIA", ordemId: ordem.id } as const;
    expect(() => executarAcao(jogo, comprador.jogador, { ...alterar, acompanhar: true })).toThrow("não pertence");
    executarAcao(jogo, vendedor.jogador, { ...alterar, acompanhar: true });
    expect(negocios(jogo, comprador.jogador).ordens?.[0]).toMatchObject({ precoAtualCentavos: 33, precoReferenciaCentavos: 30 });
    negociar(comprador, ordem.id);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(33);
    executarAcao(jogo, vendedor.jogador, { ...alterar, acompanhar: false });
    expect(negocios(jogo, comprador.jogador).ordens?.[0]).toMatchObject({
      precoAtualCentavos: 22, proporcaoReferencia: 1.1, rodadaPublicacao: 1,
    });
  });

  it("considera o preço reajustado no cruzamento automático, inclusive abaixo do preço original", () => {
    const { jogo, contexto } = cenario();
    jogo.titulos[1].cotas = { 2: 600, 3: 400 };
    const oferta = { produto: "COTA", tituloId: 11, quantidade: 1 } as const;
    publicarOrdem(contexto(0), { ...oferta, lado: "VENDA", precoCentavos: 24, acompanharReferencia: true });
    publicarOrdem(contexto(1), { ...oferta, lado: "VENDA", precoCentavos: 22 });
    jogo.titulos[1].valorCentavos = 15_000;
    publicarOrdem(contexto(2), { ...oferta, lado: "COMPRA", precoCentavos: 18 });
    expect(jogo.titulos[1].cotas).toEqual({ 2: 599, 3: 400, 4: 1 });
    expect(contexto(2).carteira.dividas[0]).toMatchObject({ credorId: 2, valorCentavos: 18 });
  });

  it("mantém a proporção e o preço justo de ordens reajustadas quando os centavos mudam", () => {
    const { jogo, contexto } = cenario();
    const vendedor = contexto(0);
    const comprador = contexto(1);
    const naFaixa = jogo.titulos[1];
    const foraDaFaixa = jogo.titulos[2];
    jogo.configuracao!.lucroJusto = 15;
    const oferta = { produto: "COTA", lado: "VENDA", quantidade: 2, acompanharReferencia: true } as const;
    publicarOrdem(vendedor, { ...oferta, tituloId: naFaixa.id, precoCentavos: 23 });
    publicarOrdem(vendedor, { ...oferta, tituloId: foraDaFaixa.id, precoCentavos: 24 });
    const ordens = () => negocios(jogo, comprador.jogador).ordens!;
    for (const referencia of [11, 14.125, 30.35, 44.68]) {
      naFaixa.valorCentavos = foraDaFaixa.valorCentavos = referencia * 1_000;
      expect(ordens()).toMatchObject([
        { proporcaoReferencia: 1.15, precoAtualCentavos: referencia * 1.15, justo: true },
        { proporcaoReferencia: 1.2, precoAtualCentavos: referencia * 1.2, justo: false },
      ]);
    }
    naFaixa.valorCentavos = 11_000;
    const [ordem] = ordens();
    expect(ordem.precoAtualCentavos).toBeCloseTo(12.65);
    negociar(comprador, ordem.id);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(13);
    expect(ordens()[0].proporcaoReferencia).toBe(1.15);
  });

  it("distingue preço e referência próximos de três centavos e arredonda só ao negociar o lote", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.titulos[1].valorCentavos = 2616;
    publicarOrdem(contexto(0), { lado: "VENDA", produto: "COTA", tituloId: 11, quantidade: 400, precoCentavos: 3,
      acompanharReferencia: true });
    jogo.titulos[1].valorCentavos = 2510;
    const comprador = contexto(1);
    const [ordem] = negocios(jogo, comprador.jogador).ordens!;
    expect(ordem).toMatchObject({ precoReferenciaCentavos: 2.51, justo: true, quantidade: 400, podeNegociar: true });
    expect(ordem.proporcaoReferencia).toBeCloseTo(1.1468);
    expect(ordem.precoAtualCentavos).toBeCloseTo(2.87844, 5);
    negociar(comprador, ordem.id, 400);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(1151);
  });

  it("exige igualdade das frações de centavo antes de arredondar o lote", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.mercado = { prioridade: "PRECO", preco: "MEDIA" };
    jogo.configuracao!.impostos = { padrao: 0 };
    const oferta = { produto: "COTA", tituloId: 11, quantidade: 100 } as const;
    publicarOrdem(contexto(0), { ...oferta, lado: "VENDA", precoCentavos: 1.00111111 });
    publicarOrdem(contexto(1), { ...oferta, lado: "COMPRA", precoCentavos: 1.00111110 });
    expect(jogo.ordens).toHaveLength(2);
    expect(jogo.ordens![0].precoCentavos).toBe(1.00111111);
    publicarOrdem(contexto(2), { ...oferta, lado: "COMPRA", precoCentavos: 1.00888889 });
    expect(jogo.ordens).toHaveLength(3);
    expect(contexto(2).carteira.dividas).toHaveLength(0);
    publicarOrdem(contexto(2), { ...oferta, lado: "COMPRA", precoCentavos: 1.00111111 });
    expect(jogo.ordens).toHaveLength(2);
    expect(contexto(2).carteira.dividas[0].valorCentavos).toBe(100);
  });

  it("mantém uma oferta reajustada elegível para a multa após a referência cair e a carência passar", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    jogo.configuracao!.lucroJusto = 0;
    jogo.titulos[4].jogadorId = dono.jogador.id;
    publicarOrdem(dono, { produto: "COTA", lado: "VENDA", tituloId: 14, quantidade: 1000,
      precoCentavos: 20, acompanharReferencia: true });
    jogo.titulos[4].valorCentavos = 10_000;
    jogo.turno = { jogadorId: 4, rodada: 2, fase: "ENCERRAR", duplas: 0 };
    encerrarTurno(contexto(2));
    expect(dono.carteira.extrato ?? []).toHaveLength(0);
    expect(negocios(jogo, dono.jogador).ordens?.[0]).toMatchObject({ precoAtualCentavos: 10, justo: true, rodadaElegivelMulta: 2 });
  });

  it("exige referência positiva e aplica o reajuste de uma companhia uma vez", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(1);
    const companhia = jogo.titulos[4];
    Object.assign(companhia, { tituloBaseId: 3, jogadorId: 2, taxaCentavos: 100 });
    const ordem = { produto: "DADO", quantidade: 1, precoCentavos: 100, acompanharReferencia: true } as const;
    expect(() => publicarOrdem(comprador, { ...ordem, lado: "COMPRA" })).toThrow("referência positivo");
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA", companhiaId: companhia.id });
    for (let i = 0; i < 3; i++) contexto(i).carteira.saldoCentavos = 300_000;
    expect(negocios(jogo, comprador.jogador).ordens?.[0]).toMatchObject({ precoAtualCentavos: 200 });
    negociar(comprador, jogo.ordens![0].id);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(200);
  });

  it.each(["PRECO", "ANTIGUIDADE"] as const)("usa a mais antiga entre ordens aptas com prioridade %s", prioridade => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.mercado = { prioridade };
    const ordem = { produto: "COTA", tituloId: 11, quantidade: 1 } as const;
    publicarOrdem(contexto(1), { ...ordem, lado: "COMPRA", precoCentavos: 120 });
    publicarOrdem(contexto(2), { ...ordem, lado: "COMPRA", precoCentavos: 120 });
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA", precoCentavos: 120 });
    expect(jogo.titulos[1].cotas).toEqual({ 2: 999, 3: 1 });
  });

  it.each(["ANTIGA", "MENOR", "MAIOR", "MEDIA"] as const)("uma regra legada %s não cruza preços diferentes", preco => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.mercado = { prioridade: "PRECO", preco };
    const ordem = { produto: "COTA", tituloId: 11, quantidade: 1 } as const;
    publicarOrdem(contexto(1), { ...ordem, lado: "COMPRA", precoCentavos: 123 });
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA", precoCentavos: 100 });
    expect(jogo.ordens).toHaveLength(2);
    expect(contexto(1).carteira.dividas).toHaveLength(0);
  });

  it("respeita o saldo com impostos, executa parcialmente e tenta o restante após um crédito", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(1);
    const outro = contexto(2);
    jogo.configuracao!.impostos = { padrao: 20 };
    comprador.carteira.saldoCentavos = 25;
    outro.carteira.saldoCentavos = 11;
    const ordem = { produto: "COTA", tituloId: 11, quantidade: 3, precoCentavos: 10 } as const;
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA" });
    publicarOrdem(comprador, { ...ordem, lado: "COMPRA" });
    expect(jogo.titulos[1].cotas).toEqual({ 2: 998, 3: 2 });
    expect(jogo.ordens?.map(({ quantidade }) => quantidade)).toEqual([1, 1]);
    expect(saldoDisponivel(comprador)).toBe(1);
    expect(() => negociar(outro, jogo.ordens![0].id)).toThrow("saldo insuficiente");
    expect(outro.carteira.saldoCentavos).toBe(11);

    executarAcao(jogo, contexto(0).jogador, { tipo: "PAGAR", credorId: comprador.jogador.id, valorCentavos: 11 });

    expect(jogo.titulos[1].cotas).toEqual({ 2: 997, 3: 3 });
    expect(jogo.ordens).toHaveLength(0);
    expect(saldoDisponivel(comprador)).toBe(0);
  });

  it("cruza ordens de cotas acima do caixa e registra o imposto como dívida", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const comprador = contexto(1);
    jogo.configuracao!.impostos = { padrao: 20 };
    comprador.carteira.saldoCentavos = 25;
    const ordem = { produto: "COTA", tituloId: 11, quantidade: 3, precoCentavos: 10 } as const;
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA" });
    publicarOrdem(comprador, { ...ordem, lado: "COMPRA" });
    expect(jogo.titulos[1].cotas).toEqual({ 2: 997, 3: 3 });
    expect(jogo.ordens).toHaveLength(0);
    expect(saldoDisponivel(comprador)).toBe(25);
    expect(saldoAposDividas(comprador)).toBe(-11);
  });

  it("mantém o empréstimo em aberto quando o credor só dispõe do principal sem o imposto", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.impostos = { padrao: 20 };
    contexto(0).carteira.saldoCentavos = 10_000;
    const ordem = { produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 100, adicional: 10_000, jurosEmprestimoPercentual: 2 } as const;
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA" });
    publicarOrdem(contexto(1), { ...ordem, lado: "COMPRA" });
    expect(jogo.ordens).toHaveLength(2);
    expect(contexto(1).carteira.dividas).toHaveLength(0);
    expect(contexto(0).carteira.saldoCentavos).toBe(10_000);
  });

  it("mantém o empréstimo em aberto quando o credor não dispõe do principal", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    jogo.configuracao!.impostos = { padrao: 20 };
    contexto(0).carteira.saldoCentavos = 9_999;
    const ordem = { produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 100, adicional: 10_000, jurosEmprestimoPercentual: 2 } as const;
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA" });
    publicarOrdem(contexto(1), { ...ordem, lado: "COMPRA" });
    expect(jogo.ordens).toHaveLength(2);
    expect(contexto(1).carteira.dividas).toHaveLength(0);
    expect(contexto(0).carteira.saldoCentavos).toBe(9_999);
  });

  it("as ordens a preço igual ficam em aberto no modo manual e só cruzam após a votação", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.mercado = { prioridade: "PRECO", cruzamento: "DESATIVADO" };
    const ordem = { produto: "COTA", tituloId: 11, quantidade: 1, precoCentavos: 100 } as const;
    publicarOrdem(contexto(1), { ...ordem, lado: "COMPRA" });
    publicarOrdem(contexto(0), { ...ordem, lado: "VENDA" });
    const regra = { tipo: "MERCADO", valor: { prioridade: "PRECO", cruzamento: "MESMO_PRECO" } } as const;
    executarAcao(jogo, contexto(0).jogador, { tipo: "VOTO", assunto: "REGRA", regra });
    expect(jogo.ordens).toHaveLength(2);
    executarAcao(jogo, contexto(2).jogador, { tipo: "VOTAR", votoId: jogo.votos![0].id, aFavor: true });
    expect(jogo.configuracao?.mercado).toEqual(regra.valor);
    expect(jogo.ordens).toHaveLength(0);
    expect(() => validarConfiguracao({ mercado: { prioridade: "PRECO", cruzamento: "MEDIA" } }, 3)).toThrow("cruzamento");
  });

  it("libera o principal do empréstimo e desconta o saldo quando a dívida é quitada", () => {
    const { contexto } = cenario();
    publicarOrdem(contexto(0), { lado: "VENDA", produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 200,
      adicional: 10_000, jurosEmprestimoPercentual: 1 });
    publicarOrdem(contexto(1), { lado: "COMPRA", produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 200,
      adicional: 10_000, jurosEmprestimoPercentual: 1 });
    expect(contexto(1).carteira.saldoCentavos).toBe(160_000);
    expect(contexto(1).carteira.dividas[0]).toMatchObject({ valorCentavos: 10_200, naoReservadoCentavos: 10_200 });
    pagar(contexto(1), 2, 5_000);
    expect(contexto(1).carteira.saldoCentavos).toBe(155_000);
    expect(contexto(1).carteira.dividas[0].valorCentavos).toBe(5_200);
  });

  it("exige taxa igual no cruzamento de empréstimos e aceita tarifa zero", () => {
    const { jogo, contexto } = cenario();
    const [credor, primeiro, segundo] = jogo.jogadores.map((_, i) => contexto(i));
    jogo.configuracao!.impostos = { padrao: 0 };
    const oferta = { produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 0, adicional: 10_000 } as const;
    expect(() => publicarOrdem(credor, { ...oferta, lado: "VENDA" })).toThrow("taxa de juros");
    publicarOrdem(credor, { ...oferta, lado: "VENDA", jurosEmprestimoPercentual: 3 });
    publicarOrdem(primeiro, { ...oferta, lado: "COMPRA", jurosEmprestimoPercentual: 2 });
    expect(jogo.ordens).toHaveLength(2);
    expect(primeiro.carteira.dividas).toHaveLength(0);
    publicarOrdem(segundo, { ...oferta, lado: "COMPRA", jurosEmprestimoPercentual: 6 });
    expect(segundo.carteira.dividas).toHaveLength(0);
    publicarOrdem(segundo, { ...oferta, lado: "COMPRA", jurosEmprestimoPercentual: 3 });
    expect(segundo.carteira.dividas).toMatchObject([{ valorCentavos: 10_000, jurosEmprestimoPercentual: 3 }]);
    expect(jogo.ordens).toHaveLength(2);
  });

  it("mantém juros fixos separados das demais dívidas do mesmo credor e permite escolher qual pagar primeiro", () => {
    const { jogo, contexto } = cenario();
    const credor = contexto(0);
    const tomador = contexto(1);
    const oferta = { produto: "EMPRESTIMO", quantidade: 1, precoCentavos: 0, adicional: 10_000 } as const;
    jogo.configuracao!.impostos = { padrao: 0 };
    publicarOrdem(tomador, { ...oferta, lado: "COMPRA", jurosEmprestimoPercentual: 8 });
    const ordemId = jogo.ordens![0].id;
    expect(() => negociar(credor, ordemId, 1, undefined, 9)).toThrow("juros fixos compatíveis");
    negociar(credor, ordemId, 1, undefined, 4);
    publicarOrdem(credor, { ...oferta, lado: "VENDA", jurosEmprestimoPercentual: 0 });
    expect(() => negociar(tomador, jogo.ordens![0].id, 1, undefined, 1)).toThrow("somente o credor");
    negociar(tomador, jogo.ordens![0].id);
    cobrar(tomador, credor.jogador.id, 1_000, "Aluguel", false);
    aplicarJuros(tomador.carteira, tomador.agora, 0.01, "RODADA");
    aplicarJuros(tomador.carteira, tomador.agora + 60_000, 0.03, "JOGADA");
    expect(tomador.carteira.dividas.map(({ jurosEmprestimoPercentual, valorCentavos }) =>
      [jurosEmprestimoPercentual, valorCentavos])).toEqual([[4, 10_816], [0, 10_000], [undefined, 1_040]]);
    const saldo = tomador.carteira.saldoCentavos;
    pagar(tomador, credor.jogador.id, 11_000, 0);
    expect(tomador.carteira.saldoCentavos).toBe(saldo - 11_000);
    expect(tomador.carteira.dividas.map(({ jurosEmprestimoPercentual, valorCentavos }) =>
      [jurosEmprestimoPercentual, valorCentavos])).toEqual([[4, 9_816], [undefined, 1_040]]);
  });

  it("mostra ordens do modelo antigo sem permitir novos empréstimos com juros herdados", () => {
    const { jogo, contexto } = cenario();
    const tomador = contexto(1);
    jogo.ordens = [{ id: 1, lado: "VENDA", autorId: 2, produto: "EMPRESTIMO", quantidade: 1,
      adicional: 10_000, precoCentavos: 100 }];
    expect(negocios(jogo, tomador.jogador).ordens?.[0].podeNegociar).toBe(false);
    expect(() => negociar(tomador, 1)).toThrow("juros fixos compatíveis");
    expect(tomador.carteira.dividas).toHaveLength(0);
  });

  it("aplica o lote inteiro às defesas e casas", () => {
    const { jogo, contexto } = cenario();
    const alvo = jogo.titulos[1];
    alvo.defesas = 2;
    alvo.casas = 5;
    const atacante = contexto(1);
    atacante.carteira.ataques = Array.from({ length: 5 }, () => ({ vendedorId: 4, nivel: 1 }));
    executarAvancado(atacante, { tipo: "ATACAR", tituloId: alvo.id, permissao: 0, quantidade: 5, vendedorId: 4, nivel: 1 });
    expect(alvo).toMatchObject({ defesas: 0, casas: 2 });
    expect(atacante.carteira.ataques).toHaveLength(0);
  });

  it("soma força, permite ataques insuficientes e bloqueia níveis inferiores", () => {
    const { jogo, contexto } = cenario();
    const alvo = jogo.titulos[1];
    Object.assign(alvo, { defesas: 3, defesasPorNivel: [1, 1, 1, 0, 0] });
    Object.assign(jogo.configuracao!, { regraNiveisAtaque: "EQUIVALENCIA", fatorNiveisAtaque: 2, ataqueSuperiorMultiplo: true });
    const atacante = contexto(1);
    atacante.carteira.ataques = [{ vendedorId: 4, nivel: 2 }, { vendedorId: 4, nivel: 2 }];
    const acao = { tipo: "ATACAR", tituloId: alvo.id, permissao: 0, vendedorId: 4, nivel: 2 } as const;
    executarAvancado(atacante, acao);
    expect(alvo.defesasPorNivel).toEqual([1, 1, 1, 0, 0]);
    expect(atacante.carteira.ataques).toHaveLength(1);
    atacante.carteira.ataques.push({ vendedorId: 4, nivel: 2 });
    executarAvancado(atacante, { ...acao, quantidade: 2 });
    expect(alvo.defesasPorNivel).toEqual([1, 1, 0, 0, 0]);
    atacante.carteira.ataques = [{ vendedorId: 4, nivel: 3 }];
    executarAvancado(atacante, { ...acao, nivel: 3 });
    expect(alvo.defesas).toBe(0);
    Object.assign(alvo, { defesas: 1, defesasPorNivel: [0, 0, 1, 0, 0] });
    jogo.configuracao!.regraNiveisAtaque = "BLOQUEAR";
    atacante.carteira.ataques = [{ vendedorId: 4, nivel: 2 }, { vendedorId: 4, nivel: 2 }];
    expect(() => executarAvancado(atacante, { ...acao, quantidade: 2 })).toThrow("nível inferior");
  });

  it("instala um lote de mais de mil defesas no nível da agência e consome primeiro o nível mais alto", () => {
    const { jogo, contexto } = cenario();
    const propriedade = jogo.titulos[1];
    const agencia = jogo.titulos[4];
    propriedade.defesas = 2;
    Object.assign(agencia, { tituloBaseId: 6, nivel: 5, jogadorId: 3 });
    publicarOrdem(contexto(1), { produto: "DEFESA", lado: "VENDA", companhiaId: agencia.id,
      quantidade: 1_205, precoCentavos: 1 });
    publicarOrdem(contexto(0), { produto: "DEFESA", lado: "COMPRA", tituloId: propriedade.id,
      quantidade: 1_205, precoCentavos: 1 });
    expect(propriedade).toMatchObject({ defesas: 1_207, defesasPorNivel: [2, 0, 0, 0, 1_205] });
    const atacante = contexto(2);
    atacante.carteira.ataques = [{ vendedorId: 3, nivel: 1 }, { vendedorId: 3, nivel: 2 }];
    executarAvancado(atacante, { tipo: "ATACAR", tituloId: propriedade.id, permissao: 0, quantidade: 2, vendedorId: 3, nivel: 1 });
    expect(propriedade).toMatchObject({ defesas: 1_205, defesasPorNivel: [2, 0, 0, 0, 1_203] });
    expect(atacante.carteira.ataques).toHaveLength(0);
  });

  it("só abate a multa após a carência e volta a multar se a oferta for republicada", () => {
    const { jogo, contexto } = cenario();
    jogo.titulos[4].jogadorId = 2;
    const dono = contexto(0);
    const oferta = { lado: "VENDA", produto: "COTA", tituloId: 14, quantidade: 1000, precoCentavos: 20 } as const;
    const fechar = (rodada: number) => {
      jogo.turno = { jogadorId: 4, rodada, fase: "ENCERRAR", duplas: 0 };
      encerrarTurno(contexto(2));
      return dono.carteira.extrato?.filter(({ motivo }) => motivo.includes("antimonopólio")).length;
    };
    publicarOrdem(dono, oferta);
    expect(jogo.ordens![0].rodadaPublicacao).toBe(1);
    expect(fechar(1)).toBe(1);
    expect(fechar(2)).toBe(1);
    cancelarOrdem(dono, jogo.ordens![0].id);
    publicarOrdem(dono, oferta);
    expect(jogo.ordens![0].rodadaPublicacao).toBe(3);
    expect(fechar(3)).toBe(2);
    expect(fechar(4)).toBe(2);
  });

  it("avisa sobre imóveis sem defesa e sobre cotas expostas no fechamento da rodada atual", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const [, semDefesa, comDefesa, deOutroJogador, companhia] = jogo.titulos;
    Object.assign(semDefesa, { casas: 2 });
    Object.assign(comDefesa, { casasPorNivel: [0, 0, 1, 0, 0], defesasPorNivel: [0, 1, 0, 0, 0] });
    Object.assign(deOutroJogador, { jogadorId: 3, cotas: { 2: 1000 }, casas: 1 });
    companhia.jogadorId = dono.jogador.id;
    jogo.configuracao!.cidadesAdjacentes = 2;
    publicarOrdem(dono, { lado: "VENDA", produto: "COTA", tituloId: comDefesa.id, quantidade: 1000, precoCentavos: 20 });

    const avisos = () => negocios(jogo, dono.jogador).avisosPropriedades!;
    expect(avisos().semDefesa).toEqual([semDefesa.id]);
    expect(avisos().expostasAMulta.sort((a, b) => a - b)).toEqual([semDefesa.id, comDefesa.id, deOutroJogador.id, companhia.id]);
    jogo.turno!.rodada++;
    expect(avisos().expostasAMulta).toEqual([companhia.id]);
    jogo.multa = 0;
    expect(avisos().expostasAMulta).toEqual([]);
  });

  it("conta a carência configurada nas ofertas antigas, sem alterar a data após venda parcial", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao = validarConfiguracao({ carenciaOfertaMulta: 2 }, 3);
    jogo.titulos[4].jogadorId = 2;
    publicarOrdem(contexto(0), { lado: "VENDA", produto: "COTA", tituloId: 14, quantidade: 1000, precoCentavos: 20 });
    const ordem = jogo.ordens![0];
    delete ordem.rodadaPublicacao;
    const fechar = (rodada: number) => {
      jogo.turno = { jogadorId: 4, rodada, fase: "ENCERRAR", duplas: 0 };
      encerrarTurno(contexto(2));
      return contexto(0).carteira.extrato?.filter(({ motivo }) => motivo.includes("antimonopólio")).length;
    };
    expect(fechar(1)).toBe(1);
    expect(ordem.rodadaPublicacao).toBe(1);
    expect(fechar(2)).toBe(2);
    negociar(contexto(1), ordem.id, 100);
    expect(ordem.quantidade).toBe(900);
    expect(ordem.rodadaPublicacao).toBe(1);
    expect(fechar(3)).toBe(2);
  });

  it("aprova multiplicador negativo e liquida por votação com placar persistível", () => {
    const { jogo, contexto } = cenario();
    proporVoto(contexto(0), "MULTA", -0.5);
    votar(contexto(1), jogo.votos![0].id, true);
    expect(jogo.multa).toBe(-0.5);
    proporVoto(contexto(0), "LIQUIDAR");
    expect(jogo.encerrado).toBeFalsy();
    votar(contexto(2), jogo.votos![1].id, true);
    expect(jogo.encerrado).toBe(true);
    expect(jogo.placar?.map((item) => item.nome)).toEqual(["Ana", "Bea", "Caio"]);
    expect(jogo.titulos.every((item) => item.jogadorId === null)).toBe(true);
  });
});

it("distribui aluguel proporcionalmente e preserva a ordem direcionada", () => {
  const { jogo, contexto } = cenario();
  const titulo = jogo.titulos[1];
  titulo.cotas = { 2: 650, 3: 350 };
  publicarOrdem(contexto(0), { lado: "VENDA", produto: "COTA", tituloId: 11, quantidade: 100,
    precoCentavos: 20, destinatarios: [3] });
  publicarOrdem(contexto(2), { lado: "COMPRA", produto: "COTA", tituloId: 11, quantidade: 100, precoCentavos: 20 });
  expect(jogo.ordens).toHaveLength(2);
  expect(titulo.cotas).toEqual({ 2: 650, 3: 350 });
  receita(contexto(2), titulo, 1_000, "Aluguel", "ALUGUEL");
  expect(contexto(2).carteira.dividas.find((item) => item.credorId === 2)?.valorCentavos).toBe(650);
  expect(contexto(2).carteira.dividas.find((item) => item.credorId === 3)?.valorCentavos).toBe(350);
});

it("distribui todo o repasse do benefício social entre os cotistas", () => {
  const { jogo, contexto } = cenario();
  const cotistas = [contexto(0), contexto(1)];
  const visitante = contexto(2);
  jogo.turno!.jogadorId = visitante.jogador.id;
  jogo.configuracao!.impostos = { padrao: 0 };
  jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
  Object.assign(jogo.titulos[3], {
    tituloBaseId: 9, taxaCentavos: 30, repasse: .5,
    cotas: { [cotistas[0].jogador.id]: 500, [cotistas[1].jogador.id]: 500 },
  });
  const envolvidos = [...cotistas, visitante];
  const saldos = envolvidos.map(({ carteira }) => carteira.saldoCentavos);

  rolar(visitante, [1, 2]);

  expect(envolvidos.map(({ carteira }, i) => carteira.saldoCentavos - saldos[i])).toEqual([8, 7, 15]);
});

it.each([true, false])("paga uma vez ao passar pelo Banco Privado (com dono: %s)", (comDono) => {
  const { jogo, contexto } = cenario();
  const [dono, cotista, visitante] = jogo.jogadores.map((_, i) => contexto(i));
  jogo.turno!.jogadorId = visitante.jogador.id;
  jogo.configuracao!.impostos = { padrao: 0, transacoes: { BENEFICIO_SOCIAL: 10 } };
  jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0, jogadorId: null }));
  Object.assign(jogo.titulos[1], {
    tituloBaseId: 9, taxaCentavos: 1_000, repasse: .2, jogadorId: comDono ? dono.jogador.id : null,
    cotas: comDono ? { [dono.jogador.id]: 750, [cotista.jogador.id]: 250 } : undefined,
  });

  rolar(visitante, [1, 2]);

  expect(visitante.carteira.posicao).toBe(3);
  const valor = comDono ? 800 : 1_000;
  expect(visitante.carteira.extrato).toMatchObject([
    { motivo: "Benefício social", valorCentavos: valor },
    { motivo: "Imposto · Benefício social", valorCentavos: valor / 10 },
  ]);
  expect(dono.carteira.extrato?.map(({ valorCentavos }) => valorCentavos) ?? []).toEqual(comDono ? [150, 15] : []);
  expect(cotista.carteira.extrato?.map(({ valorCentavos }) => valorCentavos) ?? []).toEqual(comDono ? [50, 5] : []);
});

it("usa o valor e o repasse do Banco Privado também nas partidas antigas", () => {
  const { jogo, contexto } = cenario();
  const dono = contexto(0);
  const visitante = contexto(1);
  delete jogo.turno;
  visitante.carteira.dado = 1;
  Object.assign(jogo.titulos[1], { tituloBaseId: 9, taxaCentavos: 500, repasse: .2 });

  executarAcao(jogo, visitante.jogador, { tipo: "DADO" });

  expect(visitante.carteira.extrato).toMatchObject([{ motivo: "Benefício social", valorCentavos: 400 }]);
  expect(dono.carteira.extrato).toMatchObject([{ motivo: "Participação no benefício social", valorCentavos: 100 }]);
});

it("aplica o bônus do Início e o benefício social votados aos próximos créditos", () => {
  const { jogo, contexto } = cenario();
  const [proponente, eleitor, visitante] = jogo.jogadores.map((_, i) => contexto(i));
  jogo.turno!.jogadorId = visitante.jogador.id;
  jogo.configuracao!.impostos = { padrao: 0, transacoes: { BONUS_INICIO: 10, BENEFICIO_SOCIAL: 20 } };
  jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
  Object.assign(jogo.titulos[0], { tituloBaseId: 1004 });
  Object.assign(jogo.titulos[1], { tituloBaseId: 11, jogadorId: null });
  const bancoPrivado = jogo.titulos[3];
  Object.assign(bancoPrivado, { tituloBaseId: 9, cotas: { 2: 500, 3: 500 } });
  const propor = (regra: Parameters<typeof proporVoto>[3]) => proporVoto(proponente, "REGRA", undefined, regra);
  propor({ tipo: "NUMERO", campo: "bonusInicioCentavos", valor: 1_000 });
  propor({ tipo: "TITULO", tituloId: bancoPrivado.id, campo: "taxaCentavos", valor: 100 });
  propor({ tipo: "TITULO", tituloId: bancoPrivado.id, campo: "repasse", valor: 30 });
  expect(jogo.votos?.map(({ anterior }) => anterior?.valor)).toEqual([20_000, 5_000, 15]);
  expect(jogo.configuracao!.bonusInicioCentavos).toBe(20_000);
  expect(bancoPrivado.taxaCentavos).toBeUndefined();
  expect(bancoPrivado.repasse).toBeUndefined();
  for (const voto of jogo.votos!) votar(eleitor, voto.id, true);

  rolar(visitante, [1, 2]);

  expect(visitante.carteira.extrato).toMatchObject([
    { motivo: "Passagem pelo Início", valorCentavos: 1_000 },
    { motivo: "Imposto · Passagem pelo Início", valorCentavos: 100 },
    { motivo: "Benefício social", valorCentavos: 70 },
    { motivo: "Imposto · Benefício social", valorCentavos: 14 },
  ]);
  expect([proponente, eleitor].map(({ carteira }) => carteira.extrato?.map(({ valorCentavos }) => valorCentavos))).toEqual([[15, 3], [15, 3]]);
  expect(validarConfiguracao({ bonusInicioCentavos: 0 }, 1).bonusInicioCentavos).toBe(0);
  expect(() => propor({ tipo: "NUMERO", campo: "bonusInicioCentavos", valor: -.01 })).toThrow("inteiro");
});

it("rateia a cobertura entre os cotistas atuais da emissora e preserva o aluguel de cada credor", () => {
  const { jogo, contexto } = cenario();
  jogo.jogadores.push({ ...jogo.jogadores[0], id: 5, nome: "Dani" }, { ...jogo.jogadores[0], id: 6, nome: "Eli" });
  const [vendedor, cotista, locador, visitante, outroLocador] = jogo.jogadores.map((_, i) => contexto(i));
  jogo.configuracao!.impostos = { padrao: 0 };
  jogo.turno!.jogadorId = visitante.jogador.id;
  jogo.titulos = jogo.titulos.slice(0, 5).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
  const titulo = jogo.titulos[3];
  const companhia = jogo.titulos[4];
  Object.assign(titulo, { valorCentavos: 50, jogadorId: locador.jogador.id, cotas: { 4: 500, 6: 500 } });
  Object.assign(companhia, { tituloBaseId: 1, jogadorId: vendedor.jogador.id, cotas: { 2: 600, 3: 400 } });
  const oferta = { lado: "VENDA", produto: "SEGURO", companhiaId: companhia.id, quantidade: 1,
    precoCentavos: 100, adicional: 3 } as const;
  publicarOrdem(vendedor, oferta);
  negociar(visitante, jogo.ordens![0].id);
  expect(consultarPartida(jogo, cotista.jogador).seguros).toMatchObject([{ companhiaId: companhia.id }]);

  publicarOrdem(vendedor, { lado: "VENDA", produto: "COTA", tituloId: companhia.id, quantidade: 200, precoCentavos: 1 });
  negociar(cotista, jogo.ordens![0].id, 200);
  expect(companhia.cotas).toEqual({ 2: 400, 3: 600 });
  rolar(visitante, [1, 2]);

  const pagamentos = [vendedor, cotista, visitante].map(({ carteira }) => carteira.extrato!
    .filter(({ motivo }) => motivo === "Cobertura de aluguel" || motivo === "Aluguel"));
  expect(pagamentos.map((itens) => itens.reduce((total, { valorCentavos }) => total + valorCentavos, 0))).toEqual([1, 2, 2]);
  expect([locador, outroLocador].map(({ jogador }) => pagamentos.flat().filter((item) => item.contraparte === jogador.id)
    .reduce((total, { valorCentavos }) => total + valorCentavos, 0))).toEqual([3, 2]);
  expect(jogo.seguros).toHaveLength(0);
});

describe("compra de companhia e serviços no balcão", () => {
  it("permite acumular compras em dívida em partidas salvas sem a opção e permite desativar por voto", () => {
    const { jogo, contexto } = cenario();
    const [comprador, outro] = jogo.jogadores.map((_, i) => contexto(i));
    const primeira = jogo.titulos[4];
    const segunda = jogo.titulos[3];
    const terceira = jogo.titulos[2];
    for (const titulo of [primeira, segunda, terceira]) {
      Object.assign(titulo, { tituloBaseId: 5, jogadorId: null, cotas: undefined, valorCentavos: 100_000 });
    }
    terceira.valorCentavos = 200_000;
    jogo.configuracao!.impostos = { padrao: 0 };
    comprador.carteira.posicao = 4;
    cobrar(comprador, null, 140_000, "Dívida anterior", false);
    const comprar = (titulo: Titulo) => executarAvancado(comprador, { tipo: "COMPRAR_TITULO", tituloId: titulo.id });

    expect(validarConfiguracao(undefined, 0).comprarComDividas).toBe(true);
    delete jogo.configuracao!.comprarComDividas;
    comprar(primeira);
    comprador.carteira.posicao = 3;
    comprar(segunda);
    expect([primeira.jogadorId, segunda.jogadorId]).toEqual([comprador.jogador.id, comprador.jogador.id]);
    expect(comprador.carteira.saldoCentavos).toBe(150_000);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(340_000);

    aplicarJuros(comprador.carteira, comprador.agora, 0.01, "RODADA", jogo);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(343_400);
    comprador.carteira.posicao = 2;
    expect(() => comprar(terceira)).toThrow("saldo insuficiente");
    expect(terceira.jogadorId).toBeNull();

    terceira.valorCentavos = 100_000;
    proporVoto(comprador, "REGRA", undefined, { tipo: "OPCAO", campo: "comprarComDividas", valor: false });
    expect(jogo.votos![0].anterior).toMatchObject({ valor: true });
    votar(outro, jogo.votos![0].id, true);
    expect(jogo.configuracao?.comprarComDividas).toBe(false);
    expect(() => comprar(terceira)).toThrow("saldo insuficiente");
  });

  it("financia compras acima do caixa e permite ajustar o custo da dívida por voto", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const [comprador, outro] = jogo.jogadores.map((_, i) => contexto(i));
    const titulo = jogo.titulos[4];
    Object.assign(titulo, { tituloBaseId: 5, jogadorId: null, valorCentavos: 200_000 });
    Object.assign(jogo.configuracao!, { comprarComDividas: false, impostos: { padrao: 0 } });
    comprador.carteira.posicao = 4;
    cobrar(comprador, null, 140_000, "Dívida anterior", false);
    executarAvancado(comprador, { tipo: "COMPRAR_TITULO", tituloId: titulo.id });
    expect(titulo.jogadorId).toBe(comprador.jogador.id);
    expect(saldoDisponivel(comprador)).toBe(150_000);
    expect(comprador.carteira.dividas[0].valorCentavos).toBe(340_000);
    expect(() => pagar(comprador, null, 340_000)).toThrow("saldo insuficiente");

    const antes = economia(jogo).juros;
    proporVoto(comprador, "REGRA", undefined, { tipo: "NUMERO", campo: "ajusteJurosPercentual", valor: 1.5 });
    votar(outro, jogo.votos![0].id, true);
    expect(economia(jogo).juros).toBeCloseTo(antes + .015);
    aplicarJuros(comprador.carteira, comprador.agora, economia(jogo).juros, "RODADA", jogo);
    expect(comprador.carteira.dividas[0].valorCentavos).toBeGreaterThan(345_000);
  });

  it("permite comprar o título da última visita após encerrar e impede a compra repetida", () => {
    const { jogo, contexto } = cenario();
    const [primeiro, proximo] = jogo.jogadores.map((_, i) => contexto(i));
    const titulo = jogo.titulos[4];
    Object.assign(titulo, { tituloBaseId: 3, jogadorId: null });
    primeiro.jogador.partida!.posicao = proximo.jogador.partida!.posicao = 4;
    jogo.turno!.fase = "ENCERRAR";
    encerrarTurno(primeiro);
    const compra = { tipo: "COMPRAR_TITULO", tituloId: titulo.id } as const;
    expect(negocios(jogo, primeiro.jogador).acoesDaVisita).toMatchObject({ tituloId: titulo.id, precoTituloCentavos: 20_000 });
    executarAvancado(primeiro, compra);
    expect(titulo.cotas).toEqual({ 2: 1000 });
    expect(() => executarAvancado(proximo, compra)).toThrow("título indisponível");
    expect(negocios(jogo, proximo.jogador).acoesDaVisita?.precoTituloCentavos).toBeUndefined();
  });

  it("atualiza a última visita quando outro jogador compra e fecha o balcão assim que ele lança os dados", () => {
    const { jogo, contexto } = cenario();
    const [visitante, proximo] = jogo.jogadores.map((_, i) => contexto(i));
    const titulo = jogo.titulos[4];
    Object.assign(titulo, { tituloBaseId: 6, nivel: 2, jogadorId: null });
    visitante.jogador.partida!.posicao = proximo.jogador.partida!.posicao = 4;
    jogo.turno!.fase = "ENCERRAR";
    encerrarTurno(visitante);
    executarAvancado(proximo, { tipo: "COMPRAR_TITULO", tituloId: titulo.id });
    expect(() => executarAvancado(visitante, { tipo: "COMPRAR_TITULO", tituloId: titulo.id })).toThrow("título indisponível");
    expect(negocios(jogo, visitante.jogador).acoesDaVisita).toEqual({ tituloId: titulo.id, balcao: "DEFESA", precoTituloCentavos: undefined });
    const cidade = jogo.titulos[1];
    const defesa = { tipo: "COMPRAR_SERVICO_BALCAO", produto: "DEFESA", companhiaId: titulo.id, tituloId: cidade.id, quantidade: 1 } as const;
    executarAvancado(visitante, defesa);
    expect(cidade.defesasPorNivel).toEqual([0, 1, 0, 0, 0]);
    rolar(proximo, [1, 2]);
    expect(negocios(jogo, visitante.jogador).acoesDaVisita).toBeUndefined();
    expect(() => executarAvancado(visitante, defesa)).toThrow("balcão indisponível");
  });

  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9])("oferece a compra da companhia-base %s ao visitante", (tituloBaseId) => {
    const { jogo, contexto } = cenario();
    const visitante = contexto(0);
    const companhia = jogo.titulos[4];
    Object.assign(companhia, { tituloBaseId, jogadorId: null });
    visitante.jogador.partida!.posicao = 4;
    jogo.turno!.fase = "CAMINHO";
    expect(() => executarAvancado(visitante, { tipo: "COMPRAR_TITULO" })).toThrow("título indisponível");
    jogo.turno!.fase = "ENCERRAR";
    executarAvancado(visitante, { tipo: "COMPRAR_TITULO" });
    expect(companhia).toMatchObject({ jogadorId: visitante.jogador.id, cotas: { [visitante.jogador.id]: 1000 } });
  });

  it("contrata obra e demolição no nível da construtora e preserva o teto e os repasses", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const fornecedor = contexto(1).jogador.id;
    const material = contexto(2).jogador.id;
    const cidade = jogo.titulos[1];
    const empresa = jogo.titulos[4];
    Object.assign(empresa, { tituloBaseId: 4, jogadorId: fornecedor, nivel: 2, taxaCentavos: 2_000, repasse: .25,
      materialId: jogo.titulos[5].id });
    Object.assign(jogo.titulos[5], { tituloBaseId: 5, jogadorId: material, nivel: 2 });
    jogo.configuracao!.impostos = { padrao: 0 };
    const compra = { tipo: "COMPRAR_SERVICO_BALCAO", companhiaId: empresa.id, produto: "CASA", tituloId: cidade.id, quantidade: 2 } as const;
    expect(() => executarAvancado(comprador, compra)).toThrow("balcão indisponível");
    comprador.jogador.partida!.posicao = 4;
    jogo.turno!.fase = "ENCERRAR";
    executarAvancado(comprador, compra);
    expect(jogo.ordens ?? []).toHaveLength(0);
    expect(contagemCasas(cidade)).toEqual([0, 2, 0, 0, 0]);
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: fornecedor, valorCentavos: 6_000 },
      { credorId: material, valorCentavos: 2_000 },
    ]);

    const taxas = economia(jogo);
    const revenda = corrigir(1_600, taxas);
    executarAvancado(comprador, { ...compra, produto: "DEMOLICAO", quantidade: 1 });
    expect(contagemCasas(cidade)).toEqual([0, 1, 0, 0, 0]);
    expect(comprador.carteira.extrato).toContainEqual(expect.objectContaining({ motivo: "Revenda de casa usada", valorCentavos: revenda }));
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: fornecedor, valorCentavos: 6_000 + Math.floor(revenda * .2) },
      { credorId: material, valorCentavos: 2_000 },
    ]);
  });

  it("vende defesa e ataque sem ofertas; a permissão conserva o emissor e o nível", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const vendedorId = contexto(1).jogador.id;
    const companhia = jogo.titulos[4];
    const cidade = jogo.titulos[1];
    const alvo = jogo.titulos[2];
    alvo.jogadorId = vendedorId;
    Object.assign(companhia, { tituloBaseId: 6, nivel: 4, taxaCentavos: 300, jogadorId: vendedorId });
    comprador.jogador.partida!.posicao = 4;
    executarAvancado(comprador, { tipo: "COMPRAR_SERVICO_BALCAO", companhiaId: companhia.id, produto: "DEFESA",
      tituloId: cidade.id, quantidade: 3 });
    expect(cidade.defesasPorNivel).toEqual([0, 0, 0, 3, 0]);
    Object.assign(companhia, { tituloBaseId: 7, nivel: 2 });
    executarAvancado(comprador, { tipo: "COMPRAR_SERVICO_BALCAO", companhiaId: companhia.id, produto: "ATAQUE", quantidade: 2 });
    expect(comprador.carteira.ataques).toEqual([{ vendedorId, nivel: 2 }, { vendedorId, nivel: 2 }]);
    alvo.casas = 1;
    expect(() => executarAvancado(comprador, { tipo: "ATACAR", tituloId: alvo.id, permissao: 0, vendedorId, nivel: 2 }))
      .toThrow("vendida pelo proprietário");
    expect(comprador.carteira.ataques).toHaveLength(2);
  });

  it("guarda dados e passagens comprados no balcão e mantém a categoria emitida", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const empresa = jogo.titulos[4];
    Object.assign(empresa, { tituloBaseId: 3, faces: 8, taxaCentavos: 1_500, jogadorId: contexto(1).jogador.id });
    comprador.jogador.partida!.posicao = 4;
    comprador.carteira.dadosAlugados = [16];
    jogo.turno!.fase = "ENCERRAR";
    executarAvancado(comprador, { tipo: "ALUGAR_DADO" });
    expect(comprador.carteira.dadosAlugados).toEqual([16, 8]);
    expect(() => executarAvancado(comprador, { tipo: "ALUGAR_DADO" })).toThrow("uma vez por visita");

    Object.assign(empresa, { tituloBaseId: 8, taxaCentavos: 2_500 });
    jogo.titulos[5].tituloBaseId = 8;
    executarAvancado(comprador, { tipo: "COMPRAR_PASSAGEM_BALCAO", companhiaId: empresa.id, categoria: 3 });
    expect(comprador.carteira.bilhetes).toEqual([{ categoria: 3, companhiaId: empresa.id }]);
    executarAvancado(comprador, { tipo: "USAR_PASSAGEM", tituloId: jogo.titulos[5].id, passagem: 0 });
    expect(comprador.jogador.partida!.posicao).toBe(5);
    expect(comprador.carteira.ofertasUsadas).toBe(false);
    expect(comprador.carteira.bilhetes).toEqual([]);
  });

  it("divide os serviços do próprio controlador entre cotistas e Materiais com abatimento", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const cotista = contexto(1);
    const material = contexto(2);
    const empresa = jogo.titulos[4];
    const cidade = jogo.titulos[1];
    jogo.turno!.jogadorId = cotista.jogador.id;
    jogo.configuracao!.impostos = { padrao: 0 };
    Object.assign(empresa, { tituloBaseId: 7, jogadorId: 2, nivel: 2, taxaCentavos: 200, repasse: .5,
      cotas: { 2: 100, 3: 900 }, materialId: jogo.titulos[5].id });
    Object.assign(jogo.titulos[5], { tituloBaseId: 5, jogadorId: material.jogador.id, nivel: 2 });
    const pedido = { tipo: "COMPRAR_DO_BANCO", companhiaId: empresa.id, quantidade: 2 } as const;

    jogo.configuracao!.cotasParaBalcao = 0;
    expect(() => executarAvancado(cotista, { ...pedido, produto: "ATAQUE" })).toThrow("cotas suficientes");
    executarAvancado(comprador, { ...pedido, produto: "ATAQUE" });
    expect(comprador.carteira.ataques).toEqual([{ vendedorId: null, nivel: 2 }, { vendedorId: null, nivel: 2 }]);
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: cotista.jogador.id, valorCentavos: 180 }, { credorId: material.jogador.id, valorCentavos: 200 },
    ]);

    Object.assign(empresa, { tituloBaseId: 6 });
    executarAvancado(comprador, { ...pedido, produto: "DEFESA", tituloId: cidade.id });
    expect(cidade.defesasPorNivel).toEqual([0, 2, 0, 0, 0]);

    Object.assign(empresa, { tituloBaseId: 4 });
    executarAvancado(comprador, { tipo: "CONSTRUIR", tituloId: cidade.id, nivel: 2, quantidade: 2 });
    expect(contagemCasas(cidade)).toEqual([0, 2, 0, 0, 0]);
    executarAvancado(comprador, { ...pedido, produto: "DEMOLICAO", tituloId: cidade.id });
    expect(contagemCasas(cidade)).toEqual([0, 0, 0, 0, 0]);
    expect(comprador.carteira.dividas.map(({ credorId }) => credorId)).toEqual([cotista.jogador.id, material.jogador.id]);
  });

  it("libera a compra fora da vez no limite de cotas e mantém o pagamento ao fornecedor", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const cotista = contexto(1);
    const companhia = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 0 };
    Object.assign(companhia, { tituloBaseId: 7, jogadorId: dono.jogador.id, nivel: 2, taxaCentavos: 200,
      cotas: { [dono.jogador.id]: 901, [cotista.jogador.id]: 99 } });
    const pedido = { tipo: "COMPRAR_DO_BANCO", produto: "ATAQUE", companhiaId: companhia.id, quantidade: 1 } as const;
    expect(() => executarAvancado(cotista, pedido)).toThrow("cotas suficientes");
    companhia.cotas = { [dono.jogador.id]: 900, [cotista.jogador.id]: 100 };
    const saldoCotista = cotista.carteira.saldoCentavos;
    executarAvancado(cotista, pedido);
    expect(cotista.carteira.ataques).toEqual([{ vendedorId: dono.jogador.id, nivel: 2 }]);
    expect(cotista.carteira.dividas).toMatchObject([{ credorId: dono.jogador.id, valorCentavos: 180 }]);
    expect(saldoAposDividas(cotista)).toBe(saldoCotista - 180);
  });

  it("vende defesa ao controlador fora da agência e da sua vez mesmo com outro fornecedor", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const rival = contexto(1);
    const cidade = jogo.titulos[1];
    const agencia = jogo.titulos[4];
    Object.assign(agencia, { tituloBaseId: 6, jogadorId: dono.jogador.id, nivel: 3, taxaCentavos: 800,
      cotas: { [dono.jogador.id]: 100, [rival.jogador.id]: 900 } });
    Object.assign(jogo.titulos[5], { tituloBaseId: 6, jogadorId: rival.jogador.id, nivel: 3 });
    jogo.configuracao!.impostos = { padrao: 0, transacoes: { DEFESA: 10 } };
    jogo.turno!.jogadorId = rival.jogador.id;
    const saldo = dono.carteira.saldoCentavos;
    executarAcao(jogo, dono.jogador, { tipo: "DEFENDER", companhiaId: agencia.id, tituloId: cidade.id });
    expect(cidade.defesasPorNivel).toEqual([0, 0, 1, 0, 0]);
    expect(saldoAposDividas(dono)).toBe(saldo - 792);
    expect(dono.carteira.dividas).toMatchObject([
      { credorId: rival.jogador.id, valorCentavos: 720 },
      { credorId: null, valorCentavos: 72, impostosCentavos: 72 },
    ]);
  });

  it("restringe a construção avulsa por padrão e mantém a compra do dono fora do turno", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const visitante = contexto(1);
    const cidade = jogo.titulos[1];
    jogo.titulos[2].jogadorId = visitante.jogador.id;
    const construtora = jogo.titulos[4];
    delete jogo.configuracao!.bloquearCasasDoBancoPorCompanhia;
    Object.assign(construtora, { tituloBaseId: 4, jogadorId: dono.jogador.id, nivel: 2, taxaCentavos: 200 });
    const compra = { tipo: "COMPRAR_DO_BANCO", produto: "CASA", companhiaId: construtora.id, tituloId: cidade.id, quantidade: 2 } as const;
    const construir = { tipo: "CONSTRUIR", tituloId: jogo.titulos[2].id, nivel: 2 } as const;
    expect(validarConfiguracao(undefined, 3).bloquearCasasDoBancoPorCompanhia).toBe(true);
    jogo.turno!.jogadorId = visitante.jogador.id;
    expect(() => executarAvancado(visitante, { ...compra, tituloId: construir.tituloId })).toThrow("cotas suficientes");
    expect(() => executarAvancado(visitante, construir)).toThrow("mercado ou no balcão");
    executarAvancado(dono, compra);
    expect(contagemCasas(cidade)).toEqual([0, 2, 0, 0, 0]);
    executarAvancado(dono, { ...compra, produto: "DEMOLICAO", quantidade: 1 });
    expect(contagemCasas(cidade)).toEqual([0, 1, 0, 0, 0]);
    expect(dono.carteira.dividas.map(({ credorId }) => credorId)).toEqual([null]);
    expect(visitante.carteira.extrato ?? []).toHaveLength(0);

    proporVoto(dono, "REGRA", undefined, { tipo: "CASAS_DO_BANCO", valor: false });
    const proposta = jogo.votos![0];
    expect(proposta.anterior).toEqual({ tipo: "CASAS_DO_BANCO", valor: true });
    votar(visitante, proposta.id, true);
    expect(jogo.configuracao?.bloquearCasasDoBancoPorCompanhia).toBe(false);
    executarAvancado(visitante, construir);
    expect(contagemCasas(jogo.titulos[2])).toEqual([0, 1, 0, 0, 0]);
  });

  it("usa a tarifa da construtora ou do nível como referência de obras sem incorporar o valor do imóvel", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const vendedor = contexto(1);
    const outra = contexto(2);
    const cidade = jogo.titulos[1];
    const [primeira, segunda] = jogo.titulos.slice(4);
    comprador.carteira.saldoCentavos *= 2;
    vendedor.carteira.saldoCentavos *= 2;
    outra.carteira.saldoCentavos *= 2;
    Object.assign(primeira, { tituloBaseId: 4, jogadorId: vendedor.jogador.id, nivel: 2, taxaCentavos: 300 });
    Object.assign(segunda, { tituloBaseId: 4, jogadorId: outra.jogador.id, nivel: 2, taxaCentavos: 500 });
    const compra = { produto: "CASA", lado: "COMPRA", quantidade: 1, nivelCasa: 2, tituloId: cidade.id, precoCentavos: 200 } as const;
    publicarOrdem(comprador, { ...compra, acompanharReferencia: true });
    publicarOrdem(comprador, { ...compra, companhiaId: primeira.id });
    publicarOrdem(vendedor, { produto: "CASA", lado: "VENDA", companhiaId: primeira.id, quantidade: 1, precoCentavos: 700 });
    cidade.valorCentavos *= 2;
    expect(negocios(jogo, comprador.jogador).ordens).toMatchObject([
      { precoReferenciaCentavos: 800, precoAtualCentavos: 400, proporcaoReferencia: .5, acompanharReferencia: true },
      { precoReferenciaCentavos: 600, precoAtualCentavos: 400 },
      { precoReferenciaCentavos: 600, precoAtualCentavos: 1_400 },
    ]);
    primeira.taxaCentavos = 700;
    expect(negocios(jogo, comprador.jogador).ordens![0]).toMatchObject({ precoReferenciaCentavos: 1_200, precoAtualCentavos: 600 });
  });

  it("permite comprar dados e passagens próprias de qualquer casa e verifica saldo com impostos", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const empresa = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 20 };
    Object.assign(empresa, { tituloBaseId: 3, jogadorId: 2, faces: 16, taxaCentavos: 150, cotas: { 2: 600, 3: 400 } });
    comprador.carteira.ofertasUsadas = true;
    comprador.carteira.saldoCentavos = 1;
    const pedido = { tipo: "COMPRAR_DO_BANCO", companhiaId: empresa.id } as const;
    expect(() => executarAvancado(comprador, { ...pedido, produto: "DADO" })).toThrow("saldo insuficiente");
    expect(comprador.carteira.dadosAlugados).toBeUndefined();
    expect(comprador.carteira.dividas).toHaveLength(0);
    comprador.carteira.saldoCentavos = 150_000;
    executarAvancado(comprador, { ...pedido, produto: "DADO" });
    expect(comprador.carteira.dadosAlugados).toEqual([16]);
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: 3, valorCentavos: 60 }, { credorId: null, valorCentavos: 12, impostosCentavos: 12 },
    ]);

    Object.assign(empresa, { tituloBaseId: 8 });
    jogo.turno!.jogadorId = contexto(1).jogador.id;
    expect(() => executarAvancado(comprador, { ...pedido, produto: "VOO", categoria: 1 })).toThrow("outro aeroporto");
    const cotacao = negocios(jogo, comprador.jogador).tarifasPassagem?.[empresa.id]?.[3];
    expect(cotacao).toEqual({ precoCentavos: 375, impostoCentavos: 30, parcelaPropriaCentavos: 225, totalCentavos: 180 });
    const saldoAnterior = saldoDisponivel(comprador);
    executarAvancado(comprador, { ...pedido, produto: "VOO", categoria: 3 });
    expect(saldoDisponivel(comprador)).toBe(saldoAnterior - cotacao!.totalCentavos);
    expect(comprador.carteira.bilhetes).toEqual([{ companhiaId: empresa.id, categoria: 3 }]);
    expect(comprador.carteira.dividas.map(({ credorId }) => credorId)).toEqual([3, null]);
    expect(() => executarAvancado(comprador, { tipo: "USAR_PASSAGEM", tituloId: empresa.id, passagem: 0 })).toThrow();
    jogo.turno!.jogadorId = comprador.jogador.id;
    executarAvancado(comprador, { tipo: "USAR_PASSAGEM", tituloId: empresa.id, passagem: 0 });
    expect(jogo.turno).toMatchObject({ fase: "ENCERRAR", vooUsado: true });
    expect(comprador.carteira.posicao).toBe(4);
  });

  it("permite financiar dados, passagens e impostos fora da visita", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const comprador = contexto(0);
    const empresa = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 20 };
    Object.assign(empresa, { tituloBaseId: 3, jogadorId: 2, faces: 16, taxaCentavos: 150, cotas: { 2: 600, 3: 400 } });
    comprador.carteira.ofertasUsadas = true;
    comprador.carteira.saldoCentavos = 1;
    const pedido = { tipo: "COMPRAR_DO_BANCO", companhiaId: empresa.id } as const;
    executarAvancado(comprador, { ...pedido, produto: "DADO" });
    expect(comprador.carteira.dadosAlugados).toEqual([16]);
    expect(comprador.carteira.saldoCentavos).toBe(1);
    expect(comprador.carteira.dividas).toMatchObject([
      { credorId: 3, valorCentavos: 40 }, { credorId: null, valorCentavos: 8, impostosCentavos: 8 },
    ]);

    comprador.carteira.saldoCentavos = 150_000;
    Object.assign(empresa, { tituloBaseId: 8 });
    jogo.turno!.jogadorId = contexto(1).jogador.id;
    expect(() => executarAvancado(comprador, { ...pedido, produto: "VOO", categoria: 1 })).toThrow("outro aeroporto");
    const cotacao = negocios(jogo, comprador.jogador).tarifasPassagem?.[empresa.id]?.[3];
    expect(cotacao).toEqual({ precoCentavos: 375, impostoCentavos: 30, parcelaPropriaCentavos: 225, totalCentavos: 180 });
    const saldoAnterior = saldoAposDividas(comprador);
    executarAvancado(comprador, { ...pedido, produto: "VOO", categoria: 3 });
    expect(saldoAposDividas(comprador)).toBe(saldoAnterior - cotacao!.totalCentavos);
    expect(comprador.carteira.bilhetes).toEqual([{ companhiaId: empresa.id, categoria: 3 }]);
    expect(comprador.carteira.dividas.map(({ credorId }) => credorId)).toEqual([3, null]);
    expect(() => executarAvancado(comprador, { tipo: "USAR_PASSAGEM", tituloId: empresa.id, passagem: 0 })).toThrow();
    jogo.turno!.jogadorId = comprador.jogador.id;
    executarAvancado(comprador, { tipo: "USAR_PASSAGEM", tituloId: empresa.id, passagem: 0 });
    expect(jogo.turno).toMatchObject({ fase: "ENCERRAR", vooUsado: true });
    expect(comprador.carteira.posicao).toBe(4);
  });

  it("mostra o total do balcão com imposto e abatimento antes de comprar uma passagem", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const empresa = jogo.titulos[4];
    jogo.configuracao!.impostos = { transacoes: { VOO_BALCAO: 20 } };
    Object.assign(empresa, { tituloBaseId: 8, jogadorId: 3, taxaCentavos: 1_000, cotas: { 2: 200, 3: 800 } });
    for (const [i] of jogo.jogadores.entries()) contexto(i).carteira.saldoCentavos = 1_000;
    comprador.carteira.posicao = 4;
    expect(negocios(jogo, comprador.jogador).acoesDaVisita?.balcao).toBe("AVIACAO");
    const cotacao = negocios(jogo, comprador.jogador).tarifasPassagem?.[empresa.id]?.[2];
    expect(cotacao).toEqual({ precoCentavos: 175, parcelaPropriaCentavos: 35, impostoCentavos: 28, totalCentavos: 168 });
    comprador.carteira.saldoCentavos = 167;
    const compra = { tipo: "COMPRAR_PASSAGEM_BALCAO", companhiaId: empresa.id, categoria: 2 } as const;
    expect(() => executarAvancado(comprador, compra)).toThrow("saldo insuficiente");
    comprador.carteira.saldoCentavos = 168;
    executarAvancado(comprador, compra);
    expect(saldoDisponivel(comprador)).toBe(0);
    expect(comprador.carteira.extrato).toMatchObject([{ tipo: "COBRANCA", valorCentavos: 140 }, { tipo: "IMPOSTO", valorCentavos: 28 }]);
  });

  it("mostra o total do balcão com imposto e abatimento antes de comprar uma passagem com financiamento", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const comprador = contexto(0);
    const empresa = jogo.titulos[4];
    jogo.configuracao!.impostos = { transacoes: { VOO_BALCAO: 20 } };
    Object.assign(empresa, { tituloBaseId: 8, jogadorId: 3, taxaCentavos: 1_000, cotas: { 2: 200, 3: 800 } });
    for (const [i] of jogo.jogadores.entries()) contexto(i).carteira.saldoCentavos = 1_000;
    comprador.carteira.posicao = 4;
    expect(negocios(jogo, comprador.jogador).acoesDaVisita?.balcao).toBe("AVIACAO");
    const cotacao = negocios(jogo, comprador.jogador).tarifasPassagem?.[empresa.id]?.[2];
    expect(cotacao).toEqual({ precoCentavos: 175, parcelaPropriaCentavos: 35, impostoCentavos: 28, totalCentavos: 168 });
    comprador.carteira.saldoCentavos = 167;
    const compra = { tipo: "COMPRAR_PASSAGEM_BALCAO", companhiaId: empresa.id, categoria: 2 } as const;
    executarAvancado(comprador, compra);
    expect(saldoAposDividas(comprador)).toBe(-1);
    expect(comprador.carteira.extrato).toMatchObject([{ tipo: "COBRANCA", valorCentavos: 140 }, { tipo: "IMPOSTO", valorCentavos: 28 }]);
  });

  it("cota e cobra passagens no mercado com o mesmo adicional unitário e mostra a tarifa obrigatória", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const vendedor = contexto(1);
    const empresa = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 0 };
    Object.assign(empresa, { tituloBaseId: 8, jogadorId: vendedor.jogador.id, taxaCentavos: 100 });
    const oferta = { produto: "VOO", lado: "VENDA", companhiaId: empresa.id, quantidade: 3, precoCentavos: 101 } as const;
    publicarOrdem(vendedor, { ...oferta, categoriaVoo: 2 });
    const ordem = () => negocios(jogo, comprador.jogador).ordens![0];
    expect(ordem()).toMatchObject({ precoAtualCentavos: 176.75, precoReferenciaCentavos: 175 });
    const saldo = comprador.carteira.saldoCentavos;
    negociar(comprador, ordem().id, 3);
    expect(saldoAposDividas(comprador)).toBe(saldo - 530);
    expect(comprador.carteira.bilhetes?.map(({ categoria }) => categoria)).toEqual([2, 2, 2]);
    const indiceAposCompra = economia(jogo).indice;
    publicarOrdem(vendedor, { ...oferta, categoriaVoo: 3, acompanharReferencia: true });
    expect(ordem()).toMatchObject({ precoReferenciaCentavos: 250 });
    expect(ordem().precoAtualCentavos).toBeCloseTo(101 * indiceAposCompra * 2.5);
    cancelarOrdem(vendedor, ordem().id);
    jogo.titulos[5].tituloBaseId = 8;
    comprador.carteira.posicao = 4;
    publicarOrdem(vendedor, { ...oferta, categoriaVoo: 1 });
    expect(ordem()).toMatchObject({ precoReferenciaCentavos: 100, precoNoBalcaoCentavos: 100 });
    expect(ordem().precoAtualCentavos).toBeCloseTo(101 * indiceAposCompra);
    negociar(comprador, ordem().id, 1);
    expect(saldoAposDividas(comprador)).toBe(saldo - 630);
  });

  it("usa o mesmo índice com juros pendentes na cotação e na cobrança das passagens", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const comprador = contexto(1);
    const devedor = contexto(2);
    const aeroporto = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.configuracao!.periodicidadeJuros = "MINUTO";
    Object.assign(aeroporto, { tituloBaseId: 8, jogadorId: dono.jogador.id, taxaCentavos: 2_000 });
    devedor.carteira.dividas.push({ credorId: null, valorCentavos: 100_000, atualizadoEm: devedor.agora - 40 * 60_000 });

    const cotacao = negocios(jogo, dono.jogador).tarifasPassagem?.[aeroporto.id]?.[3];
    expect(cotacao!.totalCentavos).toBeLessThan(5_000);
    const saldoDono = dono.carteira.saldoCentavos;
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", produto: "VOO", categoria: 3, companhiaId: aeroporto.id });
    expect(saldoAposDividas(dono)).toBe(saldoDono - cotacao!.totalCentavos);

    publicarOrdem(dono, { produto: "VOO", lado: "VENDA", categoriaVoo: 3, companhiaId: aeroporto.id, quantidade: 1, precoCentavos: 2_000 });
    const ordem = negocios(jogo, comprador.jogador).ordens![0];
    const saldoComprador = comprador.carteira.saldoCentavos;
    negociar(comprador, ordem.id);
    expect(saldoAposDividas(comprador)).toBe(saldoComprador - Math.round(ordem.precoAtualCentavos!));
  });

  it("usa o índice exibido nas compras diretas de dados e seguro com juros pendentes", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    const outro = contexto(1);
    const devedor = contexto(2);
    const [distribuidora, seguradora] = jogo.titulos.slice(4);
    jogo.turno!.jogadorId = outro.jogador.id;
    jogo.configuracao!.periodicidadeJuros = "MINUTO";
    jogo.configuracao!.impostos = { padrao: 0 };
    devedor.carteira.dividas.push({ credorId: null, valorCentavos: 100_000, atualizadoEm: devedor.agora - 40 * 60_000 });
    Object.assign(distribuidora, { tituloBaseId: 3, jogadorId: dono.jogador.id, taxaCentavos: 2_000, faces: 16 });
    Object.assign(seguradora, { tituloBaseId: 1, jogadorId: dono.jogador.id, taxaCentavos: 4_000 });

    const cotar = (tarifa: number) => Math.round(tarifa * negocios(jogo, dono.jogador).economia!.indice);
    const saldo = dono.carteira.saldoCentavos;
    const dados = cotar(2_000);
    expect(dados).toBeLessThan(corrigir(2_000, economia(jogo)));
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", companhiaId: distribuidora.id, produto: "DADO" });
    expect(dono.carteira.dadosAlugados).toEqual([16]);
    expect(saldoAposDividas(dono)).toBe(saldo - dados);

    const premio = cotar(4_000);
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", companhiaId: seguradora.id, produto: "SEGURO" });
    expect(jogo.seguros?.[0]).toMatchObject({ seguradoraId: null, premioCentavos: premio, coberturaCentavos: premio * 5 });
    expect(saldoAposDividas(dono)).toBe(saldo - dados - premio);
    expect(devedor.carteira.extrato ?? []).toHaveLength(0);
  });

  it("vende direitos e seguro na visita com abatimento para o cotista comprador", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const companhia = jogo.titulos[4];
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.configuracao!.direitosMovimento = true;
    jogo.configuracao!.tarifaMaisUmCentavos = 100;
    comprador.carteira.posicao = 4;
    Object.assign(companhia, { tituloBaseId: 3, jogadorId: 3, taxaCentavos: 100, cotas: { 2: 400, 3: 600 } });
    executarAvancado(comprador, { tipo: "COMPRAR_DIREITO_BALCAO", companhiaId: companhia.id, produto: "MAIS_UM" });
    expect(comprador.carteira.direitosMovimento?.MAIS_UM).toBe(1);
    expect(comprador.carteira.dividas).toMatchObject([{ credorId: 3, valorCentavos: 60 }]);

    companhia.tituloBaseId = 1;
    executarAvancado(comprador, { tipo: "COMPRAR_SEGURO_BALCAO", companhiaId: companhia.id, modalidadeSeguro: "EXCEDENTE" });
    expect(jogo.seguros).toMatchObject([{ seguradoId: comprador.jogador.id, premioCentavos: 100, modalidadeSeguro: "EXCEDENTE" }]);
    expect(comprador.carteira.dividas).toMatchObject([{ credorId: 3, valorCentavos: 120 }]);
  });

  it.each([
    { modalidadeSeguro: undefined, tarifa: 100 },
    { modalidadeSeguro: "EXCEDENTE" as const, tarifa: 100 },
    { modalidadeSeguro: "EXCEDENTE" as const, tarifa: 5_000 },
  ])("reparte o prêmio e liquida a cobertura comprada do banco ($modalidadeSeguro, tarifa $tarifa)", ({ modalidadeSeguro, tarifa }) => {
    const { jogo, contexto } = cenario();
    const [segurado, primeiro, segundo] = jogo.jogadores.map((_, i) => contexto(i));
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.titulos = jogo.titulos.slice(0, 5).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
    const cidade = jogo.titulos[3];
    const empresa = jogo.titulos[4];
    Object.assign(cidade, { jogadorId: 3, cotas: { 3: 600, 4: 400 } });
    Object.assign(empresa, { tituloBaseId: 1, jogadorId: 2, taxaCentavos: tarifa, cotas: { 2: 600, 3: 400 } });
    const pedido = { tipo: "COMPRAR_DO_BANCO", companhiaId: empresa.id, produto: "SEGURO", modalidadeSeguro } as const;
    const referencia = tarifa * 5;
    const premioCotista = Math.round(tarifa * .4);
    executarAvancado(segurado, pedido);
    expect(jogo.seguros).toMatchObject([{ seguradoraId: null, premioCentavos: tarifa, coberturaCentavos: referencia, modalidadeSeguro }]);
    expect(segurado.carteira.dividas).toMatchObject([{ credorId: primeiro.jogador.id, valorCentavos: premioCotista }]);
    expect(() => executarAvancado(segurado, pedido)).toThrow("já há seguro ativo");

    const valorAluguel = aluguel(jogo, cidade, economia(jogo));
    const cobertura = modalidadeSeguro === "EXCEDENTE" ? Math.max(0, valorAluguel - referencia) : referencia;
    rolar(segurado, [1, 2]);
    expect(jogo.seguros).toHaveLength(0);
    const parcelaPrimeiro = Math.round(cobertura * .6);
    expect([primeiro, segundo].map(({ carteira }) => carteira.saldoCentavos)).toEqual([150_000 + parcelaPrimeiro, 150_000 + cobertura - parcelaPrimeiro]);
    expect(segurado.carteira.dividas.filter(({ credorId }) => credorId !== null)
      .reduce((total, { valorCentavos }) => total + valorCentavos, 0)).toBe(valorAluguel - cobertura + premioCotista);
  });
});

it("sorteia apenas cidades nas rodadas olímpicas e encerra o bônus ao fechar a rodada", () => {
  const { jogo, contexto } = cenario();
  jogo.configuracao = validarConfiguracao({ intervaloOlimpiadas: 2, bonusOlimpiadas: 50 }, 3);
  const precos = economia(jogo);
  jogo.turno = { ...jogo.turno!, jogadorId: contexto(2).jogador.id, fase: "ENCERRAR" };
  encerrarTurno(contexto(2));
  const evento = jogo.olimpiadas!;
  const sede = jogo.titulos.find(({ id }) => id === evento.tituloId)!;
  expect(evento).toMatchObject({ rodada: 2, bonus: 50 });
  expect(catalogo.get(sede.tituloBaseId)?.tipo).toBe("CIDADE");
  const aluguelBase = aluguel({ ...jogo, olimpiadas: undefined }, sede, precos, 1);
  expect(aluguel(jogo, sede, precos, 1)).toBe(aluguelBase * 1.5);
  jogo.turno = { ...jogo.turno!, jogadorId: contexto(2).jogador.id, fase: "ENCERRAR" };
  encerrarTurno(contexto(2));
  expect(jogo.olimpiadas).toBeUndefined();
  expect(aluguel(jogo, sede, precos, 1)).toBe(aluguelBase);
});

describe("mudanças de regras em votação", () => {
  it("aplica a mudança apenas com quórum e preserva configurações e dívidas anteriores", () => {
    const { jogo, contexto } = cenario();
    const { carteira } = contexto(0);
    const titulo = jogo.titulos[1];
    cobrar(contexto(0), null, 1000);
    const divida = { ...carteira.dividas[0] };
    const tabuleiro = jogo.configuracao!.quantidade;
    const mercado = economia(jogo);
    const antes = aluguel(jogo, titulo, mercado, 1);
    const novoValor = titulo.valorCentavos * 2;
    proporVoto(contexto(0), "REGRA", undefined, { tipo: "TITULO", tituloId: titulo.id, campo: "valorCentavos", valor: titulo.valorCentavos * 2 });
    const voto = jogo.votos![0];
    expect(voto).toMatchObject({ situacao: "ABERTO", anterior: { valor: titulo.valorCentavos } });
    expect(aluguel(jogo, titulo, economia(jogo), 1)).toBe(antes);
    votar(contexto(1), voto.id, true);
    expect(voto.situacao).toBe("APROVADO");
    expect(aluguel(jogo, titulo, economia(jogo), 1)).toBe(corrigir(novoValor / 10, mercado));
    expect(jogo.configuracao!.quantidade).toBe(tabuleiro);
    expect(carteira.dividas[0]).toEqual(divida);
  });

  it("valida alíquotas e inflação e aplica os impostos votados só depois da aprovação", () => {
    const { jogo, contexto } = cenario();
    const proponente = contexto(0);
    expect(() => proporVoto(proponente, "REGRA", undefined, { tipo: "NUMERO", campo: "metaInflacao", valor: Infinity })).toThrow();
    proporVoto(proponente, "REGRA", undefined, { tipo: "NUMERO", campo: "limiteInflacao", valor: 4 });
    expect(() => proporVoto(proponente, "REGRA", undefined, { tipo: "NUMERO", campo: "metaInflacao", valor: 5 }))
      .toThrow("proposta aberta");
    expect(() => proporVoto(proponente, "REGRA", undefined, { tipo: "IMPOSTOS", valor: { padrao: 101 } })).toThrow("taxa de imposto");
    proporVoto(proponente, "REGRA", undefined, { tipo: "IMPOSTOS", valor: {
      padrao: 3, companhias: { CONSTRUCAO: { transacoes: { CONSTRUCAO_MERCADO: { niveis: { 4: 0 } } } } },
    } });
    expect(taxaImposto(jogo)).toBeCloseTo(.015);
    votar(contexto(1), jogo.votos![1].id, true);
    expect(taxaImposto(jogo)).toBeCloseTo(.03);
    expect(taxaImposto(jogo, "CONSTRUCAO_MERCADO", { ...jogo.titulos[4], tituloBaseId: 4, nivel: 4 })).toBe(0);
    expect(jogo.configuracao?.limiteInflacao).toBe(8);
  });

  it("inicia os juros por minuto da aprovação, sem retroagir ao horário da dívida", () => {
    const { jogo, contexto } = cenario();
    const proponente = contexto(0);
    const eleitor = contexto(1);
    const divida = { credorId: null, valorCentavos: 100_000, atualizadoEm: eleitor.agora - 600_000 };
    proponente.carteira.dividas.push(divida);
    proporVoto(proponente, "REGRA", undefined, { tipo: "PERIODICIDADE", valor: "MINUTO" });
    votar(eleitor, jogo.votos![0].id, true);
    expect(jogo.configuracao?.periodicidadeJuros).toBe("MINUTO");
    expect(divida).toMatchObject({ valorCentavos: 100_000, atualizadoEm: eleitor.agora });
    jurosPorMinuto(jogo, proponente.carteira, eleitor.agora);
    expect(divida.valorCentavos).toBe(100_000);
    jurosPorMinuto(jogo, proponente.carteira, eleitor.agora + 60_000);
    expect(divida.valorCentavos).toBeGreaterThan(100_000);
  });
});

it("dá ao recém-chegado o saldo médio e sorteia títulos somente após aprovação unânime", () => {
  const { jogo, contexto } = cenario();
  contexto(0).carteira.saldoCentavos = 12_001;
  contexto(1).carteira.saldoCentavos = 30_001;
  contexto(2).carteira.saldoCentavos = 48_001;
  const ingressante: JogadorRecord = { id: 9, nome: "Dani", senhaHash: "", salt: "", jogoId: jogo.id };
  admitir(jogo, ingressante, contexto(0).agora);
  expect(ingressante.partida?.saldoCentavos).toBe(30_001);
  expect(jogo.turno?.jogadorId).toBe(2);
  jogo.titulos[1].cotas = { 2: 800, 9: 200 };
  executarAcao(jogo, contexto(3).jogador, { tipo: "PROPOR_DOACAO", jogadorId: 9, percentual: 50 });
  const voto = jogo.admissoes![0].voto!;
  expect(voto.aFavor).toEqual([]);
  expect(() => executarAcao(jogo, contexto(3).jogador, { tipo: "VOTAR_DOACAO", votoId: voto.id, aFavor: true })).toThrow("indisponível");
  for (const n of [0, 1]) executarAcao(jogo, contexto(n).jogador, { tipo: "VOTAR_DOACAO", votoId: voto.id, aFavor: true });
  expect(voto.situacao).toBe("ABERTO");
  expect(jogo.titulos.filter((titulo) => titulo.jogadorId === 9)).toHaveLength(0);
  executarAcao(jogo, contexto(2).jogador, { tipo: "VOTAR_DOACAO", votoId: voto.id, aFavor: true });
  expect(voto).toMatchObject({ situacao: "APROVADO", titulosDoados: 1 });
  expect(jogo.titulos.filter((titulo) => titulo.jogadorId === 9)).toMatchObject([{ cotas: { 9: 1000 } }]);
});

it("exige confirmação e distribui o patrimônio, as dívidas e os créditos de quem desiste", () => {
  const { jogo, contexto } = cenario();
  const [ana, bea, caio] = [contexto(0), contexto(1), contexto(2)];
  for (const jogador of [ana, caio]) jogador.carteira.saldoCentavos = 10_000;
  bea.carteira.saldoCentavos = 101;
  jogo.turno = { ...jogo.turno!, jogadorId: bea.jogador.id, fase: "CAMINHO" };
  jogo.titulos[1].jogadorId = bea.jogador.id;
  jogo.titulos[2].cotas = { 2: 600, 3: 400 };
  const companhia = jogo.titulos[4];
  Object.assign(companhia, { tituloBaseId: 1, jogadorId: bea.jogador.id });
  jogo.seguros = [{ id: 1, companhiaId: companhia.id, seguradoraId: 3, seguradoId: 4,
    premioCentavos: 100, coberturaCentavos: 1_000, aceita: true }];
  bea.carteira.dividas = [
    { credorId: null, valorCentavos: 101, naoReservadoCentavos: 41, impostosCentavos: 15, jurosCentavos: 13, atualizadoEm: bea.agora },
    { credorId: ana.jogador.id, valorCentavos: 80, naoReservadoCentavos: 20, atualizadoEm: bea.agora },
  ];
  ana.carteira.dividas = [{ credorId: bea.jogador.id, valorCentavos: 100, naoReservadoCentavos: 40, atualizadoEm: bea.agora }];
  expect(() => executarAcao(jogo, bea.jogador, { tipo: "DESISTIR", confirmado: false })).toThrow("confirme");
  executarAcao(jogo, bea.jogador, { tipo: "DESISTIR", confirmado: true });
  expect(jogo.jogadores.map(({ id }) => id)).toEqual([2, 4]);
  expect(jogo.turno).toMatchObject({ jogadorId: 4, fase: "DADO", rodada: 1 });
  expect(jogo.titulos[1]).toMatchObject({ cotas: { 2: 500, 4: 500 } });
  expect(jogo.titulos[2]).toMatchObject({ jogadorId: 2, cotas: { 2: 800, 4: 200 } });
  expect(companhia.cotas).toEqual({ 2: 500, 4: 500 });
  expect(consultarPartida(jogo, ana.jogador).seguros).toMatchObject([{ companhiaId: companhia.id }]);
  expect(ana.carteira.saldoCentavos).toBe(10_111);
  expect(caio.carteira.saldoCentavos).toBe(10_050);
  expect(ana.carteira.dividas).toMatchObject([
    { credorId: 4, valorCentavos: 50, naoReservadoCentavos: 20 },
    { credorId: null, valorCentavos: 51, naoReservadoCentavos: 21, impostosCentavos: 8, jurosCentavos: 7 },
  ]);
  expect(caio.carteira.dividas).toMatchObject([
    { credorId: null, valorCentavos: 50, naoReservadoCentavos: 20, impostosCentavos: 7, jurosCentavos: 6 },
    { credorId: 2, valorCentavos: 40, naoReservadoCentavos: 10 },
  ]);
  pagar(caio, 2, 40);
  expect(caio.carteira.saldoCentavos).toBe(10_040);
});

describe("impostos configuráveis", () => {
  it("aplica a taxa adaptativa ou a regra mais específica e aceita isenção", () => {
    const { jogo } = cenario();
    jogo.inflacao = 6;
    const empresa = { ...jogo.titulos[4], tituloBaseId: 4, nivel: 4 };
    expect(taxaImposto(jogo, "CONSTRUCAO_MERCADO", empresa)).toBeCloseTo(.045);
    jogo.configuracao = validarConfiguracao({ impostos: {
      padrao: 3,
      transacoes: { ALUGUEL: 5 },
      companhias: { CONSTRUCAO: { padrao: 7, niveis: { 4: 9 },
        transacoes: { CONSTRUCAO_MERCADO: { padrao: 10, niveis: { 4: 0 } } } } },
    } }, 3);
    expect(taxaImposto(jogo, "CONSTRUCAO_MERCADO", empresa)).toBe(0);
    expect(taxaImposto(jogo, "CONSTRUCAO_MERCADO", { ...empresa, nivel: 2 })).toBe(.1);
    expect(taxaImposto(jogo, "CONSTRUCAO_BANCO", empresa)).toBe(.09);
    expect(taxaImposto(jogo, "COMPRA_TITULO", { ...empresa, nivel: 2 })).toBe(.07);
    expect(taxaImposto(jogo, "ALUGUEL", jogo.titulos[1])).toBe(.05);
    expect(taxaImposto(jogo, "TRANSFERENCIA")).toBe(.03);
    expect(() => validarConfiguracao({ impostos: { transacoes: { INVALIDA: 10 } } }, 3)).toThrow("categoria");
    expect(() => validarConfiguracao({ impostos: { padrao: 101 } }, 3)).toThrow("taxa de imposto");
    expect(() => validarConfiguracao({ impostos: { companhias: { AVIACAO: { niveis: { 1: 10 } } } } }, 3)).toThrow("categoria");
  });

  it("cobra pelo preço de construção já corrigido e aplica a taxa de Materiais no repasse", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0);
    const alvo = { ...jogo.titulos[1], valorCentavos: 100 };
    jogo.titulos[1] = alvo;
    const construtora = jogo.titulos[4];
    const material = jogo.titulos[5];
    Object.assign(construtora, { tituloBaseId: 4, nivel: 4, taxaCentavos: 1_500, materialId: material.id, repasse: .25 });
    Object.assign(material, { tituloBaseId: 5, nivel: 4, jogadorId: contexto(1).jogador.id });
    for (const i of [0, 1, 2]) contexto(i).carteira.saldoCentavos = 225_000;
    jogo.configuracao = validarConfiguracao({ impostos: {
      transacoes: { CONSTRUCAO_BANCO: 3 },
      companhias: { CONSTRUCAO: { niveis: { 4: 12 } }, MATERIAIS: { niveis: { 4: 4 } } },
    } }, 3);
    expect(corrigir(1_500, economia(jogo))).toBe(2_250);
    executarAvancado(comprador, { tipo: "CONSTRUIR", tituloId: alvo.id, nivel: 4 });
    const itens = comprador.carteira.extrato ?? [];
    const repasse = itens.find((item) => item.motivo === "Materiais · Construção pelo banco")!.valorCentavos;
    const servico = itens.find((item) => item.motivo === "Construção pelo banco")!.valorCentavos;
    expect(repasse).toBe(Math.round((repasse + servico) * .25));
    expect(servico + repasse).toBeGreaterThan(2_250);
    expect(itens.filter(({ tipo }) => tipo === "IMPOSTO").map(({ valorCentavos }) => valorCentavos))
      .toEqual([Math.round(servico * .12 + repasse * .04)]);
  });

  it("tributa só o excedente de uma transferência que também quita dívida", () => {
    const { jogo, contexto } = cenario();
    const pagador = contexto(0);
    const credor = contexto(1).jogador.id;
    jogo.configuracao = validarConfiguracao({ impostos: { padrao: 0, transacoes: { TRANSFERENCIA: 10 } } }, 3);
    cobrar(pagador, credor, 800);
    pagar(pagador, credor, 1_000);
    expect((pagador.carteira.extrato ?? []).filter(({ tipo }) => tipo === "IMPOSTO").map(({ valorCentavos }) => valorCentavos))
      .toEqual([20]);
  });
});

it("compra lotes mistos no banco sem limite de cinco e calcula aluguel e patrimônio pelo peso", () => {
  const { jogo, contexto } = cenario();
  const titulo = jogo.titulos[1];
  const comprador = contexto(0);
  comprador.carteira.saldoCentavos = 10_000_000;
  jogo.configuracao!.saldoInicialCentavos = 10_000_000;
  titulo.valorCentavos = 100;
  for (const [nivel, quantidade] of [[1, 56], [2, 30], [4, 3], [5, 2]] as const) {
    executarAvancado(comprador, { tipo: "CONSTRUIR", tituloId: titulo.id, nivel, quantidade });
  }
  expect(titulo).toMatchObject({ casas: 91, casasPorNivel: [56, 30, 0, 3, 2] });
  expect(pesoCasas(titulo)).toBe(138);
  const mercado = { ...economia(jogo), indice: 1 };
  expect(aluguel(jogo, titulo, mercado, 1)).toBe(Math.round(10 * (1 + 2 * Math.log1p(138))));
  expect(patrimonioTitulo(titulo, mercado)).toBe(Math.round(100 * (1 + .24 * 138)));
  jogo.configuracao!.aluguel = "EXPONENCIAL";
  expect(aluguel(jogo, titulo, mercado, 1)).toBe(limiteValorCentavos);
});

it("oferece construção pelo banco mesmo com o nível proibido no sorteio", () => {
  const { jogo, contexto } = cenario();
  jogo.configuracao = validarConfiguracao({ proibicoesCompanhias: { niveis: [4] },
    impostos: { transacoes: { CONSTRUCAO_BANCO: 0 } } }, 3);
  const comprador = contexto(0);
  const cidade = jogo.titulos[1];
  const esperado = corrigir(5_000 + cidade.valorCentavos * .2, economia(jogo)) * 2;
  executarAvancado(comprador, { tipo: "CONSTRUIR", tituloId: cidade.id, nivel: 4, quantidade: 2 });
  expect(contagemCasas(cidade)).toEqual([0, 0, 0, 2, 0]);
  expect(comprador.carteira.dividas).toMatchObject([{ credorId: null, valorCentavos: esperado }]);
});

it("negocia e demole lotes do nível da construtora e ataca os níveis maiores primeiro", () => {
  const { jogo, contexto } = cenario();
  const comprador = contexto(0);
  const vendedor = contexto(1);
  const alvo = jogo.titulos[1];
  Object.assign(alvo, { casas: 2, valorCentavos: 2_000 });
  expect(contagemCasas(alvo)).toEqual([1, 1, 0, 0, 0]);
  const empresa = jogo.titulos[4];
  Object.assign(empresa, { tituloBaseId: 4, nivel: 4, jogadorId: vendedor.jogador.id });
  expect(() => executarAvancado(comprador, { tipo: "CONSTRUIR", tituloId: alvo.id, nivel: 4 })).toThrow("mercado");
  publicarOrdem(vendedor, { lado: "VENDA", produto: "CASA", companhiaId: empresa.id, nivelCasa: 2,
    quantidade: 9, precoCentavos: 10 });
  expect(jogo.ordens![0].nivelCasa).toBe(4);
  publicarOrdem(comprador, { lado: "COMPRA", produto: "CASA", tituloId: alvo.id, nivelCasa: 2,
    quantidade: 3, precoCentavos: 10 });
  expect(alvo.casas).toBe(2);
  publicarOrdem(comprador, { lado: "COMPRA", produto: "CASA", tituloId: alvo.id, nivelCasa: 4,
    quantidade: 7, precoCentavos: 10 });
  expect(alvo).toMatchObject({ casas: 9, casasPorNivel: [1, 1, 0, 7, 0] });
  publicarOrdem(vendedor, { lado: "VENDA", produto: "DEMOLICAO", companhiaId: empresa.id, quantidade: 4, precoCentavos: 10 });
  const demolicao = jogo.ordens!.find(({ produto }) => produto === "DEMOLICAO")!;
  negociar(comprador, demolicao.id, 4, alvo.id);
  expect(alvo).toMatchObject({ casas: 5, casasPorNivel: [1, 1, 0, 3, 0] });
  const atacante = contexto(2);
  atacante.carteira.ataques = [{ vendedorId: null, nivel: 1 }];
  executarAvancado(atacante, { tipo: "ATACAR", tituloId: alvo.id, permissao: 0, vendedorId: null, nivel: 1 });
  expect(alvo).toMatchObject({ casas: 4, casasPorNivel: [1, 1, 0, 2, 0] });
});

it("executa a parte pagável de uma ordem de construção e mantém o saldo da ordem", () => {
  const { jogo, contexto } = cenario();
  const comprador = contexto(0);
  const vendedor = contexto(1);
  const alvo = jogo.titulos[1];
  const empresa = jogo.titulos[4];
  comprador.carteira.saldoCentavos = 1_000;
  alvo.valorCentavos = 2_000;
  Object.assign(empresa, { tituloBaseId: 4, nivel: 4, jogadorId: vendedor.jogador.id });
  publicarOrdem(vendedor, { lado: "VENDA", produto: "CASA", companhiaId: empresa.id, quantidade: 10, precoCentavos: 10 });
  publicarOrdem(comprador, { lado: "COMPRA", produto: "CASA", tituloId: alvo.id, nivelCasa: 4, quantidade: 10, precoCentavos: 10 });
  expect(alvo.casasPorNivel).toEqual([0, 0, 0, 3, 0]);
  expect(jogo.ordens?.map(({ quantidade }) => quantidade)).toEqual([7, 7]);
});

it("financia uma ordem completa de construção acima do caixa", () => {
  const { jogo, contexto } = cenario();
  jogo.configuracao!.financiarAcimaDoCaixa = true;
  const comprador = contexto(0);
  const vendedor = contexto(1);
  const alvo = jogo.titulos[1];
  const empresa = jogo.titulos[4];
  comprador.carteira.saldoCentavos = 1_000;
  alvo.valorCentavos = 2_000;
  Object.assign(empresa, { tituloBaseId: 4, nivel: 4, jogadorId: vendedor.jogador.id });
  publicarOrdem(vendedor, { lado: "VENDA", produto: "CASA", companhiaId: empresa.id, quantidade: 10, precoCentavos: 10 });
  publicarOrdem(comprador, { lado: "COMPRA", produto: "CASA", tituloId: alvo.id, nivelCasa: 4, quantidade: 10, precoCentavos: 10 });
  expect(alvo.casasPorNivel).toEqual([0, 0, 0, 10, 0]);
  expect(jogo.ordens).toHaveLength(0);
  expect(saldoAposDividas(comprador)).toBeLessThan(0);
});

it("dispensa o dado somente para a passagem de categoria 3", () => {
  const { jogo, contexto } = cenario();
  const ana = contexto(0);
  jogo.titulos[4].tituloBaseId = 8;
  ana.carteira.bilhetes = [
    { categoria: 2, companhiaId: jogo.titulos[4].id },
    { categoria: 3, companhiaId: jogo.titulos[4].id },
  ];
  voo(ana, jogo.titulos[4].id, 0);
  expect(jogo.turno).toMatchObject({ fase: "DADO", vooUsado: true });
  jogo.turno = { jogadorId: 2, fase: "DADO", rodada: 2, duplas: 0 };
  jogoDoJogador(ana.jogador).posicao = 0;
  voo(ana, jogo.titulos[4].id, 0);
  expect(jogo.turno).toMatchObject({ fase: "ENCERRAR", vooUsado: true });
});

describe("opções de estratégia", () => {
  it("declara os dois direitos e oferece destinos antes da escolha", () => {
    const { jogo, contexto } = cenario();
    const jogador = contexto(0);
    jogo.configuracao!.direitosMovimento = true;
    jogo.titulos = jogo.titulos.map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
    jogador.carteira.direitosMovimento = { MAIS_UM: 1, MENOS_UM: 1 };
    rolar(jogador, [1, 2], ["MAIS_UM", "MENOS_UM"]);
    expect(jogador.carteira.direitosMovimento).toEqual({ MAIS_UM: 0, MENOS_UM: 0 });
    const opcoes = negocios(jogo, jogador.jogador).caminhosAjuste!;
    expect(opcoes.map(({ ajuste }) => ajuste)).toEqual([undefined, "MAIS_UM", "MENOS_UM"]);
    expect(opcoes.map(({ caminhos }) => caminhos.destinos.map(({ posicao }) => posicao))).toEqual([[3], [4], [2]]);
    decidirAjuste(jogador, true, "MENOS_UM");
    expect(jogador.carteira.posicao).toBe(2);
  });

  it("vende +1 e −1 separadamente e consome até um direito declarado antes de lançar", () => {
    const { jogo, contexto } = cenario();
    const [dono, jogador, eleitor] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { direitosMovimento: true, tarifaMaisUmCentavos: 500, tarifaMenosUmCentavos: 900, impostos: { padrao: 0 } });
    jogo.titulos = jogo.titulos.map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
    const distribuidora = jogo.titulos[4];
    Object.assign(distribuidora, { tituloBaseId: 3, jogadorId: dono.jogador.id });
    const companhiaId = distribuidora.id;
    jogo.turno!.jogadorId = jogador.jogador.id;
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", produto: "MENOS_UM", companhiaId });
    expect(dono.carteira.dividas[0]).toMatchObject({ credorId: null, valorCentavos: 900 });
    proporVoto(dono, "REGRA", undefined, { tipo: "NUMERO", campo: "tarifaMaisUmCentavos", valor: 700 });
    votar(eleitor, jogo.votos![0].id, true);
    publicarOrdem(dono, { lado: "VENDA", produto: "MAIS_UM", companhiaId, quantidade: 2, precoCentavos: 600 });
    expect(negocios(jogo, jogador.jogador).ordens?.[0].precoReferenciaCentavos).toBeCloseTo(700, -1);
    negociar(jogador, jogo.ordens![0].id, 2);
    expect(jogador.carteira.direitosMovimento).toEqual({ MAIS_UM: 2 });
    expect(() => rolar(jogador, [1, 1], "MENOS_UM")).toThrow("indisponível");
    rolar(jogador, [1, 1], "MAIS_UM");
    expect(jogo.turno).toMatchObject({ fase: "AJUSTE", dados: [1, 1] });
    expect(jogador.carteira.posicao).toBe(0);
    decidirAjuste(jogador, true);
    expect(jogador.carteira.posicao).toBe(3);
    expect(jogador.carteira.direitosMovimento).toEqual({ MAIS_UM: 1 });
    expect(() => rolar(jogador, [1, 2], "MAIS_UM")).toThrow("indisponível");
  });

  it("mantém os lances fechados e compra para o maior lance ainda pagável", () => {
    const { jogo, contexto } = cenario();
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { intervaloLeiloes: 2, acompanharTitulos: true, impostos: { padrao: 0 } });
    const titulo = jogo.titulos[4];
    jogo.turno!.rodada = 2;
    abrirLeilao(jogo, 2);
    expect(jogo.leilao?.tituloId).toBe(titulo.id);
    a.carteira.posicao = 4;
    expect(negocios(jogo, a.jogador).acoesDaVisita?.precoTituloCentavos).toBeUndefined();
    executarAvancado(a, { tipo: "LANCE_LEILAO", tituloId: titulo.id, valorCentavos: 30_000 });
    executarAvancado(b, { tipo: "LANCE_LEILAO", tituloId: titulo.id, valorCentavos: 25_000 });
    const visao = negocios(jogo, b.jogador).leilao;
    expect(visao).toEqual({ tituloId: titulo.id, rodada: 2, minimoCentavos: 20_000, participantes: 2, seuLanceCentavos: 25_000 });
    a.carteira.saldoCentavos = 29_999;
    avancarTurno(c, a.jogador.id, true);
    expect(titulo.cotas).toEqual({ 3: 1_000 });
    expect(jogo.resultadoLeilao).toMatchObject({ vencedorId: b.jogador.id, valorCentavos: 25_000 });
    expect(titulo.historico?.porJogador[b.jogador.id].investimentosCentavos).toBe(25_000);
  });

  it("mantém os lances fechados e financia o maior lance válido", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { intervaloLeiloes: 2, acompanharTitulos: true, impostos: { padrao: 0 } });
    const titulo = jogo.titulos[4];
    jogo.turno!.rodada = 2;
    abrirLeilao(jogo, 2);
    expect(jogo.leilao?.tituloId).toBe(titulo.id);
    a.carteira.posicao = 4;
    expect(negocios(jogo, a.jogador).acoesDaVisita?.precoTituloCentavos).toBeUndefined();
    executarAvancado(a, { tipo: "LANCE_LEILAO", tituloId: titulo.id, valorCentavos: 30_000 });
    executarAvancado(b, { tipo: "LANCE_LEILAO", tituloId: titulo.id, valorCentavos: 25_000 });
    const visao = negocios(jogo, b.jogador).leilao;
    expect(visao).toEqual({ tituloId: titulo.id, rodada: 2, minimoCentavos: 20_000, participantes: 2, seuLanceCentavos: 25_000 });
    a.carteira.saldoCentavos = 29_999;
    avancarTurno(c, a.jogador.id, true);
    expect(titulo.cotas).toEqual({ 2: 1_000 });
    expect(jogo.resultadoLeilao).toMatchObject({ vencedorId: a.jogador.id, valorCentavos: 30_000 });
    expect(titulo.historico?.porJogador[a.jogador.id].investimentosCentavos).toBe(30_000);
  });

  it("registra cada aluguel do título e rateia a quitação parcial por cotista", () => {
    const { jogo, contexto } = cenario();
    const [dono, cotista, visitante] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { acompanharTitulos: true, impostos: { padrao: 0 } });
    jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0, cor: null }));
    const titulo = jogo.titulos[3];
    titulo.cotas = { 2: 750, 3: 250 };
    jogo.turno!.jogadorId = visitante.jogador.id;
    rolar(visitante, [1, 2]);
    expect(titulo.historico).toMatchObject({ chegadas: 1, visitantes: { 4: 1 }, alugueisCentavos: 2_000 });
    pagar(visitante, dono.jogador.id, 750);
    pagar(visitante, cotista.jogador.id, 500);
    expect(titulo.historico).toMatchObject({ alugueisPagosCentavos: 1_250,
      porJogador: { 2: { alugueisPagosCentavos: 750, receitasCentavos: 1_500 }, 3: { alugueisPagosCentavos: 500 } } });
  });

  it("liquida obras apenas pelo custo físico remanescente e corrigido", () => {
    const { jogo, contexto } = cenario();
    const [dono, eleitor] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { liquidarObrasPorCusto: true, acompanharTitulos: true, impostos: { padrao: 0 } });
    const cidade = jogo.titulos[1];
    Object.assign(jogo.titulos[4], { tituloBaseId: 4, jogadorId: dono.jogador.id, nivel: 1, taxaCentavos: 200 });
    executarAvancado(dono, { tipo: "CONSTRUIR", tituloId: cidade.id, nivel: 1, quantidade: 2 });
    expect(cidade.custoObrasPorNivel?.[0]).toBe(2_000);
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", companhiaId: jogo.titulos[4].id, produto: "DEMOLICAO", tituloId: cidade.id, quantidade: 1 });
    expect(cidade.custoObrasPorNivel?.[0]).toBe(1_000);
    const indice = economia(jogo).indice;
    proporVoto(dono, "LIQUIDAR");
    votar(eleitor, jogo.votos![0].id, true);
    expect(jogo.encerrado).toBe(true);
    expect(dono.carteira.extrato).toContainEqual(expect.objectContaining({
      motivo: "Venda ao banco na liquidação", valorCentavos: Math.round(20_800 * indice),
    }));
  });

  it("cede vendas ao operador, paga comissão e devolve a operação ao vencer", () => {
    const { jogo, contexto } = cenario();
    const [dono, operador, cliente] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { contratosOperacao: true, impostos: { padrao: 0 } });
    const titulo = jogo.titulos[4];
    Object.assign(titulo, { tituloBaseId: 3, jogadorId: dono.jogador.id, taxaCentavos: 100 });
    executarAvancado(dono, { tipo: "PROPOR_OPERACAO", tituloId: titulo.id, operadorId: operador.jogador.id,
      valorCentavos: 300, rodadas: 1, comissao: 20 });
    expect(negocios(jogo, cliente.jogador).contratosOperacao).toEqual([]);
    const saldo = dono.carteira.saldoCentavos;
    executarAvancado(operador, { tipo: "RESPONDER_OPERACAO", contratoId: jogo.contratosOperacao![0].id, aceitar: true });
    expect(dono.carteira.saldoCentavos).toBe(saldo + 300);
    const oferta = { produto: "DADO", lado: "VENDA", companhiaId: titulo.id, precoCentavos: 100, quantidade: 2 } as const;
    expect(() => publicarOrdem(dono, oferta)).toThrow("fornecedora inválida");
    publicarOrdem(operador, oferta);
    negociar(cliente, jogo.ordens![0].id, 1);
    expect(cliente.carteira.dividas).toMatchObject([{ credorId: 2, valorCentavos: 80 }, { credorId: 3, valorCentavos: 20 }]);
    executarAvancado(dono, { tipo: "COMPRAR_DO_BANCO", companhiaId: titulo.id, produto: "DADO" });
    expect(dono.carteira.dadosAlugados).toHaveLength(1);
    avancarTurno(cliente, dono.jogador.id, true);
    expect(titulo.operadorId).toBeUndefined();
    expect(jogo.ordens).toEqual([]);
    publicarOrdem(dono, oferta);
  });

  it("seleciona a candidatura olímpica com maior patrocínio em caixa", () => {
    const { jogo, contexto } = cenario();
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { candidaturaOlimpiadas: true, intervaloOlimpiadas: 2 });
    const [primeira, segunda] = jogo.titulos.slice(1);
    segunda.jogadorId = b.jogador.id;
    executarAvancado(a, { tipo: "CANDIDATAR_OLIMPIADAS", tituloId: primeira.id, lanceCentavos: 4_000 });
    executarAvancado(b, { tipo: "CANDIDATAR_OLIMPIADAS", tituloId: segunda.id, lanceCentavos: 3_000 });
    a.carteira.saldoCentavos = 3_500;
    const saldo = b.carteira.saldoCentavos;
    avancarTurno(c, a.jogador.id, true);
    expect(jogo.olimpiadas).toMatchObject({ tituloId: segunda.id, rodada: 2 });
    expect(saldoDisponivel(b)).toBe(saldo - 3_000);
  });

  it("seleciona o maior patrocínio e registra seu financiamento", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { candidaturaOlimpiadas: true, intervaloOlimpiadas: 2 });
    const [primeira, segunda] = jogo.titulos.slice(1);
    segunda.jogadorId = b.jogador.id;
    executarAvancado(a, { tipo: "CANDIDATAR_OLIMPIADAS", tituloId: primeira.id, lanceCentavos: 4_000 });
    executarAvancado(b, { tipo: "CANDIDATAR_OLIMPIADAS", tituloId: segunda.id, lanceCentavos: 3_000 });
    a.carteira.saldoCentavos = 3_500;
    avancarTurno(c, a.jogador.id, true);
    expect(jogo.olimpiadas).toMatchObject({ tituloId: primeira.id, rodada: 2 });
    expect(saldoAposDividas(a)).toBe(-500);
  });

  it("limita o benefício ao percentual do caixa, mesmo com tarifa elevada", () => {
    const titulo = { taxaCentavos: 1_500_000, repasse: 0, jogadorId: null };
    expect(beneficioSocialDoTitulo(titulo, 1, 50_045_750, 10).visitanteCentavos).toBe(5_004_575);
    expect(beneficioSocialDoTitulo({ ...titulo, taxaCentavos: 2_500 }, 1, 50_045_750, 10).visitanteCentavos).toBe(2_502_288);
    expect(beneficioSocialDoTitulo(titulo, 1, 50_045_750, 0).visitanteCentavos).toBe(0);
    expect(beneficioSocialDoTitulo(titulo, 1, undefined, 10).visitanteCentavos).toBe(1_500_000);
  });

  it("antecipa a variação sazonal e preserva o caixa social entre rodadas", () => {
    const { jogo, contexto } = cenario();
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { beneficioComArrecadacao: true, intervaloJurosSazonais: 2, adicionalJurosSazonais: 3,
      impostos: { padrao: 0, transacoes: { TRANSFERENCIA: 10 } } });
    expect(economia(jogo).avisoJuros).toMatchObject({ rodada: 2, variacaoSazonal: .03 });
    jogo.tesouroSocial = 500;
    pagar(a, b.jogador.id, 5_000);
    expect(jogo.tesouroSocial).toBe(500);
    pagar(a, null, 250);
    expect(jogo.tesouroSocial).toBe(750);
    pagar(a, null, 250);
    expect(jogo.tesouroSocial).toBe(1_000);
    avancarTurno(c, a.jogador.id, true);
    expect(jogo.tesouroSocial).toBe(1_000);
    expect(economia(jogo).avisoJuros).toMatchObject({ rodada: 3, variacaoSazonal: -.03 });
    expect(economia(jogo).juros).toBeGreaterThanOrEqual(.03);
    jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0, jogadorId: null }));
    Object.assign(jogo.titulos[1], { tituloBaseId: 9, taxaCentavos: 1_057_300 });
    Object.assign(jogo.titulos[2], { tituloBaseId: 9, taxaCentavos: 4_000 });
    rolar(a, [1, 2]);
    expect(jogo.tesouroSocial).toBe(912);
    expect(a.carteira.extrato?.filter(({ motivo }) => motivo === "Benefício social").map(({ valorCentavos }) => valorCentavos)).toEqual([50, 38]);
  });
});

describe("arrecadação bancária e estratégia de dívida", () => {
  it("recolhe pedágio do banco na quitação, preserva a parte privada e evita duplicar imposto legado", () => {
    const { jogo, contexto } = cenario();
    const a = contexto(0), b = contexto(1);
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.tesouroSocial = 1_000;
    jogo.titulos = jogo.titulos.slice(0, 4).map((t, posX) => ({ ...t, posX, posY: 0, jogadorId: null }));
    Object.assign(jogo.titulos[1], { tituloBaseId: 2, taxaCentavos: 500, jogadorId: b.jogador.id, cotas: { 3: 400 } });
    rolar(a, [1, 2]);
    expect(jogo.tesouroSocial).toBe(1_000);
    pagar(a, b.jogador.id, 200);
    expect(jogo.tesouroSocial).toBe(1_000);
    pagar(a, null, 300);
    expect(jogo.tesouroSocial).toBe(1_300);
    a.carteira.dividas.push({ credorId: null, valorCentavos: 100, impostosCentavos: 40,
      naoReservadoCentavos: 100, atualizadoEm: a.agora });
    pagar(a, null, 50);
    pagar(a, null, 50);
    expect(jogo.tesouroSocial).toBe(1_360);
  });

  it("deposita fiança e recolhe só o caixa que existe de um insolvente na liquidação", () => {
    const { jogo, contexto } = cenario();
    const a = contexto(0);
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.tesouroSocial = 0;
    jogo.titulos.forEach(t => { t.jogadorId = null; });
    a.carteira.saldoCentavos = 2_100;
    a.carteira.detido = true;
    a.carteira.detencao = { turnosRestantes: 2, fiancaIntegralCentavos: 100 };
    executarAvancado(a, { tipo: "PAGAR_FIANCA" });
    expect(jogo.tesouroSocial).toBe(100);
    cobrar(a, null, 5_000, "Compra financiada", false);
    liquidar(a);
    expect(a.carteira.saldoCentavos).toBe(-3_000);
    expect(jogo.tesouroSocial).toBe(2_100);
  });

  it("permite investir com caixa líquido negativo a juros baixos e restringe quando o custo sobe", () => {
    const { jogo, contexto } = cenario();
    jogo.configuracao!.financiarAcimaDoCaixa = true;
    const bot = contexto(0);
    jogo.configuracao!.ajusteJurosPercentual = -10;
    bot.carteira.saldoCentavos = 10_000;
    cobrar(bot, null, 11_000, "Dívida da empresa", false);
    expect(orcamentoDeInvestimento(bot, economia(jogo), 0)).toBeGreaterThan(0);
    jogo.configuracao!.ajusteJurosPercentual = 20;
    expect(orcamentoDeInvestimento(bot, economia(jogo), 0)).toBe(0);
  });

  it("o Estrategista compra um título mesmo negativado quando o financiamento é barato", () => {
    for (const ajusteJurosPercentual of [-10, 20]) {
      const { jogo, contexto } = cenario();
      jogo.configuracao!.financiarAcimaDoCaixa = true;
      const bot = contexto(0);
      bot.jogador.bot = "ESTRATEGISTA";
      Object.assign(jogo.configuracao!, { ajusteJurosPercentual, impostos: { padrao: 0 } });
      for (const t of jogo.titulos) if (t.jogadorId === bot.jogador.id) t.valorCentavos = 80_000;
      const titulo = jogo.titulos[4];
      Object.assign(titulo, { jogadorId: null, tituloBaseId: 4, valorCentavos: 4_000 });
      bot.carteira.posicao = 4;
      bot.carteira.saldoCentavos = 10_000;
      cobrar(bot, null, 11_000, "Compra anterior", false);
      const passo = executarPassoBot(jogo, bot.agora, false);
      expect(passo?.acao.tipo).toBe(ajusteJurosPercentual < 0 ? "COMPRAR_TITULO" : "DADO");
    }
  });

  it("compara juros fixos e variáveis para quitar a dívida mais cara", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(0);
    jogo.configuracao!.ajusteJurosPercentual = -10;
    bot.carteira.dividas.push(
      { credorId: null, valorCentavos: 20_000, naoReservadoCentavos: 20_000, atualizadoEm: bot.agora },
      { credorId: 3, valorCentavos: 20_000, naoReservadoCentavos: 20_000, atualizadoEm: bot.agora, jurosEmprestimoPercentual: 4 },
    );
    expect(quitacoesDoBot(bot, economia(jogo), 5_000, 4)[0].acao.credorId).toBe(3);
    jogo.configuracao!.ajusteJurosPercentual = 10;
    expect(quitacoesDoBot(bot, economia(jogo), 5_000, 4)[0].acao.credorId).toBeNull();
  });

  it("valida o percentual do pedágio e mantém a tarifa integral nas partidas antigas", () => {
    expect(validarConfiguracao({}, 0).percentualPedagio).toBe(100);
    expect(validarConfiguracao({ percentualPedagio: 12.5 }, 0).percentualPedagio).toBe(12.5);
    for (const percentualPedagio of [-1, 1001]) expect(() => validarConfiguracao({ percentualPedagio }, 0)).toThrow();
  });

  it.each([0, 25])("aplica o pedágio de %i%% aprovado sem alterar a tarifa", (valor) => {
    const { jogo, contexto } = cenario();
    const a = contexto(0), b = contexto(1);
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.titulos = jogo.titulos.slice(0, 4).map((t, posX) => ({ ...t, posX, posY: 0, jogadorId: null }));
    const via = Object.assign(jogo.titulos[1], { tituloBaseId: 2, taxaCentavos: 800 });
    proporVoto(a, "REGRA", undefined, { tipo: "NUMERO", campo: "percentualPedagio", valor });
    votar(b, jogo.votos!.at(-1)!.id, true);
    expect(via.taxaCentavos).toBe(800);
    const previa = previaEconomica(jogo.configuracao!, { titulos: [via], bases: catalogo, indice: 1.5 });
    expect(previa.linhas.find(l => l.id === "pedagio")?.faixa.media).toBe(12 * valor);
    rolar(a, [1, 2]);
    expect(a.carteira.dividas.reduce((total, d) => total + d.valorCentavos, 0)).toBe(8 * valor);
  });

  it("alerta quando o pedágio médio consome parte relevante do saldo inicial", () => {
    const config = { ...configuracaoPadrao, saldoInicialCentavos: 2_000_000,
      taxa: { minimo: 900_000, media: 1_000_000, maximo: 1_100_000, desvio: 90_000 } };
    expect(alertaDePedagio({ ...config, percentualPedagio: 10 })).toBeUndefined();
    expect(alertaDePedagio(config)?.fracaoMedia).toBeCloseTo(.5);
    expect(alertaDePedagio({ ...config, saldoInicialCentavos: 10_000_000 })).toBeUndefined();
  });
});

describe("prévia de valores e circulação de dinheiro", () => {
  it("distingue a base exponencial, o peso do nível e o efeito das tarifas sobre pedágios", () => {
    const config = { ...configuracaoPadrao, aluguel: "EXPONENCIAL" as const, baseAluguelExponencial: 2,
      percentualAluguel: 20, multiplicadorNiveisAluguel: 2,
      valor: { minimo: 50_000, media: 100_000, maximo: 150_000, desvio: 20_000 },
      taxa: { minimo: 20_000, media: 20_000, maximo: 20_000, desvio: 0 } };
    const lerAluguel = (c: typeof config, nivel: number) =>
      previaEconomica(c).progressaoAluguel.find(l => l.nivel === nivel)!.faixas[0];
    expect(lerAluguel(config, 2)).toMatchObject({ minimo: 40_000, maximo: 120_000 });
    expect(lerAluguel(config, 2).media).toBeCloseTo(80_000, 1);
    expect(lerAluguel({ ...config, taxa: { ...config.taxa, maximo: 40_000, media: 40_000 } }, 5))
      .toEqual(lerAluguel(config, 5));
    expect(previaEconomica(config).linhas.find(l => l.id === "pedagio")?.faixa)
      .toEqual({ minimo: 20_000, media: 20_000, maximo: 20_000 });
  });

  it("mostra o crescimento do aluguel com várias casas nas duas fórmulas", () => {
    const config = { ...configuracaoPadrao, percentualAluguel: 20, baseAluguelExponencial: 2,
      baseAluguelLogaritmico: 2, multiplicadorNiveisAluguel: 2,
      valor: { minimo: 100_000, media: 100_000, maximo: 100_000, desvio: 0 } };
    const exponencial = previaEconomica({ ...config, aluguel: "EXPONENCIAL" });
    const logaritmica = previaEconomica({ ...config, aluguel: "LOGARITMICO" }, { casas: 6 });
    expect(exponencial.quantidades).toEqual([1, 2, 3, 4, 5]);
    expect(exponencial.progressaoAluguel.find(l => l.nivel === 2)?.faixas.map(f => f.media))
      .toEqual([80_000, 320_000, 1_280_000, 5_120_000, 20_480_000]);
    expect(logaritmica.quantidades.at(-1)).toBe(6);
    expect(logaritmica.progressaoAluguel.find(l => l.nivel === 2)?.faixas.slice(0, 3).map(f => f.media))
      .toEqual([83_399, 112_877, 132_294]);
  });

  it("compara os aluguéis com as construções reais e o caixa social corrente", () => {
    const { jogo } = cenario();
    const cidade = jogo.titulos[1], social = jogo.titulos[4];
    Object.assign(cidade, { casas: 1, casasPorNivel: [0, 1, 0, 0, 0], valorCentavos: 50_000 });
    Object.assign(social, { tituloBaseId: 9, taxaCentavos: 1_000_000 });
    const config = { ...configuracaoPadrao, beneficioComArrecadacao: true, percentualTesouroPorBeneficio: 10,
      saldoInicialTesouroSocialCentavos: 200_000 };
    const amostra = previaEconomica(config, { titulos: [cidade, social], bases: catalogo, indice: 2, caixaSocial: 10_000 });
    expect(amostra.linhas.find(l => l.id === "aluguelAtual")?.faixa.media).toBe(aluguel(jogo, cidade, { ...economia(jogo), indice: 2 }, 1));
    expect(amostra.linhas.find(l => l.id === "beneficio")?.faixa.media).toBe(1_000);
  });

  it("mede a alta do caixa após o bônus e a contração após quitar uma dívida ao banco", () => {
    const { jogo, contexto } = cenario();
    const [devedor, ultimo] = [contexto(0), contexto(2)];
    jogo.configuracao!.impostos = { minimoAdaptativo: 0, maximoAdaptativo: 100 };
    jogo.configuracao!.bonusInicioCentavos = 45_000;
    const inicial = economia(jogo);
    cobrar(devedor, null, 45_000, "Compra financiada", false);
    expect(economia(jogo).mediaCentavos).toBe(inicial.mediaCentavos);
    avancarTurno(ultimo, devedor.jogador.id, true);
    expect(economia(jogo).inflacao).toBe(0);
    const { bonusInicioAtualCentavos } = economia(jogo);
    creditar(devedor, bonusInicioAtualCentavos!, "Passagem pelo Início");
    avancarTurno(ultimo, devedor.jogador.id, true);
    expect(economia(jogo).inflacao).toBe(10);
    expect(economia(jogo).juros).toBeGreaterThan(inicial.juros);
    expect(economia(jogo).imposto).toBeGreaterThan(inicial.imposto);
    pagar(devedor, null, 45_000);
    avancarTurno(ultimo, devedor.jogador.id, true);
    expect(economia(jogo).inflacao).toBeLessThan(0);
  });
});

describe("caixa, liquidez e idade das dívidas", () => {
  it.each([false, true])("mede a inflação ao cobrar e quitar uma dívida privada (inclui reservas: %s)", (indiceComReservas) => {
    const { jogo, contexto } = cenario();
    const [devedor, credor, ultimo] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { indiceComReservas, impostos: { padrao: 0 }, periodicidadeJuros: "RODADA" });
    const inicial = economia(jogo);
    devedor.carteira.saldoCentavos -= 45_000;
    devedor.carteira.dividas.push({ credorId: credor.jogador.id, valorCentavos: 45_000, atualizadoEm: devedor.agora });
    avancarTurno(ultimo, devedor.jogador.id, true);
    const pendente = economia(jogo);
    expect(pendente.inflacao).toBeCloseTo(indiceComReservas ? 0 : -10.0153, 4);
    expect(pendente.juros).toBe(indiceComReservas ? inicial.juros : 0);
    const valor = devedor.carteira.dividas[0].valorCentavos;
    pagar(devedor, credor.jogador.id, valor);
    avancarTurno(ultimo, devedor.jogador.id, true);
    expect(economia(jogo).inflacao).toBeCloseTo(indiceComReservas ? 0 : 11.13);
    expect(pendente.reservasEntreJogadoresCentavos).toBe(indiceComReservas ? valor : undefined);
  });

  it("suaviza a reação do Início e limita o bônus em caso de queda acentuada", () => {
    const { jogo, contexto } = cenario();
    const [a, b, c] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { janelaBonusInicio: 2, bonusInicioCentavos: 20_000, impostos: { padrao: 0 } });
    for (const ctx of [a, b, c]) ctx.carteira.saldoCentavos = 75_000;
    avancarTurno(c, a.jogador.id, true);
    expect(economia(jogo).bonusInicioAtualCentavos).toBe(40_000);
    for (const ctx of [a, b, c]) ctx.carteira.saldoCentavos = 225_000;
    avancarTurno(c, a.jogador.id, true);
    expect(economia(jogo).bonusInicioAtualCentavos).toBe(20_000);
    for (const ctx of [a, b, c]) ctx.carteira.saldoCentavos = 0;
    avancarTurno(c, a.jogador.id, true);
    avancarTurno(c, a.jogador.id, true);
    expect(economia(jogo).bonusInicioAtualCentavos).toBe(60_000);
  });

  it("capitaliza juros e mantém cobranças recentes fora do adicional das antigas", () => {
    const { jogo, contexto } = cenario();
    const [a, b] = jogo.jogadores.map((_, i) => contexto(i));
    Object.assign(jogo.configuracao!, { carenciaJurosAntigos: 1, adicionalJurosAntigos: 2, tetoJurosAntigos: 2 });
    cobrar(a, b.jogador.id, 10_000, "Antiga", false);
    jogo.turno!.rodada = 3;
    cobrar(a, b.jogador.id, 10_000, "Nova", false);
    aplicarJuros(a.carteira, a.agora, .01, "RODADA", jogo);
    aplicarJuros(a.carteira, a.agora, .01, "RODADA", jogo);
    expect(a.carteira.dividas.map(({ valorCentavos }) => valorCentavos)).toEqual([10_609, 10_201]);
    pagar(a, b.jogador.id, 10_201, null, 3);
    expect(a.carteira.dividas.map(({ rodadaOrigem }) => rodadaOrigem)).toEqual([1]);
  });

  it("descarta o direito após ver o dado sem devolver o item nem ajustar a distância", () => {
    const { jogo, contexto } = cenario();
    const jogador = contexto(0);
    jogo.configuracao!.direitosMovimento = true;
    jogo.titulos = jogo.titulos.slice(0, 4).map((titulo, posX) => ({ ...titulo, posX, posY: 0 }));
    jogador.carteira.direitosMovimento = { MENOS_UM: 1 };
    rolar(jogador, [1, 2], "MENOS_UM");
    expect(jogador.carteira.jogada).toMatchObject({ resultado: 3, percurso: [] });
    expect(() => rolar(jogador, [1, 2])).toThrow("indisponível");
    decidirAjuste(jogador, false);
    expect(jogador.carteira.posicao).toBe(3);
    expect(jogador.carteira.direitosMovimento.MENOS_UM).toBe(0);
    expect(() => decidirAjuste(jogador, true)).toThrow("indisponível");
  });
});

describe("estratégias dos bots e multas", () => {
  it("compra um título disponível antes do lançamento e prossegue com o dado", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    dono.jogador.bot = "FOCO_TITULOS";
    dono.jogador.partida!.posicao = 1;
    jogo.titulos[1].jogadorId = null;
    const compra = executarPassoBot(jogo, dono.agora, true, true)!;
    expect(compra.acao).toEqual({ tipo: "COMPRAR_TITULO", tituloId: jogo.titulos[1].id });
    expect(compra.jogo.turno?.etapaBot).toBeUndefined();
    expect(executarPassoBot(compra.jogo, dono.agora, true, true)?.acao.tipo).toBe("DADO");
  });

  it("prioriza o primeiro título e limita o lance híbrido ao orçamento com imposto", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(1);
    bot.jogador.bot = "HIBRIDO";
    jogo.turno!.jogadorId = bot.jogador.id;
    bot.carteira.posicao = 1;
    jogo.titulos[1].jogadorId = null;
    jogo.titulos[2].jogadorId = null;
    jogo.configuracao!.impostos = { padrao: 10 };
    expect(executarPassoBot(jogo, bot.agora)?.acao.tipo).toBe("COMPRAR_TITULO");
    jogo.leilao = { tituloId: jogo.titulos[1].id, rodada: 1, minimoCentavos: 20_000, lances: [] };
    bot.carteira.saldoCentavos = 38_100;
    expect(executarPassoBot(jogo, bot.agora)?.acao).toMatchObject({ tipo: "LANCE_LEILAO", valorCentavos: 23_727 });
    bot.carteira.saldoCentavos = 33_999;
    expect(prepararHibrido(bot, 0, false).acoes.some(a => a.tipo === "LANCE_LEILAO")).toBe(false);
  });

  it("reavalia a proteção quando a regra muda e poupa permissões excedentes", () => {
    const { jogo, contexto } = cenario();
    const bot = contexto(1);
    Object.assign(jogo.titulos[1], { casas: 1, casasPorNivel: [0, 0, 1, 0, 0] });
    bot.carteira.ataques = Array.from({ length: 5 }, () => ({ nivel: 1, vendedorId: null }));
    jogo.configuracao!.regraNiveisAtaque = "BLOQUEAR";
    expect(taticasDoBot(bot, economia(jogo), 0, false)).toBeUndefined();
    jogo.configuracao!.regraNiveisAtaque = "EQUIVALENCIA";
    const ataque = taticasDoBot(bot, economia(jogo), 0, false)!;
    executarAvancado(bot, ataque);
    expect(jogo.titulos[1].casas).toBe(0);
    expect(bot.carteira.ataques).toHaveLength(1);
  });

  it("revê a compra de um ataque pelo preço por nível aprovado durante a partida", () => {
    const { jogo, contexto } = cenario();
    const primeiro = contexto(0), segundo = contexto(1), comprador = contexto(2);
    comprador.jogador.bot = "PLANEJADOR";
    Object.assign(jogo.titulos[4], { tituloBaseId: 7, jogadorId: comprador.jogador.id, nivel: 2, taxaCentavos: 90000 });
    jogo.titulos[1].casas = 1;
    jogo.configuracao!.precoAtaquePorNivelCentavos = 100;
    const comprar = () => taticasDoBot(comprador, economia(jogo), 10000, true);
    expect(comprar()).toMatchObject({ produto: "ATAQUE", quantidade: 1 });
    proporVoto(primeiro, "REGRA", undefined, { tipo: "NUMERO", campo: "precoAtaquePorNivelCentavos", valor: 90000 });
    votar(segundo, jogo.votos!.at(-1)!.id, true);
    expect(comprar()).toBeUndefined();
  });

  it("negocia o lote necessário de ataques e respeita a proteção e o vendedor", () => {
    const { jogo, contexto } = cenario();
    const alvo = jogo.titulos[1];
    const [dono, fornecedor, comprador] = jogo.jogadores.map((_, i) => contexto(i));
    fornecedor.jogador.bot = "NEGOCIADOR";
    comprador.jogador.bot = "PLANEJADOR";
    const agencia = jogo.titulos[4];
    Object.assign(agencia, { tituloBaseId: 7, jogadorId: fornecedor.jogador.id, nivel: 1 });
    Object.assign(alvo, { casas: 1, casasPorNivel: [0, 1, 0, 0, 0] });
    jogo.configuracao!.regraNiveisAtaque = "BLOQUEAR";
    expect(anunciarServico(fornecedor, economia(jogo))).toBeUndefined();
    Object.assign(jogo.configuracao!, { regraNiveisAtaque: "EQUIVALENCIA", fatorNiveisAtaque: 3 });
    const venda = anunciarServico(fornecedor, economia(jogo))!;
    expect(venda).toMatchObject({ tipo: "ORDEM", oferta: { produto: "ATAQUE", quantidade: 3 } });
    executarAvancado(fornecedor, venda);
    const comprar = () => taticasDoBot(comprador, economia(jogo), 100_000, true);
    expect(taticasDoBot(comprador, economia(jogo), 1, true)).toBeUndefined();
    executarAvancado(comprador, comprar()!);
    expect(comprador.carteira.ataques).toHaveLength(3);
    alvo.jogadorId = fornecedor.jogador.id;
    expect(taticasDoBot(comprador, economia(jogo), 0, false)).toBeUndefined();
    alvo.jogadorId = dono.jogador.id;
    executarAvancado(comprador, taticasDoBot(comprador, economia(jogo), 0, false)!);
    expect(alvo.casas).toBe(0);
  });

  it("compra defesa onde reduz o dano e recusa tarifa acima da perda evitada", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0), fornecedor = contexto(1);
    fornecedor.jogador.bot = "INVESTIDOR";
    Object.assign(jogo.titulos[4], { tituloBaseId: 6, jogadorId: 3, nivel: 2 });
    Object.assign(jogo.titulos[5], { tituloBaseId: 7, nivel: 1 });
    jogo.titulos[2].casas = 1;
    jogo.configuracao!.regraNiveisAtaque = "BLOQUEAR";
    const venda = anunciarServico(fornecedor, economia(jogo))!;
    expect(venda).toMatchObject({ tipo: "ORDEM", oferta: { produto: "DEFESA" } });
    executarAvancado(fornecedor, venda);
    const ordem = jogo.ordens![0];
    const preco = ordem.precoCentavos;
    ordem.precoCentavos = 50_000;
    expect(taticasDoBot(comprador, economia(jogo), 100_000, true)).toBeUndefined();
    ordem.precoCentavos = preco;
    executarAvancado(comprador, taticasDoBot(comprador, economia(jogo), 100_000, true)!);
    expect(jogo.titulos[2].defesasPorNivel).toEqual([0, 1, 0, 0, 0]);
    expect(anunciarServico(fornecedor, economia(jogo))).toBeUndefined();
  });

  it("compara N5 com N4, respeita o balcão e ajusta a tarifa conforme as vendas", () => {
    const { jogo, contexto } = cenario();
    const comprador = contexto(0), vendedor = contexto(1), socio = contexto(2);
    vendedor.jogador.bot = "NEGOCIADOR";
    socio.jogador.bot = "PLANEJADOR";
    const [n5, n4] = jogo.titulos.slice(4);
    Object.assign(n5, { tituloBaseId: 4, nivel: 5, taxaCentavos: 2_000, jogadorId: 3, cotas: { 3: 500, 4: 500 } });
    Object.assign(n4, { tituloBaseId: 4, nivel: 4, taxaCentavos: 100, jogadorId: 4 });
    Object.assign(jogo.configuracao!, { impostos: { padrao: 0 }, bloquearCasasDoBancoPorCompanhia: true, aluguel: "LOGARITMICO" });
    const oferta = () => {
      const acao = anunciarServico(vendedor, economia(jogo));
      if (acao?.tipo !== "ORDEM") throw Error("faltou a oferta da N5");
      return acao.oferta;
    };
    const semRival = oferta().precoCentavos;
    publicarOrdem(socio, { produto: "CASA", lado: "VENDA", companhiaId: n4.id, precoCentavos: 100, quantidade: 2 });
    const inicial = oferta();
    expect(inicial.precoCentavos).toBeLessThan(semRival);
    comprador.carteira.posicao = 4;
    expect(oferta().precoCentavos).toBeLessThan(inicial.precoCentavos);
    comprador.carteira.posicao = 0;
    cancelarOrdem(socio, jogo.ordens![0].id);
    publicarOrdem(vendedor, inicial);
    expect(jogo.precosBots?.[n5.id]).toBeUndefined();
    const compra = comprarObra(comprador, economia(jogo), 100_000)!;
    executarAvancado(comprador, compra);
    expect(jogo.titulos.some(t => contagemCasas(t)[4] === 1)).toBe(true);
    jogo.turno!.rodada++;
    const reajustada = oferta();
    expect(reajustada.precoCentavos).toBeGreaterThan(inicial.precoCentavos);
    publicarOrdem(vendedor, reajustada);
    jogo.turno!.rodada += 3;
    executarAvancado(vendedor, anunciarServico(vendedor, economia(jogo))!);
    jogo.turno!.rodada++;
    expect(oferta().precoCentavos).toBeLessThan(reajustada.precoCentavos);
    n5.operadorId = 4;
    expect(anunciarServico(vendedor, economia(jogo))).toBeUndefined();
  });

  it("reproduz as pontuações do checkpoint híbrido exportado do PyTorch", () => {
    const estado = Array.from({ length: 33 }, (_, i) => (i - 16) / 16);
    const opcoes = [7, 7, 0, 24].map((tipo, j) => [tipo, ...Array.from({ length: 18 }, (_, i) => (i + j - 7) / 8)]);
    const esperado = [2.435276031, 2.526950121, 0.111430645, 0.495271683];
    pontuarAcoesHibrido(estado, opcoes).forEach((ponto, i) => expect(ponto).toBeCloseTo(esperado[i], 5));
  });

  it("consome a janela do híbrido uma única vez antes do próximo lançamento", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    dono.jogador.bot = "HIBRIDO";
    jogo.turno!.fase = "ENCERRAR";
    executarAcao(jogo, dono.jogador, { tipo: "ENCERRAR_TURNO" }, dono.agora);
    expect(jogo.turno!.janelaBotId).toBe(dono.jogador.id);
    const passo = executarPassoBot(jogo, dono.agora)!;
    expect(passo.jogo.turno?.janelaBotId).toBeUndefined();
    expect(passo.jogo.turno?.jogadorId).toBe(jogo.jogadores[1].id);
    expect(executarPassoBot(passo.jogo, dono.agora)).toBeUndefined();
  });

  it("projeta obras em lote e aplica a escolha pelo executor da partida", () => {
    const { jogo, contexto } = cenario();
    const [dono] = jogo.jogadores.map((_, indice) => contexto(indice));
    jogo.configuracao!.aluguel = "EXPONENCIAL";
    jogo.turno!.fase = "ENCERRAR";
    const [melhor] = avaliarObras(dono, economia(jogo), dono.carteira.saldoCentavos, { lotes: [2] });
    expect(melhor.acao).toMatchObject({ tipo: "CONSTRUIR", quantidade: 2 });
    executarAcao(jogo, dono.jogador, melhor.acao, dono.agora);
    expect(jogo.titulos.find(({ id }) => id === melhor.acao.tituloId)?.casas).toBe(2);
  });

  it("recalcula o orçamento para a segunda obra e respeita o limite por turno", () => {
    const { jogo, contexto } = cenario();
    const [dono] = jogo.jogadores.map((_, indice) => contexto(indice));
    dono.jogador.bot = "FOCO_TITULOS";
    dono.carteira.saldoCentavos = 250_000;
    jogo.configuracao!.aluguel = "EXPONENCIAL";
    Object.assign(jogo.turno!, { fase: "ENCERRAR", etapaBot: 5 });
    const primeira = executarPassoBot(jogo, dono.agora, true, true)!;
    expect(primeira.acao.tipo).toBe("CONSTRUIR");
    expect(primeira.jogo.turno?.etapaBot).toBe(6);
    const segunda = executarPassoBot(primeira.jogo, dono.agora, true, true)!;
    expect(segunda.acao.tipo).toBe("CONSTRUIR");
    expect(segunda.jogo.turno?.etapaBot).toBe(7);
    expect(executarPassoBot(segunda.jogo, dono.agora, true, true)?.acao.tipo).toBe("ENCERRAR_TURNO");
  });

  it("considera o bônus de passagem ao escolher no cruzamento", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    dono.jogador.partida!.posicao = 1;
    Object.assign(jogo.turno!, { fase: "CAMINHO", anterior: 2, restantes: 1, dados: [1, 2] });
    const acao = rotaPorValorEsperado(dono, dono.carteira.saldoCentavos);
    expect(acao).toEqual({ tipo: "DIRECAO", caminho: [0] });
    const saldo = dono.carteira.saldoCentavos;
    executarAcao(jogo, dono.jogador, acao, dono.agora);
    expect(dono.carteira.saldoCentavos).toBeGreaterThan(saldo);
  });

  it("usa apenas permissões de ataque válidas contra o controlador do alvo", () => {
    const { jogo, contexto } = cenario();
    const atacante = contexto(0);
    const rival = contexto(1);
    const alvo = jogo.titulos[2];
    alvo.jogadorId = rival.jogador.id;
    alvo.casas = 2;
    atacante.carteira.ataques = [{ nivel: 1, vendedorId: rival.jogador.id }, { nivel: 1, vendedorId: null }];
    const acao = taticasDoBot(atacante, economia(jogo), atacante.carteira.saldoCentavos, false)!;
    expect(acao).toMatchObject({ tipo: "ATACAR", tituloId: alvo.id, permissao: 1, quantidade: 1 });
    executarAcao(jogo, atacante.jogador, acao, atacante.agora);
    expect(alvo.casas).toBe(1);
  });

  it("os perfis originais não ofertam cotas para se proteger da multa", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    dono.jogador.bot = "BASICO";
    jogo.turno!.fase = "ENCERRAR";
    jogo.titulos[4].jogadorId = dono.jogador.id;
    const passo = executarPassoBot(jogo);
    expect(passo?.acao).toEqual({ tipo: "ENCERRAR_TURNO" });
    expect(preverMulta(jogo, dono.jogador.id, 1).valorCentavos).toBe(8_000);
  });

  it("publica cotas a preço justo, respeita a carência e aproveita a mesma ordem depois", () => {
    const { jogo, contexto } = cenario();
    const dono = contexto(0);
    dono.jogador.bot = "PRUDENTE";
    jogo.turno!.fase = "ENCERRAR";
    jogo.titulos[4].jogadorId = dono.jogador.id;
    jogo.configuracao!.carenciaOfertaMulta = 2;
    const passo = executarPassoBot(jogo);
    expect(passo?.acao).toMatchObject({ tipo: "ORDEM", oferta: { lado: "VENDA", produto: "COTA",
      tituloId: jogo.titulos[4].id, quantidade: 400, acompanharReferencia: true } });
    const atualizado = passo!.jogo;
    expect(preverMulta(atualizado, dono.jogador.id, 1, 2).valorCentavos).toBe(8_000);
    expect(preverMulta(atualizado, dono.jogador.id, 1, 3).valorCentavos).toBe(0);
    expect(ofertaAntimonopolio({ ...dono, jogo: atualizado }, economia(atualizado))).toBeUndefined();
  });
});

it("guarda os últimos 20 movimentos com os passos repetidos, sem misturar o ajuste com outro lançamento", () => {
  const { jogo, contexto } = cenario();
  const { jogador } = contexto(0);
  for (let i = 0; i < 21; i++) {
    jogo.turno = { jogadorId: jogador.id, rodada: i + 1, fase: "AJUSTE", duplas: 0, dados: [1, 2],
      ajusteMovimento: "MAIS_UM", facesDoAjuste: 6 };
    jogador.partida!.posicao = 0;
    executarAcao(jogo, jogador, { tipo: "DECIDIR_AJUSTE", usar: false });
    executarAcao(jogo, jogador, { tipo: "DIRECAO", caminho: [0, 1] });
  }
  expect(jogo.movimentos).toHaveLength(20);
  expect(jogo.movimentos![0].id).toBe(2);
  expect(jogo.movimentos!.at(-1)).toMatchObject({ id: 21, origem: 0, percurso: [1, 0, 1], dados: [1, 2] });
});

describe("percentual do pedágio", () => {
  it("valida o percentual e mantém a tarifa integral nas partidas antigas", () => {
    expect(validarConfiguracao({}, 0).percentualPedagio).toBe(100);
    expect(validarConfiguracao({ percentualPedagio: 12.5 }, 0).percentualPedagio).toBe(12.5);
    for (const percentualPedagio of [-1, 1001]) expect(() => validarConfiguracao({ percentualPedagio }, 0)).toThrow();
  });

  it.each([undefined, 0, 25])("aplica o pedágio de %s%% sem alterar a tarifa-base", (valor) => {
    const { jogo, contexto } = cenario();
    const a = contexto(0), b = contexto(1);
    jogo.configuracao!.impostos = { padrao: 0 };
    jogo.titulos = jogo.titulos.slice(0, 4).map((t, posX) => ({ ...t, posX, posY: 0, jogadorId: null }));
    const via = Object.assign(jogo.titulos[1], { tituloBaseId: 2, taxaCentavos: 800 });
    if (valor === undefined) {
      delete jogo.configuracao!.percentualPedagio;
    } else {
      proporVoto(a, "REGRA", undefined, { tipo: "NUMERO", campo: "percentualPedagio", valor });
      votar(b, jogo.votos!.at(-1)!.id, true);
    }
    const cotacao = negocios(jogo, a.jogador).cotacoes?.find(c => c.tituloId === via.id);
    expect(cotacao).toMatchObject({ taxaCentavos: 800, pedagioCentavos: 8 * (valor ?? 100) });
    expect(via.taxaCentavos).toBe(800);
    rolar(a, [1, 2]);
    expect(a.carteira.dividas.reduce((total, d) => total + d.valorCentavos, 0)).toBe(8 * (valor ?? 100));
  });
});

it("seleciona dado normal ou alugado e preserva os demais, inclusive com ajuste", () => {
  const { jogo, contexto } = cenario();
  const ctx = contexto(0);
  ctx.carteira.dadosAlugados = [8, 12, 16];
  expect(() => rolar(ctx, [1, 2], undefined, 3)).toThrow("dado selecionado indisponível");
  expect(ctx.carteira.dadosAlugados).toEqual([8, 12, 16]);
  rolar(ctx, [1, 2], undefined, -1);
  expect(ctx.carteira.dadosAlugados).toEqual([8, 12, 16]);
  jogo.turno!.fase = "DADO";
  jogo.configuracao!.direitosMovimento = true;
  ctx.carteira.direitosMovimento = { MAIS_UM: 1 };
  rolar(ctx, [1, 2], "MAIS_UM", 1);
  expect(ctx.carteira.dadosAlugados).toEqual([8, 16]);
  expect(jogo.turno!.facesDoAjuste).toBe(12);
  expect(jogo.turno!.fase).toBe("AJUSTE");
});

it("não consome dado alugado durante detenção e mantém FIFO nas ações antigas", () => {
  const { jogo, contexto } = cenario();
  const ctx = contexto(0);
  ctx.carteira.dadosAlugados = [8, 16];
  ctx.carteira.detido = true;
  rolar(ctx, [1, 2], undefined, 1);
  expect(ctx.carteira.dadosAlugados).toEqual([8, 16]);
  ctx.carteira.detido = false;
  jogo.turno!.fase = "DADO";
  rolar(ctx, [1, 2]);
  expect(ctx.carteira.dadosAlugados).toEqual([16]);
});

it("mantém a oportunidade de compra depois de dupla até o jogador lançar novamente", () => {
  const { jogo, contexto } = cenario();
  const ctx = contexto(0);
  jogo.titulos[2].jogadorId = null;
  rolar(ctx, [1, 1]);
  if (jogo.turno!.fase === "CAMINHO") resolverCruzamento(ctx, [2]);
  expect(jogo.turno!.fase).toBe("DADO");
  expect(consultarPartida(jogo, ctx.jogador).acoesDaVisita).toMatchObject({ tituloId: 12, precoTituloCentavos: 20000 });
  executarAvancado(ctx, { tipo: "COMPRAR_TITULO", tituloId: 12 });
  expect(jogo.titulos[2].jogadorId).toBe(ctx.jogador.id);
  expect(jogo.turno!.fase).toBe("DADO");
  expect(() => rolar(ctx, [1, 2])).not.toThrow();
});
