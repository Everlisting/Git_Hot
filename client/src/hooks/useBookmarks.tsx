import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { toast } from 'sonner';
import { api } from '../lib/api';
import type {
  BookmarkedRepo,
  RepositoryRecord,
  SnapshotCategory,
  SnapshotWithItems,
} from '../types';

const STORAGE_KEY = 'githot:bookmarks:v1';

interface BookmarksBackupPayload {
  version: 1;
  exportedAt: string;
  items: BookmarkedRepo[];
}

function normalizeFullName(name: string): string {
  return name.trim().toLowerCase();
}

function isValidBookmarkItem(raw: unknown): raw is BookmarkedRepo {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.full_name === 'string' &&
    obj.full_name.includes('/') &&
    typeof obj.html_url === 'string' &&
    obj.html_url.length > 0
  );
}

function sanitizeBookmark(raw: Partial<BookmarkedRepo> & { full_name: string; html_url: string }): BookmarkedRepo {
  const [fallbackOwner = '', fallbackName = ''] = raw.full_name.split('/');
  const now = new Date().toISOString();
  const starsLatest = Number.isFinite(Number(raw.stars_latest)) ? Number(raw.stars_latest) : 0;
  const starsAtBookmark = Number.isFinite(Number(raw.stars_at_bookmark))
    ? Number(raw.stars_at_bookmark)
    : starsLatest;
  return {
    full_name: raw.full_name,
    owner_login: typeof raw.owner_login === 'string' && raw.owner_login ? raw.owner_login : fallbackOwner,
    owner_avatar: typeof raw.owner_avatar === 'string' ? raw.owner_avatar : null,
    name: typeof raw.name === 'string' && raw.name ? raw.name : fallbackName,
    html_url: raw.html_url,
    homepage: typeof raw.homepage === 'string' && raw.homepage ? raw.homepage : null,
    description: typeof raw.description === 'string' ? raw.description : null,
    readme_excerpt: typeof raw.readme_excerpt === 'string' ? raw.readme_excerpt : null,
    ai_summary_zh: typeof raw.ai_summary_zh === 'string' ? raw.ai_summary_zh : null,
    language: typeof raw.language === 'string' ? raw.language : null,
    topics: Array.isArray(raw.topics) ? raw.topics.map(String) : [],
    license_name: typeof raw.license_name === 'string' ? raw.license_name : null,
    stars_at_bookmark: starsAtBookmark,
    stars_latest: starsLatest,
    forks_latest: Number.isFinite(Number(raw.forks_latest)) ? Number(raw.forks_latest) : 0,
    note: typeof raw.note === 'string' ? raw.note : '',
    bookmarked_at: typeof raw.bookmarked_at === 'string' ? raw.bookmarked_at : now,
    updated_at: typeof raw.updated_at === 'string' ? raw.updated_at : now,
  };
}

function loadBookmarksFromStorage(): BookmarkedRepo[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidBookmarkItem)
      .map((item) => sanitizeBookmark(item))
      .sort((a, b) => b.bookmarked_at.localeCompare(a.bookmarked_at));
  } catch {
    return [];
  }
}

function saveBookmarksToStorage(list: BookmarkedRepo[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    toast.error('浏览器本地存储空间不足，保存收藏失败');
  }
}

function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function todayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function mergeRepoIntoBookmark(existing: BookmarkedRepo, repo: RepositoryRecord): BookmarkedRepo | null {
  const nextStars = repo.stars_latest ?? existing.stars_latest;
  const nextForks = repo.forks_latest ?? existing.forks_latest;
  const nextDesc = repo.description ?? existing.description;
  const nextReadme = repo.readme_excerpt ?? existing.readme_excerpt;
  const nextAi = repo.ai_summary_zh ?? existing.ai_summary_zh;
  const nextHomepage = repo.homepage ?? existing.homepage;
  const nextLicense = repo.license_name ?? existing.license_name;
  const nextLang = repo.language ?? existing.language;
  const nextAvatar = repo.owner_avatar ?? existing.owner_avatar;
  const nextTopics = repo.topics && repo.topics.length > 0 ? repo.topics : existing.topics;

  const changed =
    nextStars !== existing.stars_latest ||
    nextForks !== existing.forks_latest ||
    nextDesc !== existing.description ||
    nextReadme !== existing.readme_excerpt ||
    nextAi !== existing.ai_summary_zh ||
    nextHomepage !== existing.homepage ||
    nextLicense !== existing.license_name ||
    nextLang !== existing.language ||
    nextAvatar !== existing.owner_avatar ||
    JSON.stringify(nextTopics) !== JSON.stringify(existing.topics);

  if (!changed) return null;

  return {
    ...existing,
    owner_avatar: nextAvatar,
    homepage: nextHomepage,
    description: nextDesc,
    readme_excerpt: nextReadme,
    ai_summary_zh: nextAi,
    language: nextLang,
    topics: nextTopics,
    license_name: nextLicense,
    stars_latest: nextStars,
    forks_latest: nextForks,
    updated_at: new Date().toISOString(),
  };
}

export interface BookmarksContextValue {
  bookmarks: BookmarkedRepo[];
  bookmarkedSet: Set<string>;
  isBookmarked: (fullName: string) => boolean;
  getBookmark: (fullName: string) => BookmarkedRepo | undefined;
  toggleBookmark: (repo: RepositoryRecord, currentStars?: number) => boolean;
  updateNote: (fullName: string, note: string) => void;
  syncRepo: (repo: RepositoryRecord) => void;
  syncFromSnapshots: (snapshots: Record<SnapshotCategory, SnapshotWithItems | null>) => void;
  refreshBookmarksFromApi: () => Promise<{ updated: number }>;
  exportMarkdown: () => void;
  exportJson: () => void;
  importJson: (file: File) => Promise<{ added: number; updated: number }>;
}

const BookmarksContext = createContext<BookmarksContextValue | null>(null);

export function BookmarksProvider({ children }: { children: ReactNode }) {
  const [bookmarks, setBookmarks] = useState<BookmarkedRepo[]>(() => loadBookmarksFromStorage());

  // Cross-tab localStorage synchronization
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setBookmarks(loadBookmarksFromStorage());
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const persistUpdate = useCallback(
    (updater: (prev: BookmarkedRepo[]) => BookmarkedRepo[]) => {
      setBookmarks((prev) => {
        const next = updater(prev);
        if (next !== prev) {
          saveBookmarksToStorage(next);
        }
        return next;
      });
    },
    [],
  );

  const bookmarkedSet = useMemo(
    () => new Set(bookmarks.map((b) => normalizeFullName(b.full_name))),
    [bookmarks],
  );

  const isBookmarked = useCallback(
    (fullName: string) => bookmarkedSet.has(normalizeFullName(fullName)),
    [bookmarkedSet],
  );

  const getBookmark = useCallback(
    (fullName: string) => {
      const target = normalizeFullName(fullName);
      return bookmarks.find((b) => normalizeFullName(b.full_name) === target);
    },
    [bookmarks],
  );

  const toggleBookmark = useCallback(
    (repo: RepositoryRecord, currentStars?: number): boolean => {
      const key = normalizeFullName(repo.full_name);
      const existing = bookmarks.find((b) => normalizeFullName(b.full_name) === key);

      if (existing) {
        persistUpdate((prev) =>
          prev.filter((b) => normalizeFullName(b.full_name) !== key),
        );
        toast(`已取消收藏 ${repo.full_name}`, {
          action: {
            label: '撤销',
            onClick: () => {
              persistUpdate((prev) => {
                if (prev.some((b) => normalizeFullName(b.full_name) === key)) {
                  return prev;
                }
                return [existing, ...prev].sort((a, b) =>
                  b.bookmarked_at.localeCompare(a.bookmarked_at),
                );
              });
            },
          },
        });
        return false;
      }

      const now = new Date().toISOString();
      const stars = currentStars ?? repo.stars_latest ?? 0;
      const entry: BookmarkedRepo = {
        full_name: repo.full_name,
        owner_login: repo.owner_login,
        owner_avatar: repo.owner_avatar,
        name: repo.name,
        html_url: repo.html_url,
        homepage: repo.homepage,
        description: repo.description,
        readme_excerpt: repo.readme_excerpt,
        ai_summary_zh: repo.ai_summary_zh,
        language: repo.language,
        topics: repo.topics ?? [],
        license_name: repo.license_name,
        stars_at_bookmark: stars,
        stars_latest: stars,
        forks_latest: repo.forks_latest ?? 0,
        note: '',
        bookmarked_at: now,
        updated_at: now,
      };

      persistUpdate((prev) => [entry, ...prev]);
      toast.success(`已收藏 ${repo.full_name}（仅保存在当前浏览器）`);
      return true;
    },
    [bookmarks, persistUpdate],
  );

  const updateNote = useCallback(
    (fullName: string, note: string) => {
      const key = normalizeFullName(fullName);
      persistUpdate((prev) => {
        let changed = false;
        const next = prev.map((b) => {
          if (normalizeFullName(b.full_name) === key && b.note !== note) {
            changed = true;
            return { ...b, note, updated_at: new Date().toISOString() };
          }
          return b;
        });
        return changed ? next : prev;
      });
    },
    [persistUpdate],
  );

  const syncRepo = useCallback(
    (repo: RepositoryRecord) => {
      const key = normalizeFullName(repo.full_name);
      persistUpdate((prev) => {
        let changed = false;
        const next = prev.map((b) => {
          if (normalizeFullName(b.full_name) !== key) return b;
          const merged = mergeRepoIntoBookmark(b, repo);
          if (merged) {
            changed = true;
            return merged;
          }
          return b;
        });
        return changed ? next : prev;
      });
    },
    [persistUpdate],
  );

  const syncFromSnapshots = useCallback(
    (snapshots: Record<SnapshotCategory, SnapshotWithItems | null>) => {
      const repoMap = new Map<string, RepositoryRecord>();
      (Object.values(snapshots) as Array<SnapshotWithItems | null>).forEach((snap) => {
        if (!snap) return;
        snap.items.forEach((item) => {
          const k = normalizeFullName(item.repo_full_name);
          const existing = repoMap.get(k);
          if (!existing || item.stars_total > existing.stars_latest) {
            repoMap.set(k, { ...item.repo, stars_latest: item.stars_total, forks_latest: item.forks_total });
          }
        });
      });

      if (repoMap.size === 0) return;

      persistUpdate((prev) => {
        if (prev.length === 0) return prev;
        let changed = false;
        const next = prev.map((b) => {
          const latestRepo = repoMap.get(normalizeFullName(b.full_name));
          if (!latestRepo) return b;
          const merged = mergeRepoIntoBookmark(b, latestRepo);
          if (merged) {
            changed = true;
            return merged;
          }
          return b;
        });
        return changed ? next : prev;
      });
    },
    [persistUpdate],
  );

  const refreshBookmarksFromApi = useCallback(async (): Promise<{ updated: number }> => {
    if (bookmarks.length === 0) return { updated: 0 };
    const latestMap = new Map<string, RepositoryRecord>();
    const chunkSize = 4;

    for (let i = 0; i < bookmarks.length; i += chunkSize) {
      const chunk = bookmarks.slice(i, i + chunkSize);
      const settled = await Promise.allSettled(
        chunk.map((b) => api.getRepoDetail(b.full_name)),
      );
      settled.forEach((res) => {
        if (res.status === 'fulfilled' && res.value?.repo) {
          latestMap.set(normalizeFullName(res.value.repo.full_name), res.value.repo);
        }
      });
    }

    let updatedCount = 0;
    persistUpdate((prev) => {
      let changed = false;
      const next = prev.map((b) => {
        const fresh = latestMap.get(normalizeFullName(b.full_name));
        if (!fresh) return b;
        const merged = mergeRepoIntoBookmark(b, fresh);
        if (merged) {
          changed = true;
          updatedCount += 1;
          return merged;
        }
        return b;
      });
      return changed ? next : prev;
    });

    return { updated: updatedCount };
  }, [bookmarks, persistUpdate]);

  const exportMarkdown = useCallback(() => {
    const dateStr = todayYmd();
    const lines = [
      `# GitHot 我的本地收藏清单 (${dateStr})`,
      `> 共收藏 ${bookmarks.length} 个 GitHub 仓库 · 导出自浏览器本地存储`,
      '',
    ];
    bookmarks.forEach((b, idx) => {
      const gain = b.stars_latest - b.stars_at_bookmark;
      const gainStr = gain > 0 ? ` · 收藏后 +${gain.toLocaleString()} ★` : '';
      const langStr = b.language ? ` · ${b.language}` : '';
      const homepageStr = b.homepage ? ` | [官网](${b.homepage})` : '';
      const desc = b.ai_summary_zh || b.description || '暂无简介';
      lines.push(
        `${idx + 1}. **[${b.full_name}](${b.html_url})**${homepageStr} — ★ ${b.stars_latest.toLocaleString()}${gainStr}${langStr}`,
      );
      lines.push(`   > ${desc}`);
      if (b.note.trim()) {
        lines.push(`   - 个人备注：${b.note.trim()}`);
      }
    });
    lines.push('');
    triggerFileDownload(
      `githot-bookmarks-${dateStr}.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8',
    );
    toast.success('已导出收藏 Markdown 清单');
  }, [bookmarks]);

  const exportJson = useCallback(() => {
    const dateStr = todayYmd();
    const payload: BookmarksBackupPayload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      items: bookmarks,
    };
    triggerFileDownload(
      `githot-bookmarks-${dateStr}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
    toast.success('已导出收藏 JSON 备份');
  }, [bookmarks]);

  const importJson = useCallback(
    async (file: File): Promise<{ added: number; updated: number }> => {
      const text = await file.text();
      let parsed: unknown;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('JSON 文件格式无效');
      }

      const rawItems = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && Array.isArray((parsed as { items?: unknown }).items)
          ? (parsed as { items: unknown[] }).items
          : null;

      if (!rawItems) {
        throw new Error('未在文件中找到有效的收藏数组');
      }

      const validItems = rawItems.filter(isValidBookmarkItem).map((item) => sanitizeBookmark(item));
      if (validItems.length === 0) {
        throw new Error('文件中没有可导入的合法仓库收藏项');
      }

      let added = 0;
      let updated = 0;

      persistUpdate((prev) => {
        const map = new Map(prev.map((b) => [normalizeFullName(b.full_name), b]));
        validItems.forEach((incoming) => {
          const k = normalizeFullName(incoming.full_name);
          const existing = map.get(k);
          if (!existing) {
            map.set(k, incoming);
            added += 1;
          } else {
            map.set(k, {
              ...existing,
              stars_latest: Math.max(existing.stars_latest, incoming.stars_latest),
              forks_latest: Math.max(existing.forks_latest, incoming.forks_latest),
              ai_summary_zh: existing.ai_summary_zh || incoming.ai_summary_zh,
              description: existing.description || incoming.description,
              note: existing.note.trim() ? existing.note : incoming.note,
              updated_at: new Date().toISOString(),
            });
            updated += 1;
          }
        });
        return [...map.values()].sort((a, b) =>
          b.bookmarked_at.localeCompare(a.bookmarked_at),
        );
      });

      return { added, updated };
    },
    [persistUpdate],
  );

  const value = useMemo<BookmarksContextValue>(
    () => ({
      bookmarks,
      bookmarkedSet,
      isBookmarked,
      getBookmark,
      toggleBookmark,
      updateNote,
      syncRepo,
      syncFromSnapshots,
      refreshBookmarksFromApi,
      exportMarkdown,
      exportJson,
      importJson,
    }),
    [
      bookmarks,
      bookmarkedSet,
      isBookmarked,
      getBookmark,
      toggleBookmark,
      updateNote,
      syncRepo,
      syncFromSnapshots,
      refreshBookmarksFromApi,
      exportMarkdown,
      exportJson,
      importJson,
    ],
  );

  return <BookmarksContext.Provider value={value}>{children}</BookmarksContext.Provider>;
}

export function useBookmarks(): BookmarksContextValue {
  const ctx = useContext(BookmarksContext);
  if (!ctx) {
    throw new Error('useBookmarks must be used within a BookmarksProvider');
  }
  return ctx;
}
