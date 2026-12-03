import { Router } from 'express';
import type { GitHubClient } from '../services/githubClient.js';
import type { RankingEngine } from '../services/rankingEngine.js';
import type { TaskScheduler } from '../services/scheduler.js';
import type { SseHub } from '../services/sseHub.js';

export function createEventsRouter(
  sseHub: SseHub,
  scheduler: TaskScheduler,
  github: GitHubClient,
  engine: RankingEngine,
): Router {
  const router = Router();

  router.get('/events', (_req, res) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    sseHub.addClient(res);

    const payload = {
      connectedAt: new Date().toISOString(),
      scheduler: scheduler.getStatus(),
      rateLimit: github.getRateLimit(),
      jobState: engine.getProgressState(),
    };
    res.write(`event: connected\ndata: ${JSON.stringify(payload)}\n\n`);
  });

  return router;
}
