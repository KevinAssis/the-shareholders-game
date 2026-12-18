import type { Jogo, Titulo } from "@core";
import type { JogoRecord } from "../types.ts";

export function toPublicJogo(jogo: JogoRecord, incluirTabuleiro = false): Jogo {
  const { id, nome, dataCriacao, ativo } = jogo;
  const dados = { id, nome, dataCriacao, ativo, preparado: jogo.preparado, encerrado: jogo.encerrado,
    jogadores: !ativo && incluirTabuleiro ? jogo.jogadores.map(({ id, nome, iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone }) =>
      ({ id, nome, iconePeao, fotoPeao, modeloPeao, corPeao, nomeComIcone })) : undefined,
    configuracao: jogo.configuracao, configuracaoDoMapa: !ativo ? jogo.configuracaoDoMapa : undefined,
    revisaoMapa: jogo.dimensoes && (jogo.revisaoMapa ?? jogo.titulos[0]?.id) };
  if (jogo.dimensoes) {
    return { ...dados, mapa: incluirTabuleiro ? { ...jogo.dimensoes, titulos: jogo.titulos } : undefined };
  }
  if (!incluirTabuleiro || !ativo) return dados;
  const tabuleiro: Titulo[][] = [];
  for (const titulo of jogo.titulos) {
    tabuleiro[titulo.posY] ??= [];
    tabuleiro[titulo.posY][titulo.posX] = titulo;
  }
  return { ...dados, tabuleiro };
}
