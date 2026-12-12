import { configuracaoPadrao, type Configuracao, type NivelBot, type Titulo } from "@core";
import { executarPassoBot } from "../lib/avancado/bots.ts";
import { validarConfiguracao } from "../lib/avancado/configuracao.ts";
import { economia } from "../lib/avancado/economia.ts";
import { liquidar } from "../lib/avancado/governo.ts";
import { perfisBots, type PerfilBot } from "../lib/avancado/estrategiasBots.ts";
import { gerarGrades, selecionarTitulos } from "../lib/avancado/grade.ts";
import { abrirLeilao } from "../lib/avancado/leiloes.ts";
import { criarBot } from "../lib/avancado/participacaoBots.ts";
import { executarAcao } from "../lib/partida/acoes.ts";
import { jurosPorMinuto } from "../lib/partida/carteira.ts";
import { AcaoInvalida, jogoDoJogador, type ContextoPartida } from "../lib/partida/estado.ts";
import type { JogoRecord } from "../types.ts";
import { acaoEconomica, descrever, opcoes, opcoesHibridas } from "../lib/avancado/opcoesBot.ts";
import { ajustarTesouraria } from "./tesouraria.ts";
import { vetorEstadoBot } from "../lib/avancado/observacaoBot.ts";

export const familias = {
  padrao: {},
  mercado: { intervaloLeiloes: 3, acompanharTitulos: true, bloquearCasasDoBancoPorCompanhia: false },
  concentracao: { intervaloLeiloes: 2, monopolio: 42, cidadesAdjacentes: 2, carenciaOfertaMulta: 2 },
  construcao: { acompanharTitulos: true, liquidarObrasPorCusto: true, aluguel: "EXPONENCIAL",
    reservasCompanhias: { completar: true, niveis: { CONSTRUCAO: [1, 2], MATERIAIS: [], DEFESA: [1], ATAQUE: [] }, tipos: [], combustivel: [] } },
  mobilidade: { direitosMovimento: true, malha: { ...configuracaoPadrao.malha, cruzamentos: 2, semSaida: 1 },
    reservasCompanhias: { completar: true, niveis: { CONSTRUCAO: [], MATERIAIS: [], DEFESA: [], ATAQUE: [] }, tipos: ["AVIACAO"], combustivel: [8, 16] } },
  credito: { periodicidadeJuros: "MINUTO", contratosOperacao: true, impostos: { padrao: 12 },
    saldoInicialCentavos: 100_000, adicionalJurosAntigos: 1 },
  governo: { intervaloOlimpiadas: 4, candidaturaOlimpiadas: true, beneficioComArrecadacao: true,
    indiceComReservas: true, saldoInicialTesouroSocialCentavos: 200_000 },
  combinada: { intervaloLeiloes: 4, carenciaOfertaMulta: 3, monopolio: 52, cidadesAdjacentes: 2,
    direitosMovimento: true, acompanharTitulos: true, periodicidadeJuros: "JOGADA", aluguel: "EXPONENCIAL" },
} satisfies Record<string, Partial<Configuracao>>;

export type Familia = keyof typeof familias;
export const candidatos = [
  "LIQUIDEZ", "CONTEXTUAL", "LOTES", "NAVEGADOR", "FIANCA", "AQUISICAO", "RECEBIVEIS", "TATICO",
  "INVESTIMENTO", "PORTFOLIO", "PLANEJADOR_TATICO", "MOBILIDADE", "TRAFEGO", "CAIXA", "LEILOEIRO", "ADAPTATIVO",
  "REINVESTIDOR", "REINVESTIDOR_PRUDENTE", "REINVESTIDOR_TATICO", "OBRA_RAPIDA",
  "COTAS_RESERVADAS", "CREDITO_SELETIVO", "CAIXA_DE_OBRAS", "RETORNO_REALIZAVEL", "PROPRIETARIO_BASE",
  "CIDADES_PRIMEIRO", "CIDADES_ANTECIPADAS",
] as const;
type Candidato = typeof candidatos[number];
export const hibridos = [
  "HIBRIDO", "HIBRIDO_TOP", "HIBRIDO_VALOR", "HIBRIDO_ROTA", "HIBRIDO_COMBINADO", "HIBRIDO_LOTE",
  "HIBRIDO_UNITARIO", "HIBRIDO_ROTA_TOP",
] as const;
type Hibrido = typeof hibridos[number];
export type Assento = NivelBot | "ATUAL" | "ANTERIOR" | "HIBRIDO_SERVIDOR" | Hibrido | Candidato;

function hibrido(perfil: Assento): perfil is Hibrido {
  return (hibridos as readonly string[]).includes(perfil);
}

function usaRede(perfil: Assento) {
  return perfil === "ATUAL" || perfil === "ANTERIOR" || hibrido(perfil);
}

function candidato(perfil: Assento): perfil is Candidato {
  return (candidatos as readonly string[]).includes(perfil);
}

function parametros(perfil: Candidato, ctx: ContextoPartida): PerfilBot {
  const { jogo } = ctx;
  const investidor = perfisBots.INVESTIDOR!;
  const retorno = perfisBots.RETORNO!;
  const planejador = perfisBots.PLANEJADOR!;
  const proprietario = { ...perfisBots.FOCO_TITULOS!, comprarAntesDeRolar: false };
  switch (perfil) {
    case "LIQUIDEZ":
      return { ...investidor, reserva: .34, toleranciaMulta: .025, obras: 7 };
    case "CONTEXTUAL": {
      const config = jogo.configuracao!;
      const turno = jogo.turno!;
      const jogador = jogo.jogadores.find(({ id }) => id === turno.jogadorId)!;
      const { saldoCentavos } = jogador.partida!;
      const meio = config.saldoInicialCentavos ?? 150_000;
      const concentrado = config.monopolio < 55 || config.cidadesAdjacentes < 3;
      const reserva = turno.rodada <= 4 ? .11 : .20 + Number(concentrado) * .14 + Number(saldoCentavos < meio * .45) * .08;
      return { ...investidor, reserva, toleranciaMulta: concentrado ? .02 : .05,
        obras: concentrado ? 8 : 11, lance: turno.rodada <= 5 ? 1.23 : 1.12 };
    }
    case "LOTES":
      return { ...retorno, retorno: { lotes: [1, 2, 3, 5] } };
    case "NAVEGADOR":
      return { ...retorno, retorno: {}, rotaEconomica: true };
    case "FIANCA":
      return { ...retorno, retorno: {}, limiteFianca: .10 };
    case "AQUISICAO":
      return { ...retorno, retorno: {}, reserva: .06, lance: 1.30, toleranciaMulta: .07 };
    case "RECEBIVEIS":
      return { ...retorno, retorno: { valorDivida: .20, horizonte: 12, multiplicadorCusto: 1.15 } };
    case "TATICO":
      return { ...retorno, retorno: {}, taticas: true };
    case "INVESTIMENTO":
      return { ...retorno, reserva: .08, lance: 1.25, retorno: { lotes: [1, 2, 3, 5], horizonte: 10 } };
    case "PORTFOLIO": {
      const rodada = jogo.turno!.rodada;
      return { ...retorno, reserva: rodada <= 8 ? .07 : .15, lance: rodada <= 8 ? 1.30 : 1.16,
        toleranciaMulta: rodada <= 8 ? .05 : .03, retorno: { lotes: [1, 2, 3, 5], horizonte: 9, valorDivida: .035 } };
    }
    case "PLANEJADOR_TATICO":
      return { ...planejador, taticas: true };
    case "MOBILIDADE":
      return { ...planejador, viagens: true };
    case "TRAFEGO":
      return { ...planejador, retorno: { ...planejador.retorno, preverChegadas: true } };
    case "CAIXA": case "LEILOEIRO": case "ADAPTATIVO":
      return ajustarTesouraria(ctx, planejador, perfil);
    case "REINVESTIDOR":
      return { ...planejador, obrasPorTurno: 2 };
    case "REINVESTIDOR_PRUDENTE":
      return { ...planejador, reserva: .14, obrasPorTurno: 3 };
    case "REINVESTIDOR_TATICO":
      return { ...planejador, obrasPorTurno: 2, taticas: true };
    case "OBRA_RAPIDA":
      return { ...planejador, reserva: .075, obrasPorTurno: jogo.configuracao?.aluguel === "EXPONENCIAL" ? 3 : 2 };
    case "COTAS_RESERVADAS":
      return { ...proprietario, reterCotas: true };
    case "CREDITO_SELETIVO":
      return { ...proprietario, jurosMinimosPagamento: .02 };
    case "CAIXA_DE_OBRAS":
      return { ...proprietario, reterCotas: true, jurosMinimosPagamento: .02 };
    case "RETORNO_REALIZAVEL":
      return { ...proprietario, retorno: { ...proprietario.retorno, valorDivida: 0 } };
    case "PROPRIETARIO_BASE":
      return proprietario;
    case "CIDADES_PRIMEIRO":
      return { ...proprietario, priorizarCidades: true };
    case "CIDADES_ANTECIPADAS":
      return { ...proprietario, priorizarCidades: true, comprarAntesDeRolar: true };
  }
}
export interface Pedido {
  semente: number;
  rodadas: number;
  quantidade: number;
  familia: Familia;
  assentos: Assento[];
  horizonteIncerto?: boolean;
  obrasEmLote?: boolean;
}

export interface Decisao {
  assento: number;
  estado: number[];
  acoes: number[][];
  estadosProjetados?: [indice: number, estado: number[]][];
}
export type Resposta =
  | { decisao: Decisao; invalida?: boolean }
  | { placar: number[]; passos: number };

export let sorteio = Math.random;

export class Ambiente {
  private jogo: JogoRecord;
  private semente: number;
  private agora = 60_000;
  private passos = 0;
  private economicas = 0;
  private janela?: number;
  private vizinhos: Map<number, Titulo[]>;
  private disponiveis: ReturnType<typeof opcoes> = [];

  constructor(private pedido: Pedido) {
    this.semente = pedido.semente >>> 0;
    this.assumirSorteio();
    const { quantidade, familia, assentos } = pedido;
    const configuracao = validarConfiguracao({ ...familias[familia], propostas: 2, quantidade }, assentos.length);
    const grades = gerarGrades(configuracao);
    const grade = grades[Math.floor(sorteio() * grades.length)];
    const titulos = selecionarTitulos(configuracao, grade, 1, 1, assentos.length);
    this.jogo = {
      id: 1, nome: "Treino", dataCriacao: "", ativo: true, propostas: [], jogadores: [], titulos,
      dimensoes: { largura: grade.largura, altura: grade.altura }, configuracao,
    };
    for (const [i, perfil] of assentos.entries()) {
      const bot = perfil === "HIBRIDO_SERVIDOR" ? "HIBRIDO" : usaRede(perfil) ? "BASICO" : candidato(perfil) ? "INVESTIDOR" : perfil;
      const jogador = criarBot(this.jogo, `Jogador ${i + 1}`, bot);
      jogoDoJogador(jogador, configuracao.saldoInicialCentavos);
      this.jogo.jogadores.push(jogador);
    }
    this.jogo.turno = { jogadorId: this.jogo.jogadores[0].id, fase: "DADO", rodada: 1, duplas: 0 };
    abrirLeilao(this.jogo, 1);
    const mapa = new Map(titulos.map((titulo) => [`${titulo.posX},${titulo.posY}`, titulo]));
    this.vizinhos = new Map(titulos.map(({ id, posX, posY }) => [id,
      [[1, 0], [-1, 0], [0, 1], [0, -1]].flatMap(([dx, dy]) => {
        const item = mapa.get(`${posX + dx},${posY + dy}`);
        return item ? [item] : [];
      })]));
  }

  private assumirSorteio() {
    sorteio = () => {
      this.semente = (Math.imul(this.semente, 1664525) + 1013904223) >>> 0;
      return this.semente / 2 ** 32;
    };
  }

  private contexto(jogo = this.jogo, jogadorId = this.janela ?? jogo.turno!.jogadorId) {
    const jogador = jogo.jogadores.find(({ id }) => id === jogadorId)!;
    return { jogo, jogador, carteira: jogador.partida!, agora: this.agora };
  }

  private registrarPasso(jogo: JogoRecord, economica: boolean) {
    const turno = this.jogo.turno!;
    this.passos++;
    if (turno.jogadorId !== jogo.turno!.jogadorId || turno.rodada !== jogo.turno!.rodada) {
      const indice = jogo.jogadores.findIndex(({ id }) => id === turno.jogadorId);
      if (jogo.turno!.rodada <= this.pedido.rodadas && usaRede(this.pedido.assentos[indice])) this.janela = turno.jogadorId;
      this.economicas = 0;
      this.agora += 20_000;
      if (jogo.configuracao?.periodicidadeJuros === "MINUTO" && this.agora % 60_000 === 0) {
        const { juros } = economia(jogo);
        for (const jogador of jogo.jogadores) jurosPorMinuto(jogo, jogador.partida!, this.agora, juros);
      }
    } else if (economica) this.economicas++;
    for (const jogador of jogo.jogadores) delete jogador.partida!.extrato;
    this.jogo = jogo;
  }

  private vetorEstado(ctx: ReturnType<Ambiente["contexto"]>, economicas = this.economicas): number[] {
    const local = ctx.jogo.titulos[ctx.jogador.partida!.posicao];
    return vetorEstadoBot(ctx, this.vizinhos.get(local.id)?.length ?? 0, economicas,
      this.pedido.horizonteIncerto ? undefined : this.pedido.rodadas, this.janela !== undefined);
  }

  private observar(): Decisao {
    const ctx = this.contexto();
    const { jogo, jogador } = ctx;
    // A cópia de estado a cada ação troca as referências dos títulos.
    const porId = new Map(jogo.titulos.map((titulo) => [titulo.id, titulo]));
    const vizinhos = new Map([...this.vizinhos].map(([id, adjacentes]) => [id, adjacentes.map((titulo) => porId.get(titulo.id)!)]));
    const assento = jogo.jogadores.indexOf(jogador);
    const decisao: Decisao = {
      assento,
      estado: this.vetorEstado(ctx),
      acoes: descrever(ctx, this.disponiveis, vizinhos),
    };
    if (this.pedido.assentos[assento] === "HIBRIDO_VALOR" || this.pedido.assentos[assento] === "HIBRIDO_COMBINADO") {
      const estadosProjetados: NonNullable<Decisao["estadosProjetados"]> = [];
      for (const [indice, { acao }] of this.disponiveis.entries()) {
        if (acao.tipo !== "CONSTRUIR") continue;
        const copia = structuredClone(jogo);
        const projetado = this.contexto(copia);
        const semente = this.semente;
        try {
          executarAcao(copia, projetado.jogador, acao, this.agora);
          estadosProjetados.push([indice, this.vetorEstado(projetado, this.economicas + 1)]);
        } catch (erro) {
          if (!(erro instanceof AcaoInvalida)) throw erro;
        } finally {
          this.semente = semente;
        }
      }
      if (estadosProjetados.length) decisao.estadosProjetados = estadosProjetados;
    }
    return decisao;
  }

  private escolherOpcoesHibridas(perfil: Hibrido, ctx: ReturnType<Ambiente["contexto"]>) {
    const rotaEconomica = perfil === "HIBRIDO_ROTA" || perfil === "HIBRIDO_COMBINADO" || perfil === "HIBRIDO_ROTA_TOP";
    const opcoesEmLote = perfil !== "HIBRIDO" && perfil !== "HIBRIDO_ROTA" && perfil !== "HIBRIDO_UNITARIO";
    const variasOpcoes = opcoesEmLote && perfil !== "HIBRIDO_LOTE" || perfil === "HIBRIDO_UNITARIO";
    this.disponiveis = opcoesHibridas(ctx, this.disponiveis, { rotaEconomica, opcoesEmLote, variasOpcoes });
  }

  private aplicar(indice: number, obrigatoria: boolean): boolean {
    const escolha = this.disponiveis[indice];
    if (!escolha) throw new Error(`ação inexistente: ${indice}`);
    if (escolha.acao.tipo === "PASSAR_JANELA") {
      this.janela = undefined;
      return true;
    }
    const foraDoTurno = this.janela !== undefined;
    const jogo = structuredClone(this.jogo);
    const { jogador } = this.contexto(jogo);
    const semente = this.semente;
    try {
      executarAcao(jogo, jogador, escolha.acao, this.agora);
    } catch (erro) {
      if (!(erro instanceof AcaoInvalida) || obrigatoria) throw erro;
      this.semente = semente;
      this.disponiveis.splice(indice, 1);
      return false;
    }
    if (foraDoTurno) this.janela = undefined;
    this.registrarPasso(jogo, !foraDoTurno && acaoEconomica(escolha.acao.tipo));
    return true;
  }

  avancar(indice?: number): Resposta {
    this.assumirSorteio();
    if (indice !== undefined && !this.aplicar(indice, false)) return { decisao: this.observar(), invalida: true };
    while (this.jogo.turno!.rodada <= this.pedido.rodadas) {
      if (this.passos >= this.pedido.rodadas * this.pedido.assentos.length * 160) {
        throw new Error(`partida ${this.pedido.semente} excedeu o limite de ações`);
      }
      const ctx = this.contexto();
      if (this.jogo.turno!.janelaBotId !== undefined) {
        const passo = executarPassoBot(this.jogo, this.agora, true, true);
        if (!passo) throw new Error("janela de bot sem resposta");
        this.registrarPasso(passo.jogo, false);
        continue;
      }
      if (this.janela !== undefined) {
        this.disponiveis = opcoes(ctx, true, true);
        if (this.disponiveis.length > 1) return { decisao: this.observar() };
        this.janela = undefined;
        continue;
      }
      const perfil = this.pedido.assentos[this.jogo.jogadores.indexOf(ctx.jogador)];
      if (!usaRede(perfil)) {
        const ajuste = candidato(perfil) ? parametros(perfil, ctx) : undefined;
        const passo = executarPassoBot(this.jogo, this.agora, true, true, ajuste);
        if (!passo) throw new Error("bot de referência deixou de jogar");
        this.registrarPasso(passo.jogo, false);
        continue;
      }
      this.disponiveis = opcoes(ctx, this.economicas < 4, false, this.pedido.obrasEmLote && !hibrido(perfil));
      if (hibrido(perfil)) this.escolherOpcoesHibridas(perfil, ctx);
      if (this.disponiveis.length > 1) return { decisao: this.observar() };
      this.aplicar(0, true);
    }
    liquidar(this.contexto());
    const patrimonio = new Map(this.jogo.placar!.map((item) => [item.jogadorId, item.patrimonioCentavos]));
    return { placar: this.jogo.jogadores.map(({ id }) => patrimonio.get(id)!), passos: this.passos };
  }
}
