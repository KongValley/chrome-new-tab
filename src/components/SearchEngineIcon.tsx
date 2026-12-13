import { useEffect, useState } from 'react';
import type { CachedFavicon, SearchEngine } from '../types';
import { getFaviconUrl, normalizeUrl } from '../lib/utils';
import {
  getFaviconCacheKey,
  hasChromeFaviconApi,
  resolveLinkFavicon,
} from '../lib/favicon';

interface SearchEngineIconProps {
  engine?: SearchEngine;
  size?: number;
  className?: string;
  hydrated?: boolean;
  faviconCache?: Record<string, CachedFavicon>;
  onCacheFavicon?: (key: string, entry: CachedFavicon) => void;
}

function getEngineOriginUrl(urlTemplate: string): string {
  const cleaned = urlTemplate.replace('{query}', '');
  try {
    return `${new URL(normalizeUrl(cleaned)).origin}/`;
  } catch {
    return cleaned;
  }
}

function detectBrand(engine?: SearchEngine): string | null {
  if (!engine) return null;
  const id = engine.id.toLowerCase();
  const url = engine.urlTemplate.toLowerCase();
  if (id === 'google' || url.includes('google.com')) return 'google';
  if (id === 'bing' || url.includes('bing.com')) return 'bing';
  if (id === 'baidu' || url.includes('baidu.com')) return 'baidu';
  if (id === 'duckduckgo' || url.includes('duckduckgo.com')) return 'duckduckgo';
  if (id === 'github' || url.includes('github.com')) return 'github';
  if (id === 'bilibili' || url.includes('bilibili.com')) return 'bilibili';
  return null;
}

export function SearchEngineIcon({
  engine,
  size = 16,
  className = '',
  hydrated = true,
  faviconCache,
  onCacheFavicon,
}: SearchEngineIconProps) {
  const [faviconError, setFaviconError] = useState(false);
  const brand = detectBrand(engine);
  const siteUrl = !brand && engine ? getEngineOriginUrl(engine.urlTemplate) : '';
  const cacheKey = siteUrl ? getFaviconCacheKey(siteUrl) : '';
  const cached = cacheKey ? faviconCache?.[cacheKey] : undefined;
  const inExtension = hasChromeFaviconApi();

  useEffect(() => {
    setFaviconError(false);
  }, [siteUrl, cached?.dataUrl]);

  useEffect(() => {
    if (
      brand ||
      !hydrated ||
      !siteUrl ||
      !cacheKey ||
      !inExtension ||
      !onCacheFavicon
    ) {
      return;
    }
    let cancelled = false;
    void resolveLinkFavicon(siteUrl, cached).then((resolved) => {
      if (cancelled || !resolved) return;
      onCacheFavicon(cacheKey, resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [
    brand,
    hydrated,
    siteUrl,
    cacheKey,
    inExtension,
    cached?.source,
    cached?.updatedAt,
    onCacheFavicon,
  ]);

  if (brand === 'google') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.01h3.88c2.27-2.09 3.54-5.17 3.54-8.88z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.01c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.1A11.99 11.99 0 0 0 12 24z"
        />
        <path
          fill="#FBBC05"
          d="M5.28 14.28A7.22 7.22 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.29A11.99 11.99 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.1z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.99 3.1c.95-2.85 3.6-4.97 6.72-4.97z"
        />
      </svg>
    );
  }

  if (brand === 'bing') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          fill="#008373"
          d="M5 3v16.5l4.25 2.5L19 16.5v-4.2L11.2 9.4l1.55 3.85 2.75.95-6.25 3.6V5.5L5 3z"
        />
        <path
          fill="#00B4A0"
          d="M11.2 9.4 19 12.3v4.2L9.25 22l-.02-4.2 6.27-3.6-2.75-.95-1.55-3.85z"
        />
      </svg>
    );
  }

  if (brand === 'baidu') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <ellipse cx="6.2" cy="9.5" rx="2" ry="2.7" transform="rotate(-14 6.2 9.5)" fill="#2932E1" />
        <ellipse cx="9.9" cy="6.4" rx="2" ry="2.7" transform="rotate(-4 9.9 6.4)" fill="#2932E1" />
        <ellipse cx="14.5" cy="6.6" rx="2" ry="2.7" transform="rotate(8 14.5 6.6)" fill="#2932E1" />
        <ellipse cx="18.1" cy="10.1" rx="2" ry="2.6" transform="rotate(18 18.1 10.1)" fill="#2932E1" />
        <path
          fill="#2932E1"
          d="M12.1 10.6c-2.6 0-5.4 2.1-5.8 5.2-.3 2.4 1.3 4.3 3.7 4.3 1.2 0 2.1-.4 2.6-.4s1.3.4 2.5.4c2.3 0 3.7-1.7 3.5-4-.3-3.1-3.3-5.5-6.5-5.5z"
        />
      </svg>
    );
  }

  if (brand === 'duckduckgo') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="11" fill="#DE5833" />
        <path
          fill="#FFFFFF"
          d="M11.6 5.4c-2.5 0-4.4 1.8-4.4 4.2 0 1.4.4 3.4.5 5.4.1 1.7 1.3 3 3.2 3h3.4c1.3 0 2.3-.7 2.4-1.8.1-1.3-.9-2.2-2.2-2.6 1.5-.3 3.5-.7 3.5-1.7 0-.8-1.5-1.1-3.2-1.3.3-.6.5-1.3.5-2 0-1.9-1.5-3.2-3.7-3.2z"
        />
        <circle cx="10.7" cy="9.5" r="0.9" fill="#1F2937" />
        <circle cx="13.4" cy="9.5" r="0.9" fill="#1F2937" />
        <path
          fill="#F59E0B"
          d="M12.6 11.1c1.7-.2 4.6-.1 4.6.8 0 .8-2.4 1.3-4.3 1.2-.8-.1-1.1-.4-1.1-.9 0-.6.3-1 .8-1.1z"
        />
        <path fill="#65A30D" d="M9.6 15.6 12 16.8l2.4-1.2v2.4L12 16.9l-2.4 1.1z" />
      </svg>
    );
  }

  if (brand === 'github') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="currentColor"
        className={`shrink-0 text-zinc-900 dark:text-zinc-100 ${className}`}
        aria-hidden="true"
      >
        <path
          fillRule="evenodd"
          clipRule="evenodd"
          d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.5 0-.25-.01-1.08-.01-1.96-2.92.63-3.54-1.24-3.54-1.24-.48-1.22-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.05.08 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.09-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.09 1.08-2.82-.11-.27-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.1 10.1 0 0 1 5.26 0c2-1.36 2.88-1.08 2.88-1.08.58 1.45.21 2.51.1 2.78.68.73 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.72.97.72 1.96 0 1.42-.01 2.56-.01 2.91 0 .28.19.61.73.5A10.51 10.51 0 0 0 22.5 12C22.5 6.2 17.8 1.5 12 1.5z"
        />
      </svg>
    );
  }

  if (brand === 'bilibili') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        className={`shrink-0 ${className}`}
        aria-hidden="true"
      >
        <path
          fill="#FB7299"
          d="M7.6 3.2a.9.9 0 0 1 1.27.06L11 5.6h2l2.13-2.34a.9.9 0 1 1 1.33 1.21L15.4 5.6h2.8A3.8 3.8 0 0 1 22 9.4v7.8a3.8 3.8 0 0 1-3.8 3.8H5.8A3.8 3.8 0 0 1 2 17.2V9.4a3.8 3.8 0 0 1 3.8-3.8h2.8L7.54 4.47a.9.9 0 0 1 .06-1.27zM5.8 7.6A1.8 1.8 0 0 0 4 9.4v7.8A1.8 1.8 0 0 0 5.8 19h12.4a1.8 1.8 0 0 0 1.8-1.8V9.4a1.8 1.8 0 0 0-1.8-1.8H5.8z"
        />
        <rect x="7.5" y="10.8" width="2.1" height="3.2" rx="1" fill="#FB7299" />
        <rect x="14.4" y="10.8" width="2.1" height="3.2" rx="1" fill="#FB7299" />
      </svg>
    );
  }

  // Custom search engine: prefer local cached/native favicon, then accent monogram
  const faviconUrl =
    cached?.dataUrl || (!inExtension && siteUrl ? getFaviconUrl(siteUrl) : '');

  if (faviconUrl && !faviconError) {
    return (
      <img
        src={faviconUrl}
        alt=""
        width={size}
        height={size}
        style={{ width: size, height: size }}
        className={`shrink-0 rounded-[4px] object-contain ${className}`}
        onError={() => setFaviconError(true)}
      />
    );
  }

  const initial = (engine?.name?.trim()[0] || '?').toUpperCase();
  return (
    <span
      style={{
        width: size,
        height: size,
        backgroundColor: engine?.accent ?? '#6366F1',
        fontSize: Math.max(9, Math.round(size * 0.62)),
      }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white leading-none ${className}`}
      aria-hidden="true"
    >
      {initial}
    </span>
  );
}
