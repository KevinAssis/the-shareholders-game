import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';

const [entrada] = process.argv.slice(2);
const dados = await mkdtemp(join(tmpdir(), 'waifly-smoke-'));
const servidor = spawn(process.execPath, [entrada], {
  env: { ...process.env, PORT: '0', JOGOS_HOST: '127.0.0.1',
    XADREZ_DATA_DIR: join(dados, 'xadrez'), BANCO_DATA_DIR: join(dados, 'banco') },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const encerrado = once(servidor, 'exit');
try {
  const porta = await new Promise((resolve, reject) => {
    const limite = setTimeout(() => reject(new Error('Servidor de teste não anunciou a porta')), 8000);
    let buffer = '';
    servidor.stdout.setEncoding('utf8').on('data', (parte) => {
      buffer += parte;
      const match = buffer.match(/na porta (\d+)\n/);
      if (match) {
        clearTimeout(limite);
        resolve(match[1]);
      }
    });
    servidor.once('exit', () => {
      clearTimeout(limite);
      reject(new Error('Servidor de teste saiu antes de anunciar a porta'));
    });
  });
  const origem = `http://127.0.0.1:${porta}`;
  for (const caminho of ['/api/games', '/the-shareholders-game/api/jogos']) {
    const resposta = await fetch(origem + caminho);
    assert.equal(resposta.status, 200, caminho);
    assert.ok(Array.isArray(await resposta.json()), caminho);
  }
  const redirecionamento = await fetch(origem + '/the-shareholders-game?assistir=7', { redirect: 'manual' });
  assert.equal(redirecionamento.headers.get('location'), '/the-shareholders-game/?assistir=7');
  for (const [caminho, prefixo] of [['/', '/assets/'], ['/the-shareholders-game/', '/the-shareholders-game/assets/']]) {
    const resposta = await fetch(origem + caminho);
    assert.equal(resposta.status, 200, caminho);
    const html = await resposta.text();
    const script = html.match(/<script\b[^>]*\bsrc="([^"]+)"/)?.[1];
    assert.ok(script?.startsWith(prefixo), `Caminho do bundle inesperado em ${caminho}`);
    assert.equal((await fetch(origem + script)).status, 200);
  }
  for (const caminho of ['/api/ws', '/the-shareholders-game/api/ws?jogo=1']) {
    const ws = new WebSocket(`ws://127.0.0.1:${porta}${caminho}`);
    try {
      await new Promise((resolve, reject) => {
        const limite = setTimeout(() => reject(new Error(`Tempo limite de ${caminho}`)), 3000);
        ws.addEventListener('open', () => { clearTimeout(limite); resolve(); }, { once: true });
        ws.addEventListener('error', () => { clearTimeout(limite); reject(new Error(caminho)); }, { once: true });
      });
    } finally {
      ws.close();
    }
  }
  console.log('Frontends, APIs e WebSockets responderam no build conjunto.');
} finally {
  servidor.kill();
  await encerrado;
  await rm(dados, { recursive: true, force: true });
}
