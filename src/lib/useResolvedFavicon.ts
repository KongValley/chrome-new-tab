import { useEffect, useRef, useState } from 'react';
import type { CachedFavicon } from '../types';
import { getFaviconUrl } from './utils';
import {
  getFaviconCacheKey,
  hasChromeFaviconApi,
  isProjectFaviconKey,
  resolveLinkFavicon,
} from './favicon';

interface UseResolvedFaviconOptions {
  url: string;
  enabled: boolean;
  hydrated: boolean;
  cached?: CachedFavicon;
  onCacheFavicon?: (key: string, entry: CachedFavicon) => void;
}

export function useResolvedFavicon({
  url,
  enabled,
  hydrated,
  cached,
  onCacheFavicon,
}: UseResolvedFaviconOptions): {
  iconSrc: string;
  failed: boolean;
  onError: () => void;
} {
  const [failed, setFailed] = useState(false);
  const cachedRef = useRef(cached);
  cachedRef.current = cached;
  const hasCached = Boolean(cached?.dataUrl);
  const prevHasCachedRef = useRef(hasCached);
  const [refreshTick, setRefreshTick] = useState(0);

  const cacheKey = enabled && url ? getFaviconCacheKey(url) : '';
  const canResolve = hasChromeFaviconApi() || isProjectFaviconKey(cacheKey);

  useEffect(() => {
    setFailed(false);
  }, [url, cached?.dataUrl]);

  useEffect(() => {
    if (prevHasCachedRef.current && !hasCached) {
      setRefreshTick((t) => t + 1);
    }
    prevHasCachedRef.current = hasCached;
  }, [hasCached]);

  useEffect(() => {
    if (!enabled || !hydrated || !url || !cacheKey || !canResolve || !onCacheFavicon) {
      return;
    }
    let cancelled = false;
    void resolveLinkFavicon(url, cachedRef.current).then((resolved) => {
      if (cancelled || !resolved) return;
      onCacheFavicon(cacheKey, resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, hydrated, url, cacheKey, canResolve, onCacheFavicon, refreshTick]);

  const iconSrc =
    enabled && url
      ? cached?.dataUrl || (!canResolve ? getFaviconUrl(url) : '')
      : '';

  return {
    iconSrc,
    failed,
    onError: () => setFailed(true),
  };
}
