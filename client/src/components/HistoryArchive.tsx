import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  Bookmark,
  Calendar,
  Code2,
  Download,
  ExternalLink,
  Search,
  Star,
  Trophy,
} from 'lucide-react';
import { motion } from 'motion/react';
import { BlurFade } from '@/components/ui/blur-fade';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useBookmarks } from '../hooks/useBookmarks';
import { api, CATEGORY_META, formatCompactNumber, LANGUAGE_COLORS } from '../lib/api';
import type {
  CompareResult,
  HistoryDatesResponse,
  HistorySearchItem,
  SnapshotCategory,
  SnapshotWithItems,
} from '../types';
import { RepoRowCard } from './RepoRowCard';

interface HistoryArchiveProps {
  languages: string[];
  onSelectRepo: (fullName: string) => void;
}

type ArchiveMode = 'timeline' | 'compare' | 'search';

const ARCHIVE_MODES: Array<{
  id: ArchiveMode;
  label: string;
  icon: typeof Calendar;
  activeText: string;
}> = [
  {
    id: 'timeline',
    label: '按日期回溯',
    icon: Calendar,
    activeText: 'text-sky-300',
  },
  {
    id: 'compare',
    label: '两日跨期对比 (Diff)',
    icon: ArrowLeftRight,
    activeText: 'text-emerald-300',
  },
  {
    id: 'search',
    label: '历史仓库检索与霸榜统计',
    icon: Search,
    activeText: 'text-amber-300',
  },
];

export function HistoryArchive({ languages, onSelectRepo }: HistoryArchiveProps) {
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const [mode, setMode] = useState<ArchiveMode>('timeline');
  const [category, setCategory] = useState<SnapshotCategory>('daily_growth');
  const [datesInfo, setDatesInfo] = useState<HistoryDatesResponse | null>(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [snapshot, setSnapshot] = useState<SnapshotWithItems | null>(null);
  const [loadingSnap, setLoadingSnap] = useState(false);

  // Compare state
  const [dateA, setDateA] = useState('');
  const [dateB, setDateB] = useState('');
  const [compareRes, setCompareRes] = useState<CompareResult | null>(null);
  const [loadingCompare, setLoadingCompare] = useState(false);

  // Search state
  const [searchQ, setSearchQ] = useState('');
  const [searchLang, setSearchLang] = useState('ALL');
  const [searchCat, setSearchCat] = useState<SnapshotCategory | ''>('');
  const [searchSort, setSearchSort] = useState<'appearances' | 'stars' | 'best_rank'>(
    'appearances',
  );
  const [searchResults, setSearchResults] = useState<HistorySearchItem[]>([]);
  const [loadingSearch, setLoadingSearch] = useState(false);

  useEffect(() => {
    void api.getHistoryDates().then((data) => {
      setDatesInfo(data);
    });
  }, []);

  const catDates = datesInfo?.byCategory[category] ?? [];

  useEffect(() => {
    if (catDates.length > 0) {
      if (!selectedDate || !catDates.includes(selectedDate)) {
        setSelectedDate(catDates[0]);
      }
      if (!dateB || !catDates.includes(dateB)) {
        setDateB(catDates[0]);
      }
      if (!dateA || !catDates.includes(dateA)) {
        setDateA(catDates[Math.min(1, catDates.length - 1)]);
      }
    } else {
      setSelectedDate('');
      setSnapshot(null);
    }
  }, [category, datesInfo]);

  useEffect(() => {
    if (mode !== 'timeline' || !selectedDate) return;
    setLoadingSnap(true);
    void api
      .getHistorySnapshot(category, selectedDate)
      .then((res) => setSnapshot(res.snapshot))
      .catch(() => setSnapshot(null))
      .finally(() => setLoadingSnap(false));
  }, [mode, category, selectedDate]);

  useEffect(() => {
    if (mode !== 'compare' || !dateA || !dateB) return;
    setLoadingCompare(true);
    void api
      .compareSnapshots(category, dateA, dateB)
      .then(setCompareRes)
      .catch(() => setCompareRes(null))
      .finally(() => setLoadingCompare(false));
  }, [mode, category, dateA, dateB]);

  useEffect(() => {
    if (mode !== 'search') return;
    setLoadingSearch(true);
    const timer = setTimeout(() => {
      void api
        .searchHistory({
          q: searchQ,
          language: searchLang,
          category: searchCat,
          sort: searchSort,
        })
        .then((res) => setSearchResults(res.items))
        .catch(() => setSearchResults([]))
        .finally(() => setLoadingSearch(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [mode, searchQ, searchLang, searchCat, searchSort]);

  // Group timeline dates by YYYY-MM
  const groupedDates = catDates.reduce<Record<string, string[]>>((acc, d) => {
    const ym = d.slice(0, 7);
    if (!acc[ym]) acc[ym] = [];
    acc[ym].push(d);
    return acc;
  }, {});

  return (
    <div className="space-y-4">
      {/* Obsidian Mode Switcher */}
      <div className="obsidian-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.075] bg-[#040406]/90 p-1">
          {ARCHIVE_MODES.map((m) => {
            const Icon = m.icon;
            const active = mode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMode(m.id)}
                className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                  active ? m.activeText : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="archive-mode-pill"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-lg border border-white/[0.13] bg-gradient-to-b from-zinc-800/95 to-zinc-900/95 shadow-sm"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">{m.label}</span>
              </button>
            );
          })}
        </div>

        {mode !== 'search' && (
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.07] bg-[#040406]/80 p-1">
            {(
              [
                'daily_growth',
                'mtd_growth',
                'sunday_monthly_rising',
                'sunday_global_top',
              ] as SnapshotCategory[]
            ).map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`relative cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="archive-cat-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-white/[0.14] bg-white/[0.08]"
                    />
                  )}
                  <span className="relative z-10">{CATEGORY_META[cat].shortTitle}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <BlurFade key={mode} duration={0.24} offset={6}>
        {/* Mode 1: Timeline Browser */}
        {mode === 'timeline' && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[260px_1fr]">
            <aside className="obsidian-panel rounded-2xl p-4">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">
                已存档历史日期 ({catDates.length})
              </h3>
              {catDates.length === 0 ? (
                <p className="mt-4 text-xs text-zinc-500">该榜单暂无历史快照</p>
              ) : (
                <div className="mt-3 max-h-[620px] space-y-4 overflow-y-auto pr-1">
                  {Object.entries(groupedDates).map(([ym, dates]) => (
                    <div key={ym}>
                      <div className="mb-1.5 text-[11px] font-semibold text-zinc-500">
                        {ym.replace('-', ' 年 ')} 月
                      </div>
                      <div className="space-y-1">
                        {dates.map((d) => {
                          const isSelected = selectedDate === d;
                          return (
                            <button
                              key={d}
                              type="button"
                              onClick={() => setSelectedDate(d)}
                              className={`flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-1.5 text-xs tabular-nums transition ${
                                isSelected
                                  ? 'border-white/[0.16] bg-white/[0.08] font-semibold text-white shadow-sm'
                                  : 'border-transparent text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200'
                              }`}
                            >
                              <span>{d}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>

            <div className="obsidian-panel rounded-2xl p-4">
              {loadingSnap ? (
                <div className="space-y-2.5">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.02]"
                    />
                  ))}
                </div>
              ) : snapshot ? (
                <div>
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.07] pb-3">
                    <div>
                      <h3 className="text-sm font-bold text-zinc-100">
                        {CATEGORY_META[category].title} · {snapshot.snapshot_date}
                      </h3>
                      <p className="mt-0.5 text-xs text-zinc-500 tabular-nums">
                        周期 {snapshot.period_start} ~ {snapshot.period_end} · 数据源:{' '}
                        {snapshot.data_source} · 触发: {snapshot.trigger_type}
                      </p>
                    </div>
                    <a
                      href={`/api/export?format=markdown&date=${snapshot.snapshot_date}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white"
                    >
                      <Download className="h-3.5 w-3.5 text-sky-400" />
                      导出当日 Markdown
                    </a>
                  </div>
                  <div className="space-y-2.5">
                    {snapshot.items.map((item) => (
                      <RepoRowCard
                        key={item.id}
                        item={item}
                        preferAiZh
                        detailedMode
                        onSelect={onSelectRepo}
                      />
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-10 text-center text-xs text-zinc-500">
                  请从左侧选择一个历史日期查看当时完整 Top 10 榜单快照
                </div>
              )}
            </div>
          </div>
        )}

        {/* Mode 2: Compare */}
        {mode === 'compare' && (
          <div className="obsidian-panel rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.07] pb-3 text-xs">
              <div className="flex items-center gap-2 text-zinc-400">
                <span>基准日 (A):</span>
                <Select value={dateA} onValueChange={setDateA}>
                  <SelectTrigger
                    aria-label="选择基准日 (A)"
                    className="h-8 min-w-[136px] tabular-nums"
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <SelectValue placeholder="选择日期" />
                  </SelectTrigger>
                  <SelectContent align="start">
                    <SelectGroup>
                      <SelectLabel>基准快照 ({catDates.length})</SelectLabel>
                      {catDates.map((d, idx) => {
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
              </div>
              <ArrowLeftRight className="h-4 w-4 text-zinc-500" />
              <div className="flex items-center gap-2 text-zinc-400">
                <span>对比日 (B):</span>
                <Select value={dateB} onValueChange={setDateB}>
                  <SelectTrigger
                    aria-label="选择对比日 (B)"
                    className="h-8 min-w-[136px] tabular-nums"
                  >
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                    <SelectValue placeholder="选择日期" />
                  </SelectTrigger>
                  <SelectContent align="start">
                    <SelectGroup>
                      <SelectLabel>对比快照 ({catDates.length})</SelectLabel>
                      {catDates.map((d, idx) => {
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
              </div>
            </div>

            {loadingCompare ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                正在计算两日榜单差异...
              </div>
            ) : compareRes ? (
              <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
                {/* Entered */}
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/[0.04] p-3.5">
                  <h4 className="mb-2.5 text-xs font-bold text-emerald-400">
                    新入榜 (+{compareRes.entered.length})
                  </h4>
                  <div className="space-y-2">
                    {compareRes.entered.length === 0 ? (
                      <p className="text-xs text-zinc-500">无新入榜仓库</p>
                    ) : (
                      compareRes.entered.map((it) => (
                        <div
                          key={it.repo_full_name}
                          onClick={() => onSelectRepo(it.repo_full_name)}
                          className="cursor-pointer rounded-lg border border-white/[0.08] bg-[#09090d]/90 p-2.5 text-xs transition hover:border-emerald-400/35 hover:bg-[#111117]"
                        >
                          <div className="flex items-center justify-between font-semibold text-zinc-100">
                            <span className="truncate">
                              #{it.rankB} {it.repo_full_name}
                            </span>
                            <span className="text-emerald-400 tabular-nums">
                              +{formatCompactNumber(it.deltaB ?? 0)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Stayed */}
                <div className="rounded-xl border border-sky-500/20 bg-sky-500/[0.04] p-3.5">
                  <h4 className="mb-2.5 text-xs font-bold text-sky-400">
                    持续霸榜 ({compareRes.stayed.length})
                  </h4>
                  <div className="space-y-2">
                    {compareRes.stayed.length === 0 ? (
                      <p className="text-xs text-zinc-500">无重叠仓库</p>
                    ) : (
                      compareRes.stayed.map((it) => (
                        <div
                          key={it.repo_full_name}
                          onClick={() => onSelectRepo(it.repo_full_name)}
                          className="cursor-pointer rounded-lg border border-white/[0.08] bg-[#09090d]/90 p-2.5 text-xs transition hover:border-sky-400/35 hover:bg-[#111117]"
                        >
                          <div className="flex items-center justify-between gap-2 font-semibold text-zinc-100">
                            <span className="truncate">{it.repo_full_name}</span>
                            <span className="shrink-0 tabular-nums text-zinc-400">
                              #{it.rankA} → #{it.rankB}
                              {it.rankDiff !== null && it.rankDiff !== 0 && (
                                <span
                                  className={`ml-1 ${
                                    it.rankDiff > 0 ? 'text-emerald-400' : 'text-rose-400'
                                  }`}
                                >
                                  ({it.rankDiff > 0 ? `+${it.rankDiff}` : it.rankDiff})
                                </span>
                              )}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Dropped */}
                <div className="rounded-xl border border-rose-500/20 bg-rose-500/[0.04] p-3.5">
                  <h4 className="mb-2.5 text-xs font-bold text-rose-400">
                    跌出 Top 10 (-{compareRes.dropped.length})
                  </h4>
                  <div className="space-y-2">
                    {compareRes.dropped.length === 0 ? (
                      <p className="text-xs text-zinc-500">无跌出仓库</p>
                    ) : (
                      compareRes.dropped.map((it) => (
                        <div
                          key={it.repo_full_name}
                          onClick={() => onSelectRepo(it.repo_full_name)}
                          className="cursor-pointer rounded-lg border border-white/[0.08] bg-[#09090d]/90 p-2.5 text-xs transition hover:border-rose-400/35 hover:bg-[#111117]"
                        >
                          <div className="flex items-center justify-between text-zinc-300">
                            <span className="truncate">
                              原 #{it.rankA} {it.repo_full_name}
                            </span>
                            <span className="tabular-nums text-zinc-500">
                              ★ {formatCompactNumber(it.starsA ?? 0)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Mode 3: Historical Repo Search */}
        {mode === 'search' && (
          <div className="obsidian-panel rounded-2xl p-4">
            <div className="flex flex-wrap items-center gap-3 border-b border-white/[0.07] pb-3 text-xs">
              <div className="relative min-w-[220px] flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                <input
                  type="text"
                  placeholder="搜索历史曾上榜的仓库名、简介或 Topic..."
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  className="w-full rounded-lg border border-white/[0.12] bg-[#07070a] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 transition focus:border-white/[0.28] focus:outline-none"
                />
              </div>

              <Select value={searchLang} onValueChange={setSearchLang}>
                <SelectTrigger
                  aria-label="按编程语言筛选历史记录"
                  className="h-8 min-w-[124px] rounded-lg px-2.5 py-0 text-xs"
                >
                  <SelectValue placeholder="全部语言" />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectGroup>
                    <SelectLabel>编程语言筛选</SelectLabel>
                    <SelectItem value="ALL">
                      <span className="inline-flex items-center gap-1.5">
                        <Code2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
                        <span>全部语言</span>
                      </span>
                    </SelectItem>
                    {languages.filter(Boolean).length > 0 && <SelectSeparator />}
                    {languages.filter(Boolean).map((l) => (
                      <SelectItem key={l} value={l}>
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className="h-2 w-2 shrink-0 rounded-full"
                            style={{ backgroundColor: LANGUAGE_COLORS[l] || '#a1a1aa' }}
                          />
                          <span>{l}</span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select
                value={searchCat || 'ALL'}
                onValueChange={(val) =>
                  setSearchCat(val === 'ALL' ? '' : (val as SnapshotCategory))
                }
              >
                <SelectTrigger
                  aria-label="按榜单筛选"
                  className="h-8 min-w-[124px] rounded-lg px-2.5 py-0 text-xs"
                >
                  <SelectValue placeholder="全部榜单" />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectGroup>
                    <SelectLabel>榜单范围</SelectLabel>
                    <SelectItem value="ALL">全部榜单</SelectItem>
                    <SelectSeparator />
                    <SelectItem value="daily_growth">昨日增长榜</SelectItem>
                    <SelectItem value="mtd_growth">本月至今榜</SelectItem>
                    <SelectItem value="sunday_monthly_rising">当月新锐榜</SelectItem>
                    <SelectItem value="sunday_global_top">全站总 Stars 榜</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>

              <Select
                value={searchSort}
                onValueChange={(val) =>
                  setSearchSort(val as 'appearances' | 'stars' | 'best_rank')
                }
              >
                <SelectTrigger
                  aria-label="排序方式"
                  className="h-8 min-w-[138px] rounded-lg px-2.5 py-0 text-xs"
                >
                  <SelectValue placeholder="排序方式" />
                </SelectTrigger>
                <SelectContent align="end">
                  <SelectGroup>
                    <SelectLabel>排序维度</SelectLabel>
                    <SelectItem value="appearances">按累计上榜次数</SelectItem>
                    <SelectItem value="best_rank">按历史最高排名</SelectItem>
                    <SelectItem value="stars">按最新总 Stars</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>

            <div className="mt-3 overflow-x-auto">
              {loadingSearch ? (
                <div className="p-8 text-center text-xs text-zinc-500">检索中...</div>
              ) : searchResults.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  暂无符合条件的历史仓库记录
                </div>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/[0.07] text-zinc-500">
                      <th className="py-2 pr-3 font-medium">仓库与功能介绍</th>
                      <th className="px-3 py-2 font-medium">语言</th>
                      <th className="px-3 py-2 font-medium">累计上榜</th>
                      <th className="px-3 py-2 font-medium">历史最佳</th>
                      <th className="px-3 py-2 font-medium">最新 Stars</th>
                      <th className="pl-3 py-2 font-medium">最近上榜</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.05]">
                    {searchResults.map((row) => (
                      <tr
                        key={row.repo.full_name}
                        onClick={() => onSelectRepo(row.repo.full_name)}
                        className="cursor-pointer transition hover:bg-white/[0.035]"
                      >
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2 font-semibold text-zinc-100">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleBookmark(row.repo, row.repo.stars_latest);
                              }}
                              title={isBookmarked(row.repo.full_name) ? '取消收藏' : '加入本机收藏'}
                              className={`cursor-pointer rounded p-0.5 transition ${
                                isBookmarked(row.repo.full_name)
                                  ? 'text-amber-400 hover:bg-amber-500/15'
                                  : 'text-zinc-600 hover:text-amber-300'
                              }`}
                            >
                              <Bookmark
                                className={`h-3.5 w-3.5 ${
                                  isBookmarked(row.repo.full_name) ? 'fill-amber-400/30' : ''
                                }`}
                              />
                            </button>
                            <span>{row.repo.full_name}</span>
                            <a
                              href={row.repo.html_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="text-zinc-500 hover:text-emerald-400"
                            >
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                          <p className="mt-0.5 line-clamp-1 max-w-xl text-[11px] text-zinc-400">
                            {row.repo.ai_summary_zh || row.repo.description || '暂无简介'}
                          </p>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-zinc-400">
                          {row.repo.language || '-'}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums">
                          <span className="inline-flex items-center gap-1 rounded border border-sky-400/20 bg-sky-500/12 px-2 py-0.5 font-semibold text-sky-300">
                            {row.appearances_count} 次 ({row.distinct_days} 天)
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-amber-300 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Trophy className="h-3 w-3" />#{row.best_rank}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-zinc-100 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Star className="h-3 w-3 text-amber-400" />
                            {formatCompactNumber(row.repo.stars_latest)}
                          </span>
                        </td>
                        <td className="whitespace-nowrap py-2.5 pl-3 text-zinc-500 tabular-nums">
                          {row.last_seen_date}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </BlurFade>
    </div>
  );
}
