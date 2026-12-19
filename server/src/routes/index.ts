import type { Express } from "express";
import { androidApkRouter } from "./android-apk.ts";
import type { RouteContext } from "./context.ts";
import { contaRouter } from "./jogadores/conta.ts";
import { helloRouter } from "./hello.ts";
import { healthRouter } from "./health.ts";
import { listarJogosRouter } from "./jogos/listar.ts";
import { criarJogoRouter } from "./jogos/criar.ts";
import { copiarJogoRouter } from "./jogos/copiar.ts";
import { getJogoRouter } from "./jogos/getById.ts";
import { excluirJogoRouter } from "./jogos/excluir.ts";
import { criarJogadorRouter } from "./jogadores/criar.ts";
import { excluirJogadorRouter } from "./jogadores/excluir.ts";
import { authJogadorRouter } from "./jogadores/auth.ts";
import { peaoJogadorRouter } from "./jogadores/peao.ts";

import { propostasRouter } from "./jogos/propostas.ts";
import { aprovarPropostaRouter } from "./jogos/aprovarProposta.ts";
import { editarTabuleiroRouter } from "./jogos/editarTabuleiro.ts";
import { listarTitulosRouter } from "./titulos/listar.ts";
import { criarTituloRouter } from "./titulos/criar.ts";
import { basesTitulosRouter } from "./titulos/bases.ts";

import { espectadorRouter } from "./jogos/espectador.ts";
import { chatRouter } from "./jogos/chat.ts";
import { avisosRouter } from "./avisos.ts";
import { partidaRouter } from "./jogos/partida.ts";
import { acaoRouter } from "./jogos/acao.ts";

import { configuracaoRouter } from "./jogos/configuracao.ts";
import { botsRouter } from "./jogos/bots.ts";
import { edicaoRouter } from "./jogos/edicao.ts";
import { iniciarRouter } from "./jogos/iniciar.ts";

// Monta todos os endpoints sob /api. Cada arquivo em routes/ é um endpoint
// (ou um health-check) — um arquivo por responsabilidade.
export function registerRoutes(app: Express, ctx: RouteContext): void {
  app.use("/api", helloRouter(), healthRouter(), avisosRouter(ctx), androidApkRouter());
  app.use("/api/conta", contaRouter(ctx));
  app.use("/api/titulos", listarTitulosRouter(ctx), criarTituloRouter(ctx), basesTitulosRouter(ctx));
  app.use(
    "/api/jogos",
    botsRouter(ctx),
    chatRouter(ctx),
    partidaRouter(ctx),
    espectadorRouter(ctx),
    acaoRouter(ctx),
    propostasRouter(ctx),
    configuracaoRouter(ctx),
    edicaoRouter(ctx),
    iniciarRouter(ctx),
    aprovarPropostaRouter(ctx),
    editarTabuleiroRouter(ctx),
    listarJogosRouter(ctx),
    criarJogoRouter(ctx),
    copiarJogoRouter(ctx),
    getJogoRouter(ctx),
    excluirJogoRouter(ctx),
  );
  app.use(
    "/api/jogadores",
    criarJogadorRouter(ctx),
    excluirJogadorRouter(ctx),
    authJogadorRouter(ctx),
    peaoJogadorRouter(ctx),
  );
}
