import { Router } from 'express';
import cron from 'node-cron';
import { DEFAULT_SETTINGS } from '../config.js';
import type { GitHotRepository } from '../db/repository.js';
import { testAiConnectivity } from '../services/aiSummarizer.js';
import type { GitHubClient } from '../services/githubClient.js';
import type { TaskScheduler } from '../services/scheduler.js';
import type { SseHub } from '../services/sseHub.js';
import { testTrendingConnectivity } from '../services/trendingScraper.js';
import type {
  AppSettings,
  MaskedAppSettings,
  SnapshotCategory,
  SnapshotWithItems,
} from '../types/models.js';

function maskSecret(val: string): string {
  const s = val.trim();
  if (!s) return '';
  if (s.length <= 8) return '••••••••';
  return `${s.slice(0, 4)}••••${s.slice(-4)}`;
}

function toMaskedSettings(settings: AppSettings): MaskedAppSettings {
  return {
    timezone: settings.timezone,
    daily_cron: settings.daily_cron,
    sunday_cron: settings.sunday_cron,
    http_proxy: settings.http_proxy,
    ai_enabled: settings.ai_enabled,
    ai_api_base_url: settings.ai_api_base_url,
    ai_model: settings.ai_model,
    github_token_masked: maskSecret(settings.github_token),
    has_github_token: Boolean(settings.github_token.trim()),
    ai_api_key_masked: maskSecret(settings.ai_api_key),
    has_ai_api_key: Boolean(settings.ai_api_key.trim()),
  };
}

const CATEGORY_TITLES: Record<SnapshotCategory, string> = {
  daily_growth: '昨日 Star 增长热度 Top 10',
  mtd_growth: '当月 1 号至今热度增长 Top 10',
  sunday_monthly_rising: '当月整体 · 新锐/活跃 Stars Top 10',
  sunday_global_top: '当月整体 · GitHub 全站总 Stars Top 10 快照',
};

function renderSnapshotMarkdown(snap: SnapshotWithItems): string {
  const lines: string[] = [];
  lines.push(`## ${CATEGORY_TITLES[snap.category]}`);
  lines.push(
    `- 快照日期: \`${snap.snapshot_date}\` | 统计周期: \`${snap.period_start} ~ ${snap.period_end}\` | 数据源: \`${snap.data_source}\``,
  );
  if (snap.summary_note) {
    lines.push(`- 备注: ${snap.summary_note}`);
  }
  lines.push('');
  for (const item of snap.items) {
    const desc =
      item.repo.ai_summary_zh || item.repo.description || '暂无描述';
    const lang = item.repo.language ? ` · ${item.repo.language}` : '';
    const homepage = item.repo.homepage ? ` | [官网](${item.repo.homepage})` : '';
    const deltaText =
      item.stars_delta > 0 ? `+${item.stars_delta.toLocaleString()} (${item.metric_label})` : item.metric_label;
    lines.push(
      `${item.rank}. **[${item.repo_full_name}](${item.repo.html_url})**${homepage} — ★ ${item.stars_total.toLocaleString()} · **${deltaText}**${lang}`,
    );
    lines.push(`   > ${desc}`);
  }
  lines.push('');
  return lines.join('\n');
}

function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function isValidHttpProxyUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function sanitizeFilenameSegment(raw: string): string {
  const cleaned = raw.replace(/[^0-9a-zA-Z_-]/g, '');
  return cleaned.slice(0, 32) || 'latest';
}

export function createSettingsRouter(
  repo: GitHotRepository,
  scheduler: TaskScheduler,
  github: GitHubClient,
  sseHub: SseHub,
): Router {
  const router = Router();

  router.get('/settings', (_req, res) => {
    const settings = repo.getSettings(DEFAULT_SETTINGS);
    res.json({
      settings: toMaskedSettings(settings),
      scheduler: scheduler.getStatus(),
    });
  });

  router.put('/settings', (req, res) => {
    const body = req.body ?? {};
    const partial: Partial<AppSettings> = {};

    if (typeof body.timezone === 'string' && body.timezone.trim()) {
      const tz = body.timezone.trim();
      if (!isValidTimeZone(tz)) {
        res.status(400).json({ error: `无效的 IANA 时区: ${tz}` });
        return;
      }
      partial.timezone = tz;
    }
    if (typeof body.daily_cron === 'string') {
      if (!cron.validate(body.daily_cron.trim())) {
        res.status(400).json({ error: `每日 Cron 表达式无效: ${body.daily_cron}` });
        return;
      }
      partial.daily_cron = body.daily_cron.trim();
    }
    if (typeof body.sunday_cron === 'string') {
      if (!cron.validate(body.sunday_cron.trim())) {
        res.status(400).json({ error: `每日总榜 Cron 表达式无效: ${body.sunday_cron}` });
        return;
      }
      partial.sunday_cron = body.sunday_cron.trim();
    }
    if (typeof body.http_proxy === 'string') {
      const proxy = body.http_proxy.trim();
      if (proxy && !isValidHttpProxyUrl(proxy)) {
        res.status(400).json({ error: 'HTTP 代理地址无效，请以 http:// 或 https:// 开头' });
        return;
      }
      partial.http_proxy = proxy;
    }
    if (typeof body.github_token === 'string') {
      const val = body.github_token.trim();
      if (!val.includes('••••')) {
        partial.github_token = val;
      }
    }
    if (body.clear_github_token === true) {
      partial.github_token = '';
    }
    if (typeof body.ai_enabled === 'boolean') {
      partial.ai_enabled = body.ai_enabled;
    }
    if (typeof body.ai_api_base_url === 'string') {
      partial.ai_api_base_url = body.ai_api_base_url.trim();
    }
    if (typeof body.ai_model === 'string') {
      partial.ai_model = body.ai_model.trim();
    }
    if (typeof body.ai_api_key === 'string') {
      const val = body.ai_api_key.trim();
      if (!val.includes('••••')) {
        partial.ai_api_key = val;
      }
    }
    if (body.clear_ai_api_key === true) {
      partial.ai_api_key = '';
    }

    const updated = repo.saveSettings(partial, DEFAULT_SETTINGS);
    scheduler.reload();

    res.json({
      settings: toMaskedSettings(updated),
      scheduler: scheduler.getStatus(),
    });
  });

  router.post('/settings/test', async (req, res, next) => {
    try {
      const saved = repo.getSettings(DEFAULT_SETTINGS);
      const body = req.body ?? {};
      const candidateProxy =
        typeof body.http_proxy === 'string' ? body.http_proxy.trim() : saved.http_proxy;
      if (candidateProxy && !isValidHttpProxyUrl(candidateProxy)) {
        res.status(400).json({ error: 'HTTP 代理地址无效，请以 http:// 或 https:// 开头' });
        return;
      }

      const effective: AppSettings = {
        ...saved,
        http_proxy: candidateProxy,
        github_token:
          typeof body.github_token === 'string' && !body.github_token.includes('••••')
            ? body.github_token.trim()
            : saved.github_token,
        ai_enabled:
          typeof body.ai_enabled === 'boolean' ? body.ai_enabled : saved.ai_enabled,
        ai_api_base_url:
          typeof body.ai_api_base_url === 'string'
            ? body.ai_api_base_url.trim()
            : saved.ai_api_base_url,
        ai_api_key:
          typeof body.ai_api_key === 'string' && !body.ai_api_key.includes('••••')
            ? body.ai_api_key.trim()
            : saved.ai_api_key,
        ai_model:
          typeof body.ai_model === 'string' ? body.ai_model.trim() : saved.ai_model,
      };

      const [githubRes, trendingRes, aiRes] = await Promise.all([
        github.testConnectivity({
          token: effective.github_token,
          proxyUrl: effective.http_proxy,
        }),
        testTrendingConnectivity(effective.http_proxy),
        testAiConnectivity(effective),
      ]);

      sseHub.broadcast('ratelimit:update', githubRes.rateLimit);

      res.json({
        githubApi: githubRes,
        trending: trendingRes,
        ai: aiRes,
      });
    } catch (err) {
      next(err);
    }
  });

  router.get('/export', (req, res) => {
    const format = req.query.format === 'json' ? 'json' : 'markdown';
    const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';

    const cats: SnapshotCategory[] = [
      'daily_growth',
      'mtd_growth',
      'sunday_monthly_rising',
      'sunday_global_top',
    ];
    const snaps: SnapshotWithItems[] = [];
    for (const cat of cats) {
      const s = date
        ? repo.getSnapshotByDate(cat, date)
        : repo.getLatestSnapshot(cat);
      if (s) snaps.push(s);
    }

    const rawFilenameDate = date || snaps[0]?.snapshot_date || 'latest';
    const filenameDate = sanitizeFilenameSegment(rawFilenameDate);

    if (format === 'json') {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="githot-${filenameDate}.json"`,
      );
      res.send(JSON.stringify({ exportedAt: new Date().toISOString(), snapshots: snaps }, null, 2));
      return;
    }

    const mdHeader = [
      `# GitHot 开源热点日报 (${filenameDate})`,
      `> 导出时间: ${new Date().toISOString()}`,
      '',
    ].join('\n');

    const mdBody =
      snaps.length > 0
        ? snaps.map(renderSnapshotMarkdown).join('\n---\n\n')
        : '_暂无已存档的榜单快照数据_\n';

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="githot-${filenameDate}.md"`,
    );
    res.send(`${mdHeader}\n${mdBody}`);
  });

  return router;
}
