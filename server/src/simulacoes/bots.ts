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

const { configuracaoPadrao } = await import("@core");
const { executarPassoBot } = await import("../lib/avancado/bots.ts");
const { gerarGrades, selecionarTitulos } = await import("../lib/avancado/grade.ts");
const { validarConfiguracao } = await import("../lib/avancado/configuracao.ts");
const { patrimonios } = await import("../lib/avancado/governo.ts");
const { abrirLeilao } = await import("../lib/avancado/leiloes.ts");
const { criarBot } = await import("../lib/avancado/participacaoBots.ts");
const { jogoDoJogador } = await import("../lib/partida/estado.ts");

const [quantidade = 60, rodadas = 24, primeiraSemente = 1] = process.argv.slice(2, 5).map(Number);
const controleMultas = !process.argv.includes("--sem-controle-multas");
const apenasNovos = process.argv.includes("--liga-novos");
if (![quantidade, rodadas, primeiraSemente].every((n) => Number.isSafeInteger(n) && n > 0))
  throw new Error("use: simular:bots -- <partidas> <rodadas> <primeira semente> [--sem-controle-multas] [--liga-novos]");
const perfis = apenasNovos ? (["INVESTIDOR", "NEGOCIADOR", "PRUDENTE"] as const).flatMap((perfil) => [perfil, perfil])
  : (["BASICO", "ESTRATEGICO", "INVESTIDOR", "NEGOCIADOR", "PRUDENTE"] satisfies NivelBot[]);
const tempo = performance.now();

for (let indice = 0; indice < quantidade; indice++) {
  const id = primeiraSemente + indice;
  semente = Math.imul(id, 0x9e3779b1) >>> 0;
  const concentracao = id % 3 === 0;
  const configuracao = validarConfiguracao({
    ...configuracaoPadrao,
    quantidade: id % 2 ? 32 : 58,
    propostas: 2,
    acompanharTitulos: true,
    intervaloLeiloes: 3,
    bloquearCasasDoBancoPorCompanhia: false,
    carenciaOfertaMulta: 1 + id % 2,
    cidadesAdjacentes: concentracao ? 2 : 3,
    monopolio: concentracao ? 45 : 60,
  }, 0);
  const grades = gerarGrades(configuracao);
  const grade = grades[id % grades.length];
  const titulos = selecionarTitulos(configuracao, grade, id, 1, 0);
  let jogo: JogoRecord = { id, nome: "Simulação", dataCriacao: "", ativo: true, propostas: [], jogadores: [],
    titulos, dimensoes: { largura: grade.largura, altura: grade.altura }, configuracao };
  const participantes = [...perfis.slice(indice % perfis.length), ...perfis.slice(0, indice % perfis.length)];
  for (const [posicao, perfil] of participantes.entries()) {
    const bot = criarBot(jogo, `${perfil} ${posicao + 1}`, perfil);
    jogoDoJogador(bot, configuracao.saldoInicialCentavos);
    jogo.jogadores.push(bot);
  }
  jogo.turno = { jogadorId: jogo.jogadores[0].id, rodada: 1, fase: "DADO", duplas: 0 };
  abrirLeilao(jogo, 1);
  const atividade = new Map(jogo.jogadores.map(({ id }) => [id, { ordens: 0, comprasPublicadas: 0, vendasPublicadas: 0,
    ofertasAntimonopolio: 0, lances: 0, obras: 0 }]));
  let passos = 0;
  while (jogo.turno!.rodada <= rodadas) {
    const jogadorId = jogo.turno!.jogadorId;
    const passo = executarPassoBot(jogo, passos, controleMultas);
    if (!passo || ++passos > rodadas * perfis.length * 150) throw new Error(`partida ${id} interrompida na rodada ${jogo.turno!.rodada}`);
    const eventos = atividade.get(jogadorId)!;
    const { acao } = passo;
    if (acao.tipo === "ORDEM") {
      eventos.ordens++;
      if (acao.oferta.lado === "COMPRA") eventos.comprasPublicadas++;
      else {
        eventos.vendasPublicadas++;
        if (passo.jogo.turno?.etapaBot === 3) eventos.ofertasAntimonopolio++;
      }
    }
    if (acao.tipo === "CONSTRUIR") eventos.obras++;
    if (acao.tipo === "LANCE_LEILAO") eventos.lances++;
    jogo = passo.jogo;
  }
  const placar = patrimonios(jogo).sort((a, b) => b.patrimonioCentavos - a.patrimonioCentavos);
  const resultados = placar.map((score, indice) => {
    const bot = jogo.jogadores.find(({ id }) => id === score.jogadorId)!;
    const extrato = bot.partida?.extrato ?? [];
    const multas = extrato.filter(({ motivo, tipo }) => tipo === "COBRANCA" && motivo.startsWith("Multa antimonopólio"));
    const compras = extrato.filter(({ motivo, tipo }) => tipo === "COBRANCA" && motivo === "Mercado · Cotas");
    return {
      perfil: bot.bot, colocacao: indice + 1, ...score, ...atividade.get(bot.id),
      multas: multas.length, multaCentavos: multas.reduce((total, item) => total + item.valorCentavos, 0),
      comprasCotas: compras.length, comprasCentavos: compras.reduce((total, item) => total + item.valorCentavos, 0),
    };
  });
  process.stdout.write(JSON.stringify({ id, controleMultas, apenasNovos, concentracao, titulos: titulos.length, rodadas, passos, resultados }) + "\n");
}
console.error(`${quantidade} partidas de ${perfis.length} bots × ${rodadas} rodadas em ${((performance.now() - tempo) / 1000).toFixed(1)}s`);
