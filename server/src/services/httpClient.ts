import { fetch as undiciFetch, ProxyAgent, type RequestInit as UndiciRequestInit } from 'undici';

export interface FetchOptions {
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  proxyUrl?: string;
  timeoutMs?: number;
}

const agentCache = new Map<string, ProxyAgent>();

function getProxyAgent(proxyUrl: string): ProxyAgent {
  const normalized = proxyUrl.trim();
  let agent = agentCache.get(normalized);
  if (!agent) {
    agent = new ProxyAgent(normalized);
    agentCache.set(normalized, agent);
  }
  return agent;
}

export async function fetchWithProxy(
  url: string,
  options: FetchOptions = {},
): Promise<Response> {
  const timeoutMs = options.timeoutMs ?? 10000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const proxyUrl = options.proxyUrl?.trim();
    if (proxyUrl) {
      const dispatcher = getProxyAgent(proxyUrl);
      const init: UndiciRequestInit = {
        method: options.method ?? 'GET',
        headers: options.headers,
        body: options.body,
        dispatcher,
        signal: controller.signal,
      };
      const res = await undiciFetch(url, init);
      return res as unknown as Response;
    }

    return await fetch(url, {
      method: options.method ?? 'GET',
      headers: options.headers,
      body: options.body,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}
