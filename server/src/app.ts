import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import cors from 'cors';
import express, { type Express, type NextFunction, type Request, type Response } from 'express';
import { CLIENT_DIST_DIR, DEFAULT_DB_PATH } from './config.js';
import { createDatabase } from './db/database.js';
import { GitHotRepository } from './db/repository.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { createEventsRouter } from './routes/events.js';
import { createHistoryRouter } from './routes/history.js';
import { createReposRouter } from './routes/repos.js';
import { createSettingsRouter } from './routes/settings.js';
import { GitHubClient } from './services/githubClient.js';
import { RankingEngine } from './services/rankingEngine.js';
import { TaskScheduler } from './services/scheduler.js';
import { SseHub } from './services/sseHub.js';

export interface CreateAppOptions {
  dbPath?: string;
  startScheduler?: boolean;
  autoBootstrap?: boolean;
  githubClient?: GitHubClient;
}

export interface AppContext {
  app: Express;
  db: DatabaseSync;
  repo: GitHotRepository;
  github: GitHubClient;
  sseHub: SseHub;
  engine: RankingEngine;
  scheduler: TaskScheduler;
  close: () => void;
}

export function createApp(options: CreateAppOptions = {}): AppContext {
  const dbPath = options.dbPath ?? DEFAULT_DB_PATH;
  const db = createDatabase(dbPath);
  const repo = new GitHotRepository(db);
  const github = options.githubClient ?? new GitHubClient();
  const sseHub = new SseHub();
  const engine = new RankingEngine(repo, github, sseHub);
  const scheduler = new TaskScheduler(repo, engine, sseHub);

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  app.use('/api', createDashboardRouter(repo, engine, scheduler, github));
  app.use('/api', createHistoryRouter(repo));
  app.use('/api', createReposRouter(repo, github));
  app.use('/api', createSettingsRouter(repo, scheduler, github, sseHub));
  app.use('/api', createEventsRouter(sseHub, scheduler, github, engine));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, clients: sseHub.getClientCount() });
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API 接口不存在' });
  });

  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
    });
  }

  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    const status =
      typeof err === 'object' &&
      err !== null &&
      'status' in err &&
      typeof (err as { status?: unknown }).status === 'number'
        ? (err as { status: number }).status
        : 500;
    const message =
      err instanceof Error ? err.message : '服务器内部错误';
    if (status >= 500) {
      console.error('[GitHot] Unhandled API error:', err);
    }
    res.status(status).json({ error: message });
  });

  if (options.startScheduler !== false) {
    scheduler.start();
  }

  if (options.autoBootstrap !== false) {
    const stats = repo.getOverviewStats();
    if (stats.totalSnapshots === 0) {
      setTimeout(() => {
        void engine.runJob('all', 'startup');
      }, 300);
    }
  }

  const close = () => {
    scheduler.stop();
    sseHub.close();
    db.close();
  };

  return { app, db, repo, github, sseHub, engine, scheduler, close };
}
