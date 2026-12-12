import { ehIconePeao, ladoFotoPeao } from "@core";
import { createHash } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { PNG } from "pngjs";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function peaoJogadorRouter(ctx: RouteContext): Router {
  const router = Router();
  router.get("/:idJogo/peao/:idJogador/:versao.png", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.idJogo));
    const jogador = jogo?.jogadores.find((item) => item.id === Number(req.params.idJogador));
    if (!jogador?.pixelsPeaoPng || jogador.fotoPeao !== `/api/jogadores${req.path}`) return void res.sendStatus(404);
    res.set({ "Cache-Control": "public, no-cache", "X-Content-Type-Options": "nosniff" });
    res.type("png").send(Buffer.from(jogador.pixelsPeaoPng, "base64"));
  });

  function peao(req: Request, res: Response): void {
    const idJogo = Number(req.params.idJogo);
    const jogo = ctx.state.jogos.get(idJogo);
    const id = lerSessao(req.get("Authorization"), idJogo);
    const jogador = jogo?.jogadores.find((item) => item.id === id);
    if (!jogo || !jogador) return void res.status(401).json({ erro: "não autorizado" });
    const atual = { iconePeao: jogador.iconePeao ?? null, fotoPeao: jogador.fotoPeao ?? null, corPeao: jogador.corPeao ?? null,
      nomeComIcone: jogador.nomeComIcone ?? false };
    if (req.method === "GET" || req.method === "HEAD") {
      return void res.json(atual);
    }

    const iconePeao: unknown = req.body?.iconePeao;
    if (iconePeao !== null && !ehIconePeao(iconePeao)) {
      return void res.status(400).json({ erro: "ícone de peão inválido" });
    }
    const cor: unknown = req.body?.corPeao === undefined ? atual.corPeao : req.body.corPeao;
    if (cor !== null && (typeof cor !== "string" || !/^#[a-f\d]{6}$/i.test(cor))) {
      return void res.status(400).json({ erro: "cor de peão inválida" });
    }
    const nomeComIcone: unknown = req.body?.nomeComIcone === undefined ? atual.nomeComIcone : req.body.nomeComIcone;
    if (typeof nomeComIcone !== "boolean") return void res.status(400).json({ erro: "exibição de nome inválida" });

    let fotoPeao = atual.fotoPeao;
    let pixelsPeaoPng = jogador.pixelsPeaoPng;
    const pixels: unknown = req.body?.pixelsFoto;
    if (pixels === null || iconePeao !== null) {
      fotoPeao = null;
      pixelsPeaoPng = undefined;
    }
    if (pixels !== null && pixels !== undefined) {
      const bytes = ladoFotoPeao * ladoFotoPeao * 4;
      if (iconePeao !== null || typeof pixels !== "string" || pixels.length !== Math.ceil(bytes / 3) * 4 ||
        !/^[a-z\d+/]+={0,2}$/i.test(pixels)) return void res.status(400).json({ erro: "imagem de peão inválida" });
      const data = Buffer.from(pixels, "base64");
      if (data.length !== bytes) return void res.status(400).json({ erro: "imagem de peão inválida" });
      const versao = createHash("sha256").update(data).digest("hex").slice(0, 24);
      fotoPeao = `/api/jogadores/${idJogo}/peao/${id}/${versao}.png`;
      if (fotoPeao !== atual.fotoPeao) {
        const png = new PNG({ width: ladoFotoPeao, height: ladoFotoPeao });
        png.data = data;
        pixelsPeaoPng = PNG.sync.write(png).toString("base64");
      }
    }

    const corPeao = cor?.toLowerCase() ?? null;
    if (atual.iconePeao !== iconePeao || atual.fotoPeao !== fotoPeao || atual.corPeao !== corPeao || atual.nomeComIcone !== nomeComIcone) {
      const jogadores = jogo.jogadores.map((item) => item.id === id ? { ...item,
        iconePeao: iconePeao ?? undefined, fotoPeao: fotoPeao ?? undefined, pixelsPeaoPng,
        corPeao: corPeao ?? undefined, nomeComIcone } : item);
      saveJogo(ctx.state, { ...jogo, jogadores });
      ctx.broadcast({ tipo: "peao-alterado", idJogo, id });
    }
    res.json({ iconePeao, fotoPeao, corPeao, nomeComIcone });
  }
  router.route("/:idJogo/peao").get(peao).put(peao);
  return router;
}
