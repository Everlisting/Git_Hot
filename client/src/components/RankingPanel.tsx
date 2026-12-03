import { Calendar, RefreshCw } from 'lucide-react';
import { motion } from 'motion/react';
import { BorderBeam } from '@/components/ui/border-beam';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useBookmarks } from '../hooks/useBookmarks';
import { CATEGORY_META, formatCompactNumber } from '../lib/api';
import type { JobScope, SnapshotCategory, SnapshotWithItems } from '../types';
import { RepoRowCard } from './RepoRowCard';

interface RankingPanelProps {
  panelIndex?: number;
  title: string;
  category: SnapshotCategory;
  snapshot: SnapshotWithItems | null;
  availableDates: string[];
  selectedDate: string;
  onSelectDate: (category: SnapshotCategory, date: string) => void;
  onRefreshScope: (scope: JobScope) => void;
  refreshScope: JobScope;
  isRefreshing: boolean;
  languageFilter: string;
  onlyNew: boolean;
  onlyBookmarked?: boolean;
  preferAiZh: boolean;
  detailedMode?: boolean;
  alignHeader?: boolean;
  onSelectRepo: (fullName: string) => void;
  sundayMode?: 'sunday_monthly_rising' | 'sunday_global_top';
  onChangeSundayMode?: (mode: 'sunday_monthly_rising' | 'sunday_global_top') => void;
}

export function RankingPanel({
  panelIndex = 0,
  title,
  category,
  snapshot,
  availableDates,
  selectedDate,
  onSelectDate,
  onRefreshScope,
  refreshScope,
  isRefreshing,
  languageFilter,
  onlyNew,
  onlyBookmarked = false,
  preferAiZh,
  detailedMode = false,
  alignHeader = false,
  onSelectRepo,
  sundayMode,
  onChangeSundayMode,
}: RankingPanelProps) {
  const { isBookmarked } = useBookmarks();
  const meta = CATEGORY_META[category];
  const allItems = snapshot?.items ?? [];
  const newCount = allItems.filter((i) => i.prev_rank === null).length;
  const langCount = new Set(allItems.map((i) => i.repo.language).filter(Boolean)).size;
  const avgDelta =
    allItems.length > 0
      ? Math.round(allItems.reduce((sum, i) => sum + i.stars_delta, 0) / allItems.length)
      : 0;
  const isUniform = alignHeader && !detailedMode;

  const filteredItems = (snapshot?.items ?? []).filter((item) => {
    if (languageFilter !== 'ALL' && item.repo.language !== languageFilter) {
      return false;
    }
    if (onlyNew && item.prev_rank !== null) {
      return false;
    }
    if (onlyBookmarked && !isBookmarked(item.repo_full_name)) {
      return false;
    }
    return true;
  });

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: panelIndex * 0.05, ease: 'easeOut' }}
      className={
        alignHeader
          ? 'obsidian-panel relative flex min-w-0 flex-col overflow-hidden rounded-2xl xl:grid xl:row-span-2 xl:grid-rows-subgrid xl:gap-0'
          : 'obsidian-panel relative flex min-w-0 flex-col overflow-hidden rounded-2xl'
      }
    >
      {isRefreshing && (
        <BorderBeam
          size={140}
          cornerRadius={15}
          duration={6}
          borderWidth={1.25}
          colorFrom="#ffffff"
          colorTo="#10b981"
        />
      )}

      {/* Panel Header */}
      <div
        data-panel-header
        className="flex min-w-0 flex-col justify-between border-b border-white/[0.07] bg-white/[0.015] p-4"
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h2 className="text-sm font-bold tracking-tight text-zinc-50">{title}</h2>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)] tabular-nums">
                {snapshot ? (
                  <>
                    <span>
                      统计周期:{' '}
                      <strong className="font-medium text-zinc-300">
                        {snapshot.period_start === snapshot.period_end
                          ? snapshot.period_start
                          : `${snapshot.period_start} → ${snapshot.period_end}`}
                      </strong>
                    </span>
                    <span className={`rounded-md border px-1.5 py-0.5 text-[10px] ${meta.badgeColor}`}>
                      {snapshot.data_source === 'trending+api'
                        ? 'Trending + API'
                        : snapshot.data_source === 'api+delta'
                          ? 'API + 本地差分'
                          : 'GitHub Search'}
                    </span>
                  </>
                ) : (
                  <span>暂无快照，等待首次抓取</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {availableDates.length > 0 && (
                <Select
                  value={selectedDate || availableDates[0]}
                  onValueChange={(val) => onSelectDate(category, val)}
                >
                  <SelectTrigger
                    aria-label="选择历史日期"
                    className="h-7 gap-1.5 rounded-lg px-2 py-0 text-[11px] tabular-nums"
                  >
                    <Calendar className="h-3 w-3 shrink-0 text-zinc-400" />
                    <SelectValue placeholder="选择日期" />
                  </SelectTrigger>
                  <SelectContent align="end">
                    <SelectGroup>
                      <SelectLabel>历史快照 ({availableDates.length})</SelectLabel>
                      {availableDates.map((d, idx) => {
                        const [y, m, day] = d.split('-').map(Number);
                        const isSun = new Date(Date.UTC(y, m - 1, day)).getUTCDay() === 0;
                        return (
                          <SelectItem
                            key={d}
                            value={d}
                            badge={
                              idx === 0 ? (
                                <span className="rounded border border-emerald-500/25 bg-emerald-500/12 px-1 py-0 text-[9px] font-medium text-emerald-400">
                                  最新
                                </span>
                              ) : isSun ? (
                                <span className="rounded border border-amber-400/25 bg-amber-500/12 px-1 py-0 text-[9px] font-medium text-amber-300">
                                  周日
                                </span>
                              ) : undefined
                            }
                          >
                            {d}
                          </SelectItem>
                        );
                      })}
                    </SelectGroup>
                  </SelectContent>
                </Select>
              )}

              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    disabled={isRefreshing}
                    onClick={() => onRefreshScope(refreshScope)}
                    aria-label="仅刷新当前榜单"
                    className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-white/[0.12] bg-[#060609] text-zinc-400 transition hover:border-white/[0.24] hover:text-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </TooltipTrigger>
                <TooltipContent>仅刷新当前榜单</TooltipContent>
              </Tooltip>
            </div>
          </div>

          {/* Optional Sunday Dual-View Toggle or Equal-Height Lightweight Stats Bar */}
          {sundayMode && onChangeSundayMode ? (
            <div className="obsidian-subbar mt-3 grid h-[34px] grid-cols-2 gap-1 rounded-xl p-1">
              {(
                [
                  ['sunday_monthly_rising', '当月新锐/活跃 Top 10', 'text-amber-300'],
                  ['sunday_global_top', '全站总 Stars 快照', 'text-violet-300'],
                ] as const
              ).map(([modeId, modeLabel, activeColor]) => {
                const active = sundayMode === modeId;
                return (
                  <button
                    key={modeId}
                    type="button"
                    onClick={() => onChangeSundayMode(modeId)}
                    className={`relative cursor-pointer rounded-lg px-2 py-0.5 text-xs font-medium transition-colors ${
                      active ? activeColor : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sunday-mode-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className="absolute inset-0 rounded-lg border border-white/[0.12] bg-white/[0.07]"
                      />
                    )}
                    <span className="relative z-10">{modeLabel}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            alignHeader && (
              <div className="obsidian-subbar mt-3 flex h-[34px] items-center justify-between gap-2 rounded-xl px-3 text-[11px] tabular-nums">
                {snapshot ? (
                  <>
                    <span className="truncate text-zinc-500">
                      新上榜 <strong className="font-semibold text-violet-300">{newCount}</strong> 席 ·{' '}
                      <strong className="font-semibold text-zinc-300">{langCount}</strong> 种语言
                    </span>
                    <span
                      className={`shrink-0 font-semibold ${
                        category === 'daily_growth' ? 'text-emerald-400' : 'text-sky-400'
                      }`}
                    >
                      Top10 均增 +{formatCompactNumber(avgDelta)} ★
                    </span>
                  </>
                ) : (
                  <span className="text-zinc-500">正在汇总榜单统计...</span>
                )}
              </div>
            )
          )}
        </div>

        {snapshot?.summary_note && (
          <p className="mt-2.5 rounded-lg border border-white/[0.05] bg-black/40 px-2.5 py-1.5 text-[11px] text-zinc-400">
            {snapshot.summary_note}
          </p>
        )}
      </div>

      {/* Repo List */}
      <div className="min-w-0 flex-1 space-y-2.5 p-3.5">
        {!snapshot ? (
          Array.from({ length: 5 }).map((_, i) => (
            <div
              key={i}
              className={`${
                isUniform ? 'h-[146px]' : 'h-24'
              } animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.02]`}
            />
          ))
        ) : filteredItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/[0.12] bg-black/30 p-8 text-center text-xs text-zinc-500">
            当前筛选条件下无匹配仓库
          </div>
        ) : (
          filteredItems.map((item) => (
            <RepoRowCard
              key={`${snapshot.id}-${item.repo_full_name}`}
              item={item}
              preferAiZh={preferAiZh}
              detailedMode={detailedMode}
              uniformHeight={isUniform}
              onSelect={onSelectRepo}
            />
          ))
        )}
      </div>
    </motion.section>
  );
}
