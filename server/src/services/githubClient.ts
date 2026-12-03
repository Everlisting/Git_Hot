import type { RateLimitInfo } from '../types/models.js';
import { fetchWithProxy } from './httpClient.js';

export interface GitHubSearchRepoItem {
  id: number;
  full_name: string;
  name: string;
  owner: {
    login: string;
    avatar_url: string;
  };
  html_url: string;
  homepage: string | null;
  description: string | null;
  language: string | null;
  topics?: string[];
  license?: { spdx_id?: string | null; name?: string | null } | null;
  created_at: string;
  pushed_at: string;
  stargazers_count: number;
  forks_count: number;
  open_issues_count: number;
}

export interface GitHubClientOptions {
  token?: string;
  proxyUrl?: string;
}

export function cleanReadmeToExcerpt(markdown: string): string {
  const lines = markdown
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .split(/\r?\n/);

  const paragraphs: string[] = [];
  let current: string[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (current.length > 0) {
        paragraphs.push(current.join(' '));
        current = [];
      }
      continue;
    }
    // Skip headings, badges, markdown images, horizontal rules, TOC links
    if (
      line.startsWith('#') ||
      line.startsWith('![') ||
      line.startsWith('[![') ||
      /^[-=*_]{3,}$/.test(line) ||
      line.startsWith('|')
    ) {
      continue;
    }
    const cleaned = line
      .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/[`*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (cleaned.length >= 12) {
      current.push(cleaned);
    }
    if (paragraphs.length >= 2) break;
  }
  if (current.length > 0 && paragraphs.length < 2) {
    paragraphs.push(current.join(' '));
  }

  const joined = paragraphs
    .filter((p) => p.length >= 20)
    .slice(0, 2)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!joined) return '';
  return joined.length > 260 ? `${joined.slice(0, 257)}...` : joined;
}

export class GitHubClient {
  private rateLimit: RateLimitInfo = {
    limit: 60,
    remaining: 60,
    resetAt: null,
    searchLimit: 10,
    searchRemaining: 10,
    searchResetAt: null,
    authenticated: false,
  };

  getRateLimit(): RateLimitInfo {
    return { ...this.rateLimit };
  }

  private buildHeaders(token?: string): Record<string, string> {
    const headers: Record<string, string> = {
      'User-Agent': 'GitHot-Radar/1.0',
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
    };
    if (token && token.trim()) {
      headers.Authorization = `Bearer ${token.trim()}`;
    }
    return headers;
  }

  private updateRateLimitFromHeaders(
    headers: Headers,
    isSearch: boolean,
    authenticated: boolean,
  ): void {
    const limit = Number(headers.get('x-ratelimit-limit'));
    const remaining = Number(headers.get('x-ratelimit-remaining'));
    const reset = Number(headers.get('x-ratelimit-reset'));
    const resetAt =
      Number.isFinite(reset) && reset > 0
        ? new Date(reset * 1000).toISOString()
        : null;

    this.rateLimit.authenticated = authenticated;
    if (isSearch) {
      if (Number.isFinite(limit) && limit > 0) this.rateLimit.searchLimit = limit;
      if (Number.isFinite(remaining)) this.rateLimit.searchRemaining = remaining;
      if (resetAt) this.rateLimit.searchResetAt = resetAt;
    } else {
      if (Number.isFinite(limit) && limit > 0) this.rateLimit.limit = limit;
      if (Number.isFinite(remaining)) this.rateLimit.remaining = remaining;
      if (resetAt) this.rateLimit.resetAt = resetAt;
    }
  }

  async searchRepositories(
    query: string,
    opts: GitHubClientOptions & {
      sort?: 'stars' | 'updated';
      order?: 'desc' | 'asc';
      perPage?: number;
    } = {},
  ): Promise<GitHubSearchRepoItem[]> {
    const params = new URLSearchParams({
      q: query,
      sort: opts.sort ?? 'stars',
      order: opts.order ?? 'desc',
      per_page: String(opts.perPage ?? 20),
    });

    const url = `https://api.github.com/search/repositories?${params.toString()}`;
    const hasToken = Boolean(opts.token?.trim());
    const res = await fetchWithProxy(url, {
      headers: this.buildHeaders(opts.token),
      proxyUrl: opts.proxyUrl,
      timeoutMs: 12000,
    });

    this.updateRateLimitFromHeaders(res.headers, true, hasToken);

    if (res.status === 403 || res.status === 429) {
      const bodyText = await res.text().catch(() => '');
      throw new Error(
        `GitHub Search API 触发速率限制 (${res.status})，请稍后重试或在设置中配置 GitHub Token。${bodyText.slice(0, 120)}`,
      );
    }

    if (!res.ok) {
      const bodyText = await res.text().catch(() => '');
      throw new Error(`GitHub Search API 错误 ${res.status}: ${bodyText.slice(0, 160)}`);
    }

    const data = (await res.json()) as { items?: GitHubSearchRepoItem[] };
    return data.items ?? [];
  }

  async batchFetchReposByNames(
    fullNames: string[],
    opts: GitHubClientOptions = {},
  ): Promise<Map<string, GitHubSearchRepoItem>> {
    const result = new Map<string, GitHubSearchRepoItem>();
    const unique = [...new Set(fullNames.map((n) => n.trim()).filter(Boolean))];
    if (unique.length === 0) return result;

    // Pack repo:owner/name tokens into chunks keeping query length <= 190 chars
    const chunks: string[][] = [];
    let current: string[] = [];
    let currentLen = 0;

    for (const name of unique) {
      const token = `repo:${name}`;
      if (current.length > 0 && (currentLen + token.length + 1 > 190 || current.length >= 6)) {
        chunks.push(current);
        current = [name];
        currentLen = token.length;
      } else {
        current.push(name);
        currentLen += token.length + (current.length > 1 ? 1 : 0);
      }
    }
    if (current.length > 0) chunks.push(current);

    for (let i = 0; i < chunks.length; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, 300));
      const q = chunks[i].map((n) => `repo:${n}`).join(' ');
      try {
        const items = await this.searchRepositories(q, {
          ...opts,
          sort: 'stars',
          order: 'desc',
          perPage: chunks[i].length,
        });
        for (const item of items) {
          result.set(item.full_name.toLowerCase(), item);
        }
      } catch {
        // Non-fatal: partial enrichment still allowed
      }
    }

    return result;
  }

  async fetchReadmeExcerpt(
    fullName: string,
    opts: GitHubClientOptions = {},
  ): Promise<string | null> {
    const url = `https://api.github.com/repos/${fullName}/readme`;
    const hasToken = Boolean(opts.token?.trim());
    try {
      const res = await fetchWithProxy(url, {
        headers: this.buildHeaders(opts.token),
        proxyUrl: opts.proxyUrl,
        timeoutMs: 8000,
      });
      this.updateRateLimitFromHeaders(res.headers, false, hasToken);
      if (!res.ok) return null;
      const data = (await res.json()) as { content?: string; encoding?: string };
      if (!data.content) return null;
      const decoded =
        data.encoding === 'base64'
          ? Buffer.from(data.content.replace(/\n/g, ''), 'base64').toString('utf8')
          : data.content;
      const excerpt = cleanReadmeToExcerpt(decoded);
      return excerpt || null;
    } catch {
      return null;
    }
  }

  async testConnectivity(opts: GitHubClientOptions = {}): Promise<{
    ok: boolean;
    latencyMs: number;
    rateLimit: RateLimitInfo;
    message: string;
  }> {
    const start = Date.now();
    const hasToken = Boolean(opts.token?.trim());
    try {
      const res = await fetchWithProxy('https://api.github.com/rate_limit', {
        headers: this.buildHeaders(opts.token),
        proxyUrl: opts.proxyUrl,
        timeoutMs: 8000,
      });
      const latencyMs = Date.now() - start;
      if (!res.ok) {
        return {
          ok: false,
          latencyMs,
          rateLimit: this.getRateLimit(),
          message: `HTTP ${res.status}`,
        };
      }
      const data = (await res.json()) as {
        resources?: {
          core?: { limit: number; remaining: number; reset: number };
          search?: { limit: number; remaining: number; reset: number };
        };
      };
      const core = data.resources?.core;
      const search = data.resources?.search;
      this.rateLimit = {
        limit: core?.limit ?? this.rateLimit.limit,
        remaining: core?.remaining ?? this.rateLimit.remaining,
        resetAt: core?.reset ? new Date(core.reset * 1000).toISOString() : null,
        searchLimit: search?.limit ?? this.rateLimit.searchLimit,
        searchRemaining: search?.remaining ?? this.rateLimit.searchRemaining,
        searchResetAt: search?.reset ? new Date(search.reset * 1000).toISOString() : null,
        authenticated: hasToken,
      };
      return {
        ok: true,
        latencyMs,
        rateLimit: this.getRateLimit(),
        message: `HTTP 200 · 核心配额 ${this.rateLimit.remaining}/${this.rateLimit.limit} · 搜索配额 ${this.rateLimit.searchRemaining}/${this.rateLimit.searchLimit}`,
      };
    } catch (err) {
      return {
        ok: false,
        latencyMs: Date.now() - start,
        rateLimit: this.getRateLimit(),
        message: err instanceof Error ? err.message : '连接失败',
      };
    }
  }
}
