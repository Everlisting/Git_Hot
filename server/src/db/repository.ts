import type { DatabaseSync } from 'node:sqlite';
import type {
  AppSettings,
  CompareItem,
  CompareResult,
  DataSourceType,
  EnrichedSnapshotItem,
  HistoryDateEntry,
  HistorySearchItem,
  JobLogRecord,
  OverviewStats,
  RepoAppearance,
  RepositoryDetail,
  RepositoryRecord,
  SnapshotCategory,
  SnapshotItemInput,
  SnapshotRecord,
  SnapshotWithItems,
  StarHistoryPoint,
  TriggerType,
} from '../types/models.js';

interface RawRepoRow {
  full_name: string;
  owner_login: string;
  owner_avatar: string | null;
  name: string;
  html_url: string;
  homepage: string | null;
  description: string | null;
  readme_excerpt: string | null;
  ai_summary_zh: string | null;
  ai_summary_source_hash: string | null;
  language: string | null;
  topics_json: string;
  license_name: string | null;
  created_at: string | null;
  pushed_at: string | null;
  stars_latest: number;
  forks_latest: number;
  open_issues_latest: number;
  updated_at: string;
}

function mapRepoRow(row: RawRepoRow): RepositoryRecord {
  let topics: string[] = [];
  try {
    const parsed = JSON.parse(row.topics_json || '[]');
    if (Array.isArray(parsed)) topics = parsed.map(String);
  } catch {
    topics = [];
  }
  return {
    full_name: row.full_name,
    owner_login: row.owner_login,
    owner_avatar: row.owner_avatar,
    name: row.name,
    html_url: row.html_url,
    homepage: row.homepage,
    description: row.description,
    readme_excerpt: row.readme_excerpt,
    ai_summary_zh: row.ai_summary_zh,
    ai_summary_source_hash: row.ai_summary_source_hash,
    language: row.language,
    topics,
    license_name: row.license_name,
    created_at: row.created_at,
    pushed_at: row.pushed_at,
    stars_latest: row.stars_latest,
    forks_latest: row.forks_latest,
    open_issues_latest: row.open_issues_latest,
    updated_at: row.updated_at,
  };
}

export class GitHotRepository {
  constructor(private readonly db: DatabaseSync) {}

  getSettings(defaults: AppSettings): AppSettings {
    const rows = this.db.prepare('SELECT key, value FROM app_settings').all() as Array<{
      key: string;
      value: string;
    }>;
    const map = new Map(rows.map((r) => [r.key, r.value]));

    return {
      timezone: map.get('timezone') ?? defaults.timezone,
      daily_cron: map.get('daily_cron') ?? defaults.daily_cron,
      sunday_cron: map.get('sunday_cron') ?? defaults.sunday_cron,
      github_token: map.get('github_token') ?? defaults.github_token,
      http_proxy: map.get('http_proxy') ?? defaults.http_proxy,
      ai_enabled:
        map.has('ai_enabled') ? map.get('ai_enabled') === 'true' : defaults.ai_enabled,
      ai_api_base_url: map.get('ai_api_base_url') ?? defaults.ai_api_base_url,
      ai_api_key: map.get('ai_api_key') ?? defaults.ai_api_key,
      ai_model: map.get('ai_model') ?? defaults.ai_model,
    };
  }

  saveSettings(partial: Partial<AppSettings>, defaults: AppSettings): AppSettings {
    const stmt = this.db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    );
    const entries: Array<[keyof AppSettings, string]> = [];
    for (const [k, v] of Object.entries(partial)) {
      if (v === undefined) continue;
      entries.push([k as keyof AppSettings, String(v)]);
    }
    this.db.exec('BEGIN');
    try {
      for (const [k, v] of entries) {
        stmt.run(k, v);
      }
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
    return this.getSettings(defaults);
  }

  upsertRepository(
    repo: Partial<RepositoryRecord> & {
      full_name: string;
      owner_login: string;
      name: string;
      html_url: string;
    },
  ): void {
    const now = new Date().toISOString();
    const topicsJson = JSON.stringify(repo.topics ?? []);
    this.db
      .prepare(`
        INSERT INTO repositories (
          full_name, owner_login, owner_avatar, name, html_url, homepage,
          description, readme_excerpt, ai_summary_zh, ai_summary_source_hash,
          language, topics_json, license_name, created_at, pushed_at,
          stars_latest, forks_latest, open_issues_latest, updated_at
        ) VALUES (
          @full_name, @owner_login, @owner_avatar, @name, @html_url, @homepage,
          @description, @readme_excerpt, @ai_summary_zh, @ai_summary_source_hash,
          @language, @topics_json, @license_name, @created_at, @pushed_at,
          @stars_latest, @forks_latest, @open_issues_latest, @updated_at
        )
        ON CONFLICT(full_name) DO UPDATE SET
          owner_login = excluded.owner_login,
          owner_avatar = COALESCE(excluded.owner_avatar, repositories.owner_avatar),
          name = excluded.name,
          html_url = excluded.html_url,
          homepage = COALESCE(excluded.homepage, repositories.homepage),
          description = COALESCE(excluded.description, repositories.description),
          readme_excerpt = COALESCE(excluded.readme_excerpt, repositories.readme_excerpt),
          ai_summary_zh = COALESCE(excluded.ai_summary_zh, repositories.ai_summary_zh),
          ai_summary_source_hash = COALESCE(excluded.ai_summary_source_hash, repositories.ai_summary_source_hash),
          language = COALESCE(excluded.language, repositories.language),
          topics_json = CASE WHEN excluded.topics_json != '[]' THEN excluded.topics_json ELSE repositories.topics_json END,
          license_name = COALESCE(excluded.license_name, repositories.license_name),
          created_at = COALESCE(excluded.created_at, repositories.created_at),
          pushed_at = COALESCE(excluded.pushed_at, repositories.pushed_at),
          stars_latest = excluded.stars_latest,
          forks_latest = excluded.forks_latest,
          open_issues_latest = excluded.open_issues_latest,
          updated_at = excluded.updated_at
      `)
      .run({
        full_name: repo.full_name,
        owner_login: repo.owner_login,
        owner_avatar: repo.owner_avatar ?? null,
        name: repo.name,
        html_url: repo.html_url,
        homepage: repo.homepage ?? null,
        description: repo.description ?? null,
        readme_excerpt: repo.readme_excerpt ?? null,
        ai_summary_zh: repo.ai_summary_zh ?? null,
        ai_summary_source_hash: repo.ai_summary_source_hash ?? null,
        language: repo.language ?? null,
        topics_json: topicsJson,
        license_name: repo.license_name ?? null,
        created_at: repo.created_at ?? null,
        pushed_at: repo.pushed_at ?? null,
        stars_latest: repo.stars_latest ?? 0,
        forks_latest: repo.forks_latest ?? 0,
        open_issues_latest: repo.open_issues_latest ?? 0,
        updated_at: now,
      });
  }

  getRepository(fullName: string): RepositoryRecord | null {
    const row = this.db
      .prepare('SELECT * FROM repositories WHERE full_name = ?')
      .get(fullName) as RawRepoRow | undefined;
    return row ? mapRepoRow(row) : null;
  }

  recordStarHistory(
    fullName: string,
    recordedDate: string,
    stars: number,
    forks: number,
  ): void {
    this.db
      .prepare(`
        INSERT INTO repo_star_history (repo_full_name, recorded_date, stars, forks)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(repo_full_name, recorded_date) DO UPDATE SET
          stars = excluded.stars,
          forks = excluded.forks
      `)
      .run(fullName, recordedDate, stars, forks);
  }

  getRepoStarOnOrBefore(fullName: string, date: string): number | null {
    const row = this.db
      .prepare(
        `SELECT stars FROM repo_star_history
         WHERE repo_full_name = ? AND recorded_date <= ?
         ORDER BY recorded_date DESC LIMIT 1`,
      )
      .get(fullName, date) as { stars: number } | undefined;
    return row ? row.stars : null;
  }

  getRepoEarliestStarInMonth(
    fullName: string,
    monthStart: string,
  ): { recorded_date: string; stars: number } | null {
    const row = this.db
      .prepare(
        `SELECT recorded_date, stars FROM repo_star_history
         WHERE repo_full_name = ? AND recorded_date >= ?
         ORDER BY recorded_date ASC LIMIT 1`,
      )
      .get(fullName, monthStart) as { recorded_date: string; stars: number } | undefined;
    return row ?? null;
  }

  getSparkline(fullName: string, limit = 14): number[] {
    const rows = this.db
      .prepare(
        `SELECT stars FROM repo_star_history
         WHERE repo_full_name = ?
         ORDER BY recorded_date DESC LIMIT ?`,
      )
      .all(fullName, limit) as Array<{ stars: number }>;
    return rows.map((r) => r.stars).reverse();
  }

  getTrackedRepoNames(limit = 30): string[] {
    const rows = this.db
      .prepare(
        `SELECT full_name FROM repositories
         ORDER BY updated_at DESC, stars_latest DESC LIMIT ?`,
      )
      .all(limit) as Array<{ full_name: string }>;
    return rows.map((r) => r.full_name);
  }

  createSnapshot(
    meta: {
      category: SnapshotCategory;
      snapshot_date: string;
      period_start: string;
      period_end: string;
      data_source: DataSourceType;
      trigger_type: TriggerType;
      status?: string;
      summary_note?: string | null;
    },
    items: SnapshotItemInput[],
  ): SnapshotWithItems {
    const now = new Date().toISOString();
    let snapshotId = 0;

    this.db.exec('BEGIN');
    try {
      const insertSnap = this.db.prepare(`
        INSERT INTO snapshots (
          category, snapshot_date, period_start, period_end,
          data_source, trigger_type, status, summary_note, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const res = insertSnap.run(
        meta.category,
        meta.snapshot_date,
        meta.period_start,
        meta.period_end,
        meta.data_source,
        meta.trigger_type,
        meta.status ?? 'success',
        meta.summary_note ?? null,
        now,
      );
      snapshotId = Number(res.lastInsertRowid);

      const insertItem = this.db.prepare(`
        INSERT INTO snapshot_items (
          snapshot_id, repo_full_name, rank, prev_rank,
          stars_total, stars_delta, forks_total, metric_label, score
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const item of items) {
        this.upsertRepository(item.repo);
        this.recordStarHistory(
          item.repo.full_name,
          meta.snapshot_date,
          item.stars_total,
          item.forks_total,
        );
        insertItem.run(
          snapshotId,
          item.repo.full_name,
          item.rank,
          item.prev_rank,
          item.stars_total,
          item.stars_delta,
          item.forks_total,
          item.metric_label,
          item.score,
        );
      }

      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }

    const created = this.getSnapshotById(snapshotId);
    if (!created) {
      throw new Error(`Failed to reload created snapshot ${snapshotId}`);
    }
    return created;
  }

  private hydrateSnapshot(snapRow: SnapshotRecord): SnapshotWithItems {
    const itemRows = this.db
      .prepare(`
        SELECT
          si.id, si.snapshot_id, si.repo_full_name, si.rank, si.prev_rank,
          si.stars_total, si.stars_delta, si.forks_total, si.metric_label, si.score,
          r.full_name, r.owner_login, r.owner_avatar, r.name, r.html_url, r.homepage,
          r.description, r.readme_excerpt, r.ai_summary_zh, r.ai_summary_source_hash,
          r.language, r.topics_json, r.license_name, r.created_at, r.pushed_at,
          r.stars_latest, r.forks_latest, r.open_issues_latest, r.updated_at
        FROM snapshot_items si
        JOIN repositories r ON r.full_name = si.repo_full_name
        WHERE si.snapshot_id = ?
        ORDER BY si.rank ASC
      `)
      .all(snapRow.id) as unknown as Array<
      RawRepoRow & {
        id: number;
        snapshot_id: number;
        repo_full_name: string;
        rank: number;
        prev_rank: number | null;
        stars_total: number;
        stars_delta: number;
        forks_total: number;
        metric_label: string;
        score: number;
      }
    >;

    const items: EnrichedSnapshotItem[] = itemRows.map((row) => ({
      id: row.id,
      snapshot_id: row.snapshot_id,
      repo_full_name: row.repo_full_name,
      rank: row.rank,
      prev_rank: row.prev_rank,
      stars_total: row.stars_total,
      stars_delta: row.stars_delta,
      forks_total: row.forks_total,
      metric_label: row.metric_label,
      score: row.score,
      repo: mapRepoRow(row),
      sparkline: this.getSparkline(row.repo_full_name, 14),
    }));

    return {
      ...snapRow,
      items,
    };
  }

  getSnapshotById(id: number): SnapshotWithItems | null {
    const row = this.db
      .prepare('SELECT * FROM snapshots WHERE id = ?')
      .get(id) as SnapshotRecord | undefined;
    return row ? this.hydrateSnapshot(row) : null;
  }

  getLatestSnapshot(category: SnapshotCategory): SnapshotWithItems | null {
    const row = this.db
      .prepare(
        `SELECT * FROM snapshots
         WHERE category = ?
         ORDER BY snapshot_date DESC, id DESC LIMIT 1`,
      )
      .get(category) as SnapshotRecord | undefined;
    return row ? this.hydrateSnapshot(row) : null;
  }

  getPreviousSnapshotBefore(
    category: SnapshotCategory,
    beforeDate: string,
  ): SnapshotWithItems | null {
    const row = this.db
      .prepare(
        `SELECT * FROM snapshots
         WHERE category = ? AND snapshot_date < ?
         ORDER BY snapshot_date DESC, id DESC LIMIT 1`,
      )
      .get(category, beforeDate) as SnapshotRecord | undefined;
    return row ? this.hydrateSnapshot(row) : null;
  }

  getSnapshotByDate(
    category: SnapshotCategory,
    date: string,
  ): SnapshotWithItems | null {
    const row = this.db
      .prepare(
        `SELECT * FROM snapshots
         WHERE category = ? AND snapshot_date = ?
         ORDER BY id DESC LIMIT 1`,
      )
      .get(category, date) as SnapshotRecord | undefined;
    return row ? this.hydrateSnapshot(row) : null;
  }

  listHistoryDates(category?: SnapshotCategory): {
    byCategory: Record<SnapshotCategory, string[]>;
    timeline: HistoryDateEntry[];
  } {
    const cats: SnapshotCategory[] = [
      'daily_growth',
      'mtd_growth',
      'sunday_monthly_rising',
      'sunday_global_top',
    ];
    const byCategory: Record<SnapshotCategory, string[]> = {
      daily_growth: [],
      mtd_growth: [],
      sunday_monthly_rising: [],
      sunday_global_top: [],
    };

    for (const c of cats) {
      const rows = this.db
        .prepare(
          `SELECT DISTINCT snapshot_date FROM snapshots
           WHERE category = ?
           ORDER BY snapshot_date DESC`,
        )
        .all(c) as Array<{ snapshot_date: string }>;
      byCategory[c] = rows.map((r) => r.snapshot_date);
    }

    const whereClause = category ? 'WHERE category = ?' : '';
    const args = category ? [category] : [];
    const timelineRows = this.db
      .prepare(
        `SELECT
           snapshot_date,
           COUNT(*) AS snapshot_count,
           GROUP_CONCAT(DISTINCT category) AS categories_csv
         FROM snapshots
         ${whereClause}
         GROUP BY snapshot_date
         ORDER BY snapshot_date DESC`,
      )
      .all(...args) as Array<{
      snapshot_date: string;
      snapshot_count: number;
      categories_csv: string;
    }>;

    const timeline: HistoryDateEntry[] = timelineRows.map((row) => {
      const [y, m, d] = row.snapshot_date.split('-').map(Number);
      const isSunday = new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
      return {
        date: row.snapshot_date,
        snapshot_count: row.snapshot_count,
        categories: (row.categories_csv
          ? row.categories_csv.split(',')
          : []) as SnapshotCategory[],
        is_sunday: isSunday,
      };
    });

    return { byCategory, timeline };
  }

  compareSnapshots(
    category: SnapshotCategory,
    dateA: string,
    dateB: string,
  ): CompareResult {
    const snapA = this.getSnapshotByDate(category, dateA);
    const snapB = this.getSnapshotByDate(category, dateB);

    const mapA = new Map<string, EnrichedSnapshotItem>();
    const mapB = new Map<string, EnrichedSnapshotItem>();
    for (const item of snapA?.items ?? []) mapA.set(item.repo_full_name, item);
    for (const item of snapB?.items ?? []) mapB.set(item.repo_full_name, item);

    const entered: CompareItem[] = [];
    const stayed: CompareItem[] = [];
    const dropped: CompareItem[] = [];

    for (const itemB of snapB?.items ?? []) {
      const itemA = mapA.get(itemB.repo_full_name);
      if (!itemA) {
        entered.push({
          repo_full_name: itemB.repo_full_name,
          repo: itemB.repo,
          rankA: null,
          rankB: itemB.rank,
          starsA: null,
          starsB: itemB.stars_total,
          deltaA: null,
          deltaB: itemB.stars_delta,
          rankDiff: null,
          starsDiff: null,
        });
      } else {
        stayed.push({
          repo_full_name: itemB.repo_full_name,
          repo: itemB.repo,
          rankA: itemA.rank,
          rankB: itemB.rank,
          starsA: itemA.stars_total,
          starsB: itemB.stars_total,
          deltaA: itemA.stars_delta,
          deltaB: itemB.stars_delta,
          rankDiff: itemA.rank - itemB.rank,
          starsDiff: itemB.stars_total - itemA.stars_total,
        });
      }
    }

    for (const itemA of snapA?.items ?? []) {
      if (!mapB.has(itemA.repo_full_name)) {
        dropped.push({
          repo_full_name: itemA.repo_full_name,
          repo: itemA.repo,
          rankA: itemA.rank,
          rankB: null,
          starsA: itemA.stars_total,
          starsB: null,
          deltaA: itemA.stars_delta,
          deltaB: null,
          rankDiff: null,
          starsDiff: null,
        });
      }
    }

    return {
      category,
      dateA,
      dateB,
      snapshotA: snapA ? { ...snapA, items: undefined } as unknown as SnapshotRecord : null,
      snapshotB: snapB ? { ...snapB, items: undefined } as unknown as SnapshotRecord : null,
      entered,
      stayed,
      dropped,
    };
  }

  searchHistoricalRepos(params: {
    q?: string;
    language?: string;
    category?: SnapshotCategory;
    sort?: 'appearances' | 'stars' | 'best_rank';
    limit?: number;
  }): HistorySearchItem[] {
    const conditions: string[] = [];
    const args: Array<string | number> = [];

    if (params.q && params.q.trim()) {
      const like = `%${params.q.trim().toLowerCase()}%`;
      conditions.push(
        `(LOWER(r.full_name) LIKE ? OR LOWER(COALESCE(r.description,'')) LIKE ? OR LOWER(COALESCE(r.ai_summary_zh,'')) LIKE ? OR LOWER(r.topics_json) LIKE ?)`,
      );
      args.push(like, like, like, like);
    }
    if (params.language && params.language.trim() && params.language !== 'ALL') {
      conditions.push('r.language = ?');
      args.push(params.language.trim());
    }
    if (params.category) {
      conditions.push('s.category = ?');
      args.push(params.category);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    let orderBy = 'appearances_count DESC, best_rank ASC, r.stars_latest DESC';
    if (params.sort === 'stars') {
      orderBy = 'r.stars_latest DESC, appearances_count DESC';
    } else if (params.sort === 'best_rank') {
      orderBy = 'best_rank ASC, appearances_count DESC, r.stars_latest DESC';
    }
    const limit = Math.min(Math.max(params.limit ?? 50, 1), 200);

    const rows = this.db
      .prepare(`
        SELECT
          r.*,
          COUNT(si.id) AS appearances_count,
          COUNT(DISTINCT s.snapshot_date) AS distinct_days,
          MIN(si.rank) AS best_rank,
          MAX(s.snapshot_date) AS last_seen_date,
          GROUP_CONCAT(DISTINCT s.category) AS categories_csv,
          MAX(si.stars_delta) AS max_stars_delta
        FROM snapshot_items si
        JOIN snapshots s ON s.id = si.snapshot_id
        JOIN repositories r ON r.full_name = si.repo_full_name
        ${where}
        GROUP BY r.full_name
        ORDER BY ${orderBy}
        LIMIT ?
      `)
      .all(...args, limit) as unknown as Array<
      RawRepoRow & {
        appearances_count: number;
        distinct_days: number;
        best_rank: number;
        last_seen_date: string;
        categories_csv: string;
        max_stars_delta: number;
      }
    >;

    return rows.map((row) => ({
      repo: mapRepoRow(row),
      appearances_count: row.appearances_count,
      distinct_days: row.distinct_days,
      best_rank: row.best_rank,
      last_seen_date: row.last_seen_date,
      categories: (row.categories_csv
        ? row.categories_csv.split(',')
        : []) as SnapshotCategory[],
      max_stars_delta: row.max_stars_delta,
    }));
  }

  getRepositoryDetail(fullName: string): RepositoryDetail | null {
    const repo = this.getRepository(fullName);
    if (!repo) return null;

    const starHistory = this.db
      .prepare(
        `SELECT recorded_date, stars, forks FROM repo_star_history
         WHERE repo_full_name = ?
         ORDER BY recorded_date ASC`,
      )
      .all(fullName) as unknown as StarHistoryPoint[];

    const appearances = this.db
      .prepare(
        `SELECT
           s.id AS snapshot_id,
           s.snapshot_date,
           s.category,
           si.rank,
           si.prev_rank,
           si.stars_total,
           si.stars_delta,
           si.metric_label
         FROM snapshot_items si
         JOIN snapshots s ON s.id = si.snapshot_id
         WHERE si.repo_full_name = ?
         ORDER BY s.snapshot_date DESC, s.id DESC`,
      )
      .all(fullName) as unknown as RepoAppearance[];

    return {
      repo,
      star_history: starHistory,
      appearances,
    };
  }

  updateReadmeExcerpt(fullName: string, excerpt: string): void {
    this.db
      .prepare('UPDATE repositories SET readme_excerpt = ?, updated_at = ? WHERE full_name = ?')
      .run(excerpt, new Date().toISOString(), fullName);
  }

  updateAiSummary(fullName: string, summaryZh: string, sourceHash: string): void {
    this.db
      .prepare(
        'UPDATE repositories SET ai_summary_zh = ?, ai_summary_source_hash = ?, updated_at = ? WHERE full_name = ?',
      )
      .run(summaryZh, sourceHash, new Date().toISOString(), fullName);
  }

  getOverviewStats(): OverviewStats {
    const snapStats = this.db
      .prepare(
        `SELECT
           COUNT(*) AS totalSnapshots,
           MIN(snapshot_date) AS earliestDate,
           MAX(snapshot_date) AS latestDate
         FROM snapshots`,
      )
      .get() as {
      totalSnapshots: number;
      earliestDate: string | null;
      latestDate: string | null;
    };

    const repoCount = this.db
      .prepare('SELECT COUNT(DISTINCT repo_full_name) AS uniqueRepos FROM snapshot_items')
      .get() as { uniqueRepos: number };

    const langs = this.db
      .prepare(
        `SELECT DISTINCT language FROM repositories
         WHERE language IS NOT NULL AND language != ''
         ORDER BY language ASC`,
      )
      .all() as Array<{ language: string }>;

    return {
      totalSnapshots: snapStats.totalSnapshots ?? 0,
      uniqueRepos: repoCount.uniqueRepos ?? 0,
      earliestDate: snapStats.earliestDate ?? null,
      latestDate: snapStats.latestDate ?? null,
      languages: langs.map((l) => l.language),
    };
  }

  createJobLog(jobType: string, triggerType: TriggerType, message: string): number {
    const res = this.db
      .prepare(
        `INSERT INTO job_logs (job_type, trigger_type, status, message, started_at)
         VALUES (?, ?, 'running', ?, ?)`,
      )
      .run(jobType, triggerType, message, new Date().toISOString());
    return Number(res.lastInsertRowid);
  }

  finishJobLog(
    id: number,
    status: 'success' | 'error',
    message: string,
    startedAtIso: string,
  ): void {
    const durationMs = Math.max(0, Date.now() - new Date(startedAtIso).getTime());
    this.db
      .prepare(
        `UPDATE job_logs
         SET status = ?, message = ?, duration_ms = ?, finished_at = ?
         WHERE id = ?`,
      )
      .run(status, message, durationMs, new Date().toISOString(), id);
  }

  listJobLogs(limit = 50): JobLogRecord[] {
    return this.db
      .prepare('SELECT * FROM job_logs ORDER BY id DESC LIMIT ?')
      .all(limit) as unknown as JobLogRecord[];
  }
}
