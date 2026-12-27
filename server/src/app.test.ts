import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { once } from "node:events";
import { WebSocket, type WebSocketServer } from "ws";
import type { EspacoPeoesSalvos, EstadoEspectador, EstadoPartida, GradeProposta, Jogo, OpcoesTabuleiro, SessaoConta, SessaoJogador, Titulo, TrabalhoBot } from "@core";
import { empacotarCelulas } from "@core";
import { adjacencias } from "./lib/avancado/grade.ts";
import { catalogo } from "./lib/catalogo.ts";
import { jogarBots } from "./lib/avancado/bots.ts";
import type { DataState } from "./storage.ts";

let server: http.Server;
let base: string;
let wss: WebSocketServer;
let tmpDir: string;
let state: DataState;
let jogarComDelegacao: (agora?: number) => void;

beforeAll(async () => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "banco-test-"));
  process.env.BANCO_DATA_DIR = tmpDir;

  const { initStorage } = await import("./storage.ts");
  const { createApp } = await import("./app.ts");

  state = initStorage();
  const { app, attachWebSocket, jogarBots: jogar } = createApp(state);
  jogarComDelegacao = jogar;

  server = http.createServer(app);
  wss = attachWebSocket({ server });
  await new Promise<void>((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const port = (server.address() as { port: number }).port;
  base = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  wss?.close();
  if (server?.listening) await new Promise<void>((resolve) => server.close(() => resolve()));
  fs.rmSync(tmpDir, { recursive: true, force: true });
  delete process.env.BANCO_DATA_DIR;
});

const jsonHeaders = { "content-type": "application/json" };

it("edita valor e repasse do benefício no tabuleiro aprovado e preserva os dois na partida", async () => {
  const id = await (await jsonPost("/jogos?nome=Benefício configurável", {
    configuracao: { quantidade: 12, quantidadesCompanhias: { tipos: { BENEFICIO_SOCIAL: 2 } } },
  })).json() as number;
  await cadastrar(id, "Ana");
  const url = `${base}/api/jogos/${id}`;
  const opcoes = await (await fetch(`${url}/propostas`)).json() as OpcoesTabuleiro;
  const preparado = await (await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).json() as Jogo;
  const bancos = preparado.mapa!.titulos.filter(({ tituloBaseId }) => {
    const base = catalogo.get(tituloBaseId);
    return base?.tipo === "COMPANHIA" && base.subtipo === "BENEFICIO_SOCIAL";
  });
  expect(bancos).toHaveLength(2);
  const editar = (revisao?: number, repasse = 35.5) => fetch(`${url}/tabuleiro/beneficio-social/${bancos[0].id}`, {
    method: "PUT", headers: jsonHeaders, body: JSON.stringify({ revisao, valorCentavos: 12_345, repasse }),
  });
  expect((await editar(preparado.revisaoMapa, 101)).status).toBe(400);
  const resposta = await editar(preparado.revisaoMapa);
  expect(resposta.status).toBe(200);
  const alterado = await resposta.json() as Jogo;
  expect(alterado.mapa!.titulos.find(({ id }) => id === bancos[0].id)).toMatchObject({ taxaCentavos: 12_345, repasse: .355 });
  expect(alterado.mapa!.titulos.find(({ id }) => id === bancos[1].id)).toEqual(bancos[1]);
  expect((await editar(preparado.revisaoMapa)).status).toBe(409);
  const iniciado = await (await jsonPost(`/jogos/${id}/iniciar`, {})).json() as Jogo;
  expect(iniciado.mapa!.titulos.find(({ id }) => id === bancos[0].id)).toMatchObject({ taxaCentavos: 12_345, repasse: .355 });
  expect((await editar(iniciado.revisaoMapa)).status).toBe(409);
});

async function criarJogo(nome = "jogo-test"): Promise<number> {
  const res = await fetch(`${base}/api/jogos?nome=${encodeURIComponent(nome)}`, { method: "POST" });
  expect(res.status).toBe(200);
  return Number(await res.json());
}

it("reabre a partida ativa com o estado privado apenas do jogador vinculado à conta", async () => {
  const novoJogo = await jsonPost("/jogos?nome=Reabertura", { configuracao: { quantidade: 60 } });
  expect(novoJogo.status).toBe(200);
  const id = await novoJogo.json() as number;
  const ana = await (await jsonPost("/conta", { nome: "Ana da reabertura", senha: "teste123" })).json() as SessaoConta;
  const bea = await (await jsonPost("/conta", { nome: "Bea da reabertura", senha: "teste123" })).json() as SessaoConta;
  const jogador = await (await jsonPost(`/conta/partidas/${id}`, {}, ana.token)).json() as SessaoJogador;
  await cadastrar(id, "Jogador sem conta");
  const propostas = await (await fetch(`${base}/api/jogos/${id}/propostas`)).json() as OpcoesTabuleiro;
  expect((await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: propostas.grades![0].id })).ok).toBe(true);
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).ok).toBe(true);

  const url = `${base}/api/conta/sessao?jogo=${id}`;
  const sessao = (token: string) => fetch(url, { headers: { authorization: `Bearer ${token}` } });
  expect((await fetch(url)).status).toBe(401);
  const resposta = await sessao(ana.token);
  expect(resposta.headers.get("cache-control")).toBe("no-store");
  const dados = await resposta.json();
  expect(dados).toMatchObject({
    id: ana.id,
    abertura: {
      jogo: { id, ativo: true },
      participacao: { id: jogador.id, token: expect.any(String) },
      partida: { estado: { carteira: expect.any(Object), titulos: expect.any(Array) }, bases: expect.any(Array) },
    },
  });
  expect(dados).not.toHaveProperty("abertura.jogo.mapa");
  const outraConta = await (await sessao(bea.token)).json();
  expect(outraConta).toHaveProperty("abertura.participacao", null);
  expect(outraConta).not.toHaveProperty("abertura.partida");
});

describe("GET /api/hello", () => {
  it("responde 200 em texto/plain", async () => {
    const res = await fetch(`${base}/api/hello`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/plain");
    expect(await res.text()).toBe("Hello from The Shareholder’s Game");
  });
});

describe("jogos", () => {
  it("POST /api/jogos cria jogo e retorna id", async () => {
    const id = await criarJogo("jogo-1");
    expect(id).toBeGreaterThan(0);
  });

  it("POST /api/jogos sem nome → 400", async () => {
    const res = await fetch(`${base}/api/jogos`, { method: "POST" });
    expect(res.status).toBe(400);
  });

  it("GET /api/jogos lista jogos", async () => {
    const res = await fetch(`${base}/api/jogos`);
    expect(res.status).toBe(200);
    const jogos = (await res.json()) as Array<{ id: number; nome: string }>;
    expect(Array.isArray(jogos)).toBe(true);
    expect(jogos.length).toBeGreaterThan(0);
  });

  it("GET /api/jogos/:id retorna o jogo", async () => {
    const id = await criarJogo("jogo-detalhe");
    const res = await fetch(`${base}/api/jogos/${id}`);
    expect(res.status).toBe(200);
    const jogo = (await res.json()) as { nome: string };
    expect(jogo.nome).toBe("jogo-detalhe");
  });

  it("GET /api/jogos/:id inexistente → 404", async () => {
    const res = await fetch(`${base}/api/jogos/999999`);
    expect(res.status).toBe(404);
  });

  it("copia as opções escolhidas para a montagem e restaura o estado anterior ao início", async () => {
    const id = await (await jsonPost("/jogos?nome=Origem da cópia", {
      configuracao: { quantidade: 24, sortearTurnos: false },
    })).json() as number;
    const ana = await cadastrar(id, "Ana");
    const bia = await cadastrar(id, "Bia");
    const url = `/jogos/${id}`;
    expect((await jsonPost(`${url}/bots`, { nome: "Robô", bot: "BASICO", responsavelBotId: ana.id }, ana.token)).status).toBe(201);
    const { grades } = await (await fetch(`${base}/api${url}/propostas`)).json() as OpcoesTabuleiro;
    expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: grades![0].id })).ok).toBe(true);
    expect((await jsonPost(`${url}/iniciar`, {})).ok).toBe(true);

    await cadastrar(id, "Chegou depois");
    const origem = state.jogos.get(id)!;
    const inicial = structuredClone(origem.montagemInicial!);
    origem.jogadores = origem.jogadores.filter(({ id }) => id !== bia.id);
    origem.configuracao!.sortearTurnos = true;
    Object.assign(origem.titulos[1], { casas: 5, defesas: 2, jogadorId: ana.id, valorCentavos: 1 });
    origem.encerrado = true;
    const copiar = async (opcoes: object) => {
      const res = await jsonPost(`${url}/copiar`, { nome: "Cópia", ...opcoes });
      expect(res.status).toBe(201);
      const dados = await res.json() as Jogo;
      expect(dados.ativo).toBe(false);
      expect(JSON.stringify(dados)).not.toContain("senhaHash");
      return state.jogos.get(dados.id)!;
    };
    const copia = await copiar({ configuracao: true, tabuleiro: true, bots: true, jogadores: true });
    expect(copia).toMatchObject({ preparado: true, configuracao: inicial.configuracao! });
    expect(copia.encerrado).toBeUndefined();
    expect(copia.turno).toBeUndefined();
    expect(copia.jogadores.map(({ nome }) => nome)).toEqual(["Ana", "Bia", "Robô"]);
    expect(copia.jogadores.every(({ partida, jogoId }) => !partida && jogoId === copia.id)).toBe(true);
    expect(copia.jogadores[0].id).not.toBe(ana.id);
    expect(copia.jogadores[2].responsavelBotId).toBe(copia.jogadores[0].id);
    const semReferencias = ({ id, jogoId, materialId, ...titulo }: Titulo) => titulo;
    expect(copia.titulos.map(semReferencias)).toEqual(inicial.titulos.map(semReferencias));
    expect(copia.titulos.every(({ id, jogoId }, i) => jogoId === copia.id && id !== inicial.titulos[i].id)).toBe(true);
    for (const [indice, titulo] of inicial.titulos.entries()) {
      if (titulo.materialId === undefined) continue;
      const material = inicial.titulos.findIndex(({ id }) => id === titulo.materialId);
      expect(copia.titulos[indice].materialId).toBe(copia.titulos[material].id);
    }
    expect((await jsonPost(`/jogadores/${copia.id}/auth`, { nome: "Bia", senha: "senha-teste" })).ok).toBe(true);
    expect((await jsonPost(`/jogos/${copia.id}/iniciar`, {})).ok).toBe(true);
    expect(origem.titulos[1].casas).toBe(5);

    const soBots = await copiar({ bots: true });
    expect(soBots.titulos).toEqual([]);
    expect(soBots.jogadores).toMatchObject([{ nome: "Robô", bot: "BASICO" }]);
    expect(soBots.jogadores[0].responsavelBotId).toBeUndefined();
    const soJogadores = await copiar({ jogadores: true });
    expect(soJogadores.jogadores.map(({ nome }) => nome)).toEqual(["Ana", "Bia"]);
    const soConfiguracao = await copiar({ configuracao: true });
    expect(soConfiguracao.configuracao).toEqual(inicial.configuracao);
    expect(soConfiguracao.titulos).toEqual([]);
    const soTabuleiro = await copiar({ tabuleiro: true });
    expect(soTabuleiro.titulos.map(semReferencias)).toEqual(inicial.titulos.map(semReferencias));
    expect(soTabuleiro.jogadores).toEqual([]);

    delete origem.montagemInicial;
    origem.votos = [{ id: 1, autorId: ana.id, tipo: "REGRA", situacao: "APROVADO", aFavor: [ana.id], contra: [],
      anterior: { tipo: "TITULO", tituloId: origem.titulos[1].id, campo: "valorCentavos",
        valor: inicial.titulos[1].valorCentavos } }];
    const antiga = await copiar({ tabuleiro: true, jogadores: true });
    expect(antiga.jogadores.map(({ nome }) => nome)).toEqual(["Ana"]);
    expect(antiga.titulos[1]).toMatchObject({ casas: 0, defesas: 0, jogadorId: null,
      valorCentavos: inicial.titulos[1].valorCentavos });
  });
});

describe("jogadores", () => {
  it("cria jogador (senha nunca aparece na resposta)", async () => {
    const idJogo = await criarJogo("jogo-jogador");
    const res = await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234", idJogo }),
    });
    expect(res.status).toBe(201);
    const id = await res.json();
    expect(typeof id).toBe("number");
    expect(id).toBeGreaterThan(0);
  });

  it("jogo inexistente → 400", async () => {
    const res = await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234", idJogo: 999999 }),
    });
    expect(res.status).toBe(400);
  });

  it("nome e senha obrigatórios → 400", async () => {
    const idJogo = await criarJogo("jogo-validacao");
    const res = await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ idJogo }),
    });
    expect(res.status).toBe(400);
  });

  it("autentica com nome e senha corretos (sem senha na resposta)", async () => {
    const idJogo = await criarJogo("jogo-auth");
    const createRes = await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234", idJogo }),
    });
    expect(createRes.status).toBe(201);
    const id = await createRes.json();

    const res = await fetch(`${base}/api/jogadores/${idJogo}/auth`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234" }),
    });
    expect(res.status).toBe(200);
    const dto = (await res.json()) as { id: number; nome: string };
    expect(dto.nome).toBe("ana");
    expect(dto.id).toBe(id);
    expect(dto).not.toHaveProperty("senha");
    expect(dto).not.toHaveProperty("senhaHash");
    expect(dto).not.toHaveProperty("salt");
  });

  it("senha errada / nome errado / jogo inexistente → 401", async () => {
    const idJogo = await criarJogo("jogo-auth2");
    await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234", idJogo }),
    });

    const authRequest = (nome: string, senha: string, jogo: number) =>
      fetch(`${base}/api/jogadores/${jogo}/auth`, {
        method: "POST",
        headers: jsonHeaders,
        body: JSON.stringify({ nome, senha }),
      });

    expect((await authRequest("ana", "outra", idJogo)).status).toBe(401);
    expect((await authRequest("bruna", "1234", idJogo)).status).toBe(401);
    expect((await authRequest("ana", "1234", 999999)).status).toBe(401);
  });

  it("DELETE /api/jogadores/:id remove e retorna false no segundo delete", async () => {
    const idJogo = await criarJogo("jogo-delete");
    const createRes = await fetch(`${base}/api/jogadores`, {
      method: "POST",
      headers: jsonHeaders,
      body: JSON.stringify({ nome: "ana", senha: "1234", idJogo }),
    });
    const id = await createRes.json();

    const res = await fetch(`${base}/api/jogadores/${id}`, { method: "DELETE" });
    expect(res.status).toBe(200);
    expect(await res.json()).toBe(true);

    const again = await fetch(`${base}/api/jogadores/${id}`, { method: "DELETE" });
    expect(await again.json()).toBe(false);
  });
});

async function jsonPost(url: string, body: object, token?: string) {
  return fetch(base + "/api" + url, {
    method: "POST", headers: { ...jsonHeaders, ...(token && { authorization: `Bearer ${token}` }) },
    body: JSON.stringify(body),
  });
}

async function cadastrar(idJogo: number, nome: string) {
  const criacao = await jsonPost("/jogadores", { idJogo, nome, senha: "senha-teste" });
  expect(criacao.status).toBe(201);
  const auth = await jsonPost(`/jogadores/${idJogo}/auth`, { nome, senha: "senha-teste" });
  expect(auth.status).toBe(200);
  return await auth.json() as SessaoJogador;
}

describe("contas globais", () => {
  it("consulta avisos de todas as participações da conta e acompanha inscrições novas", async () => {
    const conta = await (await jsonPost("/conta", { nome: "Conta para avisos", senha: "senha-teste" })).json() as SessaoConta;
    const jogos = await Promise.all([criarJogo("Avisos A"), criarJogo("Avisos B"), criarJogo("Avisos de outra conta")]);
    const avisos = (token?: string) => fetch(`${base}/api/avisos`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    const entrar = (id: number) => jsonPost(`/conta/partidas/${id}`, {}, conta.token);
    expect((await avisos()).status).toBe(401);
    expect(await (await avisos(conta.token)).json()).toMatchObject({ partidas: [] });

    const primeiro = await (await entrar(jogos[0])).json() as SessaoJogador;
    const jogoA = state.jogos.get(jogos[0])!;
    const prazo = Date.now() + 60_000;
    jogoA.ativo = true;
    jogoA.turno = { jogadorId: primeiro.id, fase: "DADO", duplas: 0, rodada: 4, expiraEm: prazo };
    expect((await avisos(primeiro.token)).status).toBe(401);
    expect(await (await avisos(conta.token)).json()).toMatchObject({
      partidas: [{ id: String(jogos[0]), rodada: 4, expiraEm: prazo }],
    });

    await entrar(jogos[1]);
    await cadastrar(jogos[2], conta.nome);
    expect(await (await avisos(conta.token)).json()).toMatchObject({ partidas: [
      { id: String(jogos[0]), nome: jogoA.nome, rodada: 4, expiraEm: prazo },
      { id: String(jogos[1]), nome: "Avisos B", rodada: null },
    ] });
    jogoA.encerrado = true;
    expect(await (await avisos(conta.token)).json()).toMatchObject({ partidas: [
      { id: String(jogos[1]), nome: "Avisos B", rodada: null },
    ] });
    await fetch(`${base}/api/conta/sessao`, { method: "DELETE", headers: { authorization: `Bearer ${conta.token}` } });
    expect((await avisos(conta.token)).status).toBe(401);
  });

  it("usa a mesma conta em várias partidas e guarda as sessões por dispositivo", async () => {
    const credenciais = { nome: "Conta de duas partidas", senha: "uma-senha-de-teste" };
    const cadastro = await jsonPost("/conta", credenciais);
    expect(cadastro.status).toBe(201);
    const conta = await cadastro.json() as SessaoConta;
    expect(Object.keys(conta).sort()).toEqual(["id", "nome", "token"]);
    expect((await jsonPost("/conta", { ...credenciais, nome: credenciais.nome.toUpperCase() })).status).toBe(409);
    const outroAparelho = await (await jsonPost("/conta/auth", credenciais)).json() as SessaoConta;
    expect(outroAparelho.id).toBe(conta.id);
    expect(outroAparelho.token).not.toBe(conta.token);

    const jogos = [await criarJogo("Conta global A"), await criarJogo("Conta global B")];
    const consultar = (id: number, token: string) => fetch(`${base}/api/conta/partidas/${id}`, { headers: { authorization: `Bearer ${token}` } });
    expect(await (await consultar(jogos[0], conta.token)).json()).toBeNull();
    const entrar = (id: number) => jsonPost(`/conta/partidas/${id}`, { avisos: true }, conta.token);
    const participacoes = await Promise.all(jogos.map(async id => {
      const resposta = await entrar(id);
      expect(resposta.status).toBe(201);
      return await resposta.json() as SessaoJogador & { aviso: string };
    }));
    expect(participacoes[0].id).not.toBe(participacoes[1].id);
    expect(participacoes[0].aviso).toMatch(new RegExp(`^vez\\.${jogos[0]}\\.`));
    expect(await (await consultar(jogos[0], outroAparelho.token)).json()).toMatchObject({ id: participacoes[0].id });
    expect((await consultar(jogos[1], participacoes[0].token)).status).toBe(401);
    expect(await (await entrar(jogos[0])).json()).toMatchObject({ id: participacoes[0].id });
    const peao = (id: number) => fetch(`${base}/api/jogadores/${id}/peao`, {
      headers: { authorization: `Bearer ${participacoes[0].token}` },
    });
    expect((await peao(jogos[0])).status).toBe(200);
    expect((await peao(jogos[1])).status).toBe(401);

    const { initStorage } = await import("./storage.ts");
    const reaberto = initStorage();
    expect(reaberto.contas.get(conta.id)?.sessoes).toHaveLength(2);
    expect(reaberto.jogos.get(jogos[1])?.jogadores[0]).toMatchObject({ contaId: conta.id, id: participacoes[1].id });
    expect(fs.readFileSync(path.join(tmpDir, "contas.json"), "utf8")).not.toContain(conta.token.split(".")[1]);
    const url = `${base}/api/conta/sessao`;
    const headers = { authorization: `Bearer ${conta.token}` };
    expect((await fetch(url, { method: "DELETE", headers })).status).toBe(204);
    expect((await fetch(url, { headers })).status).toBe(401);
    expect((await fetch(url, { headers: { authorization: `Bearer ${outroAparelho.token}` } })).status).toBe(200);
  });

  it("migra a participação antiga com prova de senha e preserva seu ID na partida", async () => {
    const origem = await criarJogo("Jogador antigo");
    const outra = await criarJogo("Homônimo antigo");
    const nome = "Nome antigo duplicado";
    const antigo = await cadastrar(origem, nome);
    const homonimo = await cadastrar(outra, nome);
    const contaNova = await jsonPost(`/conta/migrar/${origem}`, { nome, senha: "senha-teste" });
    expect(contaNova.status).toBe(201);
    const conta = await contaNova.json() as SessaoConta;
    const vincular = (senha: string) => jsonPost(`/conta/partidas/${outra}`, { antigo: { nome, senha } }, conta.token);
    expect((await vincular("senha-errada")).status).toBe(401);
    expect(state.jogos.get(outra)?.jogadores[0].contaId).toBeUndefined();
    expect((await jsonPost(`/conta/partidas/${outra}`, {}, conta.token)).status).toBe(409);
    expect(await (await vincular("senha-teste")).json()).toMatchObject({ id: homonimo.id });
    expect(state.jogos.get(origem)?.jogadores[0]).toMatchObject({ id: antigo.id, contaId: conta.id });
    expect(state.jogos.get(origem)?.jogadores[0].senhaHash).toBeUndefined();
    expect((await fetch(`${base}/api/jogadores/${antigo.id}`, { method: "DELETE" })).status).toBe(401);

    const copia = await (await jsonPost(`/jogos/${origem}/copiar`, { nome: "Cópia vinculada", jogadores: true })).json() as Jogo;
    const sessaoCopia = await fetch(`${base}/api/conta/partidas/${copia.id}`, { headers: { authorization: `Bearer ${conta.token}` } });
    expect(await sessaoCopia.json()).toMatchObject({ id: copia.jogadores?.[0].id, nome });
    expect(copia.jogadores?.[0].id).not.toBe(antigo.id);
  });
});

describe("tabuleiro e partida", () => {
  it("respeita as referências dos títulos e mantém os rascunhos no JSON do jogo", async () => {
    const jogoId = await criarJogo("titulo-avulso");
    const outroJogo = await criarJogo("titulo-outro");
    const outro = await cadastrar(outroJogo, "Beto");
    const dados = { jogoId, tituloBaseId: 1001, posX: 1, posY: 0, valorCentavos: 3500, cor: "ABCDEF" };
    expect((await jsonPost("/titulos", { ...dados, jogadorId: outro.id })).status).toBe(400);
    expect((await jsonPost("/titulos", { ...dados, tituloBaseId: -1 })).status).toBe(400);
    const criacao = await jsonPost("/titulos", dados);
    expect(criacao.status).toBe(201);
    const titulo = await criacao.json() as Titulo;
    expect(titulo).toMatchObject({ jogadorId: null, casas: 0, defesas: 0 });
    expect(await (await fetch(`${base}/api/titulos?jogoId=${jogoId}`)).json()).toEqual([titulo]);
    const { initStorage } = await import("./storage.ts");
    expect(initStorage().jogos.get(jogoId)?.titulos).toEqual([titulo]);
  });

  it("sorteia propostas, aprova uma permutação e sincroniza uma jogada por WebSocket", async () => {
    const id = await criarJogo("tabuleiro-sorteado");
    const outroId = await criarJogo("tabuleiro-independente");
    const propostas = async (jogo: number) =>
      await (await fetch(`${base}/api/jogos/${jogo}/propostas`)).json() as OpcoesTabuleiro;
    const sorteio = await propostas(id);
    expect(sorteio.propostas).toHaveLength(3);
    expect(await propostas(id)).toEqual(sorteio);
    expect((await propostas(outroId)).propostas).not.toEqual(sorteio.propostas);
    const [proposta] = sorteio.propostas;
    expect(proposta.tabuleiro.map((linha) => linha.length)).toEqual([10, 10, 10, 10, 10, 10]);
    expect((await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: proposta.id, ordem: [0, 1, 1] })).status).toBe(400);

    const ordem = Array.from({ length: 60 }, (_, i) => i);
    ordem[1] = 2;
    ordem[2] = 1;
    const aprovar = () => jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: proposta.id, ordem });
    const aprovado = await aprovar();
    expect(aprovado.status).toBe(200);
    const jogo = await aprovado.json() as Jogo;
    expect(jogo.ativo).toBe(true);
    expect(jogo.tabuleiro?.[0][1].tituloBaseId).toBe(proposta.tabuleiro[0][2].tituloBaseId);
    expect((await aprovar()).status).toBe(409);

    const ana = await cadastrar(id, "Ana");
    const pessoaDeFora = await cadastrar(outroId, "Outra");
    const jogar = (token: string) => jsonPost(`/jogos/${id}/acoes`, { tipo: "DADO" }, token);
    expect((await jogar(pessoaDeFora.token)).status).toBe(401);
    const ws = new WebSocket(`${base.replace("http:", "ws:")}/api/ws?jogo=${id}`);
    await new Promise<void>((resolve, reject) => { ws.once("open", resolve); ws.once("error", reject); });
    try {
      const evento = new Promise((resolve) => ws.once("message", (msg) => resolve(JSON.parse(msg.toString()))));
      const jogada = await jogar(ana.token);
      expect(jogada.status).toBe(200);
      const estado = await jogada.json() as EstadoPartida;
      const movimento = estado.jogadores[0].jogada!;
      expect(movimento.resultado).toBeGreaterThanOrEqual(1);
      expect(movimento.resultado).toBeLessThanOrEqual(6);
      expect(movimento.percurso).toHaveLength(movimento.resultado!);
      expect(await evento).toEqual({ tipo: "partida-atualizada", idJogo: id });
      expect((await jsonPost(`/jogos/${id}/acoes`, { tipo: "ROLETA" }, ana.token)).status).toBe(200);
      expect((await jsonPost(`/jogos/${id}/acoes`, { tipo: "ROLETA" }, ana.token)).status).toBe(400);
    } finally {
      ws.terminate();
    }
  });
});

it("migra jogadores e jogos antigos uma única vez e preserva o contador", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "banco-migracao-"));
  const diretorioAtual = process.env.BANCO_DATA_DIR;
  try {
    const antigo = { id: 40, nome: "Legado", dataCriacao: "2026-01-01T00:00:00Z" };
    const jogador = { id: 41, jogoId: 40, nome: "Jogador legado", senhaHash: "hash", salt: "sal" };
    fs.writeFileSync(path.join(dir, "jogos.json"), JSON.stringify([antigo]));
    fs.writeFileSync(path.join(dir, "jogadores.json"), JSON.stringify([jogador]));
    fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ nextId: 99 }));
    process.env.BANCO_DATA_DIR = dir;
    const { initStorage, deleteJogo } = await import("./storage.ts");
    const migrado = initStorage();
    expect(migrado.jogos.get(40)).toMatchObject({ ...antigo, ativo: false, jogadores: [jogador] });
    expect(migrado.nextId).toBe(99);
    expect(fs.existsSync(path.join(dir, "jogos", "40.json"))).toBe(true);
    deleteJogo(migrado, 40);
    expect(initStorage().jogos.has(40)).toBe(false);
  } finally {
    if (diretorioAtual) process.env.BANCO_DATA_DIR = diretorioAtual;
    else delete process.env.BANCO_DATA_DIR;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

it("aprova grades antes do início, mantém o cadastro aberto e permite recuperar versões perdidas", async () => {
  const resposta = await jsonPost("/jogos?nome=Mercado", { configuracao: { quantidade: 22, propostas: 2, sortearTurnos: false } });
  expect(resposta.status).toBe(200);
  const id = await resposta.json() as number;
  const opcoes = await (await fetch(`${base}/api/jogos/${id}/propostas`)).json() as OpcoesTabuleiro;
  expect(opcoes.propostas).toHaveLength(0);
  expect(opcoes.grades).toHaveLength(2);
  const aprovado = await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: opcoes.grades![0].id });
  expect(await aprovado.json()).toMatchObject({ ativo: false, preparado: true, mapa: { titulos: expect.any(Array) } });
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).status).toBe(400);
  const ana = await cadastrar(id, "Ana");
  const bea = await cadastrar(id, "Bea");
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).status).toBe(200);
  const acaoUrl = `/jogos/${id}/acoes`;
  expect((await jsonPost(acaoUrl, { tipo: "DADO", versao: 1 }, bea.token)).status).toBe(400);
  expect((await jsonPost(acaoUrl, { tipo: "DADO", versao: 1 }, ana.token)).status).toBe(200);
  expect((await jsonPost(acaoUrl, { tipo: "DADO", versao: 1 }, ana.token)).status).toBe(409);
  expect((await jsonPost(acaoUrl, { tipo: "CANCELAR_ORDEM", ordemId: -1, versao: 1 }, ana.token)).status).toBe(400);
  expect((await jsonPost(acaoUrl, { tipo: "NEGOCIAR", ordemId: -1, versao: 1 }, ana.token)).status).toBe(400);
  const catchup = await fetch(`${base}/api/jogos/${id}/partida?desde=1`, {
    headers: { authorization: `Bearer ${bea.token}` },
  });
  expect(await catchup.json()).toMatchObject({ versao: 2, alteracoes: [{ versao: 2, tipo: "DADO" }] });
  const publicada = await jsonPost(acaoUrl, { tipo: "ORDEM", versao: 1, oferta: {
    produto: "EMPRESTIMO", lado: "VENDA", quantidade: 1, precoCentavos: 100, adicional: 10000, jurosEmprestimoPercentual: 1,
  } }, bea.token);
  expect(publicada.status).toBe(200);
  const estadoComOrdem = await publicada.json() as EstadoPartida;
  const ordemId = estadoComOrdem.ordens![0].id;
  expect((await jsonPost(acaoUrl, { tipo: "NEGOCIAR", ordemId, versao: 1 }, ana.token)).status).toBe(400);
  expect((await jsonPost(acaoUrl, { tipo: "NEGOCIAR", ordemId, versao: 1, precoUnitarioConfirmado: 90 }, ana.token)).status).toBe(400);
  const negociada = await jsonPost(acaoUrl, { tipo: "NEGOCIAR", ordemId, versao: 1, precoUnitarioConfirmado: 100 }, ana.token);
  expect(negociada.status).toBe(200);
  expect((await negociada.json() as EstadoPartida).ordens).toHaveLength(0);
});

it("salva separadamente, reserva áreas por sessão e preserva propostas e títulos", async () => {
  const id = await (await jsonPost("/jogos?nome=Edicao", {
    usarPadrao: true, configuracao: { quantidade: 22, propostas: 2 },
  })).json() as number;
  await cadastrar(id, "Ana");
  const url = `/jogos/${id}`;
  const [a, b, c] = ["a", "b", "c"].map((letra) => letra.repeat(36));
  const escrever = (method: "PUT" | "POST", rota: string, corpo: object, sessao: string) =>
    fetch(base + "/api" + url + rota, { method, headers: { ...jsonHeaders, "X-Sessao-Edicao": sessao }, body: JSON.stringify(corpo) });
  const ler = async (rota: string) => fetch(base + "/api" + url + rota);
  const bloquear = (grupo: string, sessao: string, extras: object = {}) =>
    escrever("PUT", "/edicao/" + grupo, { versao: 1, operacao: "assumir", ...extras }, sessao);

  const antes = await (await ler("/propostas")).json() as OpcoesTabuleiro;
  const proposta = antes.grades![0];
  expect((await bloquear("configuracao", a)).status).toBe(204);
  expect((await bloquear("configuracao", b)).status).toBe(409);
  expect((await bloquear("propostas", b, { sujo: true, propostaId: proposta.id })).status).toBe(204);
  const configuracao = { ...antes.configuracao, quantidade: 23, segundosPorTurno: 45 };
  expect((await escrever("PUT", "/configuracao", { configuracao }, b)).status).toBe(409);
  const salva = await escrever("PUT", "/configuracao", { configuracao }, a);
  expect(salva.status).toBe(200);
  expect((await salva.json() as OpcoesTabuleiro).grades).toEqual(antes.grades);
  const gerada = await escrever("POST", "/configuracao", configuracao, a);
  expect(gerada.status).toBe(200);
  expect((await gerada.json() as OpcoesTabuleiro).grades).toContainEqual(proposta);
  const padrao = await (await fetch(base + "/api/jogos/configuracao-padrao")).json();
  expect(padrao).toMatchObject({ quantidade: 23, segundosPorTurno: 45 });

  const aprovar = (propostaId: number) =>
    escrever("POST", "/aprovar-proposta", { propostaId, substituirTitulos: true }, b);
  const primeira = await aprovar(proposta.id);
  expect(primeira.status).toBe(200);
  const aprovada = await primeira.json() as Jogo;
  expect((await jsonPost(url + "/iniciar", {})).status).toBe(409);
  expect((await bloquear("titulos", c)).status).toBe(204);
  const [primeiro, segundo] = aprovada.mapa!.titulos;
  const revisar = { revisao: aprovada.revisaoMapa, primeiroId: primeiro.id, segundoId: segundo.id };
  expect((await escrever("PUT", "/tabuleiro/trocar", revisar, b)).status).toBe(409);
  const trocada = await escrever("PUT", "/tabuleiro/trocar", revisar, c);
  expect(trocada.status).toBe(200);
  const mapaEditado = (await trocada.json() as Jogo).mapa;
  const atual = await (await ler("/propostas")).json() as OpcoesTabuleiro;
  const outra = atual.grades!.find((item) => item.id !== proposta.id)!;
  expect((await aprovar(outra.id)).status).toBe(409);
  expect((await bloquear("titulos", c, { operacao: "liberar", versao: 2 })).status).toBe(204);
  expect((await aprovar(outra.id)).status).toBe(200);
  const recuperada = await aprovar(proposta.id);
  expect((await recuperada.json() as Jogo).mapa).toEqual(mapaEditado);
  expect((await bloquear("propostas", b, { operacao: "liberar", versao: 2 })).status).toBe(204);
  const iniciada = await jsonPost(url + "/iniciar", {});
  expect(iniciada.status).toBe(200);
  expect((await iniciada.json() as Jogo).configuracao).toMatchObject({ quantidade: 22, segundosPorTurno: 45 });
});

it("mostra presença autenticada no pré-jogo e persiste a ordem de humanos e bots ao iniciar", async () => {
  const id = await (await jsonPost("/jogos?nome=Presenca", { configuracao: { quantidade: 22 } })).json() as number;
  const url = `/jogos/${id}`;
  const ana = await cadastrar(id, "Ana");
  const bea = await cadastrar(id, "Bea");
  const bot = await (await jsonPost(`${url}/bots`, { nome: "Ada", bot: "BASICO" })).json() as { id: number };
  const opcoes = await (await fetch(base + "/api" + url + "/propostas")).json() as OpcoesTabuleiro;
  expect((await jsonPost(url + "/aprovar-proposta", { propostaId: opcoes.grades![0].id })).status).toBe(200);

  const sala = base.replace("http", "ws") + `/api/ws?jogo=${id}&canal=presenca`;
  const observador = new WebSocket(sala);
  const jogador = new WebSocket(sala);
  const ler = async (socket: WebSocket) => {
    const [mensagem] = await once(socket, "message", { signal: AbortSignal.timeout(1_500) });
    return JSON.parse(mensagem.toString());
  };

  try {
    const inicial = await Promise.all([ler(observador), ler(jogador)]);
    expect(inicial).toEqual([{ jogadores: [] }, { jogadores: [] }]);
    const conectado = ler(observador);
    jogador.send(JSON.stringify({ token: ana.token }));
    expect(await conectado).toEqual({ jogadores: [ana.id] });
    const saiu = ler(observador);
    jogador.close();
    expect(await saiu).toEqual({ jogadores: [] });
  } finally {
    observador.terminate();
    jogador.terminate();
  }

  const preJogo = await (await fetch(base + "/api" + url)).json() as Jogo;
  expect(preJogo.configuracao?.sortearTurnos).toBe(true);
  expect(preJogo.jogadores?.map(({ id }) => id)).toEqual([ana.id, bea.id, bot.id]);
  expect(state.jogos.get(id)!.turno).toBeUndefined();
  expect((await jsonPost(url + "/iniciar", {})).status).toBe(200);
  const { initStorage } = await import("./storage.ts");
  const persistida = initStorage().jogos.get(id)!;
  expect(new Set(persistida.jogadores.map(({ id }) => id))).toEqual(new Set([ana.id, bea.id, bot.id]));
  expect(persistida.turno?.jogadorId).toBe(persistida.jogadores[0].id);
  const estado = await (await fetch(base + "/api" + url + "/partida", {
    headers: { authorization: `Bearer ${ana.token}` },
  })).json() as EstadoPartida;
  expect(estado.turnosAteFimDaRodada).toBe(3);
});

it("aplica o saldo inicial configurado, mantém o índice inicial em 1 e usa a média nas entradas tardias", async () => {
  const id = await criarJogo("Saldo inicial");
  const url = `/jogos/${id}`;
  expect((await jsonPost(`${url}/configuracao`, { saldoInicialCentavos: 0 })).status).toBe(400);
  const propostas = await jsonPost(`${url}/configuracao`, { saldoInicialCentavos: 245_075 });
  expect(propostas.status).toBe(200);
  const opcoes = await propostas.json() as OpcoesTabuleiro;
  expect(opcoes.configuracao?.saldoInicialCentavos).toBe(245_075);
  await cadastrar(id, "Ana");
  await cadastrar(id, "Bea");
  expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).status).toBe(200);
  expect((await jsonPost(`${url}/iniciar`, {})).status).toBe(200);
  const aoIniciar = await (await fetch(`${base}/api${url}/espectador`)).json() as EstadoEspectador;
  expect(aoIniciar.economia).toMatchObject({ mediaCentavos: 245_075, totalCentavos: 490_150, indice: 1, inflacao: 0 });
  expect(aoIniciar.jogadores.map(({ saldoCentavos }) => saldoCentavos)).toEqual([245_075, 245_075]);

  const caio = await cadastrar(id, "Caio");
  const entrada = await fetch(`${base}/api${url}/partida`, { headers: { authorization: `Bearer ${caio.token}` } });
  expect(await entrada.json()).toMatchObject({ carteira: { saldoCentavos: 245_075 }, configuracao: { saldoInicialCentavos: 245_075 } });
});

it("exclui partidas em montagem ou finalizadas e protege partidas em andamento", async () => {
  const preparar = async (nome: string) => {
    const criacao = await jsonPost(`/jogos?nome=${nome}`, { configuracao: { quantidade: 22, propostas: 2 } });
    const id = await criacao.json() as number;
    const url = `/jogos/${id}`;
    const ana = await cadastrar(id, "Ana");
    expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: 1 })).status).toBe(200);
    return { id, url, ana, excluir: () => fetch(`${base}/api${url}`, { method: "DELETE" }) };
  };
  const montagem = await preparar("Montagem");
  expect(await (await montagem.excluir()).json()).toBe(true);
  expect((await fetch(`${base}/api${montagem.url}`)).status).toBe(404);

  const partida = await preparar("Finalizada");
  expect((await jsonPost(`${partida.url}/iniciar`, {})).status).toBe(200);
  expect((await partida.excluir()).status).toBe(409);
  expect((await fetch(`${base}/api${partida.url}`)).status).toBe(200);
  const encerramento = await jsonPost(`${partida.url}/acoes`, { tipo: "VOTO", assunto: "LIQUIDAR" }, partida.ana.token);
  expect(await encerramento.json()).toMatchObject({ placar: [{ nome: "Ana" }] });
  expect(await (await partida.excluir()).json()).toBe(true);
  expect(await (await partida.excluir()).json()).toBe(false);
  const lista = await (await fetch(`${base}/api/jogos`)).json() as Jogo[];
  expect(lista.some(({ id }) => id === montagem.id || id === partida.id)).toBe(false);
  expect(fs.existsSync(path.join(tmpDir, "jogos", `${partida.id}.json`))).toBe(false);
});

it("projeta o placar e o mapa sem login e economiza o mapa já carregado", async () => {
  const rascunho = await jsonPost("/jogos?nome=TV", { configuracao: { quantidade: 22, propostas: 2 } });
  const id = await rascunho.json() as number;
  const url = `${base}/api/jogos/${id}/espectador`;
  expect(await (await fetch(url)).json()).toMatchObject({ ativo: false, jogadores: [] });
  const ana = await cadastrar(id, "Ana");
  const bia = await cadastrar(id, "Bia");
  const confirmar = await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: 1 });
  expect(confirmar.status).toBe(200);
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).status).toBe(200);

  const primeira = await (await fetch(url)).json() as EstadoEspectador;
  expect(primeira.ativo).toBe(true);
  expect(primeira.jogadores).toHaveLength(2);
  expect(primeira.jogadores).toEqual(expect.arrayContaining([
    expect.objectContaining({ nome: "Ana", posicao: 0 }), expect.objectContaining({ nome: "Bia", posicao: 0 }),
  ]));
  expect(primeira.mapa?.titulos).toHaveLength(22);
  expect(JSON.stringify(primeira)).not.toMatch(/senhaHash|saldoReservado|credorId|carteira|token|ordens/);
  expect((await fetch(`${base}/api/jogos/${id}/partida`)).status).toBe(401);

  const pagar = await jsonPost(`/jogos/${id}/acoes`, { tipo: "PAGAR", credorId: bia.id, valorCentavos: 1_000 }, ana.token);
  expect(pagar.status).toBe(200);
  const compacto = await (await fetch(`${url}?mapa=${primeira.mapaId}`)).json() as EstadoEspectador;
  expect(compacto).not.toHaveProperty("mapa");
  expect(compacto).not.toHaveProperty("bases");
  expect(compacto.jogadores.find(({ jogadorId }) => jogadorId === bia.id)).toMatchObject({ nome: "Bia", saldoCentavos: 151_000 });
});

it("salva o peão do jogador autenticado e preserva seu nome com emojis", async () => {
  const resposta = await jsonPost("/jogos?nome=Peões", { configuracao: { quantidade: 22 } });
  const id = await resposta.json() as number;
  const nome = "Ana 👩🏽‍🚀 🎲";
  const ana = await cadastrar(id, nome);
  const bia = await cadastrar(id, "Bia");
  const url = `${base}/api/jogadores/${id}/peao`;
  const alterar = (iconePeao: unknown, token?: string, aparencia = {}) => fetch(url, {
    method: "PUT",
    headers: token ? { ...jsonHeaders, authorization: `Bearer ${token}` } : jsonHeaders,
    body: JSON.stringify({ iconePeao, ...aparencia }),
  });
  expect((await alterar("robo")).status).toBe(401);
  expect((await alterar("../../arquivo", ana.token)).status).toBe(400);
  expect((await alterar("gato", ana.token, { corPeao: "blue" })).status).toBe(400);
  expect((await alterar(null, ana.token, { pixelsFoto: "AAAA" })).status).toBe(400);
  const escolha = { iconePeao: "gato", fotoPeao: null, corPeao: "#008877", nomeComIcone: true };
  expect(await (await alterar("gato", ana.token, escolha)).json()).toEqual(escolha);
  const ler = (token: string) => fetch(url, { headers: { authorization: `Bearer ${token}` } });
  expect(await (await ler(ana.token)).json()).toEqual(escolha);
  expect(await (await ler(bia.token)).json()).toMatchObject({ iconePeao: null, corPeao: null, nomeComIcone: false });
  const espectadores = `${base}/api/jogos/${id}/espectador`;
  expect(await (await fetch(espectadores)).json()).toMatchObject({ jogadores: [
    { nome, iconePeao: "gato", corPeao: "#008877", nomeComIcone: true }, { nome: "Bia" },
  ] });
  const pixelsFoto = Buffer.alloc(64 * 64 * 4, 127).toString("base64");
  const { fotoPeao } = await (await alterar(null, ana.token, { pixelsFoto })).json() as { fotoPeao: string };
  const imagem = await fetch(`${base}${fotoPeao}`);
  expect(imagem.status).toBe(200);
  expect(imagem.headers.get("Content-Type")).toBe("image/png");
  const png = Buffer.from(await imagem.arrayBuffer());
  expect(png.readUInt32BE(16)).toBe(64);
  expect(png.readUInt32BE(20)).toBe(64);
  const publicado = await (await fetch(espectadores)).json() as EstadoEspectador;
  expect(publicado.jogadores[0]).toMatchObject({ fotoPeao });
  expect(JSON.stringify(publicado)).not.toContain(pixelsFoto);
  expect(await (await alterar(null, ana.token, { pixelsFoto: null })).json()).toMatchObject({ iconePeao: null, fotoPeao: null });
  expect((await fetch(`${base}${fotoPeao}`)).status).toBe(404);
  const estado = await (await fetch(espectadores)).json() as EstadoEspectador;
  expect(estado.jogadores[0]).toMatchObject({ nome });
  expect(estado.jogadores[0].iconePeao).toBeUndefined();
});

it("arquiva peões fora da partida, reaproveita arquivos iguais e respeita a cota", async () => {
  const origem = await criarJogo("Origem da imagem");
  const destino = await criarJogo("Destino da imagem");
  const ana = await cadastrar(origem, "Ana");
  const bia = await cadastrar(destino, "Bia");
  const biblioteca = `${base}/api/jogadores/peoes-salvos`;
  const espaco = async () => (await (await fetch(`${biblioteca}/espaco`)).json()) as EspacoPeoesSalvos;
  const alterar = (id: number, token: string, dados: object) => fetch(`${base}/api/jogadores/${id}/peao`, {
    method: "PUT", headers: { ...jsonHeaders, authorization: `Bearer ${token}` },
    body: JSON.stringify({ iconePeao: null, ...dados }),
  });
  const pixelsFoto = Buffer.alloc(64 * 64 * 4, 128).toString("base64");
  const antes = await espaco();
  const primeiro = await alterar(origem, ana.token, { pixelsFoto, arquivarFoto: true });
  expect(primeiro.status).toBe(200);
  const { fotoPeao } = await primeiro.json() as { fotoPeao: string };
  expect(fotoPeao).toMatch(/^\/api\/jogadores\/peoes-salvos\/[a-f0-9]{64}\.png$/);
  expect(await espaco()).toMatchObject({ arquivos: antes.arquivos + 1 });
  expect((await fetch(`${base}/api/jogos/${origem}`, { method: "DELETE" })).status).toBe(200);
  expect((await fetch(base + fotoPeao)).headers.get("content-type")).toBe("image/png");

  vi.stubEnv("BANCO_PEOES_LIMITE_MIB", "0");
  try {
    expect(await espaco()).toMatchObject({ limiteBytes: 0, restanteBytes: 0 });
    expect((await alterar(destino, bia.token, { fotoSalva: fotoPeao })).status).toBe(200);
    expect(await (await alterar(destino, bia.token, { pixelsFoto, arquivarFoto: true })).json()).toMatchObject({ fotoPeao });
    const outra = Buffer.alloc(64 * 64 * 4, 255).toString("base64");
    expect((await alterar(destino, bia.token, { pixelsFoto: outra, arquivarFoto: true })).status).toBe(507);
    expect(await espaco()).toMatchObject({ arquivos: antes.arquivos + 1 });
  } finally {
    vi.unstubAllEnvs();
  }
});

it("edita uma proposta, prioriza especiais nos becos e troca títulos antes do início", async () => {
  const criacao = await jsonPost("/jogos?nome=Editor", { configuracao: { quantidade: 8, minimoPorCompanhia: false } });
  const id = await criacao.json() as number;
  expect(await cadastrar(id, "Ana")).toHaveProperty("token");
  const url = `${base}/api/jogos/${id}`;
  const opcoes = await (await fetch(`${url}/propostas`)).json() as OpcoesTabuleiro;
  const original = opcoes.grades![0];
  const caminho = [[0, 0], [1, 0], [2, 0], [2, 1], [1, 2], [2, 2]].map(([posX, posY]) => ({ posX, posY }));
  const editar = (propostaId: number, celulas: typeof caminho) => fetch(`${url}/propostas/${propostaId}`, {
    method: "PUT", headers: jsonHeaders,
    body: JSON.stringify({ ocupacao: Buffer.from(empacotarCelulas(original.largura, original.altura, celulas)).toString("base64") }),
  });
  expect((await editar(original.id, caminho.filter(({ posX, posY }) => posX !== 2 || posY !== 1))).status).toBe(400);
  const blocoPreenchido = [[0, 0], [2, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]].map(([posX, posY]) => ({ posX, posY }));
  const salva = await editar(original.id, blocoPreenchido);
  expect(salva.status).toBe(200);
  const proposta = await salva.json() as GradeProposta;
  expect(proposta.celulas).toEqual(blocoPreenchido);
  const recarregadas = await (await fetch(`${url}/propostas`)).json() as OpcoesTabuleiro;
  expect(recarregadas.grades).toEqual([...opcoes.grades!, proposta]);
  const aprovacao = await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: proposta.id, especiaisNosBecos: "priorizar" });
  expect(aprovacao.status).toBe(200);
  const jogo = await aprovacao.json() as Jogo;
  expect(jogo.configuracao?.quantidade).toBe(7);
  const titulos = jogo.mapa!.titulos;
  const vizinhos = adjacencias(titulos);
  expect(titulos[0].tituloBaseId).toBe(11);
  expect(vizinhos[0]).toHaveLength(1);
  expect(vizinhos[titulos.findIndex((titulo) => titulo.tituloBaseId === 10)]).toHaveLength(1);
  const troca = { revisao: jogo.revisaoMapa, primeiroId: titulos[0].id, segundoId: titulos[1].id };
  const trocar = (dados: typeof troca) => fetch(`${url}/tabuleiro/trocar`, { method: "PUT", headers: jsonHeaders, body: JSON.stringify(dados) });
  const atualizada = await trocar(troca);
  expect(atualizada.status).toBe(200);
  const atualizado = await atualizada.json() as Jogo;
  expect(atualizado.mapa?.titulos[0]).toMatchObject({ id: titulos[0].id, posX: titulos[1].posX, posY: titulos[1].posY });
  expect((await trocar(troca)).status).toBe(409);
  const tv = await (await fetch(`${url}/espectador?mapa=${jogo.revisaoMapa}`)).json() as EstadoEspectador;
  expect(tv.mapaId).toBe(atualizado.revisaoMapa);
  expect(tv.mapa?.titulos[0]).toMatchObject({ tituloBaseId: 11, posX: titulos[1].posX, posY: titulos[1].posY });
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).status).toBe(200);
  expect((await trocar({ ...troca, revisao: atualizado.revisaoMapa })).status).toBe(409);
});

it("preserva versões editadas em gravações concorrentes, novos sorteios e substituição do tabuleiro", async () => {
  const config = { quantidade: 8, minimoPorCompanhia: false };
  const id = await (await jsonPost("/jogos?nome=Versões da proposta", { configuracao: config })).json() as number;
  const url = `${base}/api/jogos/${id}`;
  await cadastrar(id, "Ana");
  const listar = async () => (await (await fetch(`${url}/propostas`)).json() as OpcoesTabuleiro).grades!;
  const [origem] = await listar();
  const editar = async (grade: GradeProposta, posicoes: number[][]) => {
    const celulas = posicoes.map(([posX, posY]) => ({ posX, posY }));
    const res = await fetch(`${url}/propostas/${grade.id}`, {
      method: "PUT", headers: jsonHeaders,
      body: JSON.stringify({ ocupacao: Buffer.from(empacotarCelulas(grade.largura, grade.altura, celulas)).toString("base64") }),
    });
    expect(res.status).toBe(200);
    return await res.json() as GradeProposta;
  };
  const ocupacao = [[0, 0], [1, 0], [2, 0], [1, 1], [2, 1], [2, 2]];
  const primeira = await editar(origem, ocupacao);
  const revisaoA = [...ocupacao, [0, 1]];
  const revisaoB = [...ocupacao, [1, 2]];
  const [segunda, terceira, repetida] = await Promise.all([
    editar(primeira, revisaoA), editar(primeira, revisaoB), editar(primeira, revisaoA),
  ]);
  expect(segunda).toEqual(repetida);
  expect(segunda.id).not.toBe(terceira.id);
  const historico = [primeira, segunda, terceira].sort((a, b) => a.id - b.id);
  expect((await listar()).filter((grade) => grade.editadaManualmente)).toEqual(historico);

  const geracao = await (await jsonPost(`/jogos/${id}/configuracao`, config)).json() as OpcoesTabuleiro;
  expect(geracao.grades?.filter((grade) => grade.editadaManualmente)).toEqual(historico);
  expect(geracao.grades?.some((grade) => !grade.editadaManualmente && grade.id > historico.at(-1)!.id)).toBe(true);
  expect(await editar(origem, ocupacao)).toEqual(primeira);
  expect(await listar()).toEqual(geracao.grades);
  expect((await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: terceira.id })).status).toBe(200);
  expect((await jsonPost(`/jogos/${id}/aprovar-proposta`, { propostaId: primeira.id, substituirTitulos: true })).status).toBe(200);
  expect(await listar()).toEqual(geracao.grades);
  expect((await jsonPost(`/jogos/${id}/iniciar`, {})).status).toBe(200);
  const persistido = JSON.parse(fs.readFileSync(path.join(tmpDir, "jogos", `${id}.json`), "utf8")) as { grades: GradeProposta[] };
  expect(persistido.grades.filter((grade) => grade.editadaManualmente)).toEqual(historico);
});

it("cadastra bots sem credenciais, inicia com mais bots que cidades e executa turnos pelo servidor", async () => {
  const id = await criarJogo("Bots antes da partida");
  const url = `/jogos/${id}`;
  const criar = (nome: string, bot = "ESTRATEGICO") => jsonPost(`${url}/bots`, { nome, bot });
  const primeira = await criar("Máquina", "EXPANSAO");
  expect(primeira.status).toBe(201);
  const bot = await primeira.json() as { id: number; bot: string };
  expect(bot.bot).toBe("EXPANSAO");
  expect((await criar("Máquina")).status).toBe(400);
  expect((await jsonPost(`/jogadores/${id}/auth`, { nome: "Máquina", senha: "" })).status).toBe(401);
  const obras = await criar("Bot 0", "OBRAS");
  expect(obras.status).toBe(201);
  expect(await obras.json()).toMatchObject({ bot: "OBRAS" });
  expect((await criar("Bot 1", "RETORNO")).status).toBe(201);
  expect((await criar("Bot 2", "PLANEJADOR")).status).toBe(201);
  expect((await criar("Bot 3", "HIBRIDO")).status).toBe(201);
  expect((await criar("Bot 4", "FOCO_TITULOS")).status).toBe(201);
  for (let i = 5; i < 12; i++) expect((await criar(`Bot ${i}`)).status).toBe(201);
  const apagar = (idBot: number) => fetch(`${base}/api${url}/bots/${idBot}`, { method: "DELETE" });
  expect((await apagar(-13)).status).toBe(200);
  const humano = await cadastrar(id, "Humano");
  const resposta = await jsonPost(`${url}/configuracao`, { quantidade: 8, minimoPorCompanhia: false, sortearTurnos: false });
  expect(resposta.status).toBe(200);
  const opcoes = await resposta.json() as OpcoesTabuleiro;
  expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).status).toBe(200);
  expect((await jsonPost(`${url}/iniciar`, {})).status).toBe(200);
  expect((await criar("Bot tardio")).status).toBe(409);
  expect((await apagar(bot.id)).status).toBe(409);
  const eventos: unknown[] = [];
  for (let i = 0; i < 700 && state.jogos.get(id)?.turno?.jogadorId !== humano.id; i++) jogarBots(state, (evento) => eventos.push(evento));
  expect(eventos.length).toBeGreaterThanOrEqual(12);
  const atualizado = state.jogos.get(id)!;
  expect(atualizado.turno?.jogadorId).toBe(humano.id);
  expect(atualizado.jogadores.find(({ id }) => id === bot.id)?.partida?.jogada?.numero).toBeGreaterThan(0);
});

it("gera nomes de bots por estratégia antes e durante a partida", async () => {
  const id = await criarJogo("Nomes automáticos");
  const url = `/jogos/${id}`;
  const a = await cadastrar(id, "Ana");
  await cadastrar(id, "Bea");
  for (const [nome, esperado] of [["", "Básico"], ["  ", "Básico 2"], ["Personalizado", "Personalizado"]]) {
    const resposta = await jsonPost(`${url}/bots`, { nome, bot: "BASICO" });
    expect(resposta.status).toBe(201);
    expect(await resposta.json()).toMatchObject({ nome: esperado });
  }
  const configurada = await jsonPost(`${url}/configuracao`, { quantidade: 10, minimoPorCompanhia: false, sortearTurnos: false });
  const opcoes = await configurada.json() as OpcoesTabuleiro;
  expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).status).toBe(200);
  expect((await jsonPost(`${url}/iniciar`, {})).status).toBe(200);
  for (const esperado of ["Básico 3", "Básico 4"]) {
    const resposta = await jsonPost(`${url}/acoes`, { tipo: "PROPOR_BOT", proposta: { tipo: "ENTRADA", nome: "", bot: "BASICO" } }, a.token);
    expect(resposta.status).toBe(200);
    const estado = await resposta.json() as EstadoPartida;
    expect(estado.votacoesBots!.at(-1)).toMatchObject({ nome: esperado, situacao: "ABERTO" });
  }
});

it("exige unanimidade humana para entrada e saída do bot e usa saldo médio e redistribuição", async () => {
  const id = await criarJogo("Votação de bots");
  const url = `/jogos/${id}`;
  const a = await cadastrar(id, "Ana");
  const b = await cadastrar(id, "Bea");
  const configurada = await jsonPost(`${url}/configuracao`, { quantidade: 10, minimoPorCompanhia: false, sortearTurnos: false });
  expect(configurada.status).toBe(200);
  const opcoes = await configurada.json() as OpcoesTabuleiro;
  expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).status).toBe(200);
  expect((await jsonPost(`${url}/iniciar`, {})).status).toBe(200);
  const agir = async (token: string, acao: object): Promise<EstadoPartida> => {
    const resposta = await jsonPost(`${url}/acoes`, acao, token);
    expect(resposta.status).toBe(200);
    return await resposta.json() as EstadoPartida;
  };
  const entrada = await agir(a.token, { tipo: "PROPOR_BOT", proposta: { tipo: "ENTRADA", nome: "Ada", bot: "BASICO", responsavelBotId: b.id } });
  expect(entrada.jogadores.some(({ bot }) => bot)).toBe(false);
  const apos = await agir(b.token, { tipo: "VOTAR_BOT", votoId: entrada.votacoesBots![0].id, aFavor: true });
  const bot = apos.jogadores.find((jogador) => jogador.bot)!;
  expect(bot.responsavelBotId).toBe(b.id);
  expect(apos.admissoes).toMatchObject([{ jogadorId: bot.id, saldoInicialCentavos: 150_000, eleitores: [a.id, b.id] }]);
  const saida = await agir(a.token, { tipo: "PROPOR_BOT", proposta: { tipo: "SAIDA", jogadorId: bot.id } });
  expect(saida.jogadores).toHaveLength(3);
  const retirada = await agir(b.token, { tipo: "VOTAR_BOT", votoId: saida.votacoesBots!.at(-1)!.id, aFavor: true });
  expect(retirada.jogadores.map(({ id }) => id)).toEqual([a.id, b.id]);
  expect(retirada.carteira.saldoCentavos).toBe(225_000);
});

it("entrega o passo a uma aba do responsável, troca a concessão na desconexão e rejeita respostas antigas", async () => {
  const id = await criarJogo("Mesa com navegador responsável");
  const url = `/jogos/${id}`;
  const pai = await cadastrar(id, "Responsável");
  const outro = await cadastrar(id, "Outro");
  const dados = { nome: "Delegado", bot: "HIBRIDO", responsavelBotId: pai.id };
  expect((await jsonPost(`${url}/bots`, dados)).status).toBe(401);
  expect((await jsonPost(`${url}/bots`, { ...dados, responsavelBotId: -999 }, outro.token)).status).toBe(400);
  const criado = await jsonPost(`${url}/bots`, dados, outro.token);
  expect(criado.status).toBe(201);
  const bot = await criado.json() as { id: number; responsavelBotId: number };
  expect(bot.responsavelBotId).toBe(pai.id);
  const opcoes = await (await jsonPost(`${url}/configuracao`, { quantidade: 10, minimoPorCompanhia: false })).json() as OpcoesTabuleiro;
  expect((await jsonPost(`${url}/aprovar-proposta`, { propostaId: opcoes.grades![0].id })).status).toBe(200);
  expect((await jsonPost(`${url}/iniciar`, {})).status).toBe(200);
  const jogo = state.jogos.get(id)!;
  jogo.turno!.jogadorId = bot.id;
  const conexoes: WebSocket[] = [];
  const aguardar = (ws: WebSocket, evento: string, etapa: string) =>
    once(ws, evento, { signal: AbortSignal.timeout(1_500) }).catch(() => { throw new Error(etapa); });

  async function conectar(token: string) {
    const ws = new WebSocket(`${base.replace("http", "ws")}/api/ws?jogo=${id}&executarBots=1`);
    conexoes.push(ws);
    const pedidos: TrabalhoBot[] = [];
    ws.on("message", (dados) => {
      const pedido = JSON.parse(dados.toString()) as TrabalhoBot;
      if (pedido.tipo === "calcular-bot") pedidos.push(pedido);
    });
    await aguardar(ws, "open", "O executor não conectou");
    const autenticado = aguardar(ws, "message", "O servidor não autenticou o executor");
    ws.send(JSON.stringify({ tipo: "autenticar-bot", token }));
    const [mensagem] = await autenticado;
    expect(JSON.parse(mensagem.toString())).toMatchObject({ tipo: "executor-autenticado" });
    return { ws, pedidos };
  }

  async function responder(ws: WebSocket, pedido: TrabalhoBot, vezes = 1) {
    const pong = aguardar(ws, "pong", "O socket deixou de responder");
    const resposta = { tipo: "resultado-bot", id: pedido.id, versao: pedido.versao,
      ordem: Array.from({ length: pedido.quantidade }, (_, i) => i) };
    for (let i = 0; i < vezes; i++) ws.send(JSON.stringify(resposta));
    ws.ping();
    await pong;
  }

  try {
    const aba1 = await conectar(pai.token);
    const aba2 = await conectar(pai.token);
    const visitante = await conectar(outro.token);
    const primeiro = aguardar(aba1.ws, "message", "A primeira aba não recebeu o passo");
    jogarComDelegacao();
    await primeiro;
    const [pedido] = aba1.pedidos;
    await responder(visitante.ws, pedido);
    expect(aba2.pedidos).toHaveLength(0);
    expect(visitante.pedidos).toHaveLength(0);
    expect(state.jogos.get(id)).toBe(jogo);

    const segundo = aguardar(aba2.ws, "message", "A segunda aba não recebeu o passo reatribuído");
    aba1.ws.close();
    await segundo;
    const [repassado] = aba2.pedidos;
    expect(repassado.id).not.toBe(pedido.id);
    await responder(aba2.ws, pedido);
    expect(state.jogos.get(id)).toBe(jogo);
    await responder(aba2.ws, repassado, 2);
    const apos = state.jogos.get(id)!;
    expect(apos.versao).toBe(jogo.versao! + 1);

    // Dado e roleta são aleatórios. Exercite o prazo numa fase sempre delegável.
    apos.turno!.fase = "ENCERRAR";
    const terceiro = aguardar(aba2.ws, "message", "A segunda aba não recebeu o passo seguinte");
    const agora = Date.now();
    jogarComDelegacao(agora);
    await terceiro;
    jogarComDelegacao(agora + 901);
    const aposPrazo = state.jogos.get(id)!;
    expect(aposPrazo.versao).toBe(apos.versao! + 1);
    await responder(aba2.ws, aba2.pedidos[1]);
    expect(state.jogos.get(id)).toBe(aposPrazo);
  } finally {
    for (const ws of conexoes) ws.terminate();
  }
});

describe("chat, prazo, trilha e avisos de turno", () => {
  async function preparar(segundosPorTurno = 60) {
    const id = await (await jsonPost("/jogos?nome=Turnos", {
      configuracao: { quantidade: 24, propostas: 2, segundosPorTurno, sortearTurnos: false },
    })).json() as number;
    const url = `/jogos/${id}`;
    const ana = await cadastrar(id, "Ana");
    const bea = await cadastrar(id, "Bea");
    const opcoes = await (await fetch(base + "/api" + url + "/propostas")).json() as OpcoesTabuleiro;
    expect((await jsonPost(url + "/aprovar-proposta", { propostaId: opcoes.grades![0].id })).status).toBe(200);
    expect((await jsonPost(url + "/iniciar", {})).status).toBe(200);
    return { id, url, ana, bea };
  }

  it("aceita um turno de um dia e preserva o prazo após recarregar", async () => {
    const antes = Date.now();
    const { id } = await preparar(86400);
    const depois = Date.now();
    const prazo = state.jogos.get(id)!.turno!.expiraEm!;
    expect(prazo).toBeGreaterThanOrEqual(antes + 86400000);
    expect(prazo).toBeLessThanOrEqual(depois + 86400000);
    const { initStorage } = await import("./storage.ts");
    expect(initStorage().jogos.get(id)!.turno!.expiraEm).toBe(prazo);
  });

  it("isola o chat por partida e mantém autoria, versão e prazo ao persistir", async () => {
    const { id, url, ana, bea } = await preparar();
    const fora = await cadastrar(await criarJogo(), "Ana");
    const chat = url + "/chat";
    const ler = (token: string) => fetch(base + "/api" + chat, { headers: { authorization: `Bearer ${token}` } });
    const antes = state.jogos.get(id)!;
    expect((await ler(fora.token)).status).toBe(401);
    expect((await jsonPost(chat, { texto: "oi" })).status).toBe(401);
    for (const texto of ["   ", "a".repeat(501), 42]) {
      expect((await jsonPost(chat, { texto }, ana.token)).status).toBe(400);
    }
    const socket = new WebSocket(`${base.replace("http", "ws")}/api/ws?jogo=${id}`);
    await once(socket, "open");
    const evento = once(socket, "message");
    expect((await jsonPost(chat, { texto: " Oi! ", nome: "Bea", jogadorId: bea.id }, ana.token)).status).toBe(201);
    expect(JSON.parse((await evento)[0].toString())).toEqual({ tipo: "chat", idJogo: id });
    socket.close();
    const mensagens = await (await ler(bea.token)).json();
    expect(mensagens).toMatchObject([{ texto: "Oi!", jogadorId: ana.id, nome: "Ana" }]);
    expect(await (await fetch(base + "/api" + url + "/espectador")).json()).not.toHaveProperty("chat");
    const { initStorage } = await import("./storage.ts");
    expect(initStorage().jogos.get(id)).toMatchObject({ chat: mensagens, versao: antes.versao, turno: antes.turno });
  });

  it("expira uma única vez, rejeita a ação atrasada e troca os avisos sem dar acesso à partida", async () => {
    const { id, url, ana, bea } = await preparar();
    const aviso = async (nome: string) => (await (await jsonPost(`/jogadores/${id}/auth`,
      { nome, senha: "senha-teste", avisos: true })).json() as { token: string }).token;
    const [a, b] = await Promise.all([aviso("Ana"), aviso("Bea")]);
    const avisos = async (token: string) => (await jsonPost("/avisos", { tokens: [token] })).json();
    expect(await avisos(a)).toMatchObject({ partidas: [{ id: String(id), rodada: 1 }] });
    expect(await avisos(b)).toMatchObject({ partidas: [{ rodada: null }] });
    expect(await avisos(a + "x")).toMatchObject({ partidas: [] });
    expect(await avisos(ana.token)).toMatchObject({ partidas: [] });
    const combinado = await (await jsonPost(`/jogadores/${id}/auth`,
      { nome: "Ana", senha: "senha-teste", incluirAvisos: true })).json() as SessaoJogador & { aviso: string };
    expect(combinado).toMatchObject({ id: ana.id, nome: "Ana", aviso: a });
    expect(combinado.token).not.toBe(a);
    const relogio = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 100 * 86400000);
    try {
      expect(await avisos(a)).toMatchObject({ partidas: [{ id: String(id) }] });
    } finally {
      relogio.mockRestore();
    }
    expect((await jsonPost(url + "/acoes", { tipo: "DADO" }, a)).status).toBe(401);
    expect((await jsonPost(url + "/chat", { texto: "oi" }, a)).status).toBe(401);
    state.jogos.get(id)!.turno!.expiraEm = Date.now() - 1;
    expect((await jsonPost(url + "/acoes", { tipo: "DADO" }, ana.token)).status).toBe(409);
    expect(state.jogos.get(id)).toMatchObject({ versao: 2, turno: { jogadorId: bea.id, fase: "DADO" },
      movimentos: [{ tipo: "TEMPO", jogadorId: ana.id }] });
    expect(await avisos(a)).toMatchObject({ partidas: [{ rodada: null }] });
    expect(await avisos(b)).toMatchObject({ partidas: [{ rodada: 1 }] });
    expect((await jsonPost(url + "/acoes", { tipo: "DADO" }, ana.token)).status).toBe(400);
    expect(state.jogos.get(id)!.versao).toBe(2);
  });

  it("conclui um lançamento mesmo com decisões pendentes, sem renovar o relógio a cada ação", async () => {
    const { id, url, ana, bea } = await preparar();
    const fim = state.jogos.get(id)!.turno!.expiraEm!;
    const resposta = await jsonPost(url + "/acoes", { tipo: "DADO" }, ana.token);
    const partida = await resposta.json() as EstadoPartida;
    expect(partida.turno?.expiraEm).toBe(fim);
    const atual = state.jogos.get(id)!;
    const { expirarTurno } = await import("./lib/avancado/tempo.ts");
    const eventos: unknown[] = [];
    const ctx = { state, broadcast: (evento: unknown) => { eventos.push(evento); } };
    expect(expirarTurno(ctx, atual, fim - 1)).toBe(false);
    expect(expirarTurno(ctx, atual, fim)).toBe(true);
    const depois = state.jogos.get(id)!;
    expect(expirarTurno(ctx, depois, fim)).toBe(false);
    expect(eventos).toHaveLength(1);
    expect(depois.turno).toEqual({ fase: "DADO", jogadorId: bea.id, rodada: 1, duplas: 0, expiraEm: fim + 60000 });
    const movimentos = depois.movimentos!;
    expect(movimentos).toHaveLength(2);
    expect(movimentos[0].percurso).toHaveLength(movimentos[0].resultado!);
    expect(movimentos[0].percurso.at(-1)).toBe(depois.jogadores[0].partida!.posicao);
    expect(movimentos[1].tipo).toBe("TEMPO");
    const publico = await (await fetch(base + "/api" + url + "/espectador")).json() as EstadoEspectador;
    expect(publico.movimentos).toEqual(movimentos);
    const { initStorage } = await import("./storage.ts");
    expect(initStorage().jogos.get(id)?.movimentos).toEqual(movimentos);
  });

  it("preserva o modo sem relógio e rejeita prazos inválidos", async () => {
    for (const segundosPorTurno of [-1, 0.5, 604801, "1"]) {
      expect((await jsonPost("/jogos?nome=Prazo", { configuracao: { segundosPorTurno } })).status).toBe(400);
    }
    const { id } = await preparar(0);
    expect(state.jogos.get(id)?.turno?.expiraEm).toBeUndefined();
  });
});

it("envia ao Android apenas os identificadores da partida acompanhada", async () => {
  const id = await criarJogo("Notificar");
  const socket = new WebSocket(`${base.replace("http", "ws")}/api/ws?avisos=${id}`);
  await once(socket, "open");
  const mensagem = once(socket, "message");
  await criarJogo("Ignorar");
  await cadastrar(id, "Ana");
  expect(JSON.parse((await mensagem)[0].toString())).toEqual({ tipo: "jogador-criado", idJogo: id });
  socket.close();
});

it("aplica novos preços ao criar com preferências antigas e preserva jogo antigo ao editar", async () => {
  const arquivo = path.join(tmpDir, "preferencias-jogos.json");
  const anterior = fs.existsSync(arquivo) ? fs.readFileSync(arquivo) : undefined;
  try {
    fs.writeFileSync(arquivo, JSON.stringify({ quantidade: 22, propostas: 2, percentualCasa: 42 }));
    const resposta = await jsonPost("/jogos?nome=Preços novos", { usarPadrao: true });
    expect(resposta.status).toBe(200);
    const id = await resposta.json() as number;
    const config = state.jogos.get(id)!.configuracao!;
    expect(config).toMatchObject({ percentualAluguel: 20, percentualCasa: 42, percentualDefesa: 25, precoAtaquePorNivelCentavos: 7000 });
    delete config.percentualAluguel;
    delete config.percentualCasa;
    delete config.percentualDefesa;
    delete config.precoAtaquePorNivelCentavos;
    await cadastrar(id, "Ana");
    const sessao = "a".repeat(36);
    const headers = { ...jsonHeaders, "X-Sessao-Edicao": sessao };
    expect((await fetch(`${base}/api/jogos/${id}/edicao/configuracao`, { method: "PUT", headers,
      body: JSON.stringify({ versao: 1, operacao: "assumir" }) })).status).toBe(204);
    const salva = await fetch(`${base}/api/jogos/${id}/configuracao`, { method: "PUT", headers,
      body: JSON.stringify({ configuracao: { ...config, segundosPorTurno: 45 } }) });
    expect(salva.status).toBe(200);
    const atual = state.jogos.get(id)!.configuracao!;
    expect(atual.segundosPorTurno).toBe(45);
    expect(atual.percentualCasa).toBeUndefined();
    expect(atual.percentualDefesa).toBeUndefined();
    expect(atual.percentualAluguel).toBeUndefined();
    expect(atual.precoAtaquePorNivelCentavos).toBeUndefined();
  } finally {
    if (anterior) fs.writeFileSync(arquivo, anterior);
    else fs.rmSync(arquivo, { force: true });
  }
});
