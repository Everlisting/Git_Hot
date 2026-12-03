import { Archive, Flame, Gauge, TrendingUp } from 'lucide-react';
import { BorderBeam } from '@/components/ui/border-beam';
import { MagicCard } from '@/components/ui/magic-card';
import { NumberTicker } from '@/components/ui/number-ticker';
import { formatCompactNumber } from '../lib/api';
import type { OverviewStats, RateLimitInfo, SnapshotWithItems } from '../types';

interface KpiStripProps {
  daily: SnapshotWithItems | null;
  mtd: SnapshotWithItems | null;
  stats: OverviewStats | null;
  rateLimit: RateLimitInfo | null;
  onOpenRepo: (fullName: string) => void;
  onOpenSettings: () => void;
}

export function KpiStrip({
  daily,
  mtd,
  stats,
  rateLimit,
  onOpenRepo,
  onOpenSettings,
}: KpiStripProps) {
  const topDaily = daily?.items[0] ?? null;
  const topMtd = mtd?.items[0] ?? null;

  const limit = rateLimit?.limit ?? 60;
  const remaining = rateLimit?.remaining ?? 60;
  const ratio = limit > 0 ? Math.min(100, Math.round((remaining / limit) * 100)) : 100;
  const lowQuota = remaining < 10;

  return (
    <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {/* KPI 1: Yesterday Top 1 with Subtle Spotlight & BorderBeam */}
      <MagicCard
        className="rounded-2xl"
        contentClassName="p-4"
        gradientFrom="rgba(16, 185, 129, 0.42)"
        gradientTo="rgba(255, 255, 255, 0.14)"
        gradientColor="rgba(16, 185, 129, 0.065)"
      >
        <BorderBeam
          size={88}
          cornerRadius={16}
          duration={9}
          borderWidth={1.25}
          colorFrom="#ffffff"
          colorTo="#10b981"
        />
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-medium tracking-wide">昨日爆发榜首</span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
            <Flame className="h-3.5 w-3.5 text-emerald-400" />
          </span>
        </div>
        {topDaily ? (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => onOpenRepo(topDaily.repo_full_name)}
              className="block max-w-full cursor-pointer truncate text-left text-sm font-bold text-[var(--text-primary)] transition hover:text-emerald-300"
              title={topDaily.repo_full_name}
            >
              {topDaily.repo_full_name}
            </button>
            <div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums">
              <span className="font-semibold text-emerald-400">
                +<NumberTicker value={topDaily.stars_delta} className="text-emerald-400" /> ★ 昨日新增
              </span>
              <span className="text-[var(--text-muted)]">
                · 总计 {formatCompactNumber(topDaily.stars_total)}
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-2.5 text-xs text-[var(--text-muted)]">等待首次检索完成...</div>
        )}
      </MagicCard>

      {/* KPI 2: MTD Top 1 */}
      <MagicCard
        className="rounded-2xl"
        contentClassName="p-4"
        gradientFrom="rgba(56, 189, 248, 0.38)"
        gradientTo="rgba(255, 255, 255, 0.12)"
        gradientColor="rgba(56, 189, 248, 0.055)"
      >
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-medium tracking-wide">本月至今累计冠军</span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
            <TrendingUp className="h-3.5 w-3.5 text-sky-400" />
          </span>
        </div>
        {topMtd ? (
          <div className="mt-2.5">
            <button
              type="button"
              onClick={() => onOpenRepo(topMtd.repo_full_name)}
              className="block max-w-full cursor-pointer truncate text-left text-sm font-bold text-[var(--text-primary)] transition hover:text-sky-300"
              title={topMtd.repo_full_name}
            >
              {topMtd.repo_full_name}
            </button>
            <div className="mt-1.5 flex items-center gap-2 text-xs tabular-nums">
              <span className="font-semibold text-sky-400">
                +<NumberTicker value={topMtd.stars_delta} className="text-sky-400" /> ★ 本月至今
              </span>
              <span className="text-[var(--text-muted)]">
                · 周期 {mtd?.period_start.slice(5)} 起
              </span>
            </div>
          </div>
        ) : (
          <div className="mt-2.5 text-xs text-[var(--text-muted)]">等待首次检索完成...</div>
        )}
      </MagicCard>

      {/* KPI 3: Archive Assets */}
      <MagicCard
        className="rounded-2xl"
        contentClassName="p-4"
        gradientFrom="rgba(255, 255, 255, 0.32)"
        gradientTo="rgba(161, 161, 170, 0.1)"
        gradientColor="rgba(255, 255, 255, 0.05)"
      >
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-medium tracking-wide">历史归档资产</span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
            <Archive className="h-3.5 w-3.5 text-amber-400" />
          </span>
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 tabular-nums">
          <NumberTicker
            value={stats?.totalSnapshots ?? 0}
            className="text-lg font-bold text-[var(--text-primary)]"
          />
          <span className="text-xs text-[var(--text-secondary)]">
            份快照 ·{' '}
            <NumberTicker
              value={stats?.uniqueRepos ?? 0}
              className="font-semibold text-zinc-200"
            />{' '}
            个独立仓库
          </span>
        </div>
        <div className="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
          {stats?.earliestDate && stats?.latestDate
            ? `存档跨度: ${stats.earliestDate} ~ ${stats.latestDate}`
            : 'SQLite 本地持久化已就绪'}
        </div>
      </MagicCard>

      {/* KPI 4: Data Source & API Quota */}
      <MagicCard
        className="rounded-2xl"
        contentClassName="p-4"
        gradientFrom="rgba(255, 255, 255, 0.32)"
        gradientTo="rgba(161, 161, 170, 0.1)"
        gradientColor="rgba(255, 255, 255, 0.05)"
      >
        <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
          <span className="font-medium tracking-wide">数据源与 GitHub API 配额</span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]">
            <Gauge className={`h-3.5 w-3.5 ${lowQuota ? 'text-amber-400' : 'text-emerald-400'}`} />
          </span>
        </div>
        <div className="mt-2.5 flex items-center justify-between gap-2 text-xs">
          <span className="rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-medium text-zinc-300">
            {daily?.data_source === 'trending+api' ? 'Trending + API' : 'API + 本地差分'}
          </span>
          <span
            className={`font-mono font-semibold tabular-nums ${
              lowQuota ? 'text-amber-400' : 'text-zinc-100'
            }`}
            title={`核心 REST: ${remaining}/${limit} | 搜索 API: ${rateLimit?.searchRemaining ?? 10}/${rateLimit?.searchLimit ?? 10}`}
          >
            <NumberTicker value={remaining} />/{limit} · 搜 {rateLimit?.searchRemaining ?? 10}/
            {rateLimit?.searchLimit ?? 10}
          </span>
        </div>
        <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              lowQuota
                ? 'bg-amber-400 shadow-[0_0_10px_rgba(245,158,11,0.45)]'
                : 'bg-gradient-to-r from-zinc-200 to-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.4)]'
            }`}
            style={{ width: `${ratio}%` }}
          />
        </div>
        {lowQuota && !rateLimit?.authenticated && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="mt-1.5 cursor-pointer text-[11px] text-amber-400 underline hover:text-amber-300"
          >
            配额较低，点击配置免费 GitHub Token (5,000次/时)
          </button>
        )}
      </MagicCard>
    </section>
  );
}
