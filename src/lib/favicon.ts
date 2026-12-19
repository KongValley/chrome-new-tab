import type { CachedFavicon } from '../types';
import { normalizeUrl } from './utils';

type RemoteFaviconProvider = 'faviconim' | 'ddg' | 'google';

const CACHE_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
// Match GitHub Pages' 10-minute cache lifetime for project homepages.
const PROJECT_CACHE_REFRESH_MS = 10 * 60 * 1000;
const MAX_PAGE_HEADER_BYTES = 64 * 1024;
const REQUEST_TIMEOUT_MS = 4000;
const PROVIDER_COOLDOWN_MS = 5 * 60 * 1000;
const MAX_INLINE_RASTER_BYTES = 8 * 1024;
const MAX_INLINE_SVG_BYTES = 16 * 1024;
const MAX_FALLBACK_BYTES = 32 * 1024;
const MAX_DOWNLOAD_BYTES = 512 * 1024;
const MAX_CACHE_ENTRIES = 100;

const failedRemoteProviders = new Map<RemoteFaviconProvider, number>();
const inFlightResolutions = new Map<string, Promise<CachedFavicon | null>>();
let chromeDefaultGlobePromise: Promise<Uint8Array | null> | null = null;

export function hasChromeFaviconApi(): boolean {
  return (
    typeof chrome !== 'undefined' &&
    Boolean(chrome.runtime?.id) &&
    typeof chrome.runtime?.getURL === 'function'
  );
}

// GitHub Pages hosts independent sites under /<repository>/ on one domain.
function githubPagesRoot(url: URL): string | null {
  if (!url.hostname.endsWith('.github.io') || url.port || !/^https?:$/.test(url.protocol)) return null;
  const project = url.pathname.split('/')[1];
  if (!project || project === 'index.html') return null;
  return `https://${url.hostname}/${project}/`;
}

export function isProjectFaviconKey(key: string): boolean {
  return key.startsWith('https://');
}

export function getFaviconCacheKey(url: string): string {
  try {
    const u = new URL(normalizeUrl(url));
    return githubPagesRoot(u) ?? u.host.toLowerCase();
  } catch {
    return '';
  }
}

export function getFaviconTone(image: HTMLImageElement): 'dark' | 'light' | 'mixed' | null {
  const size = 24;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return null;

  let pixels: Uint8ClampedArray;
  try {
    context.drawImage(image, 0, 0, size, size);
    pixels = context.getImageData(0, 0, size, size).data;
  } catch {
    // A direct cross-origin image in the web preview may block pixel access.
    return null;
  }

  // Weight by opacity so transparent padding and antialiased edges do not dominate.
  let total = 0;
  let dark = 0;
  let light = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const alpha = pixels[i + 3];
    if (!alpha) continue;
    total += alpha;
    const min = Math.min(pixels[i], pixels[i + 1], pixels[i + 2]);
    const max = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]);
    if (max - min > 32) continue;
    if (max < 105) dark += alpha;
    if (min > 160) light += alpha;
  }

  // Preserve multicolour marks and icons with their own contrasting background.
  if (dark > total * 0.9) return 'dark';
  if (light > total * 0.9) return 'light';
  return 'mixed';
}

function isPrivateHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (!h || !h.includes('.')) return true;
  if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (h === '::1' || h.startsWith('[')) return true;
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 169 && b === 254) return true;
  }
  return false;
}

function bytesEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.byteLength !== b.byteLength) return false;
  for (let i = 0; i < a.byteLength; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read favicon blob'));
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.readAsDataURL(blob);
  });
}

function resizeRasterBlobToPngDataUrl(blob: Blob, maxSize = 64): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to decode favicon image'));
    };
    img.onload = () => {
      try {
        const w = img.naturalWidth || maxSize;
        const h = img.naturalHeight || maxSize;
        const scale = Math.min(1, maxSize / Math.max(w, h));
        const targetW = Math.max(1, Math.round(w * scale));
        const targetH = Math.max(1, Math.round(h * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/png'));
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.src = objectUrl;
  });
}

async function blobToCompactDataUrl(blob: Blob): Promise<string | null> {
  if (blob.size === 0 || blob.size > MAX_DOWNLOAD_BYTES) return null;

  const mime = blob.type.split(';')[0].trim().toLowerCase();
  if (
    mime &&
    !mime.startsWith('image/') &&
    mime !== 'application/octet-stream'
  ) {
    return null;
  }

  if (mime === 'image/svg+xml') {
    if (blob.size > MAX_INLINE_SVG_BYTES) return null;
    const text = await blob.text();
    // Guard against favicon.im generic fallback SVG
    if (text.includes('fill="#808080"') && text.includes('>f</text>')) {
      return null;
    }
    return await blobToDataUrl(blob);
  }

  if (blob.size <= MAX_INLINE_RASTER_BYTES) {
    return await blobToDataUrl(blob);
  }

  try {
    return await resizeRasterBlobToPngDataUrl(blob, 64);
  } catch {
    if (blob.size <= MAX_FALLBACK_BYTES) {
      return await blobToDataUrl(blob);
    }
    return null;
  }
}

// Some Pages projects bundle their entire app in one HTML file. Stop once
// the icon declaration is complete, even if the rest of the page is large.
async function readProjectIcon(response: Response): Promise<string | null> {
  const reader = response.body?.getReader();
  if (!reader) return null;
  const decoder = new TextDecoder();
  let html = '';
  let remaining = MAX_PAGE_HEADER_BYTES;
  try {
    while (remaining > 0) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value.subarray(0, remaining), { stream: true });
      html += chunk;
      remaining -= value.byteLength;
      if (!chunk.includes('>')) continue;
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const href = doc.head.querySelector('link[rel~="icon" i][href]')?.getAttribute('href');
      if (href) return href;
      if (/<\/head\s*>|<body[\s>]/i.test(html)) break;
    }
    return null;
  } finally {
    void reader.cancel().catch(() => {});
  }
}

async function fetchProjectFavicon(root: string): Promise<string | null> {
  const options: RequestInit = {
    cache: 'no-cache',
    credentials: 'omit',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  };
  try {
    const page = await fetch(root, options);
    if (!page.ok || !page.headers.get('content-type')?.includes('text/html')) return null;
    const href = await readProjectIcon(page);
    if (!href) return null;
    const icon = new URL(href, root);
    const sameSite = icon.protocol === 'https:' && icon.origin === new URL(root).origin;
    if (!sameSite && !/^data:image\//i.test(icon.href)) return null;
    const response = await fetch(icon, options);
    if (!response.ok || Number(response.headers.get('content-length')) > MAX_DOWNLOAD_BYTES) return null;
    const dataUrl = await blobToCompactDataUrl(await response.blob());
    if (!dataUrl) return null;
    const image = new Image();
    image.src = dataUrl;
    await image.decode();
    return dataUrl;
  } catch {
    return null;
  }
}

function getChromeFaviconEndpoint(pageUrl: string, size = 64): string {
  const url = new URL(chrome.runtime.getURL('/_favicon/'));
  url.searchParams.set('pageUrl', pageUrl);
  url.searchParams.set('size', String(size));
  return url.toString();
}

function getChromeDefaultGlobeBytes(): Promise<Uint8Array | null> {
  if (!chromeDefaultGlobePromise) {
    chromeDefaultGlobePromise = (async () => {
      try {
        const res = await fetch(
          getChromeFaviconEndpoint('https://lumen-nonexistent.invalid/', 64),
        );
        if (!res.ok) {
          chromeDefaultGlobePromise = null;
          return null;
        }
        return new Uint8Array(await res.arrayBuffer());
      } catch {
        chromeDefaultGlobePromise = null;
        return null;
      }
    })();
  }
  return chromeDefaultGlobePromise;
}

async function fetchChromeNativeFavicon(
  normalizedUrl: string,
): Promise<string | null> {
  if (!hasChromeFaviconApi()) return null;
  try {
    const [defaultBytes, res] = await Promise.all([
      getChromeDefaultGlobeBytes(),
      fetch(getChromeFaviconEndpoint(normalizedUrl, 64)),
    ]);
    if (!defaultBytes || !res.ok) return null;
    const buffer = await res.arrayBuffer();
    const bytes = new Uint8Array(buffer);
    if (bytes.byteLength === 0 || bytesEqual(bytes, defaultBytes)) {
      return null;
    }
    const blob = new Blob([buffer], {
      type: res.headers.get('content-type') || 'image/png',
    });
    return await blobToCompactDataUrl(blob);
  } catch {
    return null;
  }
}

function buildRemoteUrl(
  provider: RemoteFaviconProvider,
  hostname: string,
): string {
  const encoded = encodeURIComponent(hostname);
  if (provider === 'faviconim') {
    return `https://favicon.im/${encoded}?larger=true&throw-error-on-404=true`;
  }
  if (provider === 'ddg') {
    return `https://icons.duckduckgo.com/ip3/${encoded}.ico`;
  }
  return `https://www.google.com/s2/favicons?domain=${encoded}&sz=64`;
}

async function fetchRemoteFavicon(normalizedUrl: string): Promise<string | null> {
  let hostname = '';
  try {
    hostname = new URL(normalizedUrl).hostname;
  } catch {
    return null;
  }
  if (isPrivateHost(hostname)) return null;

  const allProviders: RemoteFaviconProvider[] = ['faviconim', 'ddg', 'google'];
  const now = Date.now();
  const healthy = allProviders.filter((p) => {
    const failedAt = failedRemoteProviders.get(p);
    return !failedAt || now - failedAt >= PROVIDER_COOLDOWN_MS;
  });
  const candidates = healthy.length > 0 ? healthy : allProviders;

  for (const provider of candidates) {
    try {
      const res = await fetch(buildRemoteUrl(provider, hostname), {
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (res.status === 404) {
        // Provider is reachable, just doesn't have this domain's icon
        failedRemoteProviders.delete(provider);
        continue;
      }
      if (!res.ok) {
        failedRemoteProviders.set(provider, Date.now());
        continue;
      }
      const blob = await res.blob();
      failedRemoteProviders.delete(provider);
      const dataUrl = await blobToCompactDataUrl(blob);
      if (dataUrl) return dataUrl;
    } catch {
      failedRemoteProviders.set(provider, Date.now());
    }
  }

  return null;
}

export function resolveLinkFavicon(
  rawUrl: string,
  cached: CachedFavicon | undefined,
): Promise<CachedFavicon | null> {
  const normalizedUrl = normalizeUrl(rawUrl);
  const key = getFaviconCacheKey(normalizedUrl);
  if (!key) return Promise.resolve(null);

  const project = isProjectFaviconKey(key);
  const preferredSource = project ? 'page' : 'chrome';
  const refreshMs = project ? PROJECT_CACHE_REFRESH_MS : CACHE_REFRESH_MS;
  if (cached?.source === preferredSource && Date.now() - cached.updatedAt < refreshMs) {
    return Promise.resolve(null);
  }

  if (!project && !hasChromeFaviconApi()) {
    // Non-extension dev preview: rely on direct <img> fallback without CORS fetch
    return Promise.resolve(null);
  }

  const existing = inFlightResolutions.get(key);
  if (existing) return existing;

  const task = (async (): Promise<CachedFavicon | null> => {
    // Chrome may return another project's icon for the same host.
    if (project) {
      const dataUrl = await fetchProjectFavicon(key);
      if (dataUrl) return { dataUrl, source: 'page', updatedAt: Date.now() };
      if (cached?.dataUrl) return null;
    }

    const chromeDataUrl = await fetchChromeNativeFavicon(normalizedUrl);
    if (chromeDataUrl) {
      return {
        dataUrl: chromeDataUrl,
        source: 'chrome',
        updatedAt: Date.now(),
      };
    }

    // Domain-only providers cannot distinguish projects on a shared host.
    if (project || cached?.dataUrl) {
      return null;
    }

    // First-time fetch for an unvisited link.
    const remoteDataUrl = await fetchRemoteFavicon(normalizedUrl);
    if (remoteDataUrl) {
      return {
        dataUrl: remoteDataUrl,
        source: 'remote',
        updatedAt: Date.now(),
      };
    }

    return null;
  })().finally(() => {
    inFlightResolutions.delete(key);
  });

  inFlightResolutions.set(key, task);
  return task;
}

export function pruneFaviconCache(
  cache: Record<string, CachedFavicon>,
  maxEntries = MAX_CACHE_ENTRIES,
): Record<string, CachedFavicon> {
  const entries = Object.entries(cache);
  if (entries.length <= maxEntries) return cache;
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, maxEntries));
}
