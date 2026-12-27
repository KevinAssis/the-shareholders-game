import { randomBytes, randomUUID } from "node:crypto";
import { Router, type Request } from "express";
import { autenticarConta, digestSessaoConta } from "../../lib/conta.ts";
import { basesUsadas } from "../../lib/catalogo.ts";
import { consultarPartida } from "../../lib/partida/estado.ts";
import { toPublicJogo } from "../../lib/public.ts";
import { hashPassword, verifyPassword } from "../../passwords.ts";
import { salvarConta, saveJogo } from "../../storage.ts";
import type { ContaRecord, JogadorRecord, JogoRecord } from "../../types.ts";
import type { RouteContext } from "../context.ts";
import { sessaoDaPartida } from "./auth.ts";
import { adicionarJogador } from "./criar.ts";

function credenciais(body: unknown) {
  const { nome, senha } = (body ?? {}) as { nome?: unknown; senha?: unknown };
  return { nome: typeof nome === "string" ? nome.trim() : "", senha: typeof senha === "string" ? senha : "" };
}

const nomeDaConta = (nome: string) => nome.normalize("NFC").toLowerCase();

function vincular(ctx: RouteContext, jogo: JogoRecord, jogador: JogadorRecord, contaId: string) {
  const aplicar = (item: JogadorRecord) => {
    if (item.id !== jogador.id) return item;
    const { senhaHash: _senha, salt: _salt, ...dados } = item;
    return { ...dados, contaId };
  };
  const atualizado = aplicar(jogador);
  saveJogo(ctx.state, { ...jogo, jogadores: jogo.jogadores.map(aplicar),
    montagemInicial: jogo.montagemInicial && { ...jogo.montagemInicial, jogadores: jogo.montagemInicial.jogadores.map(aplicar) } });
  return atualizado;
}

export function contaRouter(ctx: RouteContext): Router {
  const router = Router();
  router.use((_req, res, next) => { res.set("Cache-Control", "no-store"); next(); });

  const buscar = (nome: string) => [...ctx.state.contas.values()].find(conta => nomeDaConta(conta.nome) === nomeDaConta(nome));
  const autenticar = (req: Request) => autenticarConta(ctx.state, req.get("Authorization"));
  function abrir(conta: ContaRecord) {
    const token = randomBytes(32).toString("hex");
    salvarConta(ctx.state, { ...conta, sessoes: [...conta.sessoes.slice(-31), digestSessaoConta(token)] });
    return { id: conta.id, nome: conta.nome, token: `${conta.id}.${token}` };
  }

  router.post("/", (req, res) => {
    const { nome, senha } = credenciais(req.body);
    if (!nome || nome.length > 50 || senha.length < 6 || senha.length > 1024) {
      return void res.status(400).json({ erro: "Informe um nome de até 50 caracteres e uma senha de pelo menos 6 caracteres." });
    }
    if (buscar(nome)) return void res.status(409).json({ erro: "Esse nome já pertence a uma conta." });
    res.status(201).json(abrir({ id: randomUUID(), nome, ...hashPassword(senha), sessoes: [] }));
  });

  router.post("/auth", (req, res) => {
    const { nome, senha } = credenciais(req.body);
    const conta = buscar(nome);
    if (!conta || !verifyPassword(senha, conta)) return void res.status(401).json({ erro: "Nome ou senha incorretos." });
    res.json(abrir(conta));
  });

  router.get("/sessao", (req, res) => {
    const sessao = autenticar(req);
    if (!sessao) return void res.sendStatus(401);
    const { id, nome } = sessao.conta;
    if (req.query.jogo === undefined) return void res.json({ id, nome });
    const jogo = ctx.state.jogos.get(Number(req.query.jogo));
    if (!jogo) return void res.json({ id, nome, abertura: null });

    const jogador = jogo.jogadores.find(item => item.contaId === id);
    const estado = jogo.ativo && jogador ? consultarPartida(jogo, jogador) : undefined;
    res.json({ id, nome, abertura: {
      jogo: toPublicJogo(jogo, !estado?.titulos),
      participacao: jogador ? sessaoDaPartida(jogador, req.query.avisos === "true") : null,
      partida: estado && {
        estado,
        bases: basesUsadas(jogo.titulos.map(titulo => titulo.tituloBaseId)),
        titulos: estado.titulos ? undefined : jogo.titulos,
      },
    } });
  });

  router.delete("/sessao", (req, res) => {
    const sessao = autenticar(req);
    if (sessao) salvarConta(ctx.state, { ...sessao.conta, sessoes: sessao.conta.sessoes.filter(hash => hash !== sessao.sessao) });
    res.sendStatus(204);
  });

  router.post("/migrar/:idJogo", (req, res) => {
    const jogo = ctx.state.jogos.get(Number(req.params.idJogo));
    if (!jogo) return void res.sendStatus(404);
    const { nome, senha } = credenciais(req.body);
    const jogador = jogo.jogadores.find(item => item.nome === nome && !item.bot && !item.contaId);
    if (!jogador || !verifyPassword(senha, jogador)) {
      return void res.status(401).json({ erro: "Nome ou senha do jogador antigo incorretos." });
    }
    if (buscar(nome)) return void res.status(409).json({ erro: "Entre numa conta global e vincule o jogador antigo por ela." });
    const conta = { id: randomUUID(), nome, senhaHash: jogador.senhaHash!, salt: jogador.salt!, sessoes: [] };
    const sessao = abrir(conta);
    vincular(ctx, jogo, jogador, conta.id);
    res.status(201).json(sessao);
  });

  router.get("/partidas/:idJogo", (req, res) => {
    const sessao = autenticar(req);
    if (!sessao) return void res.sendStatus(401);
    const jogo = ctx.state.jogos.get(Number(req.params.idJogo));
    if (!jogo) return void res.sendStatus(404);
    const jogador = jogo.jogadores.find(item => item.contaId === sessao.conta.id);
    res.json(jogador ? sessaoDaPartida(jogador, req.query.avisos === "true") : null);
  });

  router.post("/partidas/:idJogo", (req, res) => {
    const sessao = autenticar(req);
    if (!sessao) return void res.sendStatus(401);
    const jogo = ctx.state.jogos.get(Number(req.params.idJogo));
    if (!jogo) return void res.sendStatus(404);
    const { conta } = sessao;
    const existente = jogo.jogadores.find(item => item.contaId === conta.id);
    const avisos = req.body?.avisos === true;
    if (existente) return void res.json(sessaoDaPartida(existente, avisos));

    if (req.body?.antigo) {
      const { nome, senha } = credenciais(req.body.antigo);
      const jogador = jogo.jogadores.find(item => item.nome === nome && !item.bot && !item.contaId);
      if (!jogador || !verifyPassword(senha, jogador)) {
        return void res.status(401).json({ erro: "Nome ou senha do jogador antigo incorretos." });
      }
      return void res.json(sessaoDaPartida(vincular(ctx, jogo, jogador, conta.id), avisos));
    }

    if (jogo.encerrado) return void res.status(409).json({ erro: "Esta partida foi encerrada." });
    if (jogo.jogadores.some(item => nomeDaConta(item.nome) === nomeDaConta(conta.nome))) {
      return void res.status(409).json({ erro: "Já existe um jogador com esse nome nesta partida. Vincule o jogador antigo se ele for seu." });
    }
    res.status(201).json(sessaoDaPartida(adicionarJogador(ctx, jogo, { nome: conta.nome, contaId: conta.id }), avisos));
  });

  return router;
}
