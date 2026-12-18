import { ehIconePeao, ladoFotoPeao } from "@core";
import { createHash } from "node:crypto";
import { raw, Router, type NextFunction, type Request, type Response } from "express";
import { PNG } from "pngjs";
import { arquivoPeaoSalvo, BibliotecaCheia, espacoPeoesSalvos, guardarPeao, maximoModeloPeao, peaoSalvoExiste } from "../../lib/bibliotecaPeoes.ts";
import { modeloPeaoValido } from "../../lib/modeloPeao.ts";
import { lerSessao } from "../../lib/sessao.ts";
import { saveJogo } from "../../storage.ts";
import type { RouteContext } from "../context.ts";

export function peaoJogadorRouter(ctx: RouteContext): Router {
  const router = Router();

  function identidade(req: Request) {
    const idJogo = Number(req.params.idJogo);
    const jogo = ctx.state.jogos.get(idJogo);
    const id = lerSessao(req.get("Authorization"), idJogo);
    const jogador = jogo?.jogadores.find((item) => item.id === id && !item.bot);
    return jogo && jogador ? { jogo, jogador } : undefined;
  }

  router.get("/peoes-salvos/espaco", (_req, res) => {
    const { blocoBytes: _bloco, ...espaco } = espacoPeoesSalvos(ctx.state);
    res.set("Cache-Control", "no-store").json(espaco);
  });
  router.get("/peoes-salvos/:arquivo", (req, res, next) => {
    const arquivo = arquivoPeaoSalvo(ctx.state, req.params.arquivo);
    if (!arquivo) return void res.sendStatus(404);
    res.set({ "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" });
    res.type(arquivo.endsWith(".png") ? "png" : "model/gltf-binary");
    res.sendFile(arquivo, (erro) => { if (erro) next(erro); });
  });
  router.post("/:idJogo/peao/modelo", (req: Request, res: Response, next: NextFunction) => {
    if (!identidade(req)) return void res.status(401).json({ erro: "não autorizado" });
    if (!req.is("model/gltf-binary")) return void res.status(415).json({ erro: "envie um arquivo GLB" });
    next();
  }, raw({ type: "model/gltf-binary", limit: maximoModeloPeao, inflate: false }), async (req: Request, res: Response, next: NextFunction) => {
    try {
      const dados: unknown = req.body;
      if (!Buffer.isBuffer(dados) || !await modeloPeaoValido(dados)) {
        return void res.status(400).json({ erro: "GLB inválido. Use uma cena estática com até 30 mil triângulos e texturas PNG/JPEG internas de até 1024 px." });
      }
      if (!identidade(req)) return void res.status(401).json({ erro: "não autorizado" });
      res.json({ modeloPeao: guardarPeao(ctx.state, dados, "glb") });
    } catch (error) {
      if (error instanceof BibliotecaCheia) return void res.status(507).json({ erro: error.message });
      next(error);
    }
  }, (erro: { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (erro.status === 413) return void res.status(413).json({ erro: "O modelo pode ter até 2 MiB." });
    next(erro);
  });

  router.get("/:idJogo/peao/:idJogador/:versao.png", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.idJogo));
    const jogador = jogo?.jogadores.find((item) => item.id === Number(req.params.idJogador));
    if (!jogador?.pixelsPeaoPng || jogador.fotoPeao !== `/api/jogadores${req.path}`) return void res.sendStatus(404);
    res.set({ "Cache-Control": "public, no-cache", "X-Content-Type-Options": "nosniff" });
    res.type("png").send(Buffer.from(jogador.pixelsPeaoPng, "base64"));
  });

  function peao(req: Request, res: Response): void {
    const sessao = identidade(req);
    if (!sessao) return void res.status(401).json({ erro: "não autorizado" });
    const { jogo, jogador } = sessao;
    const idJogo = jogo.id;
    const id = jogador.id;
    const atual = { iconePeao: jogador.iconePeao ?? null, fotoPeao: jogador.fotoPeao ?? null, corPeao: jogador.corPeao ?? null,
      nomeComIcone: jogador.nomeComIcone ?? false, modeloPeao: jogador.modeloPeao };
    if (req.method === "GET" || req.method === "HEAD") return void res.json(atual);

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

    const modelo: unknown = req.body?.modeloPeao;
    if (modelo !== undefined && modelo !== null && !peaoSalvoExiste(ctx.state, modelo, "glb")) {
      return void res.status(400).json({ erro: "modelo 3D de peão inválido" });
    }
    const modeloPeao = modelo === undefined ? atual.modeloPeao : modelo ?? undefined;
    const pixels: unknown = req.body?.pixelsFoto;
    const fotoSalva: unknown = req.body?.fotoSalva;
    const arquivar = req.body?.arquivarFoto === true;
    if (fotoSalva !== undefined && (iconePeao !== null || pixels !== undefined || !peaoSalvoExiste(ctx.state, fotoSalva, "png"))) {
      return void res.status(400).json({ erro: "imagem salva de peão inválida" });
    }
    let fotoPeao = atual.fotoPeao;
    let pixelsPeaoPng = jogador.pixelsPeaoPng;
    if (pixels === null || iconePeao !== null) {
      fotoPeao = null;
      pixelsPeaoPng = undefined;
    }
    if (typeof fotoSalva === "string") {
      fotoPeao = fotoSalva;
      pixelsPeaoPng = undefined;
    }

    let dadosPng: Buffer | undefined;
    if (pixels !== null && pixels !== undefined) {
      const bytes = ladoFotoPeao * ladoFotoPeao * 4;
      if (iconePeao !== null || typeof pixels !== "string" || pixels.length !== Math.ceil(bytes / 3) * 4 ||
        !/^[a-z\d+/]+={0,2}$/i.test(pixels)) return void res.status(400).json({ erro: "imagem de peão inválida" });
      const data = Buffer.from(pixels, "base64");
      if (data.length !== bytes) return void res.status(400).json({ erro: "imagem de peão inválida" });
      const versao = createHash("sha256").update(data).digest("hex").slice(0, 24);
      fotoPeao = `/api/jogadores/${idJogo}/peao/${id}/${versao}.png`;
      if (arquivar || fotoPeao !== atual.fotoPeao) {
        const png = new PNG({ width: ladoFotoPeao, height: ladoFotoPeao });
        png.data = data;
        dadosPng = PNG.sync.write(png);
        pixelsPeaoPng = dadosPng.toString("base64");
      }
    } else if (arquivar && fotoPeao && pixelsPeaoPng) {
      dadosPng = Buffer.from(pixelsPeaoPng, "base64");
    }
    if (arquivar && dadosPng) {
      try {
        fotoPeao = guardarPeao(ctx.state, dadosPng, "png");
        pixelsPeaoPng = undefined;
      } catch (error) {
        if (!(error instanceof BibliotecaCheia)) throw error;
        return void res.status(507).json({ erro: error.message });
      }
    }

    const corPeao = cor?.toLowerCase() ?? null;
    if (atual.iconePeao !== iconePeao || atual.fotoPeao !== fotoPeao || atual.corPeao !== corPeao ||
      atual.nomeComIcone !== nomeComIcone || atual.modeloPeao !== modeloPeao) {
      const jogadores = jogo.jogadores.map((item) => item.id === id ? { ...item,
        iconePeao: iconePeao ?? undefined, fotoPeao: fotoPeao ?? undefined, pixelsPeaoPng,
        corPeao: corPeao ?? undefined, nomeComIcone, modeloPeao } : item);
      saveJogo(ctx.state, { ...jogo, jogadores });
      ctx.broadcast({ tipo: "peao-alterado", idJogo, id });
    }
    res.json({ iconePeao, fotoPeao, corPeao, nomeComIcone, modeloPeao });
  }
  router.route("/:idJogo/peao").get(peao).put(peao);
  return router;
}
