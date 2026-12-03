import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Bookmark,
  ChevronDown,
  Clock,
  Download,
  Flame,
  History,
  RefreshCw,
  ScrollText,
  Settings,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ShimmerButton } from '@/components/ui/shimmer-button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useBookmarks } from '../hooks/useBookmarks';
import type { SseConnectionStatus } from '../hooks/useLiveEvents';
import { formatCountdown } from '../lib/api';
import type { JobProgressState, JobScope, SchedulerStatus } from '../types';

export type MainViewTab = 'live' | 'bookmarks' | 'history' | 'logs';

interface HeaderBarProps {
  activeTab: MainViewTab;
  onTabChange: (tab: MainViewTab) => void;
  sseStatus: SseConnectionStatus;
  jobState: JobProgressState;
  scheduler: SchedulerStatus | null;
  onRunJob: (scope: JobScope) => void;
  onOpenSettings: () => void;
}

const NAV_TABS: Array<{
  id: MainViewTab;
  label: string;
  icon: typeof Activity;
  iconActiveClass: string;
}> = [
  {
    id: 'live',
    label: '实时面板',
    icon: Activity,
    iconActiveClass: 'text-emerald-400',
  },
  {
    id: 'bookmarks',
    label: '我的收藏',
    icon: Bookmark,
    iconActiveClass: 'text-amber-400',
  },
  {
    id: 'history',
    label: '历史归档',
    icon: History,
    iconActiveClass: 'text-sky-400',
  },
  {
    id: 'logs',
    label: '运行日志',
    icon: ScrollText,
    iconActiveClass: 'text-amber-400',
  },
];

export function HeaderBar({
  activeTab,
  onTabChange,
  sseStatus,
  jobState,
  scheduler,
  onRunJob,
  onOpenSettings,
}: HeaderBarProps) {
  const { bookmarks } = useBookmarks();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [menuOpen, setMenuOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, []);

  const nextDaily = formatCountdown(scheduler?.nextDailyRun ?? null, nowMs);
  const nextSunday = formatCountdown(scheduler?.nextSundayRun ?? null, nowMs);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.075] bg-[#050507]/78 backdrop-blur-2xl shadow-[0_8px_32px_rgba(0,0,0,0.65)]">
      <div className="mx-auto flex max-w-[1640px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Obsidian Brand Emblem + SSE Status + Countdowns */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-white/[0.16] bg-gradient-to-b from-zinc-800/90 via-zinc-900 to-black text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_4px_16px_rgba(0,0,0,0.8)]">
              <Flame className="h-4.5 w-4.5 text-zinc-100 drop-shadow-[0_0_8px_rgba(255,255,255,0.45)]" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="bg-gradient-to-b from-white to-zinc-300 bg-clip-text text-base font-bold tracking-tight text-transparent">
                  GitHot Radar
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium backdrop-blur-md ${
                    jobState.running
                      ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                      : sseStatus === 'connected'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                        : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <span className="relative flex h-2 w-2">
                    {(sseStatus === 'connected' || jobState.running) && (
                      <span
                        className={`live-ping absolute inline-flex h-full w-full rounded-full ${
                          jobState.running ? 'bg-amber-400' : 'bg-emerald-400'
                        }`}
                      />
                    )}
                    <span
                      className={`relative inline-flex h-2 w-2 rounded-full ${
                        jobState.running
                          ? 'bg-amber-400'
                          : sseStatus === 'connected'
                            ? 'bg-emerald-400'
                            : 'bg-rose-400'
                      }`}
                    />
                  </span>
                  {jobState.running
                    ? '检索中'
                    : sseStatus === 'connected'
                      ? '实时在线 SSE'
                      : '重连中'}
                </span>
              </div>
              <div className="mt-0.5 flex items-center gap-3 text-[11px] text-[var(--text-muted)] tabular-nums">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-zinc-400" />
                  下次增长榜:{' '}
                  <strong className="font-medium text-zinc-300">{nextDaily}</strong>
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3 text-zinc-400" />
                  下次总榜:{' '}
                  <strong className="font-medium text-zinc-300">{nextSunday}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Main Navigation Tabs with Spring Sliding Pill */}
          <nav className="ml-0 flex items-center gap-1 rounded-xl border border-white/[0.075] bg-[#030304]/90 p-1 shadow-inner sm:ml-4">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onTabChange(tab.id)}
                  className={`relative inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    isActive
                      ? 'text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {isActive && (
                    <motion.span
                      layoutId="header-nav-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-lg border border-white/[0.13] bg-gradient-to-b from-zinc-800/95 to-zinc-900/95 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_2px_8px_rgba(0,0,0,0.5)]"
                    />
                  )}
                  <Icon
                    className={`relative z-10 h-3.5 w-3.5 transition-colors ${
                      isActive ? tab.iconActiveClass : 'text-zinc-500'
                    }`}
                  />
                  <span className="relative z-10">{tab.label}</span>
                  {tab.id === 'bookmarks' && bookmarks.length > 0 && (
                    <span className="relative z-10 rounded-full border border-amber-400/30 bg-amber-500/15 px-1.5 py-0 text-[10px] font-semibold tabular-nums text-amber-300">
                      {bookmarks.length}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right: Actions */}
        <div className="flex items-center gap-2">
          {/* Split Trigger Metallic Shimmer Button */}
          <div className="relative flex items-center" ref={menuRef}>
            <ShimmerButton
              type="button"
              disabled={jobState.running}
              onClick={() => onRunJob('all')}
              shimmerColor="#ffffff"
              shimmerSize="1px"
              shimmerDuration="2.8s"
              borderRadius="10px 0 0 10px"
              background="rgba(14, 14, 18, 0.96)"
              className="h-8 gap-1.5 border-white/[0.16] px-3.5 py-0 text-xs font-semibold text-zinc-100 hover:text-white disabled:cursor-not-allowed disabled:opacity-55"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-emerald-400 ${
                  jobState.running ? 'animate-spin' : ''
                }`}
              />
              <span>{jobState.running ? '正在检索...' : '立即检索'}</span>
            </ShimmerButton>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  disabled={jobState.running}
                  onClick={() => setMenuOpen((o) => !o)}
                  aria-label="选择检索范围"
                  className="inline-flex h-8 cursor-pointer items-center justify-center rounded-r-[10px] border border-l-0 border-white/[0.16] bg-[#0e0e12] px-2 text-zinc-300 shadow-[inset_0_-6px_10px_#ffffff12] transition hover:bg-[#14141a] hover:text-white hover:shadow-[inset_0_-6px_10px_#ffffff24] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent>按榜单范围定向检索</TooltipContent>
            </Tooltip>

            <AnimatePresence>
              {menuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="absolute right-0 top-full z-50 mt-1.5 w-52 rounded-xl border border-white/[0.12] bg-[#0b0b0f]/96 p-1 shadow-[0_16px_48px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
                >
                  {(
                    [
                      ['all', '全量检索（全部 4 榜）'],
                      ['daily_growth', '仅检索 · 昨日增长榜'],
                      ['mtd_growth', '仅检索 · 当月至今榜'],
                      ['sunday', '仅检索 · 当月整体双榜'],
                    ] as Array<[JobScope, string]>
                  ).map(([scope, label]) => (
                    <button
                      key={scope}
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        onRunJob(scope);
                      }}
                      className="w-full cursor-pointer rounded-lg px-3 py-2 text-left text-xs text-zinc-200 transition hover:bg-white/[0.07] hover:text-white"
                    >
                      {label}
                    </button>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Export Digest Dropdown */}
          <div className="relative" ref={exportRef}>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setExportOpen((o) => !o)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/[0.12] bg-[#0d0d11]/90 px-3 text-xs font-medium text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition hover:border-white/[0.22] hover:bg-white/[0.06] hover:text-white"
                >
                  <Download className="h-3.5 w-3.5 text-zinc-400" />
                  导出日报
                </button>
              </TooltipTrigger>
              <TooltipContent>导出 Markdown 或完整 JSON 快照</TooltipContent>
            </Tooltip>

            <AnimatePresence>
              {exportOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -6, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -4, scale: 0.98 }}
                  transition={{ duration: 0.15, ease: 'easeOut' }}
                  className="absolute right-0 top-full z-50 mt-1.5 w-48 rounded-xl border border-white/[0.12] bg-[#0b0b0f]/96 p-1 shadow-[0_16px_48px_rgba(0,0,0,0.85)] backdrop-blur-2xl"
                >
                  <a
                    href="/api/export?format=markdown"
                    onClick={() => setExportOpen(false)}
                    className="block rounded-lg px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/[0.07] hover:text-white"
                  >
                    下载 Markdown 日报 (.md)
                  </a>
                  <a
                    href="/api/export?format=json"
                    onClick={() => setExportOpen(false)}
                    className="block rounded-lg px-3 py-2 text-xs text-zinc-200 transition hover:bg-white/[0.07] hover:text-white"
                  >
                    下载完整 JSON 快照
                  </a>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={onOpenSettings}
                className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[10px] border border-white/[0.12] bg-[#0d0d11]/90 px-3 text-xs font-medium text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition hover:border-white/[0.22] hover:bg-white/[0.06] hover:text-white"
              >
                <Settings className="h-3.5 w-3.5 text-zinc-400" />
                设置
              </button>
            </TooltipTrigger>
            <TooltipContent>配置 GitHub Token、代理、定时任务与 AI 速览</TooltipContent>
          </Tooltip>
        </div>
      </div>

      {/* Live SSE Job Progress Banner */}
      <AnimatePresence>
        {jobState.running && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-white/[0.08] bg-white/[0.02] px-4 py-2 sm:px-6"
          >
            <div className="mx-auto flex max-w-[1640px] items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-zinc-200">
                <RefreshCw className="h-3.5 w-3.5 animate-spin text-emerald-400" />
                <span className="font-medium">{jobState.message}</span>
              </div>
              <div className="flex items-center gap-3">
                <div className="h-1.5 w-40 overflow-hidden rounded-full bg-white/[0.06] sm:w-56">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-zinc-200 via-emerald-400 to-sky-400 shadow-[0_0_12px_rgba(16,185,129,0.5)] transition-all duration-300"
                    style={{ width: `${Math.max(8, jobState.percent)}%` }}
                  />
                </div>
                <span className="w-9 text-right font-mono text-xs tabular-nums text-zinc-300">
                  {jobState.percent}%
                </span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
