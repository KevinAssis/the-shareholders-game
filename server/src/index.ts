import http from "node:http";
import { abrirBanco } from "./servico.ts";

const PORT = Number(process.env.PORT ?? 8643);
const { app, attachWebSocket } = abrirBanco();
const server = http.createServer(app);
attachWebSocket({ server });

server.listen(PORT, () => {
  console.log(`the-shareholders-game-server ouvindo em http://localhost:${PORT}  (API em /api)`);
});
