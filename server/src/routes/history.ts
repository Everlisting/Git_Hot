import { Router } from 'express';
import type { GitHotRepository } from '../db/repository.js';
import type { SnapshotCategory } from '../types/models.js';

const VALID_CATEGORIES = new Set<SnapshotCategory>([
  'daily_growth',
  'mtd_growth',
  'sunday_monthly_rising',
  'sunday_global_top',
]);

function parseCategory(raw: unknown): SnapshotCategory | undefined {
  if (typeof raw === 'string' && VALID_CATEGORIES.has(raw as SnapshotCategory)) {
    return raw as SnapshotCategory;
  }
  return undefined;
}

export function createHistoryRouter(repo: GitHotRepository): Router {
  const router = Router();

  router.get('/history/dates', (req, res) => {
    const category = parseCategory(req.query.category);
    res.json(repo.listHistoryDates(category));
  });

  router.get('/history/snapshot', (req, res) => {
    const idParam = req.query.id ? Number(req.query.id) : null;
    if (idParam && Number.isInteger(idParam)) {
      const snap = repo.getSnapshotById(idParam);
      if (!snap) {
        res.status(404).json({ error: '未找到指定快照' });
        return;
      }
      res.json({ snapshot: snap });
      return;
    }

    const category = parseCategory(req.query.category) ?? 'daily_growth';
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const snap = date
      ? repo.getSnapshotByDate(category, date)
      : repo.getLatestSnapshot(category);

    if (!snap) {
      res.status(404).json({ error: '该日期暂无对应榜单快照' });
      return;
    }
    res.json({ snapshot: snap });
  });

  router.get('/history/compare', (req, res) => {
    const category = parseCategory(req.query.category) ?? 'daily_growth';
    const dateA = typeof req.query.dateA === 'string' ? req.query.dateA.trim() : '';
    const dateB = typeof req.query.dateB === 'string' ? req.query.dateB.trim() : '';

    if (!dateA || !dateB) {
      res.status(400).json({ error: '请提供 dateA 和 dateB 参数' });
      return;
    }

    res.json(repo.compareSnapshots(category, dateA, dateB));
  });

  router.get('/history/search', (req, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const language = typeof req.query.language === 'string' ? req.query.language : undefined;
    const category = parseCategory(req.query.category);
    const sortRaw = req.query.sort;
    const sort =
      sortRaw === 'stars' || sortRaw === 'best_rank' ? sortRaw : 'appearances';
    const limit = Number(req.query.limit) || 60;

    const items = repo.searchHistoricalRepos({ q, language, category, sort, limit });
    res.json({ items });
  });

  return router;
}
