import { Router } from 'express';
import { DEFAULT_SETTINGS } from '../config.js';
import type { GitHotRepository } from '../db/repository.js';
import { summarizeRepoZhDetailed } from '../services/aiSummarizer.js';
import type { GitHubClient } from '../services/githubClient.js';

export function createReposRouter(
  repo: GitHotRepository,
  github: GitHubClient,
): Router {
  const router = Router();

  router.get('/repos/:owner/:name', async (req, res, next) => {
    try {
      const fullName = `${req.params.owner}/${req.params.name}`;
      let detail = repo.getRepositoryDetail(fullName);
      if (!detail) {
        res.status(404).json({ error: `未找到仓库 ${fullName}` });
        return;
      }

      // Lazily fetch README excerpt if missing and rate limit allows
      if (!detail.repo.readme_excerpt && github.getRateLimit().remaining > 10) {
        const settings = repo.getSettings(DEFAULT_SETTINGS);
        const excerpt = await github.fetchReadmeExcerpt(fullName, {
          token: settings.github_token,
          proxyUrl: settings.http_proxy,
        });
        if (excerpt) {
          repo.updateReadmeExcerpt(fullName, excerpt);
          detail = repo.getRepositoryDetail(fullName) ?? detail;
        }
      }

      res.json(detail);
    } catch (err) {
      next(err);
    }
  });

  router.post('/repos/:owner/:name/summarize', async (req, res, next) => {
    try {
      const fullName = `${req.params.owner}/${req.params.name}`;
      const existing = repo.getRepository(fullName);
      if (!existing) {
        res.status(404).json({ error: `未找到仓库 ${fullName}` });
        return;
      }

      const settings = repo.getSettings(DEFAULT_SETTINGS);
      if (!settings.ai_enabled || !settings.ai_api_key.trim()) {
        res.status(400).json({ error: '请先在设置中启用 AI 中文摘要并填写 API Key' });
        return;
      }

      const result = await summarizeRepoZhDetailed(existing, settings, true);
      if (!result.ok) {
        res.status(502).json({ error: `AI 摘要生成失败: ${result.error}` });
        return;
      }

      repo.updateAiSummary(fullName, result.summaryZh, result.sourceHash);
      res.json({ repo: repo.getRepository(fullName) });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
