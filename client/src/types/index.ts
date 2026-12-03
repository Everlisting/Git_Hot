export type SnapshotCategory =
  | 'daily_growth'
  | 'mtd_growth'
  | 'sunday_monthly_rising'
  | 'sunday_global_top';

export type JobScope =
  | 'all'
  | 'daily_all'
  | 'daily_growth'
  | 'mtd_growth'
  | 'sunday';

export interface RepositoryRecord {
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
  topics: string[];
  license_name: string | null;
  created_at: string | null;
  pushed_at: string | null;
  stars_latest: number;
  forks_latest: number;
  open_issues_latest: number;
  updated_at: string;
}

export interface EnrichedSnapshotItem {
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
  repo: RepositoryRecord;
  sparkline: number[];
}

export interface SnapshotWithItems {
  id: number;
  category: SnapshotCategory;
  snapshot_date: string;
  period_start: string;
  period_end: string;
  data_source: 'trending+api' | 'api+delta' | 'github_search';
  trigger_type: 'scheduled' | 'manual' | 'startup';
  status: string;
  summary_note: string | null;
  created_at: string;
  items: EnrichedSnapshotItem[];
}

export interface OverviewStats {
  totalSnapshots: number;
  uniqueRepos: number;
  earliestDate: string | null;
  latestDate: string | null;
  languages: string[];
}

export interface SchedulerStatus {
  timezone: string;
  dailyCron: string;
  sundayCron: string;
  nextDailyRun: string | null;
  nextSundayRun: string | null;
  active: boolean;
}

export interface RateLimitInfo {
  limit: number;
  remaining: number;
  resetAt: string | null;
  searchLimit: number;
  searchRemaining: number;
  searchResetAt: string | null;
  authenticated: boolean;
}

export interface JobProgressState {
  running: boolean;
  jobType: string | null;
  step: number;
  totalSteps: number;
  message: string;
  percent: number;
  startedAt: string | null;
}

export interface DashboardLatestResponse {
  snapshots: {
    daily_growth: SnapshotWithItems | null;
    mtd_growth: SnapshotWithItems | null;
    sunday_monthly_rising: SnapshotWithItems | null;
    sunday_global_top: SnapshotWithItems | null;
  };
  stats: OverviewStats;
  scheduler: SchedulerStatus;
  rateLimit: RateLimitInfo;
  jobState: JobProgressState;
}

export interface HistoryDateEntry {
  date: string;
  snapshot_count: number;
  categories: SnapshotCategory[];
  is_sunday: boolean;
}

export interface HistoryDatesResponse {
  byCategory: Record<SnapshotCategory, string[]>;
  timeline: HistoryDateEntry[];
}

export interface CompareItem {
  repo_full_name: string;
  repo: RepositoryRecord;
  rankA: number | null;
  rankB: number | null;
  starsA: number | null;
  starsB: number | null;
  deltaA: number | null;
  deltaB: number | null;
  rankDiff: number | null;
  starsDiff: number | null;
}

export interface CompareResult {
  category: SnapshotCategory;
  dateA: string;
  dateB: string;
  snapshotA: Omit<SnapshotWithItems, 'items'> | null;
  snapshotB: Omit<SnapshotWithItems, 'items'> | null;
  entered: CompareItem[];
  stayed: CompareItem[];
  dropped: CompareItem[];
}

export interface HistorySearchItem {
  repo: RepositoryRecord;
  appearances_count: number;
  distinct_days: number;
  best_rank: number;
  last_seen_date: string;
  categories: SnapshotCategory[];
  max_stars_delta: number;
}

export interface StarHistoryPoint {
  recorded_date: string;
  stars: number;
  forks: number;
}

export interface RepoAppearance {
  snapshot_id: number;
  snapshot_date: string;
  category: SnapshotCategory;
  rank: number;
  prev_rank: number | null;
  stars_total: number;
  stars_delta: number;
  metric_label: string;
}

export interface RepositoryDetail {
  repo: RepositoryRecord;
  star_history: StarHistoryPoint[];
  appearances: RepoAppearance[];
}

export interface JobLogRecord {
  id: number;
  job_type: string;
  trigger_type: 'scheduled' | 'manual' | 'startup';
  status: 'running' | 'success' | 'error';
  message: string | null;
  duration_ms: number | null;
  started_at: string;
  finished_at: string | null;
}

export interface MaskedAppSettings {
  timezone: string;
  daily_cron: string;
  sunday_cron: string;
  http_proxy: string;
  ai_enabled: boolean;
  ai_api_base_url: string;
  ai_model: string;
  github_token_masked: string;
  has_github_token: boolean;
  ai_api_key_masked: string;
  has_ai_api_key: boolean;
}

export interface ConnectivityTestResult {
  githubApi: { ok: boolean; latencyMs: number; message: string; rateLimit: RateLimitInfo };
  trending: { ok: boolean; latencyMs: number; count: number; message: string };
  ai: { ok: boolean; latencyMs: number; message: string };
}

export interface BookmarkedRepo {
  full_name: string;
  owner_login: string;
  owner_avatar: string | null;
  name: string;
  html_url: string;
  homepage: string | null;
  description: string | null;
  readme_excerpt: string | null;
  ai_summary_zh: string | null;
  language: string | null;
  topics: string[];
  license_name: string | null;
  stars_at_bookmark: number;
  stars_latest: number;
  forks_latest: number;
  note: string;
  bookmarked_at: string;
  updated_at: string;
}
