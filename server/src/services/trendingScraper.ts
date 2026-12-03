import * as cheerio from 'cheerio';
import { fetchWithProxy } from './httpClient.js';

export interface TrendingRepo {
  full_name: string;
  owner_login: string;
  name: string;
  html_url: string;
  description: string | null;
  language: string | null;
  stars_total: number;
  forks_total: number;
  stars_period: number;
}

function parseCompactNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, '').trim();
  const num = Number.parseInt(cleaned, 10);
  return Number.isFinite(num) ? num : 0;
}

export function parseTrendingHtml(
  html: string,
  since: 'daily' | 'monthly',
): TrendingRepo[] {
  const $ = cheerio.load(html);
  const results: TrendingRepo[] = [];

  $('article.Box-row').each((_, el) => {
    const row = $(el);
    const href = row.find('h2 a').attr('href')?.trim();
    if (!href) return;

    const cleanName = href.replace(/^\/+|\/+$/g, '');
    const parts = cleanName.split('/');
    if (parts.length !== 2) return;
    const [ownerLogin, name] = parts;

    const description =
      row.find('p').first().text().replace(/\s+/g, ' ').trim() || null;

    const language =
      row.find('[itemprop="programmingLanguage"]').first().text().trim() || null;

    let starsTotal = 0;
    let forksTotal = 0;

    row.find('a.Link--muted').each((__, linkEl) => {
      const linkHref = $(linkEl).attr('href') || '';
      const text = $(linkEl).text().trim();
      if (linkHref.endsWith('/stargazers')) {
        starsTotal = parseCompactNumber(text);
      } else if (linkHref.endsWith('/forks') || linkHref.endsWith('/network/members')) {
        forksTotal = parseCompactNumber(text);
      }
    });

    const periodText = row.find('span.float-sm-right').text().trim() || row.text();
    const periodRegex =
      since === 'daily'
        ? /([\d,]+)\s+stars?\s+today/i
        : /([\d,]+)\s+stars?\s+this\s+month/i;
    const match = periodText.match(periodRegex) || periodText.match(/([\d,]+)\s+stars?/i);
    const starsPeriod = match ? parseCompactNumber(match[1]) : 0;

    results.push({
      full_name: `${ownerLogin}/${name}`,
      owner_login: ownerLogin,
      name,
      html_url: `https://github.com/${ownerLogin}/${name}`,
      description,
      language,
      stars_total: starsTotal,
      forks_total: forksTotal,
      stars_period: starsPeriod,
    });
  });

  return results;
}

export async function fetchGitHubTrending(
  since: 'daily' | 'monthly',
  proxyUrl?: string,
): Promise<TrendingRepo[] | null> {
  const url = `https://github.com/trending?since=${since}`;
  try {
    const res = await fetchWithProxy(url, {
      proxyUrl,
      timeoutMs: 6000,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const parsed = parseTrendingHtml(html, since);
    return parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export async function testTrendingConnectivity(proxyUrl?: string): Promise<{
  ok: boolean;
  latencyMs: number;
  count: number;
  message: string;
}> {
  const start = Date.now();
  const items = await fetchGitHubTrending('daily', proxyUrl);
  const latencyMs = Date.now() - start;
  if (items && items.length > 0) {
    return {
      ok: true,
      latencyMs,
      count: items.length,
      message: `抓取成功 (${items.length} 条记录)`,
    };
  }
  return {
    ok: false,
    latencyMs,
    count: 0,
    message: proxyUrl?.trim()
      ? '代理无法连通 github.com/trending，已启用 API+本地差分降级'
      : '未配置代理且直连超时，已启用 API+本地差分降级',
  };
}
