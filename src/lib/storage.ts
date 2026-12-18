import type {
  AppData,
  LocalAssets,
  QuickLink,
  QuickLinkItem,
} from '../types';
import { DEFAULT_APP_DATA, FONT_PRESETS, GREETING_SIZE, MAX_LINK_COLUMNS } from './defaults';
import { refreshFolderTitles } from './quickLinks';

const SYNC_KEY = 'lumen_tab_data_v1';
const LOCAL_KEY = 'lumen_tab_local_v1';
const STORAGE_UPDATED_AT_KEY = '__lumenTabUpdatedAt';

const hasChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.sync) && Boolean(chrome.storage?.local);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeQuickLinks(rawLinks: unknown[]): QuickLinkItem[] {
  const usedIds = new Set<string>();
  function uniqueId(id: string) {
    let candidate = id;
    let suffix = 1;
    while (usedIds.has(candidate)) candidate = `${id}-${++suffix}`;
    usedIds.add(candidate);
    return candidate;
  }

  function readLink(raw: unknown): QuickLink | null {
    if (!isRecord(raw)) return null;
    const { id, title, url, emoji, accent } = raw;
    if (typeof id !== 'string' || !id || typeof title !== 'string' || typeof url !== 'string' || !url.trim()) {
      return null;
    }
    const link: QuickLink = { id: uniqueId(id), title, url };
    if (typeof emoji === 'string') link.emoji = emoji;
    if (typeof accent === 'string') link.accent = accent;
    return link;
  }

  const items: QuickLinkItem[] = [];
  for (const raw of rawLinks) {
    if (isRecord(raw) && Array.isArray(raw.children)) {
      if (typeof raw.id !== 'string' || !raw.id || typeof raw.title !== 'string') continue;
      const id = uniqueId(raw.id);
      const children = raw.children.map(readLink).filter((child) => child !== null);
      if (children.length === 1 && raw.collecting !== true) {
        items.push(children[0]);
      } else {
        items.push({
          id,
          title: raw.title,
          autoTitle: typeof raw.autoTitle === 'boolean' ? raw.autoTitle : /^新建文件夹(?: \d+)?$/.test(raw.title),
          children,
          ...(raw.showTitle === false && { showTitle: false }),
          ...(children.length === 1 && { collecting: true }),
        });
      }
    } else {
      const link = readLink(raw);
      if (link) items.push(link);
    }
  }
  return refreshFolderTitles(items);
}

// A local quota fallback can be newer than an existing sync entry.
// For legacy entries without timestamps, keep the original sync preference.
let lastWriteTimestamp = 0;

function storedTimestamp(value: unknown): number {
  const stamp = isRecord(value) && value[STORAGE_UPDATED_AT_KEY];
  return typeof stamp === 'number' && Number.isSafeInteger(stamp) && stamp > 0 ? stamp : 0;
}

function normalizeLinkColumns(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_LINK_COLUMNS
    ? value
    : null;
}

function mergeAppData(stored: Partial<AppData> & { [STORAGE_UPDATED_AT_KEY]?: number } | undefined): AppData {
  if (!isRecord(stored)) {
    return structuredClone(DEFAULT_APP_DATA);
  }
  const { [STORAGE_UPDATED_AT_KEY]: _updatedAt, ...raw } = stored;
  const { greetingFont, greetingCustomFamily, greetingSize } = raw.font ?? {};
  return {
    ...DEFAULT_APP_DATA,
    ...raw,
    version: 1,
    searchEngines:
      Array.isArray(raw.searchEngines) && raw.searchEngines.length > 0
        ? raw.searchEngines
        : DEFAULT_APP_DATA.searchEngines,
    links: Array.isArray(raw.links)
      ? normalizeQuickLinks(raw.links)
      : structuredClone(DEFAULT_APP_DATA.links),
    todos: Array.isArray(raw.todos) ? raw.todos : DEFAULT_APP_DATA.todos,
    notes: Array.isArray(raw.notes) ? raw.notes : DEFAULT_APP_DATA.notes,
    wallpaper: {
      ...DEFAULT_APP_DATA.wallpaper,
      ...(raw.wallpaper ?? {}),
    },
    font: {
      ...DEFAULT_APP_DATA.font,
      ...(raw.font ?? {}),
      greetingFont: greetingFont && (greetingFont === 'custom' || FONT_PRESETS.some(({ id }) => id === greetingFont))
        ? greetingFont
        : 'inherit',
      greetingCustomFamily: typeof greetingCustomFamily === 'string' ? greetingCustomFamily : '',
      greetingSize: typeof greetingSize === 'number' && Number.isFinite(greetingSize)
        ? Math.min(GREETING_SIZE.max, Math.max(GREETING_SIZE.min, Math.round(greetingSize)))
        : null,
      scale: (() => {
        const s = (raw.font as { scale?: unknown } | undefined)?.scale;
        if (typeof s === 'number' && Number.isFinite(s)) {
          return Math.min(140, Math.max(75, Math.round(s)));
        }
        if (s === 'sm') return 94;
        if (s === 'lg') return 106;
        return 100;
      })(),
    },
    weatherLocation: {
      ...DEFAULT_APP_DATA.weatherLocation,
      ...(raw.weatherLocation ?? {}),
    },
    pomodoro: {
      ...DEFAULT_APP_DATA.pomodoro,
      ...(raw.pomodoro ?? {}),
    },
    layout: {
      ...DEFAULT_APP_DATA.layout,
      ...(raw.layout ?? {}),
      linkColumns: normalizeLinkColumns(raw.layout?.linkColumns),
    },
  };
}

export async function loadAppData(): Promise<AppData> {
  if (hasChromeStorage()) {
    const [syncResult, localResult] = await Promise.allSettled([
      chrome.storage.sync.get(SYNC_KEY),
      chrome.storage.local.get(SYNC_KEY),
    ]);
    const syncValue = syncResult.status === 'fulfilled' ? syncResult.value?.[SYNC_KEY] : undefined;
    const localValue = localResult.status === 'fulfilled' ? localResult.value?.[SYNC_KEY] : undefined;
    const syncTime = storedTimestamp(syncValue);
    const localTime = storedTimestamp(localValue);
    lastWriteTimestamp = Math.max(lastWriteTimestamp, syncTime, localTime);
    const latest = !isRecord(syncValue) || localTime > syncTime ? localValue : syncValue;
    return mergeAppData(latest as Partial<AppData> | undefined);
  }

  try {
    const raw = window.localStorage.getItem(SYNC_KEY);
    if (raw) {
      return mergeAppData(JSON.parse(raw) as Partial<AppData>);
    }
  } catch {
    // Ignore malformed localStorage
  }
  return structuredClone(DEFAULT_APP_DATA);
}

export async function saveAppData(data: AppData): Promise<void> {
  if (hasChromeStorage()) {
    lastWriteTimestamp = Math.max(Date.now(), lastWriteTimestamp + 1);
    const stored = { ...data, [STORAGE_UPDATED_AT_KEY]: lastWriteTimestamp };
    try {
      await chrome.storage.sync.set({ [SYNC_KEY]: stored });
      return;
    } catch {
      // If payload exceeds chrome.storage.sync 8KB single-item limit, save to chrome.storage.local
      await chrome.storage.local.set({ [SYNC_KEY]: stored });
      return;
    }
  }

  try {
    window.localStorage.setItem(SYNC_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors in preview mode
  }
}

export async function loadLocalAssets(): Promise<LocalAssets> {
  const fallback: LocalAssets = { localWallpaperDataUrl: null };
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(LOCAL_KEY);
      if (res[LOCAL_KEY]) {
        return { ...fallback, ...(res[LOCAL_KEY] as Partial<LocalAssets>) };
      }
    } catch {
      return fallback;
    }
    return fallback;
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_KEY);
    if (raw) {
      return { ...fallback, ...(JSON.parse(raw) as Partial<LocalAssets>) };
    }
  } catch {
    return fallback;
  }
  return fallback;
}

let localAssetsWriteQueue: Promise<void> = Promise.resolve();
let latestPendingLocalAssets: LocalAssets | null = null;

export function saveLocalAssets(assets: LocalAssets): Promise<void> {
  latestPendingLocalAssets = assets;
  localAssetsWriteQueue = localAssetsWriteQueue
    .catch(() => undefined)
    .then(async () => {
      const toSave = latestPendingLocalAssets;
      if (!toSave) return;
      latestPendingLocalAssets = null;
      if (hasChromeStorage()) {
        try {
          await chrome.storage.local.set({ [LOCAL_KEY]: toSave });
        } catch {
          // Keep the write queue healthy if a single storage write fails
        }
        return;
      }
      try {
        window.localStorage.setItem(LOCAL_KEY, JSON.stringify(toSave));
      } catch {
        // Large base64 wallpapers might exceed browser localStorage (~5MB) outside Chrome extension
      }
    });
  return localAssetsWriteQueue;
}

export function subscribeAppDataChanges(callback: (data: AppData) => void): () => void {
  if (hasChromeStorage()) {
    let active = true;
    let requestId = 0;
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if (!active || (areaName !== 'sync' && areaName !== 'local') || !(SYNC_KEY in changes)) return;
      const currentRequest = ++requestId;
      void loadAppData().then((data) => {
        if (active && currentRequest === requestId) callback(data);
      });
    };
    chrome.storage.onChanged.addListener(listener);
    return () => {
      active = false;
      chrome.storage.onChanged.removeListener(listener);
    };
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === SYNC_KEY && e.newValue) {
      try {
        callback(mergeAppData(JSON.parse(e.newValue) as Partial<AppData>));
      } catch {
        // Ignore
      }
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export interface ExportPayload {
  app: 'lumen-tab';
  exportedAt: string;
  data: AppData;
}

export function serializeExport(data: AppData): string {
  const payload: ExportPayload = {
    app: 'lumen-tab',
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImport(jsonText: string): AppData {
  const parsed: unknown = JSON.parse(jsonText);
  if (isRecord(parsed) && parsed.app === 'lumen-tab' && isRecord(parsed.data)) {
    return mergeAppData(parsed.data as Partial<AppData>);
  }
  if (isRecord(parsed) && ('links' in parsed || 'layout' in parsed)) {
    return mergeAppData(parsed as Partial<AppData>);
  }
  throw new Error('无效的配置文件格式');
}
