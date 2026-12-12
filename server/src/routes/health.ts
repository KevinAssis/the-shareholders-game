import { Router } from "express";

// GET /api/health — health-check JSON para o frontend.
export function healthRouter(): Router {
  const router = Router();
  router.get("/health", (_req, res) => {
    res.json({ ok: true });
  });
  return router;
}
