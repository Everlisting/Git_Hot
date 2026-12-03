import {
  DEFAULT_SETTINGS,
  daysBetweenYmd,
  formatDateInTz,
  getDaysAgoDate,
  getMonthStartDate,
  getYesterdayDate,
} from '../config.js';
import type { GitHotRepository } from '../db/repository.js';
import type {
  AppSettings,
  DataSourceType,
  JobProgressState,
  JobScope,
  SnapshotCategory,
  SnapshotItemInput,
  SnapshotWithItems,
  TriggerType,
} from '../types/models.js';
import { summarizeRepoZh } from './aiSummarizer.js';
import type { GitHubClient, GitHubSearchRepoItem } from './githubClient.js';
import type { SseHub } from './sseHub.js';
import { fetchGitHubTrending, type TrendingRepo } from './trendingScraper.js';

interface CandidateEntry {
  repo: SnapshotItemInput['repo'];
  starsTotal: number;
  starsDelta: number;
  forksTotal: number;
  score: number;
}

function fromSearchItem(item: GitHubSearchRepoItem): SnapshotItemInput['repo'] {
  return {
    full_name: item.full_name,
    owner_login: item.owner.login,
    owner_avatar: item.owner.avatar_url,
    name: item.name,
    html_url: item.html_url,
    homepage: item.homepage || null,
    description: item.description || null,
    language: item.language || null,
    topics: item.topics ?? [],
    license_name: item.license?.spdx_id || item.license?.name || null,
    created_at: item.created_at,
    pushed_at: item.pushed_at,
    stars_latest: item.stargazers_count,
    forks_latest: item.forks_count,
    open_issues_latest: item.open_issues_count,
  };
}

function fromTrendingItem(
  t: TrendingRepo,
  apiItem?: GitHubSearchRepoItem,
): SnapshotItemInput['repo'] {
  if (apiItem) {
    const mapped = fromSearchItem(apiItem);
    if (!mapped.description && t.description) mapped.description = t.description;
    if (!mapped.language && t.language) mapped.language = t.language;
    return mapped;
  }
  return {
    full_name: t.full_name,
    owner_login: t.owner_login,
    owner_avatar: `https://avatars.githubusercontent.com/${t.owner_login}`,
    name: t.name,
    html_url: t.html_url,
    homepage: null,
    description: t.description,
    language: t.language,
    topics: [],
    license_name: null,
    created_at: null,
    pushed_at: null,
    stars_latest: t.stars_total,
    forks_latest: t.forks_total,
    open_issues_latest: 0,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export interface RankingEngineDeps {
  fetchTrendingFn?: typeof fetchGitHubTrending;
  summarizeFn?: typeof summarizeRepoZh;
}

export class RankingEngine {
  private progress: JobProgressState = {
    running: false,
    jobType: null,
    step: 0,
    totalSteps: 0,
    message: '空闲',
    percent: 0,
    startedAt: null,
  };

  private readonly fetchTrendingFn: typeof fetchGitHubTrending;
  private readonly summarizeFn: typeof summarizeRepoZh;

  constructor(
    private readonly repo: GitHotRepository,
    private readonly github: GitHubClient,
    private readonly sseHub: SseHub,
    deps: RankingEngineDeps = {},
  ) {
    this.fetchTrendingFn = deps.fetchTrendingFn ?? fetchGitHubTrending;
    this.summarizeFn = deps.summarizeFn ?? summarizeRepoZh;
  }

  getProgressState(): JobProgressState {
    return { ...this.progress };
  }

  isRunning(): boolean {
    return this.progress.running;
  }

  private emitProgress(
    jobType: string,
    step: number,
    totalSteps: number,
    message: string,
  ): void {
    const percent = totalSteps > 0 ? Math.min(99, Math.round((step / totalSteps) * 100)) : 0;
    this.progress = {
      running: true,
      jobType,
      step,
      totalSteps,
      message,
      percent,
      startedAt: this.progress.startedAt ?? new Date().toISOString(),
    };
    this.sseHub.broadcast('job:progress', this.progress);
  }

  private getSettings(): AppSettings {
    return this.repo.getSettings(DEFAULT_SETTINGS);
  }

  private async enrichAiSummaries(
    items: SnapshotItemInput[],
    settings: AppSettings,
  ): Promise<void> {
    if (!settings.ai_enabled || !settings.ai_api_key.trim()) return;
    for (const item of items) {
      const existing = this.repo.getRepository(item.repo.full_name);
      const merged = {
        full_name: item.repo.full_name,
        description: item.repo.description ?? existing?.description ?? null,
        readme_excerpt: item.repo.readme_excerpt ?? existing?.readme_excerpt ?? null,
        topics: item.repo.topics ?? existing?.topics ?? [],
        language: item.repo.language ?? existing?.language ?? null,
        ai_summary_zh: existing?.ai_summary_zh ?? null,
        ai_summary_source_hash: existing?.ai_summary_source_hash ?? null,
      };
      const res = await this.summarizeFn(merged, settings, false);
      if (res) {
        item.repo.ai_summary_zh = res.summaryZh;
        item.repo.ai_summary_source_hash = res.sourceHash;
      }
    }
  }

  private attachPrevRanks(
    category: SnapshotCategory,
    snapshotDate: string,
    candidates: CandidateEntry[],
    metricLabel: string,
  ): SnapshotItemInput[] {
    const prevSnapshot = this.repo.getPreviousSnapshotBefore(category, snapshotDate);
    const prevRankMap = new Map<string, number>();
    if (prevSnapshot) {
      for (const item of prevSnapshot.items) {
        prevRankMap.set(item.repo_full_name, item.rank);
      }
    }

    return candidates.slice(0, 10).map((c, idx) => ({
      repo: c.repo,
      rank: idx + 1,
      prev_rank: prevRankMap.get(c.repo.full_name) ?? null,
      stars_total: c.starsTotal,
      stars_delta: c.starsDelta,
      forks_total: c.forksTotal,
      metric_label: metricLabel,
      score: c.score,
    }));
  }

  async runDailyGrowth(
    triggerType: TriggerType,
    now = new Date(),
  ): Promise<SnapshotWithItems> {
    const settings = this.getSettings();
    const tz = settings.timezone;
    const today = formatDateInTz(now, tz);
    const yesterday = getYesterdayDate(tz, now);
    const threeDaysAgo = getDaysAgoDate(3, tz, now);
    const opts = { token: settings.github_token, proxyUrl: settings.http_proxy };

    let dataSource: DataSourceType = 'api+delta';
    let summaryNote: string | null = null;
    const candidateMap = new Map<string, CandidateEntry>();

    // 1. Try GitHub Trending Daily
    const trending = await this.fetchTrendingFn('daily', settings.http_proxy);
    if (trending && trending.length >= 5) {
      dataSource = 'trending+api';
      const topNames = trending.slice(0, 12).map((t) => t.full_name);
      const apiMap = await this.github.batchFetchReposByNames(topNames, opts);

      for (const t of trending.slice(0, 15)) {
        const apiItem = apiMap.get(t.full_name.toLowerCase());
        const repo = fromTrendingItem(t, apiItem);
        const starsTotal = apiItem?.stargazers_count ?? t.stars_total;
        const forksTotal = apiItem?.forks_count ?? t.forks_total;
        const delta = t.stars_period > 0 ? t.stars_period : 0;
        candidateMap.set(repo.full_name.toLowerCase(), {
          repo,
          starsTotal,
          starsDelta: delta,
          forksTotal,
          score: delta * 1000000 + starsTotal,
        });
      }
      summaryNote = '数据源：GitHub Trending Daily + REST API 元数据补全';
    } else {
      // 2. Fallback: GitHub Search API + Local Star History Delta
      dataSource = 'api+delta';
      const newHot = await this.github.searchRepositories(
        `created:>=${threeDaysAgo} stars:>=10`,
        { ...opts, sort: 'stars', order: 'desc', perPage: 20 },
      );
      await sleep(300);

      for (const item of newHot) {
        const createdYmd = formatDateInTz(new Date(item.created_at), tz);
        const ageDays = Math.max(1, daysBetweenYmd(createdYmd, today));
        const prevRecorded = this.repo.getRepoStarOnOrBefore(item.full_name, yesterday);
        const delta =
          prevRecorded !== null
            ? Math.max(0, item.stargazers_count - prevRecorded)
            : ageDays <= 1
              ? item.stargazers_count
              : Math.round(item.stargazers_count / ageDays);

        candidateMap.set(item.full_name.toLowerCase(), {
          repo: fromSearchItem(item),
          starsTotal: item.stargazers_count,
          starsDelta: delta,
          forksTotal: item.forks_count,
          score: delta * 1000000 + item.stargazers_count,
        });
      }

      // Query active established repos updated since yesterday to check exact local deltas
      const activeRepos = await this.github.searchRepositories(
        `pushed:>=${yesterday} stars:100..80000`,
        { ...opts, sort: 'updated', order: 'desc', perPage: 20 },
      );

      for (const item of activeRepos) {
        const key = item.full_name.toLowerCase();
        if (candidateMap.has(key)) continue;
        const prevRecorded = this.repo.getRepoStarOnOrBefore(item.full_name, yesterday);
        if (prevRecorded !== null) {
          const delta = Math.max(0, item.stargazers_count - prevRecorded);
          if (delta > 0) {
            candidateMap.set(key, {
              repo: fromSearchItem(item),
              starsTotal: item.stargazers_count,
              starsDelta: delta,
              forksTotal: item.forks_count,
              score: delta * 1000000 + item.stargazers_count,
            });
          }
        }
      }

      summaryNote =
        'Trending 暂不可达，已自动降级为 GitHub Search API（近3日新锐增速）+ 本地每日 Star 快照差分';
    }

    const sorted = [...candidateMap.values()].sort(
      (a, b) => b.starsDelta - a.starsDelta || b.starsTotal - a.starsTotal,
    );

    const items = this.attachPrevRanks('daily_growth', today, sorted, '昨日新增');
    await this.enrichAiSummaries(items, settings);

    const snapshot = this.repo.createSnapshot(
      {
        category: 'daily_growth',
        snapshot_date: today,
        period_start: yesterday,
        period_end: yesterday,
        data_source: dataSource,
        trigger_type: triggerType,
        summary_note: summaryNote,
      },
      items,
    );

    this.sseHub.broadcast('snapshot:created', {
      category: 'daily_growth',
      snapshot,
    });
    return snapshot;
  }

  async runMtdGrowth(
    triggerType: TriggerType,
    now = new Date(),
  ): Promise<SnapshotWithItems> {
    const settings = this.getSettings();
    const tz = settings.timezone;
    const today = formatDateInTz(now, tz);
    const monthStart = getMonthStartDate(tz, now);
    const opts = { token: settings.github_token, proxyUrl: settings.http_proxy };

    let dataSource: DataSourceType = 'api+delta';
    const notes: string[] = [];
    const candidateMap = new Map<string, CandidateEntry>();

    // Signal A: Repos created since the 1st of this month (total stars == exact MTD delta!)
    const monthNew = await this.github.searchRepositories(
      `created:>=${monthStart}`,
      { ...opts, sort: 'stars', order: 'desc', perPage: 20 },
    );

    let highStarMonthNew = 0;
    for (const item of monthNew) {
      if (item.stargazers_count >= 15) highStarMonthNew++;
      candidateMap.set(item.full_name.toLowerCase(), {
        repo: fromSearchItem(item),
        starsTotal: item.stargazers_count,
        starsDelta: item.stargazers_count,
        forksTotal: item.forks_count,
        score: item.stargazers_count * 1000000 + item.stargazers_count,
      });
    }

    // Month-Start Day-1 edge case: if < 10 high-star repos created since monthStart
    if (highStarMonthNew < 10) {
      await sleep(300);
      const sevenDaysAgo = getDaysAgoDate(7, tz, now);
      const recentHot = await this.github.searchRepositories(
        `created:>=${sevenDaysAgo} pushed:>=${monthStart} stars:>=20`,
        { ...opts, sort: 'stars', order: 'desc', perPage: 20 },
      );
      for (const item of recentHot) {
        const key = item.full_name.toLowerCase();
        if (candidateMap.has(key)) continue;
        const earliestInMonth = this.repo.getRepoEarliestStarInMonth(
          item.full_name,
          monthStart,
        );
        let mtdDelta: number;
        if (earliestInMonth && earliestInMonth.recorded_date < today) {
          mtdDelta = Math.max(0, item.stargazers_count - earliestInMonth.stars);
        } else {
          const createdYmd = formatDateInTz(new Date(item.created_at), tz);
          const totalAge = Math.max(1, daysBetweenYmd(createdYmd, today));
          const daysInMonth = Math.max(1, daysBetweenYmd(monthStart, today) + 1);
          mtdDelta = Math.round((item.stargazers_count / totalAge) * Math.min(daysInMonth, totalAge));
        }
        candidateMap.set(key, {
          repo: fromSearchItem(item),
          starsTotal: item.stargazers_count,
          starsDelta: mtdDelta,
          forksTotal: item.forks_count,
          score: mtdDelta * 1000000 + item.stargazers_count,
        });
      }
      notes.push('月初首日当月新建高星项目尚少，已补充近7日活跃新锐库本月估算增速');
    }

    // Signal B: Optional GitHub Trending Monthly
    const trendingMonthly = await this.fetchTrendingFn('monthly', settings.http_proxy);
    if (trendingMonthly && trendingMonthly.length > 0) {
      dataSource = 'trending+api';
      const missingNames = trendingMonthly
        .slice(0, 12)
        .map((t) => t.full_name)
        .filter((n) => !candidateMap.has(n.toLowerCase()));
      const apiMap = await this.github.batchFetchReposByNames(missingNames, opts);

      for (const t of trendingMonthly.slice(0, 15)) {
        const key = t.full_name.toLowerCase();
        const apiItem = apiMap.get(key);
        const existing = candidateMap.get(key);
        const delta = Math.max(t.stars_period, existing?.starsDelta ?? 0);
        const repo = existing?.repo ?? fromTrendingItem(t, apiItem);
        const starsTotal = existing?.starsTotal ?? apiItem?.stargazers_count ?? t.stars_total;
        const forksTotal = existing?.forksTotal ?? apiItem?.forks_count ?? t.forks_total;
        candidateMap.set(key, {
          repo,
          starsTotal,
          starsDelta: delta,
          forksTotal,
          score: delta * 1000000 + starsTotal,
        });
      }
      notes.unshift('数据源：GitHub Trending Monthly + 本月新建库 + 本地快照差分');
    } else {
      notes.unshift('数据源：本月1日至今新建库精确增量 + 本地月度快照差分');
    }

    const sorted = [...candidateMap.values()].sort(
      (a, b) => b.starsDelta - a.starsDelta || b.starsTotal - a.starsTotal,
    );

    const items = this.attachPrevRanks('mtd_growth', today, sorted, '本月累计新增');
    await this.enrichAiSummaries(items, settings);

    const snapshot = this.repo.createSnapshot(
      {
        category: 'mtd_growth',
        snapshot_date: today,
        period_start: monthStart,
        period_end: today,
        data_source: dataSource,
        trigger_type: triggerType,
        summary_note: notes.join('；'),
      },
      items,
    );

    this.sseHub.broadcast('snapshot:created', {
      category: 'mtd_growth',
      snapshot,
    });
    return snapshot;
  }

  async runSundayTop(
    triggerType: TriggerType,
    now = new Date(),
  ): Promise<{
    monthlyRising: SnapshotWithItems;
    globalTop: SnapshotWithItems;
  }> {
    const settings = this.getSettings();
    const tz = settings.timezone;
    const today = formatDateInTz(now, tz);
    const monthStart = getMonthStartDate(tz, now);
    const opts = { token: settings.github_token, proxyUrl: settings.http_proxy };

    // View 1: Monthly Rising / Active Top 10
    const risingMap = new Map<string, CandidateEntry>();
    const monthCreated = await this.github.searchRepositories(
      `created:>=${monthStart}`,
      { ...opts, sort: 'stars', order: 'desc', perPage: 15 },
    );

    let qualifiedCount = 0;
    for (const item of monthCreated) {
      if (item.stargazers_count >= 20) qualifiedCount++;
      risingMap.set(item.full_name.toLowerCase(), {
        repo: fromSearchItem(item),
        starsTotal: item.stargazers_count,
        starsDelta: item.stargazers_count,
        forksTotal: item.forks_count,
        score: item.stargazers_count,
      });
    }

    let risingNote = `统计周期 ${monthStart} 至今新建项目总 Stars Top 10`;
    if (qualifiedCount < 10) {
      await sleep(300);
      const activeMonth = await this.github.searchRepositories(
        `pushed:>=${monthStart} stars:>=500`,
        { ...opts, sort: 'stars', order: 'desc', perPage: 15 },
      );
      for (const item of activeMonth) {
        const key = item.full_name.toLowerCase();
        if (risingMap.has(key)) continue;
        risingMap.set(key, {
          repo: fromSearchItem(item),
          starsTotal: item.stargazers_count,
          starsDelta: item.stargazers_count,
          forksTotal: item.forks_count,
          score: item.stargazers_count,
        });
      }
      risingNote = `当月新建高星项目尚少，已融合本月活跃更新（pushed>=${monthStart}）高星仓库补足 Top 10`;
    }

    const sortedRising = [...risingMap.values()].sort(
      (a, b) => b.starsTotal - a.starsTotal,
    );
    const risingItems = this.attachPrevRanks(
      'sunday_monthly_rising',
      today,
      sortedRising,
      '当月总 Stars',
    );
    await this.enrichAiSummaries(risingItems, settings);

    const monthlyRising = this.repo.createSnapshot(
      {
        category: 'sunday_monthly_rising',
        snapshot_date: today,
        period_start: monthStart,
        period_end: today,
        data_source: 'github_search',
        trigger_type: triggerType,
        summary_note: risingNote,
      },
      risingItems,
    );
    this.sseHub.broadcast('snapshot:created', {
      category: 'sunday_monthly_rising',
      snapshot: monthlyRising,
    });

    await sleep(300);

    // View 2: GitHub Global All-Time Stars Top 10 Snapshot
    const globalRepos = await this.github.searchRepositories('stars:>50000', {
      ...opts,
      sort: 'stars',
      order: 'desc',
      perPage: 10,
    });
    const prevGlobalSnap = this.repo.getPreviousSnapshotBefore(
      'sunday_global_top',
      today,
    );
    const prevGlobalMap = new Map<string, { rank: number; stars: number }>();
    if (prevGlobalSnap) {
      for (const item of prevGlobalSnap.items) {
        prevGlobalMap.set(item.repo_full_name, {
          rank: item.rank,
          stars: item.stars_total,
        });
      }
    }

    const globalItems: SnapshotItemInput[] = globalRepos.slice(0, 10).map((item, idx) => {
      const prev = prevGlobalMap.get(item.full_name);
      const weeklyDelta = prev ? Math.max(0, item.stargazers_count - prev.stars) : 0;
      return {
        repo: fromSearchItem(item),
        rank: idx + 1,
        prev_rank: prev ? prev.rank : null,
        stars_total: item.stargazers_count,
        stars_delta: weeklyDelta,
        forks_total: item.forks_count,
        metric_label: prev ? '较上期新增' : '全站总 Stars',
        score: item.stargazers_count,
      };
    });
    await this.enrichAiSummaries(globalItems, settings);

    const globalTop = this.repo.createSnapshot(
      {
        category: 'sunday_global_top',
        snapshot_date: today,
        period_start: monthStart,
        period_end: today,
        data_source: 'github_search',
        trigger_type: triggerType,
        summary_note: 'GitHub 全站历史总 Stars Top 10 每日快照',
      },
      globalItems,
    );
    this.sseHub.broadcast('snapshot:created', {
      category: 'sunday_global_top',
      snapshot: globalTop,
    });

    return { monthlyRising, globalTop };
  }

  async runJob(
    scope: JobScope = 'all',
    triggerType: TriggerType = 'manual',
  ): Promise<{ ok: boolean; message: string }> {
    if (this.progress.running) {
      throw new Error('已有检索任务正在运行中，请稍候');
    }

    const startedAt = new Date().toISOString();
    const logId = this.repo.createJobLog(scope, triggerType, `开始执行检索 (${scope})`);
    const stepsMap: Record<JobScope, number> = {
      all: 3,
      daily_all: 2,
      daily_growth: 1,
      mtd_growth: 1,
      sunday: 1,
    };
    const totalSteps = stepsMap[scope];
    let step = 0;

    this.progress = {
      running: true,
      jobType: scope,
      step: 0,
      totalSteps,
      message: '正在初始化检索任务...',
      percent: 5,
      startedAt,
    };
    this.sseHub.broadcast('job:start', this.progress);

    try {
      if (scope === 'all' || scope === 'daily_all' || scope === 'daily_growth') {
        step++;
        this.emitProgress(scope, step, totalSteps, `[${step}/${totalSteps}] 正在检索昨日 Star 增长 Top 10...`);
        await this.runDailyGrowth(triggerType);
      }

      if (scope === 'all' || scope === 'daily_all' || scope === 'mtd_growth') {
        if (step > 0) await sleep(350);
        step++;
        this.emitProgress(scope, step, totalSteps, `[${step}/${totalSteps}] 正在检索当月 1 号至今热度增长 Top 10...`);
        await this.runMtdGrowth(triggerType);
      }

      if (scope === 'all' || scope === 'sunday') {
        if (step > 0) await sleep(350);
        step++;
        this.emitProgress(scope, step, totalSteps, `[${step}/${totalSteps}] 正在检索当月整体总榜（当月新锐 + 全站总榜）...`);
        await this.runSundayTop(triggerType);
      }

      const msg = `检索任务 (${scope}) 完成`;
      this.repo.finishJobLog(logId, 'success', msg, startedAt);
      this.progress = {
        running: false,
        jobType: null,
        step: totalSteps,
        totalSteps,
        message: msg,
        percent: 100,
        startedAt: null,
      };
      this.sseHub.broadcast('ratelimit:update', this.github.getRateLimit());
      this.sseHub.broadcast('job:complete', { scope, triggerType, message: msg });
      return { ok: true, message: msg };
    } catch (err) {
      const msg = err instanceof Error ? err.message : '检索失败';
      this.repo.finishJobLog(logId, 'error', msg, startedAt);
      this.progress = {
        running: false,
        jobType: null,
        step,
        totalSteps,
        message: msg,
        percent: 0,
        startedAt: null,
      };
      this.sseHub.broadcast('ratelimit:update', this.github.getRateLimit());
      this.sseHub.broadcast('job:error', { scope, triggerType, message: msg });
      return { ok: false, message: msg };
    }
  }
}
