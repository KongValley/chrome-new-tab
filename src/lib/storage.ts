import type { AppData, LocalAssets } from '../types';
import { DEFAULT_APP_DATA, FONT_PRESETS, GREETING_SIZE } from './defaults';

const SYNC_KEY = 'lumen_tab_data_v1';
const LOCAL_KEY = 'lumen_tab_local_v1';

const hasChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.sync) && Boolean(chrome.storage?.local);

function mergeAppData(raw: Partial<AppData> | undefined): AppData {
  if (!raw || typeof raw !== 'object') {
    return structuredClone(DEFAULT_APP_DATA);
  }
  const { greetingFont, greetingCustomFamily, greetingSize } = raw.font ?? {};
  return {
    ...DEFAULT_APP_DATA,
    ...raw,
    version: 1,
    searchEngines:
      Array.isArray(raw.searchEngines) && raw.searchEngines.length > 0
        ? raw.searchEngines
        : DEFAULT_APP_DATA.searchEngines,
    links: Array.isArray(raw.links) ? raw.links : DEFAULT_APP_DATA.links,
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
    },
  };
}

export async function loadAppData(): Promise<AppData> {
  if (hasChromeStorage()) {
    try {
      const result = await chrome.storage.sync.get(SYNC_KEY);
      if (result[SYNC_KEY]) {
        return mergeAppData(result[SYNC_KEY] as Partial<AppData>);
      }
      // Fallback check in chrome.storage.local in case sync exceeded quota previously
      const localResult = await chrome.storage.local.get(SYNC_KEY);
      if (localResult[SYNC_KEY]) {
        return mergeAppData(localResult[SYNC_KEY] as Partial<AppData>);
      }
    } catch {
      // Fall through to defaults
    }
    return structuredClone(DEFAULT_APP_DATA);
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
    try {
      await chrome.storage.sync.set({ [SYNC_KEY]: data });
      return;
    } catch {
      // If payload exceeds chrome.storage.sync 8KB single-item limit, save to chrome.storage.local
      await chrome.storage.local.set({ [SYNC_KEY]: data });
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
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if ((areaName === 'sync' || areaName === 'local') && changes[SYNC_KEY]?.newValue) {
        callback(mergeAppData(changes[SYNC_KEY].newValue as Partial<AppData>));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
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
  const parsed = JSON.parse(jsonText) as Partial<ExportPayload> & Partial<AppData>;
  if (parsed && parsed.app === 'lumen-tab' && parsed.data) {
    return mergeAppData(parsed.data);
  }
  if (parsed && typeof parsed === 'object' && ('links' in parsed || 'layout' in parsed)) {
    return mergeAppData(parsed);
  }
  throw new Error('无效的配置文件格式');
}
