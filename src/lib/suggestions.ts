import type { SearchEngine } from '../types';
import { getDomain } from './utils';

type SuggestionProvider = 'google' | 'bing' | 'baidu' | 'duckduckgo' | 'bilibili';
export type SuggestionEngineRef = Pick<SearchEngine, 'id' | 'urlTemplate'>;

interface CacheEntry {
  items: string[];
  expiresAt: number | null;
}

const MAX_SUGGESTIONS = 8;
const CACHE_LIMIT = 120;
const REQUEST_TIMEOUT_MS = 2500;
const PROVIDER_COOLDOWN_MS = 5 * 60 * 1000;
const FALLBACK_CACHE_TTL_MS = 60 * 1000;

const suggestionCache = new Map<string, CacheEntry>();
const failedProviders = new Map<SuggestionProvider, number>();

function cleanSuggestions(items: unknown[], limit = MAX_SUGGESTIONS): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    if (typeof raw !== 'string') continue;
    const text = raw.trim();
    if (!text) continue;
    const key = text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(text);
    if (result.length >= limit) break;
  }
  return result;
}

function createLinkedSignal(
  outerSignal: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cleanup: () => void } {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);

  const onOuterAbort = () => controller.abort();
  if (outerSignal) {
    if (outerSignal.aborted) {
      controller.abort();
    } else {
      outerSignal.addEventListener('abort', onOuterAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      outerSignal?.removeEventListener('abort', onOuterAbort);
    },
  };
}

async function fetchJsonWithTimeout(
  url: string,
  outerSignal?: AbortSignal,
): Promise<unknown> {
  const { signal, cleanup } = createLinkedSignal(outerSignal, REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    cleanup();
  }
}

async function fetchGoogle(query: string, signal?: AbortSignal): Promise<string[]> {
  const lang = encodeURIComponent(navigator.language || 'zh-CN');
  const url = `https://suggestqueries.google.com/complete/search?client=firefox&hl=${lang}&q=${encodeURIComponent(query)}`;
  const data = await fetchJsonWithTimeout(url, signal);
  if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
  return cleanSuggestions(data[1]);
}

async function fetchBing(query: string, signal?: AbortSignal): Promise<string[]> {
  const url = `https://api.bing.com/qsonhs.aspx?q=${encodeURIComponent(query)}`;
  const data = (await fetchJsonWithTimeout(url, signal)) as {
    AS?: {
      Results?: Array<{
        Suggests?: Array<{ Txt?: string }>;
      }>;
    };
  };
  const suggests =
    data?.AS?.Results?.flatMap((group) =>
      (group.Suggests ?? []).map((item) => item.Txt),
    ) ?? [];
  return cleanSuggestions(suggests);
}

async function fetchBaidu(query: string, signal?: AbortSignal): Promise<string[]> {
  const url = `https://www.baidu.com/sugrec?prod=pc&wd=${encodeURIComponent(query)}`;
  const data = (await fetchJsonWithTimeout(url, signal)) as {
    g?: Array<{ q?: string }>;
  };
  const suggests = (data?.g ?? []).map((item) => item.q);
  return cleanSuggestions(suggests);
}

async function fetchDuckDuckGo(query: string, signal?: AbortSignal): Promise<string[]> {
  const url = `https://duckduckgo.com/ac/?q=${encodeURIComponent(query)}&type=list`;
  const data = await fetchJsonWithTimeout(url, signal);
  if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
  return cleanSuggestions(data[1]);
}

async function fetchBilibili(query: string, signal?: AbortSignal): Promise<string[]> {
  const url = `https://s.search.bilibili.com/main/suggest?term=${encodeURIComponent(query)}`;
  const data = (await fetchJsonWithTimeout(url, signal)) as {
    result?: {
      tag?: Array<{ value?: string; term?: string }>;
    };
  };
  const suggests = (data?.result?.tag ?? []).map((item) => item.value ?? item.term);
  return cleanSuggestions(suggests);
}

const PROVIDER_FETCHERS: Record<
  SuggestionProvider,
  (query: string, signal?: AbortSignal) => Promise<string[]>
> = {
  google: fetchGoogle,
  bing: fetchBing,
  baidu: fetchBaidu,
  duckduckgo: fetchDuckDuckGo,
  bilibili: fetchBilibili,
};

function matchesHost(host: string, brand: string): boolean {
  return (
    host === brand ||
    host.startsWith(`${brand}.`) ||
    host.includes(`.${brand}.`)
  );
}

function resolveProviders(engine?: SuggestionEngineRef): SuggestionProvider[] {
  const id = engine?.id.toLowerCase() ?? '';
  const host = engine?.urlTemplate ? getDomain(engine.urlTemplate).toLowerCase() : '';

  if (id === 'google' || matchesHost(host, 'google')) {
    return ['google', 'bing', 'baidu'];
  }
  if (id === 'bing' || matchesHost(host, 'bing')) {
    return ['bing', 'baidu', 'google'];
  }
  if (id === 'baidu' || matchesHost(host, 'baidu')) {
    return ['baidu', 'bing'];
  }
  if (id === 'duckduckgo' || matchesHost(host, 'duckduckgo')) {
    return ['duckduckgo', 'bing', 'google'];
  }
  if (id === 'bilibili' || matchesHost(host, 'bilibili')) {
    return ['bilibili', 'baidu', 'bing'];
  }
  return ['bing', 'baidu', 'google'];
}

function getCacheKey(engine: SuggestionEngineRef | undefined, query: string): string {
  const primary = resolveProviders(engine)[0];
  return `${primary}:${query.trim().toLowerCase()}`;
}

function readCacheEntry(key: string): string[] | undefined {
  const entry = suggestionCache.get(key);
  if (!entry) return undefined;
  if (entry.expiresAt !== null && Date.now() >= entry.expiresAt) {
    suggestionCache.delete(key);
    return undefined;
  }
  return entry.items;
}

export function getCachedSuggestions(
  query: string,
  engine?: SuggestionEngineRef,
): string[] | undefined {
  const trimmed = query.trim();
  if (!trimmed) return [];
  return readCacheEntry(getCacheKey(engine, trimmed));
}

function setCachedSuggestions(
  key: string,
  items: string[],
  isFallback: boolean,
): void {
  if (suggestionCache.has(key)) {
    suggestionCache.delete(key);
  } else if (suggestionCache.size >= CACHE_LIMIT) {
    const oldest = suggestionCache.keys().next().value;
    if (oldest !== undefined) suggestionCache.delete(oldest);
  }
  suggestionCache.set(key, {
    items,
    expiresAt: isFallback ? Date.now() + FALLBACK_CACHE_TTL_MS : null,
  });
}

export async function fetchSearchSuggestions(
  query: string,
  engine?: SuggestionEngineRef,
  signal?: AbortSignal,
): Promise<string[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const cacheKey = getCacheKey(engine, trimmed);
  const cached = readCacheEntry(cacheKey);
  if (cached !== undefined) return cached;

  const providers = resolveProviders(engine);
  const now = Date.now();
  const healthy = providers.filter((p) => {
    const failedAt = failedProviders.get(p);
    return !failedAt || now - failedAt >= PROVIDER_COOLDOWN_MS;
  });
  // Only query healthy providers; fall back to full list only when all are in cooldown
  const candidates = healthy.length > 0 ? healthy : providers;

  for (const provider of candidates) {
    if (signal?.aborted) return [];
    try {
      const items = await PROVIDER_FETCHERS[provider](trimmed, signal);
      failedProviders.delete(provider);
      setCachedSuggestions(cacheKey, items, provider !== providers[0]);
      return items;
    } catch {
      if (signal?.aborted) return [];
      failedProviders.set(provider, Date.now());
    }
  }

  return [];
}
