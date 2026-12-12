import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';

process.env.XADREZ_SERVE_WEB = '1';
process.env.WEB_DIST = fileURLToPath(new URL('./web-xadrez/', import.meta.url));
process.env.XADREZ_DATA_DIR ??= fileURLToPath(new URL('../server/data/', import.meta.url));
process.env.SHAREHOLDERS_GAME_DATA_DIR ??= fileURLToPath(new URL('../shareholders-game-data/', import.meta.url));

const entradaXadrez = http.createServer();
const { abrirXadrez } = await import('./xadrez.mjs');
const { abrirJogo } = await import('./jogo/server/src/lib/servico.mjs');
const xadrez = await abrirXadrez(entradaXadrez);
const jogo = abrirJogo();

const app = express();
app.get('/shareholders-game', (req, res, next) => {
  if (req.path.endsWith('/')) return next();
  const consulta = req.url.slice(req.path.length);
  res.redirect(308, `/shareholders-game/${consulta}`);
});
app.use('/shareholders-game', jogo.app);
app.use('/shareholders-game', express.static(fileURLToPath(new URL('./web-jogo/', import.meta.url))));
app.use('/shareholders-game', (_req, res) => res.sendStatus(404));
app.use(xadrez);

const entradaJogo = http.createServer();
jogo.attachWebSocket({ server: entradaJogo });

const server = http.createServer(app);
server.on('upgrade', (req, socket, head) => {
  const caminho = req.url?.split('?', 1)[0];
  if (caminho === '/shareholders-game/api/ws') {
    req.url = req.url.slice('/shareholders-game'.length);
    entradaJogo.emit('upgrade', req, socket, head);
  } else if (caminho === '/api/ws') {
    entradaXadrez.emit('upgrade', req, socket, head);
  } else {
    socket.destroy();
  }
});

const porta = Number(process.env.PORT || '27230');
server.listen(porta, process.env.JOGOS_HOST, () => {
  console.log(`Xadrez em / e The Shareholder’s Game em /shareholders-game/ na porta ${server.address().port}`);
});
