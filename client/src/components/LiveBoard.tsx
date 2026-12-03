import { useState } from 'react';
import { Bookmark, Code2, Columns3, Flame, LayoutList, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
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
import { CATEGORY_META, LANGUAGE_COLORS } from '../lib/api';
import type { JobScope, SnapshotCategory, SnapshotWithItems } from '../types';
import { RankingPanel } from './RankingPanel';

interface LiveBoardProps {
  snapshots: Record<SnapshotCategory, SnapshotWithItems | null>;
  datesByCategory: Record<SnapshotCategory, string[]>;
  selectedDates: Partial<Record<SnapshotCategory, string>>;
  onSelectDate: (category: SnapshotCategory, date: string) => void;
  languages: string[];
  isRunning: boolean;
  onRefreshScope: (scope: JobScope) => void;
  onSelectRepo: (fullName: string) => void;
}

export function LiveBoard({
  snapshots,
  datesByCategory,
  selectedDates,
  onSelectDate,
  languages,
  isRunning,
  onRefreshScope,
  onSelectRepo,
}: LiveBoardProps) {
  const { bookmarks } = useBookmarks();
  const [layoutMode, setLayoutMode] = useState<'overview' | 'focus'>('overview');
  const [focusCategory, setFocusCategory] = useState<SnapshotCategory>('daily_growth');
  const [sundayMode, setSundayMode] = useState<'sunday_monthly_rising' | 'sunday_global_top'>(
    'sunday_monthly_rising',
  );
  const [languageFilter, setLanguageFilter] = useState('ALL');
  const [onlyNew, setOnlyNew] = useState(false);
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);
  const [preferAiZh, setPreferAiZh] = useState(true);

  return (
    <div className="space-y-4">
      {/* Obsidian Filter & Layout Toolbar */}
      <div className="obsidian-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-white/[0.075] bg-[#040406]/90 p-1">
            {(
              [
                ['overview', '三榜全景', Columns3],
                ['focus', '单榜专注', LayoutList],
              ] as const
            ).map(([id, label, Icon]) => {
              const active = layoutMode === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setLayoutMode(id)}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="live-layout-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-white/[0.12] bg-gradient-to-b from-zinc-800/95 to-zinc-900/95 shadow-sm"
                    />
                  )}
                  <Icon className="relative z-10 h-3.5 w-3.5" />
                  <span className="relative z-10">{label}</span>
                </button>
              );
            })}
          </div>

          {layoutMode === 'focus' && (
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-white/[0.07] bg-[#040406]/80 p-1">
              {(
                [
                  'daily_growth',
                  'mtd_growth',
                  'sunday_monthly_rising',
                  'sunday_global_top',
                ] as SnapshotCategory[]
              ).map((cat) => {
                const active = focusCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFocusCategory(cat)}
                    className={`relative cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="focus-category-pill"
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

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5 text-zinc-400">
            <span>语言:</span>
            <Select value={languageFilter} onValueChange={setLanguageFilter}>
              <SelectTrigger
                aria-label="按编程语言筛选"
                className="h-7 min-w-[118px] rounded-lg px-2.5 py-0 text-xs"
              >
                <SelectValue placeholder="全部语言" />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectGroup>
                  <SelectLabel>编程语言筛选</SelectLabel>
                  <SelectItem value="ALL">
                    <span className="inline-flex items-center gap-1.5">
                      <Code2 className="h-3 w-3 shrink-0 text-zinc-400" />
                      <span>全部语言</span>
                    </span>
                  </SelectItem>
                  {languages.filter(Boolean).length > 0 && <SelectSeparator />}
                  {languages.filter(Boolean).map((lang) => (
                    <SelectItem key={lang} value={lang}>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: LANGUAGE_COLORS[lang] || '#a1a1aa' }}
                        />
                        <span>{lang}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </div>

          <button
            type="button"
            onClick={() => setOnlyNew((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              onlyNew
                ? 'border-violet-400/40 bg-violet-500/15 text-violet-300 shadow-[0_0_14px_rgba(168,85,247,0.18)]'
                : 'border-white/[0.09] bg-[#07070a]/80 text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
            }`}
          >
            <Flame className={`h-3 w-3 ${onlyNew ? 'text-violet-300' : 'text-zinc-500'}`} />
            仅看 NEW 新上榜
          </button>

          <button
            type="button"
            onClick={() => setOnlyBookmarked((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              onlyBookmarked
                ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 shadow-[0_0_14px_rgba(251,191,36,0.18)]'
                : 'border-white/[0.09] bg-[#07070a]/80 text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
            }`}
          >
            <Bookmark
              className={`h-3 w-3 ${
                onlyBookmarked ? 'fill-amber-400/30 text-amber-300' : 'text-zinc-500'
              }`}
            />
            仅看已收藏{bookmarks.length > 0 ? ` (${bookmarks.length})` : ''}
          </button>

          <button
            type="button"
            onClick={() => setPreferAiZh((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              preferAiZh
                ? 'border-sky-400/35 bg-sky-500/12 text-sky-300 shadow-[0_0_14px_rgba(56,189,248,0.15)]'
                : 'border-white/[0.09] bg-[#07070a]/80 text-zinc-400 hover:border-white/[0.18] hover:text-zinc-200'
            }`}
          >
            <Sparkles className={`h-3 w-3 ${preferAiZh ? 'text-sky-400' : 'text-zinc-500'}`} />
            优先 AI 中文速览
          </button>
        </div>
      </div>

      {/* Board Content — Preserves 3-Column Subgrid Alignment */}
      {layoutMode === 'overview' ? (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-[repeat(3,minmax(0,1fr))] xl:grid-rows-[auto_1fr] xl:gap-x-4 xl:gap-y-0">
          <RankingPanel
            panelIndex={0}
            title="🔥 昨日 Star 增长热度 Top 10"
            category="daily_growth"
            snapshot={snapshots.daily_growth}
            availableDates={datesByCategory.daily_growth ?? []}
            selectedDate={selectedDates.daily_growth ?? ''}
            onSelectDate={onSelectDate}
            onRefreshScope={onRefreshScope}
            refreshScope="daily_growth"
            isRefreshing={isRunning}
            languageFilter={languageFilter}
            onlyNew={onlyNew}
            onlyBookmarked={onlyBookmarked}
            preferAiZh={preferAiZh}
            alignHeader
            onSelectRepo={onSelectRepo}
          />
          <RankingPanel
            panelIndex={1}
            title="📈 当月 1 号截至现在增长 Top 10"
            category="mtd_growth"
            snapshot={snapshots.mtd_growth}
            availableDates={datesByCategory.mtd_growth ?? []}
            selectedDate={selectedDates.mtd_growth ?? ''}
            onSelectDate={onSelectDate}
            onRefreshScope={onRefreshScope}
            refreshScope="mtd_growth"
            isRefreshing={isRunning}
            languageFilter={languageFilter}
            onlyNew={onlyNew}
            onlyBookmarked={onlyBookmarked}
            preferAiZh={preferAiZh}
            alignHeader
            onSelectRepo={onSelectRepo}
          />
          <RankingPanel
            panelIndex={2}
            title="🏆 当月整体 Stars 排名 Top 10"
            category={sundayMode}
            snapshot={snapshots[sundayMode]}
            availableDates={datesByCategory[sundayMode] ?? []}
            selectedDate={selectedDates[sundayMode] ?? ''}
            onSelectDate={onSelectDate}
            onRefreshScope={onRefreshScope}
            refreshScope="sunday"
            isRefreshing={isRunning}
            languageFilter={languageFilter}
            onlyNew={onlyNew}
            onlyBookmarked={onlyBookmarked}
            preferAiZh={preferAiZh}
            alignHeader
            onSelectRepo={onSelectRepo}
            sundayMode={sundayMode}
            onChangeSundayMode={setSundayMode}
          />
        </div>
      ) : (
        <RankingPanel
          panelIndex={0}
          title={CATEGORY_META[focusCategory].title}
          category={focusCategory}
          snapshot={snapshots[focusCategory]}
          availableDates={datesByCategory[focusCategory] ?? []}
          selectedDate={selectedDates[focusCategory] ?? ''}
          onSelectDate={onSelectDate}
          onRefreshScope={onRefreshScope}
          refreshScope={
            focusCategory === 'daily_growth'
              ? 'daily_growth'
              : focusCategory === 'mtd_growth'
                ? 'mtd_growth'
                : 'sunday'
          }
          isRefreshing={isRunning}
          languageFilter={languageFilter}
          onlyNew={onlyNew}
          onlyBookmarked={onlyBookmarked}
          preferAiZh={preferAiZh}
          detailedMode
          onSelectRepo={onSelectRepo}
        />
      )}
    </div>
  );
}
