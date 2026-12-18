import http from 'node:http';
import { fileURLToPath } from 'node:url';
import express from 'express';

process.env.XADREZ_SERVE_WEB = '1';
process.env.WEB_DIST = fileURLToPath(new URL('./web-xadrez/', import.meta.url));
process.env.XADREZ_DATA_DIR ??= fileURLToPath(new URL('../server/data/', import.meta.url));
process.env.BANCO_DATA_DIR ??= fileURLToPath(new URL('../banco-data/', import.meta.url));

const entradaXadrez = http.createServer();
const { abrirXadrez } = await import('./xadrez.mjs');
const { abrirBanco } = await import('./banco/server/src/lib/servico.mjs');
const xadrez = await abrirXadrez(entradaXadrez);
const banco = abrirBanco();

const app = express();
app.get('/the-shareholders-game', (req, res, next) => {
  if (req.path.endsWith('/')) return next();
  const consulta = req.url.slice(req.path.length);
  res.redirect(308, `/the-shareholders-game/${consulta}`);
});
app.use('/the-shareholders-game', banco.app);
app.use('/the-shareholders-game', express.static(fileURLToPath(new URL('./web-banco/', import.meta.url))));
app.use('/the-shareholders-game', (_req, res) => res.sendStatus(404));
app.use(xadrez);

const entradaBanco = http.createServer();
banco.attachWebSocket({ server: entradaBanco });

const server = http.createServer(app);
server.on('upgrade', (req, socket, head) => {
  const caminho = req.url?.split('?', 1)[0];
  if (caminho === '/the-shareholders-game/api/ws') {
    req.url = req.url.slice('/the-shareholders-game'.length);
    entradaBanco.emit('upgrade', req, socket, head);
  } else if (caminho === '/api/ws') {
    entradaXadrez.emit('upgrade', req, socket, head);
  } else {
    socket.destroy();
  }
});

const porta = Number(process.env.PORT || '27230');
server.listen(porta, process.env.JOGOS_HOST, () => {
  console.log(`Xadrez em / e The Shareholder’s Game em /the-shareholders-game/ na porta ${server.address().port}`);
});
