import express from 'express';

export function createHealthRouter({ pool }) {
  const router = express.Router();

  // Liveness: process is up
  router.get('/health', (_req, res) => {
    res.json({ status: 'ok', service: 'learnhub-backend', uptime: Math.round(process.uptime()) });
  });

  // Readiness: database reachable
  router.get('/health/ready', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ status: 'ready', db: 'up' });
    } catch {
      res.status(503).json({ status: 'not_ready', db: 'down' });
    }
  });

  return router;
}
