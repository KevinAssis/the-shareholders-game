import { COLUNAS, LINHAS, contagemCasas, contagemDefesas, indiceCasa, type EstadoEspectador } from "@core";
import { Router } from "express";
import { economia } from "../../lib/avancado/economia.ts";
import { patrimonios } from "../../lib/avancado/governo.ts";
import { basesUsadas } from "../../lib/catalogo.ts";
import { comJurosPendentes } from "../../lib/partida/carteira.ts";
import type { RouteContext } from "../context.ts";

export function espectadorRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:id/espectador", (req, res) => {
    const salvo = ctx.state.jogos.get(Number(req.params.id));
    if (!salvo) return void res.status(404).json({ erro: "jogo não encontrado" });

    const jogo = comJurosPendentes(salvo, Date.now());
    const { id, nome, ativo } = jogo;
    const titulos = ativo || jogo.preparado ? jogo.titulos : [];
    const mapaId = titulos.length ? jogo.revisaoMapa ?? titulos[0].id : undefined;
    const carteiraPublica = new Map(patrimonios({ ...jogo, titulos }).map((p) => [p.jogadorId, p]));
    const controle = new Map<number, { titulos: number; defesas: number }>();
    const construcoes: NonNullable<EstadoEspectador["construcoes"]> = [];
    const defesas: NonNullable<EstadoEspectador["defesas"]> = [];
    for (const [indice, titulo] of titulos.entries()) {
      const posicao = jogo.dimensoes ? indice : indiceCasa(titulo.posX, titulo.posY);
      if (titulo.casas > 0) construcoes.push([posicao, contagemCasas(titulo)]);
      if (titulo.defesas > 0) defesas.push([posicao, contagemDefesas(titulo)]);
      if (titulo.jogadorId === null) continue;
      const anterior = controle.get(titulo.jogadorId) ?? { titulos: 0, defesas: 0 };
      anterior.titulos++;
      anterior.defesas += titulo.defesas;
      controle.set(titulo.jogadorId, anterior);
    }
    const jogadores = jogo.jogadores.map((jogador) => ({
      ...carteiraPublica.get(jogador.id)!,
      ...(controle.get(jogador.id) ?? { titulos: 0, defesas: 0 }),
      nome: jogador.nome,
      bot: jogador.bot,
      iconePeao: jogador.iconePeao,
      fotoPeao: jogador.fotoPeao,
      modeloPeao: jogador.modeloPeao,
      corPeao: jogador.corPeao,
      nomeComIcone: jogador.nomeComIcone,
      posicao: jogador.partida?.posicao ?? 0,
      jogada: jogador.partida?.jogada,
    }));
    const evento = jogo.encerrado ? undefined : jogo.olimpiadas;
    const posicaoOlimpiadas = evento ? titulos.findIndex(({ id }) => id === evento.tituloId) : -1;
    const turno = jogo.encerrado ? undefined : jogo.turno;
    const estado: EstadoEspectador = {
      id, nome, ativo, encerrado: !!jogo.encerrado, mapaId, jogadores, construcoes, defesas,
      totalTitulos: titulos.length, economia: economia(jogo),
      olimpiadas: evento && posicaoOlimpiadas >= 0 ? { posicao: posicaoOlimpiadas, bonus: evento.bonus, rodada: evento.rodada } : undefined,
      agora: Date.now(), movimentos: jogo.movimentos,
      turno: turno && { expiraEm: turno.expiraEm, pausaTurno: turno.pausaTurno, rodada: turno.rodada, fase: turno.fase, jogadorId: turno.jogadorId },
    };
    if (mapaId !== undefined && Number(req.query.mapa) !== mapaId) {
      // A projeção do formato antigo usa a ordem do percurso para que os peões mantenham suas posições.
      const ordenados = jogo.dimensoes ? titulos : [...titulos].sort((a, b) =>
        indiceCasa(a.posX, a.posY) - indiceCasa(b.posX, b.posY));
      estado.mapa = {
        ...(jogo.dimensoes ?? { largura: COLUNAS, altura: LINHAS }),
        titulos: ordenados.map(({ tituloBaseId, posX, posY, cor, valorCentavos, nivel }) =>
          ({ tituloBaseId, posX, posY, cor, valorCentavos, nivel })),
      };
      estado.bases = basesUsadas(titulos.map((titulo) => titulo.tituloBaseId));
    }
    res.set("Cache-Control", "no-store").json(estado);
  });
  return router;
}
