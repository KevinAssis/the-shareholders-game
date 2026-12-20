import { calcularPedagio, lotesDaTroca, podeAcessarBalcao, contagemCasas, contagemDefesas, saldoInicialDaPartida, type EstadoPartida, type Titulo } from "@core";
import type { JogoRecord, JogadorRecord } from "../../types.ts";
import { comJurosPendentes } from "../partida/carteira.ts";
import { geografico, jogoDoJogador, subtipo } from "../partida/estado.ts";
import { titulosEmRiscoDeMulta } from "./antimonopolio.ts";
import { cotacaoPassagemNoBalcao } from "./balcao.ts";
import { aluguel, bonusCor, corrigir, economia, patrimonioTitulo, taxaImposto, saldoDoTesouroSocial } from "./economia.ts";
import { rodadaParaCandidatura } from "./olimpiadas.ts";
import { patrimonios } from "./governo.ts";
import { custoTroca, nivelDaOrdem, ordemVisivel, podeNegociar, precoJusto, precoNoBalcaoDaOrdem, precoOrdem, referenciaOrdem, rodadaElegivelMulta } from "./mercado.ts";
import { preview } from "./movimento.ts";
import { acoesDaVisita } from "./visita.ts";

export function negocios(jogo: JogoRecord, jogador: JogadorRecord, desde?: number): Partial<EstadoPartida> {
  const contagens = new Map<string, number>();
  const titulos = new Map<number, Titulo>();
  const propriedades: Titulo[] = [];
  const aeroportos: Titulo[] = [];
  const posicao = jogador.partida?.posicao ?? 0;
  for (const titulo of jogo.titulos) {
    titulos.set(titulo.id, titulo);
    if ((podeAcessarBalcao(titulo, jogador.id, jogo.configuracao) || titulo === jogo.titulos[posicao]) && subtipo(titulo) === "AVIACAO") aeroportos.push(titulo);
    if (titulo.jogadorId === jogador.id && geografico(titulo)) propriedades.push(titulo);
    if (!titulo.cor || titulo.jogadorId === null) continue;
    const chave = `${titulo.jogadorId}:${titulo.cor}`;
    contagens.set(chave, (contagens.get(chave) ?? 0) + 1);
  }
  const agora = Date.now();
  const carteira = jogoDoJogador({ ...jogador }, saldoInicialDaPartida(jogo.configuracao));
  const atualizado = comJurosPendentes(jogo, agora);
  const mercado = economia(atualizado);
  const contexto = { jogo: atualizado, jogador, carteira, agora };
  const leilao = jogo.leilao;
  const indiceDaVez = jogo.jogadores.findIndex(({ id }) => id === jogo.turno?.jogadorId);
  return {
    turnosAteFimDaRodada: indiceDaVez >= 0 && !jogo.encerrado ? jogo.jogadores.length - indiceDaVez : undefined,
    leilao: leilao && { tituloId: leilao.tituloId, rodada: leilao.rodada, minimoCentavos: leilao.minimoCentavos,
      participantes: leilao.lances.length, seuLanceCentavos: leilao.lances.find(({ jogadorId }) => jogadorId === jogador.id)?.valorCentavos },
    resultadoLeilao: jogo.resultadoLeilao,
    candidaturasOlimpicas: rodadaParaCandidatura(jogo) && !jogo.encerrado ? jogo.candidaturasOlimpicas ?? [] : undefined,
    contratosOperacao: jogo.contratosOperacao?.filter((contrato) =>
      contrato.terminaAntesDaRodada || contrato.donoId === jogador.id || contrato.operadorId === jogador.id),
    tesouroSocial: saldoDoTesouroSocial(jogo),
    turno: jogo.encerrado ? undefined : jogo.turno,
    acoesDaVisita: acoesDaVisita(contexto),
    tarifasPassagem: Object.fromEntries(aeroportos.map((titulo) => [titulo.id, {
      1: cotacaoPassagemNoBalcao(contexto, titulo, 1, mercado),
      2: cotacaoPassagemNoBalcao(contexto, titulo, 2, mercado),
      3: cotacaoPassagemNoBalcao(contexto, titulo, 3, mercado),
    }])),
    caminhos: jogo.encerrado ? undefined : preview({ jogo, jogador: { ...jogador }, carteira, agora }),
    caminhosAjuste: !jogo.encerrado && jogo.turno?.jogadorId === jogador.id && jogo.turno.fase === "AJUSTE" && jogo.turno.dados
      ? [undefined, ...(jogo.turno.ajustesDeclarados ?? (jogo.turno.ajusteMovimento ? [jogo.turno.ajusteMovimento] : []))].map((ajuste) => ({
        ajuste, caminhos: preview({ jogo, jogador, carteira, agora }, jogo.turno!.dados![0] + jogo.turno!.dados![1] + (ajuste === "MAIS_UM" ? 1 : ajuste === "MENOS_UM" ? -1 : 0))!,
      })) : undefined,
    economia: mercado,
    avisosPropriedades: {
      semDefesa: propriedades.filter((titulo) =>
        contagemCasas(titulo).some((quantidade) => quantidade > 0) &&
        contagemDefesas(titulo).every((quantidade) => quantidade === 0)).map((titulo) => titulo.id),
      expostasAMulta: titulosEmRiscoDeMulta(atualizado, jogador.id, mercado.indice),
    },
    configuracao: jogo.configuracao,
    olimpiadas: jogo.encerrado ? undefined : jogo.olimpiadas,
    titulos: jogo.titulos,
    dimensoes: jogo.dimensoes,
    cotacoes: jogo.titulos.map((titulo) => {
      const cor = bonusCor(jogo, titulo, contagens);
      return { tituloId: titulo.id, impostoCotas: taxaImposto(atualizado, "COTAS", titulo), valorCentavos: patrimonioTitulo(titulo, mercado), bonusCor: cor,
        pedagioCentavos: subtipo(titulo) === "TRANSPORTE" ? calcularPedagio(titulo.taxaCentavos, mercado.indice, jogo.configuracao) : undefined,
        taxaCentavos: corrigir(titulo.taxaCentavos ?? 0, mercado), aluguelCentavos: aluguel(jogo, titulo, mercado, cor) };
    }),
    patrimonios: patrimonios(atualizado),
    ordens: (jogo.ordens ?? []).filter((ordem) => ordemVisivel(ordem, jogador.id))
      .map((ordem) => {
        if (ordem.troca) {
          const impostosTroca = { autor: 0, destinatario: 0 };
          for (const lote of lotesDaTroca(ordem)) {
            const titulo = titulos.get(lote.tituloId);
            if (titulo && lote.produto === "COTA") {
              impostosTroca[lote.doAutor ? "destinatario" : "autor"] += custoTroca(atualizado, titulo, lote.quantidade, mercado).imposto;
            }
          }
          return { ...ordem, impostosTroca, podeNegociar: podeNegociar(contexto, ordem, propriedades, mercado, titulos) };
        }
        const referencia = referenciaOrdem(atualizado, ordem, mercado, titulos);
        const precoAtualCentavos = precoOrdem(atualizado, ordem, mercado, titulos);
        return { ...ordem, nivelCasa: nivelDaOrdem(jogo, ordem, titulos), justo: precoJusto(atualizado, ordem, referencia, precoAtualCentavos),
          precoAtualCentavos,
          precoNoBalcaoCentavos: precoNoBalcaoDaOrdem(contexto, ordem, mercado, titulos),
          podeNegociar: podeNegociar(contexto, ordem, propriedades, mercado, titulos),
          rodadaElegivelMulta: rodadaElegivelMulta(jogo, ordem),
          precoReferenciaCentavos: referencia };
      }),
    votos: jogo.votos ?? [],
    multa: jogo.multa ?? 1,
    placar: jogo.placar,
    versao: jogo.versao,
    alteracoes: desde === undefined ? [] : (jogo.alteracoes ?? []).filter((item) => item.versao > desde),
  };
}
