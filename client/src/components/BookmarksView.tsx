import { useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  Code2,
  Download,
  ExternalLink,
  FileJson,
  GitFork,
  Globe,
  HardDrive,
  PenLine,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  TrendingUp,
  Upload,
} from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { AnimatedShinyText } from '@/components/ui/animated-shiny-text';
import { MagicCard } from '@/components/ui/magic-card';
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
import { formatCompactNumber, LANGUAGE_COLORS } from '../lib/api';
import type { BookmarkedRepo, RepositoryRecord } from '../types';

interface BookmarksViewProps {
  onSelectRepo: (fullName: string) => void;
  onGoLive: () => void;
}

type SortKey = 'recent' | 'gain' | 'stars';

function toRepoRecord(b: BookmarkedRepo): RepositoryRecord {
  return {
    full_name: b.full_name,
    owner_login: b.owner_login,
    owner_avatar: b.owner_avatar,
    name: b.name,
    html_url: b.html_url,
    homepage: b.homepage,
    description: b.description,
    readme_excerpt: b.readme_excerpt,
    ai_summary_zh: b.ai_summary_zh,
    ai_summary_source_hash: null,
    language: b.language,
    topics: b.topics,
    license_name: b.license_name,
    created_at: null,
    pushed_at: null,
    stars_latest: b.stars_latest,
    forks_latest: b.forks_latest,
    open_issues_latest: 0,
    updated_at: b.updated_at,
  };
}

export function BookmarksView({ onSelectRepo, onGoLive }: BookmarksViewProps) {
  const {
    bookmarks,
    toggleBookmark,
    updateNote,
    refreshBookmarksFromApi,
    exportMarkdown,
    exportJson,
    importJson,
  } = useBookmarks();

  const [searchQ, setSearchQ] = useState('');
  const [langFilter, setLangFilter] = useState('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('recent');
  const [syncing, setSyncing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const languages = useMemo(() => {
    const set = new Set<string>();
    bookmarks.forEach((b) => {
      if (b.language) set.add(b.language);
    });
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [bookmarks]);

  const totalGain = useMemo(
    () =>
      bookmarks.reduce(
        (sum, b) => sum + Math.max(0, b.stars_latest - b.stars_at_bookmark),
        0,
      ),
    [bookmarks],
  );

  const filtered = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    const list = bookmarks.filter((b) => {
      if (langFilter !== 'ALL' && b.language !== langFilter) return false;
      if (!q) return true;
      return (
        b.full_name.toLowerCase().includes(q) ||
        (b.description ?? '').toLowerCase().includes(q) ||
        (b.ai_summary_zh ?? '').toLowerCase().includes(q) ||
        b.note.toLowerCase().includes(q) ||
        b.topics.some((t) => t.toLowerCase().includes(q))
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'gain') {
        const gainA = a.stars_latest - a.stars_at_bookmark;
        const gainB = b.stars_latest - b.stars_at_bookmark;
        return gainB - gainA || b.stars_latest - a.stars_latest;
      }
      if (sortBy === 'stars') {
        return b.stars_latest - a.stars_latest;
      }
      return b.bookmarked_at.localeCompare(a.bookmarked_at);
    });
  }, [bookmarks, langFilter, searchQ, sortBy]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      const res = await refreshBookmarksFromApi();
      toast.success(
        res.updated > 0
          ? `已同步更新 ${res.updated} 个收藏仓库的最新数据`
          : '收藏仓库已是最新数据',
      );
    } catch {
      toast.error('同步最新数据失败');
    } finally {
      setSyncing(false);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const res = await importJson(file);
      toast.success(`导入完成：新增 ${res.added} 个，合并更新 ${res.updated} 个收藏`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入 JSON 失败');
    }
  };

  return (
    <div className="space-y-4">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/json,.json"
        onChange={handleImportFile}
        className="hidden"
      />

      {/* Top Summary & Backup Action Bar */}
      <div className="obsidian-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3.5">
        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-100">
            <Bookmark className="h-4 w-4 fill-amber-400/35 text-amber-400" />
            已收藏 <strong className="tabular-nums text-amber-300">{bookmarks.length}</strong> 个仓库
          </span>
          <span className="text-zinc-600">·</span>
          <span className="text-zinc-400 tabular-nums">
            覆盖 <strong className="text-zinc-200">{languages.length}</strong> 种语言
          </span>
          <span className="text-zinc-600">·</span>
          <span className="inline-flex items-center gap-1 text-emerald-400 tabular-nums">
            <TrendingUp className="h-3.5 w-3.5" />
            收藏至今累计增长 <strong>+{formatCompactNumber(totalGain)} ★</strong>
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[11px] text-zinc-400">
            <HardDrive className="h-3 w-3 text-zinc-500" />
            仅保存在当前电脑浏览器
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={syncing || bookmarks.length === 0}
            onClick={handleSync}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? '同步中...' : '同步最新数据'}
          </button>

          <button
            type="button"
            disabled={bookmarks.length === 0}
            onClick={exportMarkdown}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Download className="h-3.5 w-3.5 text-sky-400" />
            导出 Markdown
          </button>

          <button
            type="button"
            disabled={bookmarks.length === 0}
            onClick={exportJson}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-45"
          >
            <FileJson className="h-3.5 w-3.5 text-amber-400" />
            备份 JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-2.5 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-white/[0.24] hover:bg-white/[0.06] hover:text-white"
          >
            <Upload className="h-3.5 w-3.5 text-violet-400" />
            导入 JSON
          </button>
        </div>
      </div>

      {/* Empty State */}
      {bookmarks.length === 0 ? (
        <div className="obsidian-panel flex flex-col items-center justify-center rounded-2xl px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-amber-400/25 bg-amber-500/10 text-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.12)]">
            <Bookmark className="h-6 w-6" />
          </div>
          <h3 className="mt-4 text-sm font-bold text-zinc-100">还没有收藏任何 GitHub 仓库</h3>
          <p className="mt-1.5 max-w-md text-xs leading-relaxed text-zinc-400">
            无需登录账号，点击任意仓库卡片右上角的书签图标即可将其收藏到当前电脑浏览器，支持随时写备注、追踪收藏后的 Star 涨幅，以及导出 Markdown / JSON 备份。
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoLive}
              className="cursor-pointer rounded-lg border border-white/[0.16] bg-white/[0.08] px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/[0.14]"
            >
              前往实时面板挑选
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#08080b] px-4 py-2 text-xs font-medium text-zinc-300 transition hover:border-white/[0.24] hover:text-white"
            >
              <Upload className="h-3.5 w-3.5 text-violet-400" />
              导入已有 JSON 备份
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Filter & Sort Toolbar */}
          <div className="obsidian-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 text-xs">
            <div className="relative min-w-[240px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="搜索收藏的仓库名、简介、Topic 或个人备注..."
                className="w-full rounded-lg border border-white/[0.12] bg-[#07070a] py-1.5 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/40 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Select value={langFilter} onValueChange={setLangFilter}>
                <SelectTrigger
                  aria-label="按编程语言筛选收藏"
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

              <div className="inline-flex rounded-xl border border-white/[0.075] bg-[#040406]/90 p-1">
                {(
                  [
                    ['recent', '最近收藏'],
                    ['gain', '收藏后涨幅'],
                    ['stars', '最新总 Stars'],
                  ] as Array<[SortKey, string]>
                ).map(([key, label]) => {
                  const active = sortBy === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSortBy(key)}
                      className={`relative cursor-pointer rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                        active ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="bookmarks-sort-pill"
                          transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-lg border border-white/[0.13] bg-white/[0.08]"
                        />
                      )}
                      <span className="relative z-10">{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bookmarks Grid */}
          {filtered.length === 0 ? (
            <div className="obsidian-panel rounded-2xl p-10 text-center text-xs text-zinc-500">
              当前筛选条件下没有匹配的收藏仓库
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
              {filtered.map((b) => {
                const gain = b.stars_latest - b.stars_at_bookmark;
                const langColor = b.language ? LANGUAGE_COLORS[b.language] || '#a1a1aa' : null;
                const summaryText =
                  b.ai_summary_zh || b.description || b.readme_excerpt || '暂无项目简介';

                return (
                  <MagicCard
                    key={b.full_name}
                    onClick={() => onSelectRepo(b.full_name)}
                    className="cursor-pointer rounded-2xl transition-transform duration-200 hover:-translate-y-[1px]"
                    contentClassName="flex h-full flex-col justify-between gap-3 p-4"
                    gradientFrom="rgba(251, 191, 36, 0.28)"
                    gradientTo="rgba(255, 255, 255, 0.08)"
                    gradientColor="rgba(251, 191, 36, 0.04)"
                  >
                    {/* Top: Repo Identity + Actions */}
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          {b.owner_avatar && (
                            <img
                              src={b.owner_avatar}
                              alt={b.owner_login}
                              loading="lazy"
                              className="h-6 w-6 shrink-0 rounded-lg border border-white/[0.14] object-cover"
                            />
                          )}
                          <h3 className="truncate text-sm font-bold text-zinc-100">
                            {b.full_name}
                          </h3>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {b.homepage && (
                            <a
                              href={b.homepage}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              title="访问项目官网"
                              className="rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-sky-300"
                            >
                              <Globe className="h-3.5 w-3.5" />
                            </a>
                          )}
                          <a
                            href={b.html_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title="前往 GitHub 仓库"
                            className="rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-emerald-300"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              toggleBookmark(toRepoRecord(b), b.stars_latest);
                            }}
                            title="取消收藏"
                            aria-label={`取消收藏 ${b.full_name}`}
                            className="cursor-pointer rounded-md p-1 text-amber-400 transition hover:bg-amber-500/15"
                          >
                            <Bookmark className="h-3.5 w-3.5 fill-amber-400/35" />
                          </button>
                        </div>
                      </div>

                      {/* Description */}
                      <p className="line-clamp-2 break-words text-xs leading-relaxed text-zinc-400">
                        {b.ai_summary_zh && (
                          <span className="mr-1.5 inline-flex items-center gap-0.5 rounded border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 align-middle">
                            <Sparkles className="h-2.5 w-2.5 text-sky-400" />
                            <AnimatedShinyText
                              shimmerWidth={56}
                              className="text-[10px] font-medium text-sky-300"
                            >
                              AI 速览
                            </AnimatedShinyText>
                          </span>
                        )}
                        {summaryText}
                      </p>

                      {/* Inline Local Note Editor */}
                      <div
                        className="relative"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <PenLine className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                        <input
                          type="text"
                          value={b.note}
                          onChange={(e) => updateNote(b.full_name, e.target.value)}
                          placeholder="添加个人备注（自动保存在本机浏览器）..."
                          className="w-full rounded-lg border border-white/[0.08] bg-[#040406]/80 py-1.5 pl-8 pr-3 text-xs text-zinc-200 placeholder:text-zinc-600 transition focus:border-amber-400/40 focus:outline-none"
                        />
                      </div>
                    </div>

                    {/* Footer: Language/Topics + Stars & Gain */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
                        {b.language && (
                          <span className="inline-flex items-center gap-1 text-zinc-300">
                            <span
                              className="h-2 w-2 rounded-full"
                              style={{ backgroundColor: langColor ?? '#a1a1aa' }}
                            />
                            {b.language}
                          </span>
                        )}
                        {b.topics.slice(0, 3).map((topic) => (
                          <span
                            key={topic}
                            className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-400"
                          >
                            #{topic}
                          </span>
                        ))}
                      </div>

                      <div className="flex items-center gap-2.5 text-xs tabular-nums">
                        <span className="inline-flex items-center gap-1 text-zinc-200">
                          <Star className="h-3 w-3 text-amber-400" />
                          {formatCompactNumber(b.stars_latest)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-zinc-500">
                          <GitFork className="h-3 w-3" />
                          {formatCompactNumber(b.forks_latest)}
                        </span>
                        {gain > 0 ? (
                          <span className="rounded-md border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 text-[11px] font-semibold text-emerald-400">
                            收藏至今 +{formatCompactNumber(gain)} ★
                          </span>
                        ) : (
                          <span className="rounded-md border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                            收藏于 {b.bookmarked_at.slice(0, 10)}
                          </span>
                        )}
                      </div>
                    </div>
                  </MagicCard>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
