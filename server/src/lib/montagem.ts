import type { Configuracao, OpcoesCopiaJogo, Titulo } from "@core";
import type { JogoRecord, MontagemInicial } from "../types.ts";
import { renovarGrades } from "./avancado/grade.ts";
import { definirRegraDaConfiguracao } from "./avancado/regras.ts";

export function guardarMontagem(jogo: JogoRecord): MontagemInicial {
  const { configuracao, configuracaoDoMapa, grades, mapasPorProposta, propostaAprovadaId, preparado,
    dimensoes, titulos, jogadores } = jogo;
  return structuredClone({ configuracao, configuracaoDoMapa, grades, mapasPorProposta, propostaAprovadaId,
    preparado, dimensoes, titulos, jogadores });
}

export function copiarMontagem(origem: JogoRecord, id: number, nome: string, opcoes: OpcoesCopiaJogo,
  configuracaoPadrao: () => Configuracao) {
  const montagem = origem.montagemInicial ?? origem;
  const configuracao = structuredClone((opcoes.configuracao && montagem.configuracao) || configuracaoPadrao());
  const estadoInicialConhecido = !!origem.montagemInicial || (!origem.ativo && !origem.encerrado);
  const titulosDaOrigem = new Map<number, Titulo>();
  if (!estadoInicialConhecido) {
    const porId = new Map(origem.titulos.map((titulo) => [titulo.id, titulo]));
    for (const { situacao, anterior } of [...(origem.votos ?? [])].reverse()) {
      if (situacao !== "APROVADO" || !anterior) continue;
      if (anterior.tipo === "TITULO") {
        const titulo = titulosDaOrigem.get(anterior.tituloId) ?? porId.get(anterior.tituloId);
        if (opcoes.tabuleiro && titulo) titulosDaOrigem.set(titulo.id, { ...titulo,
          [anterior.campo]: anterior.campo === "repasse" ? anterior.valor / 100 : anterior.valor });
      } else if (opcoes.configuracao) definirRegraDaConfiguracao(configuracao, structuredClone(anterior));
    }
  }
  const jogo: JogoRecord = {
    id, nome, dataCriacao: new Date().toISOString(), ativo: false, edicaoCoordenada: true,
    configuracao, jogadores: [], titulos: [], propostas: [],
  };

  let nextId = id + 1;
  let proximoIdBot = 0;
  const admissoes = new Set(origem.montagemInicial ? [] : origem.admissoes?.map(({ jogadorId }) => jogadorId));
  const participantes = montagem.jogadores.filter(({ id, bot }) => !admissoes.has(id) &&
    (bot ? opcoes.bots : opcoes.jogadores));
  const ids = new Map(participantes.map(({ id, bot }) => [id, bot ? --proximoIdBot : nextId++]));
  jogo.jogadores = participantes.map(({ id: anterior, nome, bot, responsavelBotId, contaId, senhaHash, salt,
    iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone, pixelsPeaoPng }) => ({
    id: ids.get(anterior)!, jogoId: id, nome, bot, contaId, senhaHash, salt,
    responsavelBotId: responsavelBotId === undefined ? undefined : ids.get(responsavelBotId),
    iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone, pixelsPeaoPng,
  }));
  jogo.proximoIdBot = proximoIdBot || undefined;

  if (opcoes.tabuleiro) {
    function copiarTitulos(titulos: Titulo[]): Titulo[] {
      const novosIds = new Map(titulos.map(({ id }) => [id, nextId++]));
      return titulos.map(({ id: anterior, tituloBaseId, posX, posY, cor, nivel, valorCentavos, taxaCentavos,
        repasse, faces, materialId, jogadorId, casas, casasPorNivel, defesas, defesasPorNivel }) => ({
        id: novosIds.get(anterior)!, jogoId: id, tituloBaseId, posX, posY, cor, nivel, valorCentavos, taxaCentavos,
        repasse, faces, materialId: materialId === undefined ? undefined : novosIds.get(materialId),
        jogadorId: estadoInicialConhecido && jogadorId !== null ? ids.get(jogadorId) ?? null : null,
        casas: estadoInicialConhecido ? casas : 0,
        casasPorNivel: estadoInicialConhecido ? structuredClone(casasPorNivel) : undefined,
        defesas: estadoInicialConhecido ? defesas : 0,
        defesasPorNivel: estadoInicialConhecido ? structuredClone(defesasPorNivel) : undefined,
      }));
    }

    jogo.titulos = copiarTitulos(montagem.titulos.map((titulo) => titulosDaOrigem.get(titulo.id) ?? titulo));
    jogo.preparado = montagem.preparado || (origem.ativo && !montagem.dimensoes && !!jogo.titulos.length);
    jogo.configuracaoDoMapa = structuredClone(montagem.configuracaoDoMapa);
    jogo.dimensoes = structuredClone(montagem.dimensoes);
    jogo.grades = structuredClone(montagem.grades);
    jogo.propostaAprovadaId = montagem.propostaAprovadaId;
    if (montagem.mapasPorProposta) {
      jogo.mapasPorProposta = Object.fromEntries(Object.entries(montagem.mapasPorProposta).map(([proposta, mapa]) =>
        [proposta, { configuracao: structuredClone(mapa.configuracao), titulos: copiarTitulos(mapa.titulos) }]));
    }
    if (jogo.preparado && !jogo.dimensoes) {
      const celulas = jogo.titulos.map(({ posX, posY }) => ({ posX, posY }));
      jogo.dimensoes = celulas.reduce(({ largura, altura }, { posX, posY }) =>
        ({ largura: Math.max(largura, posX + 1), altura: Math.max(altura, posY + 1) }), { largura: 0, altura: 0 });
      jogo.configuracaoDoMapa = { ...configuracao, quantidade: celulas.length };
      jogo.propostaAprovadaId = 1;
      jogo.grades = [{ id: 1, ...jogo.dimensoes, celulas, editadaManualmente: true,
        configuracaoDaProposta: jogo.configuracaoDoMapa }];
    }
  }
  if (!jogo.grades?.length) jogo.grades = renovarGrades(configuracao, [], [], true);
  return { jogo, nextId };
}
