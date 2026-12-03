import type {
  CompareResult,
  ConnectivityTestResult,
  DashboardLatestResponse,
  HistoryDatesResponse,
  HistorySearchItem,
  JobLogRecord,
  JobScope,
  MaskedAppSettings,
  RepositoryDetail,
  RepositoryRecord,
  SchedulerStatus,
  SnapshotCategory,
  SnapshotWithItems,
} from '../types';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.error || `请求失败 (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getDashboardLatest: () =>
    requestJson<DashboardLatestResponse>('/api/dashboard/latest'),

  runJob: (scope: JobScope = 'all') =>
    requestJson<{ accepted: boolean; scope: JobScope; message: string }>('/api/jobs/run', {
      method: 'POST',
      body: JSON.stringify({ scope }),
    }),

  getJobLogs: (limit = 50) =>
    requestJson<{ logs: JobLogRecord[] }>(`/api/jobs/logs?limit=${limit}`),

  getHistoryDates: (category?: SnapshotCategory) =>
    requestJson<HistoryDatesResponse>(
      category ? `/api/history/dates?category=${category}` : '/api/history/dates',
    ),

  getHistorySnapshot: (category: SnapshotCategory, date?: string) => {
    const params = new URLSearchParams({ category });
    if (date) params.set('date', date);
    return requestJson<{ snapshot: SnapshotWithItems }>(`/api/history/snapshot?${params}`);
  },

  compareSnapshots: (category: SnapshotCategory, dateA: string, dateB: string) => {
    const params = new URLSearchParams({ category, dateA, dateB });
    return requestJson<CompareResult>(`/api/history/compare?${params}`);
  },

  searchHistory: (params: {
    q?: string;
    language?: string;
    category?: SnapshotCategory | '';
    sort?: 'appearances' | 'stars' | 'best_rank';
  }) => {
    const sp = new URLSearchParams();
    if (params.q) sp.set('q', params.q);
    if (params.language && params.language !== 'ALL') sp.set('language', params.language);
    if (params.category) sp.set('category', params.category);
    if (params.sort) sp.set('sort', params.sort);
    return requestJson<{ items: HistorySearchItem[] }>(`/api/history/search?${sp}`);
  },

  getRepoDetail: (fullName: string) => {
    const [owner, name] = fullName.split('/');
    return requestJson<RepositoryDetail>(
      `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`,
    );
  },

  summarizeRepo: (fullName: string) => {
    const [owner, name] = fullName.split('/');
    return requestJson<{ repo: RepositoryRecord }>(
      `/api/repos/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/summarize`,
      { method: 'POST' },
    );
  },

  getSettings: () =>
    requestJson<{ settings: MaskedAppSettings; scheduler: SchedulerStatus }>('/api/settings'),

  updateSettings: (payload: Record<string, unknown>) =>
    requestJson<{ settings: MaskedAppSettings; scheduler: SchedulerStatus }>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  testSettings: (payload: Record<string, unknown>) =>
    requestJson<ConnectivityTestResult>('/api/settings/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};

export function formatCompactNumber(num: number): string {
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}m`;
  if (num >= 10_000) return `${(num / 1_000).toFixed(1)}k`;
  return num.toLocaleString('en-US');
}

export function formatCountdown(targetIso: string | null, nowMs: number): string {
  if (!targetIso) return '--';
  const diffSec = Math.max(0, Math.floor((new Date(targetIso).getTime() - nowMs) / 1000));
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const mins = Math.floor((diffSec % 3600) / 60);
  const secs = diffSec % 60;
  if (days > 0) return `${days}d ${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export const CATEGORY_META: Record<
  SnapshotCategory,
  { title: string; shortTitle: string; badgeColor: string; accent: string }
> = {
  daily_growth: {
    title: '昨日 Star 增长热度 Top 10',
    shortTitle: '昨日增长榜',
    badgeColor: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30',
    accent: 'emerald',
  },
  mtd_growth: {
    title: '当月 1 号截至现在热度增长 Top 10',
    shortTitle: '本月至今榜',
    badgeColor: 'text-sky-400 bg-sky-500/10 border-sky-500/30',
    accent: 'sky',
  },
  sunday_monthly_rising: {
    title: '当月整体 · 新锐/活跃 Stars Top 10',
    shortTitle: '当月新锐榜',
    badgeColor: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
    accent: 'amber',
  },
  sunday_global_top: {
    title: '当月整体 · GitHub 全站总 Stars Top 10',
    shortTitle: '全站总 Stars 榜',
    badgeColor: 'text-violet-400 bg-violet-500/10 border-violet-500/30',
    accent: 'violet',
  },
};

export const LANGUAGE_COLORS: Record<string, string> = {
  TypeScript: '#3178c6',
  JavaScript: '#f1e05a',
  Python: '#3572A5',
  Rust: '#dea584',
  Go: '#00ADD8',
  Java: '#b07219',
  'C++': '#f34b7d',
  C: '#555555',
  'C#': '#178600',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  Vue: '#41b883',
  Svelte: '#ff3e00',
  Shell: '#89e051',
  HTML: '#e34c26',
  Dart: '#00B4AB',
};
