import { Router } from "express";

// GET /api/hello — health-check textual de compatibilidade.
export function helloRouter(): Router {
  const router = Router();
  router.get("/hello", (_req, res) => {
    res.type("text/plain").send("Hello from The Shareholder’s Game");
  });
  return router;
}
