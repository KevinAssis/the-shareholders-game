import http from "node:http";
import { abrirJogo } from "./servico.ts";

const PORT = Number(process.env.PORT ?? 8643);
const { app, attachWebSocket } = abrirJogo();
const server = http.createServer(app);
attachWebSocket({ server });

server.listen(PORT, () => {
  console.log(`the-shareholders-game-server ouvindo em http://localhost:${PORT}  (API em /api)`);
});
