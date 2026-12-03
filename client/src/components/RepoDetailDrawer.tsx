import { useEffect, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  GitFork,
  Globe,
  PenLine,
  Sparkles,
  Star,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { NumberTicker } from '@/components/ui/number-ticker';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from '@/components/ui/sheet';
import { useBookmarks } from '../hooks/useBookmarks';
import { api, CATEGORY_META, formatCompactNumber } from '../lib/api';
import type { RepositoryDetail, RepositoryRecord } from '../types';

interface RepoDetailDrawerProps {
  fullName: string | null;
  onClose: () => void;
  onRepoUpdated?: (repo: RepositoryRecord) => void;
}

export function RepoDetailDrawer({
  fullName,
  onClose,
  onRepoUpdated,
}: RepoDetailDrawerProps) {
  const { getBookmark, toggleBookmark, updateNote, syncRepo } = useBookmarks();
  const [lastFullName, setLastFullName] = useState<string>('');
  const [detail, setDetail] = useState<RepositoryDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [summarizing, setSummarizing] = useState(false);
  const [summaryErr, setSummaryErr] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!fullName) return;
    let cancelled = false;
    setLastFullName(fullName);
    setLoading(true);
    setLoadError('');
    setSummaryErr('');
    void api
      .getRepoDetail(fullName)
      .then((res) => {
        if (cancelled) return;
        setDetail(res);
        syncRepo(res.repo);
      })
      .catch((err) => {
        if (cancelled) return;
        setDetail(null);
        setLoadError(err instanceof Error ? err.message : '加载仓库详情失败');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [fullName, syncRepo]);

  const activeName = fullName || lastFullName;
  const bookmarkRecord = activeName ? getBookmark(activeName) : undefined;
  const starGainSinceBookmark = bookmarkRecord
    ? (detail?.repo.stars_latest ?? bookmarkRecord.stars_latest) -
      bookmarkRecord.stars_at_bookmark
    : 0;

  const handleSummarize = async () => {
    if (!activeName) return;
    setSummarizing(true);
    setSummaryErr('');
    try {
      const res = await api.summarizeRepo(activeName);
      setDetail((prev) => (prev ? { ...prev, repo: res.repo } : prev));
      onRepoUpdated?.(res.repo);
    } catch (err) {
      setSummaryErr(err instanceof Error ? err.message : '生成失败');
    } finally {
      setSummarizing(false);
    }
  };

  const handleCopy = async () => {
    if (!detail) return;
    const { repo } = detail;
    const summary = repo.ai_summary_zh || repo.description || '';
    const md = `### [${repo.full_name}](${repo.html_url})\n- Stars: ★ ${repo.stars_latest.toLocaleString()} | Forks: ${repo.forks_latest.toLocaleString()}${repo.language ? ` | Language: ${repo.language}` : ''}\n- 简介: ${summary}`;
    await navigator.clipboard.writeText(md).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <Sheet open={Boolean(fullName)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        side="right"
        showCloseButton={false}
        className="w-full sm:max-w-[560px]"
      >
        <SheetDescription className="sr-only">
          GitHub 仓库历史趋势、AI 中文速览与上榜记录详情抽屉
        </SheetDescription>

        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 border-b border-white/[0.08] bg-white/[0.02] p-4">
          <div className="flex min-w-0 items-center gap-3">
            {detail?.repo.owner_avatar && (
              <img
                src={detail.repo.owner_avatar}
                alt={detail.repo.owner_login}
                className="h-10 w-10 rounded-xl border border-white/[0.14] object-cover shadow-md"
              />
            )}
            <div className="min-w-0">
              <SheetTitle className="truncate text-base font-bold text-zinc-50">
                {activeName}
              </SheetTitle>
              <div className="mt-1 flex flex-wrap items-center gap-2.5 text-xs">
                {detail && (
                  <>
                    <a
                      href={detail.repo.html_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-emerald-400 hover:underline"
                    >
                      <ExternalLink className="h-3 w-3" />
                      打开 GitHub
                    </a>
                    {detail.repo.homepage && (
                      <a
                        href={detail.repo.homepage}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                      >
                        <Globe className="h-3 w-3" />
                        官网
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => toggleBookmark(detail.repo, detail.repo.stars_latest)}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        bookmarkRecord
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/20'
                          : 'border-white/[0.12] bg-white/[0.04] text-zinc-300 hover:border-amber-400/35 hover:text-amber-200'
                      }`}
                    >
                      <Bookmark
                        className={`h-3 w-3 ${bookmarkRecord ? 'fill-amber-400/35' : ''}`}
                      />
                      {bookmarkRecord ? '已收藏' : '收藏仓库'}
                    </button>
                    <button
                      type="button"
                      onClick={handleCopy}
                      className="inline-flex cursor-pointer items-center gap-1 text-zinc-400 hover:text-zinc-100"
                    >
                      {copied ? (
                        <Check className="h-3 w-3 text-emerald-400" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {copied ? '已复制' : '复制 Markdown'}
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="关闭详情"
            className="cursor-pointer rounded-lg border border-transparent p-1.5 text-zinc-400 transition hover:border-white/[0.12] hover:bg-white/[0.06] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-4">
          {loading ? (
            <div className="space-y-3">
              <div className="h-20 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.03]" />
              <div className="h-44 animate-pulse rounded-xl border border-white/[0.06] bg-white/[0.03]" />
            </div>
          ) : !detail ? (
            <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#040406]/80 p-5 text-center text-xs text-zinc-400">
              <p className="text-zinc-200">{loadError || '暂未在本地数据库中找到该仓库详情'}</p>
              {activeName && (
                <a
                  href={`https://github.com/${activeName}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 font-medium text-emerald-400 transition hover:border-white/[0.22] hover:bg-white/[0.08]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  直接前往 GitHub 查看 {activeName}
                </a>
              )}
            </div>
          ) : (
            <>
              {/* Metrics Row */}
              <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                <div className="rounded-xl border border-white/[0.08] bg-[#040406]/80 p-3 shadow-inner">
                  <div className="text-[11px] text-zinc-500">最新 Stars</div>
                  <div className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-amber-300">
                    <Star className="h-3.5 w-3.5 text-amber-400" />
                    <NumberTicker value={detail.repo.stars_latest} />
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#040406]/80 p-3 shadow-inner">
                  <div className="text-[11px] text-zinc-500">Forks</div>
                  <div className="mt-1 inline-flex items-center gap-1 text-sm font-bold text-zinc-100">
                    <GitFork className="h-3.5 w-3.5 text-sky-400" />
                    <NumberTicker value={detail.repo.forks_latest} />
                  </div>
                </div>
                <div className="rounded-xl border border-white/[0.08] bg-[#040406]/80 p-3 shadow-inner">
                  <div className="text-[11px] text-zinc-500">主要语言 / 协议</div>
                  <div className="mt-1.5 truncate text-xs font-semibold text-zinc-200">
                    {detail.repo.language || '未知'} · {detail.repo.license_name || 'N/A'}
                  </div>
                </div>
              </div>

              {/* Local Bookmark Tracking & Personal Note */}
              {bookmarkRecord && (
                <div className="space-y-2.5 rounded-xl border border-amber-400/25 bg-amber-500/[0.06] p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300">
                      <Bookmark className="h-3.5 w-3.5 fill-amber-400/35" />
                      本机收藏记录
                    </span>
                    <div className="flex items-center gap-2 text-[11px] tabular-nums text-zinc-400">
                      <span>收藏于 {bookmarkRecord.bookmarked_at.slice(0, 10)}</span>
                      <span>· 基准 ★ {formatCompactNumber(bookmarkRecord.stars_at_bookmark)}</span>
                      {starGainSinceBookmark > 0 && (
                        <span className="rounded border border-emerald-500/25 bg-emerald-500/15 px-1.5 py-0.5 font-semibold text-emerald-300">
                          收藏至今 +{formatCompactNumber(starGainSinceBookmark)} ★
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <PenLine className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-zinc-500" />
                    <textarea
                      rows={2}
                      value={bookmarkRecord.note}
                      onChange={(e) => updateNote(detail.repo.full_name, e.target.value)}
                      placeholder="添加个人备注（如：下周调研、参考架构... 仅保存在当前浏览器）"
                      className="w-full resize-none rounded-lg border border-white/[0.12] bg-[#040406]/85 py-2 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400/40 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {/* Description & AI Summary */}
              <div className="space-y-3 rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-300">
                    <Sparkles className="h-3.5 w-3.5 text-sky-400" />
                    功能介绍 & AI 中文速览
                  </span>
                  <button
                    type="button"
                    disabled={summarizing}
                    onClick={handleSummarize}
                    className="cursor-pointer rounded-lg border border-white/[0.12] bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-zinc-300 transition hover:border-white/[0.24] hover:text-white disabled:opacity-50"
                  >
                    {summarizing
                      ? '生成中...'
                      : detail.repo.ai_summary_zh
                        ? '重新生成'
                        : '生成中文摘要'}
                  </button>
                </div>

                {summaryErr && <p className="text-[11px] text-amber-400">{summaryErr}</p>}

                {detail.repo.ai_summary_zh && (
                  <p className="rounded-lg border border-sky-400/20 bg-sky-500/[0.08] p-2.5 text-xs leading-relaxed text-zinc-100">
                    {detail.repo.ai_summary_zh}
                  </p>
                )}

                <div>
                  <div className="text-[11px] font-medium text-zinc-500">
                    GitHub 原生描述
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    {detail.repo.description || '无描述'}
                  </p>
                </div>

                {detail.repo.readme_excerpt && (
                  <div>
                    <div className="text-[11px] font-medium text-zinc-500">
                      README 首段摘录
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {detail.repo.readme_excerpt}
                    </p>
                  </div>
                )}

                {detail.repo.topics.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {detail.repo.topics.map((t) => (
                      <span
                        key={t}
                        className="rounded-md border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-[10px] text-zinc-400"
                      >
                        #{t}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Star History Chart */}
              <div className="rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
                <h3 className="mb-2 text-xs font-semibold text-zinc-100">
                  Star 历史记录走势 ({detail.star_history.length} 个采样点)
                </h3>
                {detail.star_history.length >= 2 ? (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={detail.star_history}>
                        <defs>
                          <linearGradient id="obsidianStarGrad" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.35} />
                            <stop offset="95%" stopColor="#38bdf8" stopOpacity={0} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#18181b" />
                        <XAxis
                          dataKey="recorded_date"
                          tick={{ fontSize: 10, fill: '#71717a' }}
                          stroke="#27272a"
                        />
                        <YAxis
                          tick={{ fontSize: 10, fill: '#71717a' }}
                          tickFormatter={(v) => formatCompactNumber(Number(v))}
                          width={46}
                          stroke="#27272a"
                        />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#09090d',
                            borderColor: 'rgba(255,255,255,0.14)',
                            color: '#fafafa',
                            fontSize: '12px',
                            borderRadius: '10px',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="stars"
                          name="Stars"
                          stroke="#38bdf8"
                          strokeWidth={2}
                          fill="url(#obsidianStarGrad)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <p className="py-6 text-center text-xs text-zinc-500">
                    当前仅记录了 {detail.star_history[0]?.recorded_date ?? '今日'} 采样点（
                    {detail.star_history[0]?.stars.toLocaleString() ?? 0}{' '}
                    ★），持续每日记录后将自动绘制增长曲线。
                  </p>
                )}
              </div>

              {/* Appearances History */}
              <div className="rounded-xl border border-white/[0.08] bg-[#040406]/75 p-3.5">
                <h3 className="mb-2 text-xs font-semibold text-zinc-100">
                  历史登榜履历（共 {detail.appearances.length} 次）
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead>
                      <tr className="border-b border-white/[0.07] text-zinc-500">
                        <th className="py-1.5 pr-2 font-medium">日期</th>
                        <th className="px-2 py-1.5 font-medium">榜单</th>
                        <th className="px-2 py-1.5 font-medium">排名</th>
                        <th className="py-1.5 pl-2 text-right font-medium">周期增量 / Stars</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.05]">
                      {detail.appearances.map((app) => (
                        <tr key={`${app.snapshot_id}-${app.rank}`}>
                          <td className="py-2 pr-2 text-zinc-400">{app.snapshot_date}</td>
                          <td className="px-2 py-2 text-zinc-200">
                            {CATEGORY_META[app.category].shortTitle}
                          </td>
                          <td className="px-2 py-2 font-semibold text-amber-300">#{app.rank}</td>
                          <td className="py-2 pl-2 text-right text-emerald-400">
                            {app.stars_delta > 0
                              ? `+${app.stars_delta.toLocaleString()} (${app.metric_label})`
                              : `★ ${app.stars_total.toLocaleString()}`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
