import crypto from 'node:crypto';
import type { AppSettings, RepositoryRecord } from '../types/models.js';
import { fetchWithProxy } from './httpClient.js';

export type SummarizeResult =
  | { ok: true; summaryZh: string; sourceHash: string }
  | { ok: false; error: string };

export function computeSourceHash(
  description: string | null,
  readmeExcerpt: string | null,
): string {
  const payload = `${description ?? ''}||${readmeExcerpt ?? ''}`;
  return crypto.createHash('sha256').update(payload).digest('hex');
}

function buildChatEndpoint(baseUrlRaw: string): string {
  const baseUrl = baseUrlRaw.replace(/\/+$/, '');
  return baseUrl.endsWith('/chat/completions')
    ? baseUrl
    : `${baseUrl}/chat/completions`;
}

async function extractErrorDetail(res: Response): Promise<string> {
  const raw = await res.text().catch(() => '');
  if (!raw) return `HTTP ${res.status}`;
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } | string; message?: string };
    const msg =
      typeof parsed.error === 'string'
        ? parsed.error
        : parsed.error?.message || parsed.message || raw;
    return `HTTP ${res.status}: ${String(msg).slice(0, 200)}`;
  } catch {
    return `HTTP ${res.status}: ${raw.slice(0, 200)}`;
  }
}

export async function summarizeRepoZhDetailed(
  repo: Pick<
    RepositoryRecord,
    | 'full_name'
    | 'description'
    | 'readme_excerpt'
    | 'topics'
    | 'language'
    | 'ai_summary_zh'
    | 'ai_summary_source_hash'
  >,
  settings: AppSettings,
  force = false,
): Promise<SummarizeResult> {
  if (!settings.ai_enabled) {
    return { ok: false, error: '未开启 AI 中文摘要' };
  }
  if (!settings.ai_api_key.trim() || !settings.ai_api_base_url.trim()) {
    return { ok: false, error: '缺少 API Base URL 或 API Key' };
  }

  const hash = computeSourceHash(repo.description, repo.readme_excerpt);
  if (!force && repo.ai_summary_zh && repo.ai_summary_source_hash === hash) {
    return { ok: true, summaryZh: repo.ai_summary_zh, sourceHash: hash };
  }

  const endpoint = buildChatEndpoint(settings.ai_api_base_url);

  const prompt = [
    `仓库名: ${repo.full_name}`,
    `语言: ${repo.language ?? '未知'}`,
    `标签: ${repo.topics.slice(0, 6).join(', ') || '无'}`,
    `官方简介: ${repo.description ?? '无'}`,
    repo.readme_excerpt ? `README摘要: ${repo.readme_excerpt}` : '',
    '',
    '请用简练自然的中文总结该开源项目的核心功能与适用场景，输出1句话（不超过60个汉字），不要输出序号、引号或前缀。',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await fetchWithProxy(endpoint, {
      method: 'POST',
      proxyUrl: settings.http_proxy,
      timeoutMs: 45000,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.ai_api_key.trim()}`,
      },
      body: JSON.stringify({
        model: settings.ai_model || 'gpt-4o-mini',
        messages: [
          {
            role: 'system',
            content: '你是专业的技术开源项目分析师，只返回精炼准确的中文功能介绍。',
          },
          { role: 'user', content: prompt },
        ],
        temperature: 0.2,
        max_tokens: 2048,
      }),
    });

    if (!res.ok) {
      return { ok: false, error: await extractErrorDetail(res) };
    }

    const data = (await res.json()) as {
      choices?: Array<{
        message?: { content?: string | null };
        finish_reason?: string | null;
      }>;
      usage?: {
        completion_tokens_details?: { reasoning_tokens?: number };
      };
    };

    const choice = data.choices?.[0];
    const content = choice?.message?.content?.trim();
    if (!content) {
      const reason = choice?.finish_reason ?? 'unknown';
      const reasoningTokens = data.usage?.completion_tokens_details?.reasoning_tokens;
      const detail =
        reasoningTokens !== undefined
          ? `finish_reason=${reason}, reasoning_tokens=${reasoningTokens}`
          : `finish_reason=${reason}`;
      return {
        ok: false,
        error: `模型返回内容为空 (${detail})`,
      };
    }

    return {
      ok: true,
      summaryZh: content.replace(/^["'「]+|["'」]+$/g, ''),
      sourceHash: hash,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '网络请求异常',
    };
  }
}

export async function summarizeRepoZh(
  repo: Pick<
    RepositoryRecord,
    | 'full_name'
    | 'description'
    | 'readme_excerpt'
    | 'topics'
    | 'language'
    | 'ai_summary_zh'
    | 'ai_summary_source_hash'
  >,
  settings: AppSettings,
  force = false,
): Promise<{ summaryZh: string; sourceHash: string } | null> {
  const res = await summarizeRepoZhDetailed(repo, settings, force);
  if (!res.ok) {
    if (settings.ai_enabled && settings.ai_api_key.trim()) {
      console.warn(`[GitHot AI] ${repo.full_name} 摘要生成失败: ${res.error}`);
    }
    return null;
  }
  return { summaryZh: res.summaryZh, sourceHash: res.sourceHash };
}

export async function testAiConnectivity(settings: AppSettings): Promise<{
  ok: boolean;
  latencyMs: number;
  message: string;
}> {
  if (!settings.ai_enabled) {
    return { ok: false, latencyMs: 0, message: '未开启 AI 中文摘要' };
  }
  if (!settings.ai_api_key.trim() || !settings.ai_api_base_url.trim()) {
    return { ok: false, latencyMs: 0, message: '缺少 API Base URL 或 API Key' };
  }

  const start = Date.now();
  const endpoint = buildChatEndpoint(settings.ai_api_base_url);

  try {
    const res = await fetchWithProxy(endpoint, {
      method: 'POST',
      proxyUrl: settings.http_proxy,
      timeoutMs: 20000,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${settings.ai_api_key.trim()}`,
      },
      body: JSON.stringify({
        model: settings.ai_model || 'gpt-4o-mini',
        messages: [{ role: 'user', content: '回复OK' }],
        max_tokens: 256,
      }),
    });
    const latencyMs = Date.now() - start;
    if (!res.ok) {
      return { ok: false, latencyMs, message: await extractErrorDetail(res) };
    }
    const data = (await res.json()) as {
      choices?: Array<{
        message?: { content?: string | null };
        finish_reason?: string | null;
      }>;
    };
    const choice = data.choices?.[0];
    const content = choice?.message?.content?.trim();
    if (!content && choice?.finish_reason === 'length') {
      return {
        ok: false,
        latencyMs,
        message: `模型 ${settings.ai_model} 输出被截断 (finish_reason=length)，请增大 max_tokens 或更换非推理模型`,
      };
    }
    return {
      ok: true,
      latencyMs,
      message: `模型 ${settings.ai_model || 'gpt-4o-mini'} 响应正常 (${latencyMs}ms)`,
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      message: err instanceof Error ? err.message : '连接失败',
    };
  }
}
