import { Router } from 'express';
import type { GitHotRepository } from '../db/repository.js';
import type { GitHubClient } from '../services/githubClient.js';
import type { RankingEngine } from '../services/rankingEngine.js';
import type { TaskScheduler } from '../services/scheduler.js';
import type { JobScope } from '../types/models.js';

const VALID_SCOPES = new Set<JobScope>([
  'all',
  'daily_all',
  'daily_growth',
  'mtd_growth',
  'sunday',
]);

export function createDashboardRouter(
  repo: GitHotRepository,
  engine: RankingEngine,
  scheduler: TaskScheduler,
  github: GitHubClient,
): Router {
  const router = Router();

  router.get('/dashboard/latest', (_req, res) => {
    const snapshots = {
      daily_growth: repo.getLatestSnapshot('daily_growth'),
      mtd_growth: repo.getLatestSnapshot('mtd_growth'),
      sunday_monthly_rising: repo.getLatestSnapshot('sunday_monthly_rising'),
      sunday_global_top: repo.getLatestSnapshot('sunday_global_top'),
    };
    res.json({
      snapshots,
      stats: repo.getOverviewStats(),
      scheduler: scheduler.getStatus(),
      rateLimit: github.getRateLimit(),
      jobState: engine.getProgressState(),
    });
  });

  router.post('/jobs/run', (req, res) => {
    const rawScope = (req.body?.scope ?? 'all') as JobScope;
    const scope: JobScope = VALID_SCOPES.has(rawScope) ? rawScope : 'all';

    if (engine.isRunning()) {
      res.status(409).json({
        error: '已有检索任务正在运行中，请稍候',
        jobState: engine.getProgressState(),
      });
      return;
    }

    // Fire and forget; live updates stream over SSE
    void engine.runJob(scope, 'manual');
    res.status(202).json({
      accepted: true,
      scope,
      message: `已触发检索任务 (${scope})`,
    });
  });

  router.get('/jobs/logs', (req, res) => {
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    res.json({ logs: repo.listJobLogs(limit) });
  });

  return router;
}
