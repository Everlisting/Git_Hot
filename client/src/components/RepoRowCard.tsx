import { useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  GitFork,
  Globe,
  Sparkles,
  Star,
} from 'lucide-react';
import { motion } from 'motion/react';
import { AnimatedShinyText } from '@/components/ui/animated-shiny-text';
import { BorderBeam } from '@/components/ui/border-beam';
import { MagicCard } from '@/components/ui/magic-card';
import { useBookmarks } from '../hooks/useBookmarks';
import { formatCompactNumber, LANGUAGE_COLORS } from '../lib/api';
import type { EnrichedSnapshotItem } from '../types';

interface RepoRowCardProps {
  item: EnrichedSnapshotItem;
  preferAiZh: boolean;
  detailedMode?: boolean;
  uniformHeight?: boolean;
  onSelect: (fullName: string) => void;
}

function MiniSparkline({ values }: { values: number[] }) {
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const w = 54;
  const h = 18;
  const coords = values.map((v, i) => {
    const x = (i / (values.length - 1)) * w;
    const y = h - ((v - min) / span) * (h - 4) - 2;
    return { x, y };
  });
  const pts = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];

  return (
    <svg width={w} height={h} className="shrink-0 overflow-visible" aria-hidden="true">
      <motion.polyline
        fill="none"
        stroke="#38bdf8"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
        initial={{ pathLength: 0, opacity: 0.35 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={{ duration: 0.6, ease: 'easeOut' }}
      />
      <circle
        cx={last.x}
        cy={last.y}
        r="2"
        fill="#7dd3fc"
        className="drop-shadow-[0_0_4px_rgba(56,189,248,0.85)]"
      />
    </svg>
  );
}

export function RepoRowCard({
  item,
  preferAiZh,
  detailedMode = false,
  uniformHeight = false,
  onSelect,
}: RepoRowCardProps) {
  const { isBookmarked, toggleBookmark } = useBookmarks();
  const [showOriginal, setShowOriginal] = useState(false);
  const [copied, setCopied] = useState(false);

  const { repo } = item;
  const bookmarked = isBookmarked(repo.full_name);
  const isTopOne = item.rank === 1;

  const rankBadgeStyle =
    item.rank === 1
      ? 'border-amber-400/40 bg-amber-400/12 text-amber-300 shadow-[0_0_12px_rgba(251,191,36,0.16)]'
      : item.rank === 2
        ? 'border-zinc-300/30 bg-zinc-200/10 text-zinc-200'
        : item.rank === 3
          ? 'border-orange-400/35 bg-orange-400/10 text-orange-300'
          : 'border-white/[0.09] bg-white/[0.03] text-zinc-400';

  const rankDiff = item.prev_rank !== null ? item.prev_rank - item.rank : null;

  const hasAiSummary = Boolean(repo.ai_summary_zh && preferAiZh);
  const primaryText = hasAiSummary
    ? repo.ai_summary_zh
    : repo.description || repo.readme_excerpt || '暂无项目简介，点击查看详情或前往 GitHub 仓库。';

  const langColor = repo.language ? LANGUAGE_COLORS[repo.language] || '#a1a1aa' : null;

  const handleCopyMarkdown = async (e: React.MouseEvent) => {
    e.stopPropagation();
    const md = `- **[${repo.full_name}](${repo.html_url})** (★ ${item.stars_total.toLocaleString()}) — ${primaryText}`;
    await navigator.clipboard.writeText(md).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <MagicCard
      onClick={() => onSelect(repo.full_name)}
      className={`cursor-pointer rounded-xl transition-transform duration-200 hover:-translate-y-[1px] ${
        uniformHeight ? 'h-[146px]' : ''
      }`}
      contentClassName={`p-3.5 ${
        uniformHeight ? 'flex h-full flex-col justify-between' : ''
      }`}
      gradientFrom={
        isTopOne ? 'rgba(251, 191, 36, 0.38)' : 'rgba(255, 255, 255, 0.3)'
      }
      gradientTo={
        isTopOne ? 'rgba(255, 255, 255, 0.12)' : 'rgba(161, 161, 170, 0.08)'
      }
      gradientColor={
        isTopOne ? 'rgba(251, 191, 36, 0.045)' : 'rgba(255, 255, 255, 0.045)'
      }
    >
      {isTopOne && (
        <BorderBeam
          size={76}
          cornerRadius={12}
          duration={10}
          borderWidth={1.25}
          colorFrom="#fbbf24"
          colorTo="#ffffff"
        />
      )}

      {/* Top Row: Rank, Diff, Avatar, Repo Name, External Links */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            className={`inline-flex h-6 min-w-[28px] shrink-0 items-center justify-center rounded-md border px-1.5 text-xs font-bold tabular-nums ${rankBadgeStyle}`}
          >
            #{item.rank}
          </span>

          {item.prev_rank === null ? (
            <span className="shrink-0 rounded border border-violet-400/25 bg-violet-500/12 px-1.5 py-0.5 text-[10px] font-semibold text-violet-300">
              NEW
            </span>
          ) : rankDiff && rankDiff > 0 ? (
            <span className="inline-flex shrink-0 items-center text-[11px] font-semibold text-emerald-400 tabular-nums">
              <ArrowUpRight className="h-3 w-3" />+{rankDiff}
            </span>
          ) : rankDiff && rankDiff < 0 ? (
            <span className="inline-flex shrink-0 items-center text-[11px] font-semibold text-rose-400 tabular-nums">
              <ArrowDownRight className="h-3 w-3" />
              {rankDiff}
            </span>
          ) : (
            <span className="shrink-0 text-[11px] text-zinc-600">—</span>
          )}

          {repo.owner_avatar && (
            <img
              src={repo.owner_avatar}
              alt={repo.owner_login}
              loading="lazy"
              className="h-5 w-5 shrink-0 rounded-full border border-white/[0.14] object-cover"
            />
          )}

          <h3 className="truncate text-sm font-semibold text-zinc-100 transition-colors group-hover:text-white">
            {repo.full_name}
          </h3>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              toggleBookmark(repo, item.stars_total);
            }}
            title={bookmarked ? '取消收藏' : '加入本机收藏'}
            aria-label={bookmarked ? `取消收藏 ${repo.full_name}` : `收藏 ${repo.full_name}`}
            className={`cursor-pointer rounded-md p-1 transition ${
              bookmarked
                ? 'text-amber-400 hover:bg-amber-500/15'
                : 'text-zinc-500 hover:bg-white/[0.08] hover:text-amber-300'
            }`}
          >
            <Bookmark className={`h-3.5 w-3.5 ${bookmarked ? 'fill-amber-400/30' : ''}`} />
          </button>
          {detailedMode && (
            <button
              type="button"
              onClick={handleCopyMarkdown}
              title="复制 Markdown 卡片"
              className="cursor-pointer rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-zinc-100"
            >
              {copied ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          )}
          {repo.homepage && (
            <a
              href={repo.homepage}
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
            href={repo.html_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => e.stopPropagation()}
            title="前往 GitHub 仓库"
            className="rounded-md p-1 text-zinc-500 transition hover:bg-white/[0.08] hover:text-emerald-300"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>

      {/* Description / AI Summary */}
      <div className={uniformHeight ? 'min-w-0' : 'mt-2 min-w-0'}>
        <p
          className={`break-words text-xs leading-relaxed text-zinc-400 transition-colors group-hover:text-zinc-300 ${
            uniformHeight
              ? 'line-clamp-2 h-[39px] overflow-hidden'
              : detailedMode
                ? ''
                : 'line-clamp-2'
          }`}
        >
          {hasAiSummary && (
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
          {primaryText}
        </p>

        {!uniformHeight && hasAiSummary && repo.description && (
          <div className="mt-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setShowOriginal((v) => !v);
              }}
              className="cursor-pointer text-[11px] text-zinc-500 hover:text-zinc-300"
            >
              {showOriginal ? '收起英文原简介' : '查看英文原简介'}
            </button>
            {showOriginal && (
              <p className="mt-1 text-[11px] text-zinc-500">{repo.description}</p>
            )}
          </div>
        )}
      </div>

      {/* Footer: Language, Topics, Total Stars, Forks, Sparkline & Delta Pill */}
      {uniformHeight ? (
        <div className="space-y-1.5">
          <div className="flex h-5 items-center gap-1.5 overflow-hidden whitespace-nowrap text-[11px] text-zinc-500">
            {repo.language && (
              <span className="inline-flex shrink-0 items-center gap-1 text-zinc-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: langColor ?? '#a1a1aa' }}
                />
                {repo.language}
              </span>
            )}
            {repo.topics.slice(0, 2).map((topic) => (
              <span
                key={topic}
                className="max-w-[115px] truncate rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-400"
              >
                #{topic}
              </span>
            ))}
            {!repo.language && repo.topics.length === 0 && (
              <span className="text-[10px] text-zinc-600">GitHub Repository</span>
            )}
          </div>

          <div className="flex h-6 items-center justify-between gap-2 whitespace-nowrap tabular-nums">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1 text-xs text-zinc-300">
                <Star className="h-3 w-3 text-amber-400" />
                {formatCompactNumber(item.stars_total)}
              </span>
              <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
                <GitFork className="h-3 w-3" />
                {formatCompactNumber(item.forks_total)}
              </span>
              <MiniSparkline values={item.sparkline} />
            </div>
            {item.stars_delta > 0 ? (
              <span className="shrink-0 rounded-md border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                +{formatCompactNumber(item.stars_delta)} {item.metric_label}
              </span>
            ) : (
              <span className="shrink-0 rounded-md border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                {item.metric_label}
              </span>
            )}
          </div>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-zinc-500">
            {repo.language && (
              <span className="inline-flex items-center gap-1 text-zinc-300">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: langColor ?? '#a1a1aa' }}
                />
                {repo.language}
              </span>
            )}
            {repo.topics.slice(0, detailedMode ? 5 : 2).map((topic) => (
              <span
                key={topic}
                className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-zinc-400"
              >
                #{topic}
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2.5 tabular-nums">
            <MiniSparkline values={item.sparkline} />
            <span className="inline-flex items-center gap-1 text-xs text-zinc-300">
              <Star className="h-3 w-3 text-amber-400" />
              {formatCompactNumber(item.stars_total)}
            </span>
            <span className="inline-flex items-center gap-1 text-xs text-zinc-500">
              <GitFork className="h-3 w-3" />
              {formatCompactNumber(item.forks_total)}
            </span>
            {item.stars_delta > 0 ? (
              <span className="rounded-md border border-emerald-500/25 bg-emerald-500/12 px-2 py-0.5 text-xs font-semibold text-emerald-400">
                +{formatCompactNumber(item.stars_delta)} {item.metric_label}
              </span>
            ) : (
              <span className="rounded-md border border-white/[0.07] bg-white/[0.04] px-2 py-0.5 text-[11px] text-zinc-400">
                {item.metric_label}
              </span>
            )}
          </div>
        </div>
      )}
    </MagicCard>
  );
}
