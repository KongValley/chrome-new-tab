import type {
  AppData,
  LocalAssets,
  NoteItem,
  QuickLink,
  QuickLinkItem,
  SearchEngine,
  TodoItem,
} from '../types';
import {
  CLOCK_FONT_PRESETS, CURATED_WALLPAPERS, DEFAULT_APP_DATA, FONT_PRESETS,
  GRADIENT_PRESETS, GREETING_SIZE, MAX_LINK_COLUMNS, WALLPAPER_PATTERNS,
} from './defaults';
import { refreshFolderTitles } from './quickLinks';

const SYNC_KEY = 'lumen_tab_data_v1';
const LOCAL_KEY = 'lumen_tab_local_v1';
const STORAGE_UPDATED_AT_KEY = '__lumenTabUpdatedAt';

const LIST_KEYS = ['links', 'todos', 'notes', 'searchEngines'] as const;
const FONT_PRESET_IDS: AppData['font']['preset'][] = [...FONT_PRESETS.map(({ id }) => id), 'custom'];

// Internal metadata travels with the exact snapshot it describes, never in backups.
export interface StoredAppData extends AppData {
  __lumenGeneration?: string;
  __lumenPromotions?: { folderId: string; linkId: string }[];
}

export const hasChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.sync) && Boolean(chrome.storage?.local);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function readList<T extends { id: string }>(
  value: unknown,
  defaults: T[],
  importing: boolean,
  parse: (entry: Record<string, unknown>) => T | undefined,
): T[] {
  if (value === undefined) return structuredClone(defaults);
  if (!Array.isArray(value)) {
    if (importing) throw new Error('无效的列表');
    return structuredClone(defaults);
  }
  const ids = new Set<string>();
  const items: T[] = [];
  for (const raw of value) {
    const item = isRecord(raw) ? parse(raw) : undefined;
    if (!item || ids.has(item.id)) {
      if (importing) throw new Error('列表内容无效或 ID 重复');
      continue;
    }
    ids.add(item.id);
    items.push(item);
  }
  return items;
}

function readEngine({ id, name, urlTemplate, shortcut, accent }: Record<string, unknown>): SearchEngine | undefined {
  if (!isNonEmptyString(id) || !isNonEmptyString(name) || !name.trim() || typeof urlTemplate !== 'string'
    || !urlTemplate.includes('{query}') || typeof shortcut !== 'string' || typeof accent !== 'string') return;
  return { id, name, urlTemplate, shortcut, accent };
}

function readTimestamp(value: unknown, importing: boolean) {
  if (value === undefined) return 0;
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0) return value;
  if (importing) throw new Error('无效的时间戳');
  // Keep otherwise usable legacy entries editable, even if the date is lost.
  const parsed = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

function readTodo({ id, text, completed, createdAt }: Record<string, unknown>, importing = false): TodoItem | undefined {
  if (!isNonEmptyString(id) || typeof text !== 'string' || typeof completed !== 'boolean') return;
  return { id, text, completed, createdAt: readTimestamp(createdAt, importing) };
}

function readNote({ id, title, content, updatedAt }: Record<string, unknown>, importing = false): NoteItem | undefined {
  if (!isNonEmptyString(id) || typeof title !== 'string' || typeof content !== 'string') return;
  return { id, title, content, updatedAt: readTimestamp(updatedAt, importing) };
}

// Reconcile normalized edits with the original array so untouched damaged or
// duplicate entries survive, while deletions drop every copy of that ID.
function reconcileList<T extends { id: string }>(
  raw: unknown[],
  previous: T[],
  next: T[],
  parse: (entry: Record<string, unknown>) => T | undefined,
): T[] {
  const previousById = new Map(previous.map(item => [item.id, item]));
  const nextById = new Map(next.map(item => [item.id, item]));
  const removedIds = new Set(previous.filter(item => !nextById.has(item.id)).map(item => item.id));
  const seen = new Set<string>();
  const entries: unknown[] = [];
  for (const value of raw) {
    if (!isRecord(value)) {
      entries.push(value);
      continue;
    }
    if (typeof value.id === 'string' && removedIds.has(value.id)) continue;
    const item = parse(value);
    if (!item || seen.has(item.id)) {
      entries.push(value);
      continue;
    }
    seen.add(item.id);
    const replacement = nextById.get(item.id);
    entries.push(replacement !== previousById.get(item.id) ? { ...value, ...replacement } : value);
  }
  return [...next.filter(item => !seen.has(item.id)), ...entries] as T[];
}

function normalizeQuickLinks(value: unknown, importing: boolean): QuickLinkItem[] {
  if (value === undefined) return structuredClone(DEFAULT_APP_DATA.links);
  if (!Array.isArray(value)) {
    if (importing) throw new Error('无效的快捷方式列表');
    return structuredClone(DEFAULT_APP_DATA.links);
  }

  const usedIds = new Set<string>();
  function claimId(id: string) {
    if (importing && usedIds.has(id)) throw new Error('快捷方式 ID 重复');
    let candidate = id;
    let suffix = 1;
    while (usedIds.has(candidate)) candidate = `${id}-${++suffix}`;
    usedIds.add(candidate);
    return candidate;
  }

  function readLink(raw: unknown): QuickLink | null {
    if (!isRecord(raw)) {
      if (importing) throw new Error('无效的快捷方式');
      return null;
    }
    if ('children' in raw) {
      if (importing) throw new Error('快捷方式文件夹不能嵌套');
      return null;
    }
    const { id, title, url, emoji, accent } = raw;
    if (typeof id !== 'string' || !id || typeof title !== 'string' || typeof url !== 'string' || !url.trim()) {
      if (importing) throw new Error('无效的快捷方式');
      return null;
    }
    if (importing && ((emoji !== undefined && typeof emoji !== 'string')
      || (accent !== undefined && typeof accent !== 'string'))) throw new Error('无效的快捷方式图标');
    const link: QuickLink = { id: claimId(id), title, url };
    if (typeof emoji === 'string') link.emoji = emoji;
    if (typeof accent === 'string') link.accent = accent;
    return link;
  }

  const items: QuickLinkItem[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) {
      if (importing) throw new Error('无效的快捷方式');
      continue;
    }
    if ('children' in raw) {
      const { children, id, title } = raw;
      if (!Array.isArray(children) || !isNonEmptyString(id) || typeof title !== 'string') {
        if (importing) throw new Error('无效的快捷方式文件夹');
        continue;
      }
      if (importing && ('url' in raw || ['autoTitle', 'showTitle', 'collecting'].some(key =>
        key in raw && typeof raw[key] !== 'boolean'))) throw new Error('无效的快捷方式文件夹');
      const folderId = claimId(id);
      const validChildren = children.map(readLink).filter(child => child !== null);
      if (validChildren.length === 1 && raw.collecting !== true) {
        items.push(validChildren[0]);
      } else {
        items.push({
          id: folderId,
          title,
          autoTitle: typeof raw.autoTitle === 'boolean' ? raw.autoTitle : /^新建文件夹(?: \d+)?$/.test(title),
          children: validChildren,
          ...(raw.showTitle === false && { showTitle: false }),
          ...(validChildren.length === 1 && { collecting: true }),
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

function mergeAppData(stored: unknown, importing = false): StoredAppData {
  if (!isRecord(stored)) return structuredClone(DEFAULT_APP_DATA);
  const defaults = DEFAULT_APP_DATA;
  const { __lumenGeneration, __lumenPromotions } = stored;
  if (importing && stored.version !== undefined && stored.version !== defaults.version) {
    throw new Error('不支持的配置版本');
  }

  // Imports replace all data. Reject malformed values there, but recover the
  // remaining fields of a damaged snapshot when opening an existing tab.
  function read<T>(value: unknown, fallback: T, valid: (value: T) => boolean = () => true): T {
    if (value === undefined) return fallback;
    if (typeof value === typeof fallback && valid(value as T)) return value as T;
    if (importing) throw new Error('无效的配置值');
    return fallback;
  }

  const raw = stored;
  function settings(key: 'layout' | 'weatherLocation' | 'wallpaper' | 'font' | 'pomodoro'): Record<string, unknown> {
    const value = raw[key];
    if (isRecord(value)) {
      if (importing && !Object.keys(defaults[key]).some(field => field in value)) throw new Error('设置为空');
      return value;
    }
    if (importing && value !== undefined) throw new Error('无效的设置');
    return {};
  }

  const within = (min: number, max: number) => (value: number) => Number.isInteger(value) && value >= min && value <= max;
  const layout = { ...defaults.layout };
  const preferences = settings('layout');
  for (const key of Object.keys(layout) as (keyof typeof layout)[]) {
    if (key !== 'linkColumns') layout[key] = read(preferences[key], layout[key]);
  }
  if (preferences.linkColumns != null) {
    layout.linkColumns = read(preferences.linkColumns, 0, within(1, MAX_LINK_COLUMNS)) || null;
  }

  const font = { ...defaults.font };
  const fonts = settings('font');
  font.preset = read(fonts.preset, font.preset, value => FONT_PRESET_IDS.includes(value));
  font.clockFont = read(fonts.clockFont, font.clockFont, value => value === 'custom' || CLOCK_FONT_PRESETS.some(p => p.id === value));
  font.greetingFont = read(fonts.greetingFont, font.greetingFont, value => value === 'inherit' || FONT_PRESET_IDS.includes(value));
  for (const key of ['customFamily', 'clockCustomFamily', 'greetingCustomFamily'] as const) {
    font[key] = read(fonts[key], font[key]);
  }
  if (fonts.greetingSize != null) {
    font.greetingSize = read(fonts.greetingSize, 0, within(GREETING_SIZE.min, GREETING_SIZE.max)) || null;
  }
  const { scale } = fonts;
  if (scale === 'sm' || scale === 'md' || scale === 'lg') font.scale = { sm: 94, md: 100, lg: 106 }[scale];
  else font.scale = read(scale, font.scale, within(75, 140));

  const wallpaper = { ...defaults.wallpaper };
  const background = settings('wallpaper');
  wallpaper.type = read(background.type, wallpaper.type, value => ['solid', 'gradient', 'online', 'local'].includes(value));
  wallpaper.gradientId = read(background.gradientId, wallpaper.gradientId, value => GRADIENT_PRESETS.some(p => p.id === value));
  wallpaper.pattern = read(background.pattern, wallpaper.pattern, value => WALLPAPER_PATTERNS.some(p => p.id === value));
  wallpaper.solidColor = read(background.solidColor, wallpaper.solidColor, value => /^#[a-f0-9]{6}$/i.test(value));
  wallpaper.onlineSource = read(background.onlineSource, wallpaper.onlineSource, value => ['bing', 'curated'].includes(value));
  wallpaper.onlineIndex = read(background.onlineIndex, wallpaper.onlineIndex, within(0, CURATED_WALLPAPERS.length - 1));
  wallpaper.customOnlineUrl = read(background.customOnlineUrl, wallpaper.customOnlineUrl);
  wallpaper.blur = read(background.blur, wallpaper.blur, within(0, 20));
  wallpaper.dim = read(background.dim, wallpaper.dim, within(0, 70));

  const pomodoro = { ...defaults.pomodoro };
  const timer = settings('pomodoro');
  for (const key of ['focusMinutes', 'shortBreakMinutes', 'longBreakMinutes'] as const) {
    const minutes = read(timer[key], pomodoro[key], n => Number.isFinite(n) && n >= 1);
    pomodoro[key] = Math.min(120, Math.round(minutes));
  }
  pomodoro.soundEnabled = read(timer.soundEnabled, pomodoro.soundEnabled);

  const location = settings('weatherLocation');
  const weatherLocation = { ...defaults.weatherLocation };
  if (stored.weatherLocation !== undefined) {
    weatherLocation.name = read(location.name, weatherLocation.name, name => !!name.trim());
    weatherLocation.latitude = read(location.latitude, weatherLocation.latitude, n => n >= -90 && n <= 90);
    weatherLocation.longitude = read(location.longitude, weatherLocation.longitude, n => n >= -180 && n <= 180);
    for (const key of ['admin', 'country'] as const) {
      if (location[key] === undefined) delete weatherLocation[key];
      else weatherLocation[key] = read(location[key], '');
    }
  }

  let searchEngines = readList(stored.searchEngines, defaults.searchEngines, importing, readEngine);
  if (!searchEngines.length) {
    if (importing) throw new Error('搜索引擎列表不能为空');
    searchEngines = structuredClone(defaults.searchEngines);
  }
  const hasEngine = (id: string) => searchEngines.some(engine => engine.id === id);
  const defaultEngine = hasEngine(defaults.activeEngineId) ? defaults.activeEngineId : searchEngines[0].id;
  const result: StoredAppData = {
    version: defaults.version,
    userName: read(stored.userName, defaults.userName),
    theme: read(stored.theme, defaults.theme, value => ['system', 'light', 'dark'].includes(value)),
    activeEngineId: read(stored.activeEngineId, defaultEngine, hasEngine),
    searchEngines,
    links: normalizeQuickLinks(stored.links, importing),
    todos: readList(stored.todos, defaults.todos, importing, entry => readTodo(entry, importing)),
    notes: readList(stored.notes, defaults.notes, importing, entry => readNote(entry, importing)),
    wallpaper, font, weatherLocation, pomodoro, layout,
  };
  if (!importing && isNonEmptyString(__lumenGeneration)) result.__lumenGeneration = __lumenGeneration;
  if (!importing && Array.isArray(__lumenPromotions)) {
    result.__lumenPromotions = __lumenPromotions.filter(entry => isRecord(entry)
      && isNonEmptyString(entry.folderId) && isNonEmptyString(entry.linkId));
  }
  return result;
}

type ReadMode = 'read' | 'update' | 'replace';

function readPreviewData<T>(key: string, mode: ReadMode): Partial<T> | undefined {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(key);
  } catch (error) {
    if (mode !== 'read') throw error;
    return undefined;
  }
  if (raw === null) return undefined;
  try {
    return JSON.parse(raw) as Partial<T>;
  } catch (error) {
    // Only a full replacement can safely overwrite an unreadable snapshot.
    if (mode === 'update') throw error;
    return undefined;
  }
}

export async function loadAppData(): Promise<StoredAppData> {
  return mergeAppData(await readSnapshot('read'));
}

async function readSnapshot(mode: ReadMode): Promise<unknown> {
  if (hasChromeStorage()) {
    const [syncResult, localResult] = await Promise.allSettled([
      chrome.storage.sync.get(SYNC_KEY),
      chrome.storage.local.get(SYNC_KEY),
    ]);
    // Never overwrite a potentially newer copy when one storage area is unavailable.
    if (mode !== 'read' && syncResult.status === 'rejected') throw syncResult.reason;
    if (mode !== 'read' && localResult.status === 'rejected') throw localResult.reason;
    const syncValue = syncResult.status === 'fulfilled' ? syncResult.value?.[SYNC_KEY] : undefined;
    const localValue = localResult.status === 'fulfilled' ? localResult.value?.[SYNC_KEY] : undefined;
    const syncTime = storedTimestamp(syncValue);
    const localTime = storedTimestamp(localValue);
    lastWriteTimestamp = Math.max(lastWriteTimestamp, syncTime, localTime);
    const latest = !isRecord(syncValue) || localTime > syncTime ? localValue : syncValue;
    return latest;
  }
  return readPreviewData<StoredAppData>(SYNC_KEY, mode);
}

function stampedData(data: AppData) {
  lastWriteTimestamp = Math.max(Date.now(), lastWriteTimestamp + 1);
  return { ...data, [STORAGE_UPDATED_AT_KEY]: lastWriteTimestamp };
}

async function saveAppData(data: AppData): Promise<void> {
  if (hasChromeStorage()) {
    const stored = stampedData(data);
    try {
      await chrome.storage.sync.set({ [SYNC_KEY]: stored });
      return;
    } catch {
      // If payload exceeds chrome.storage.sync 8KB single-item limit, save to chrome.storage.local
      await chrome.storage.local.set({ [SYNC_KEY]: stored });
      return;
    }
  }

  window.localStorage.setItem(SYNC_KEY, JSON.stringify(data));
}

let previewWrites = Promise.resolve();

// Serialize read/modify/write across tabs and the extension worker, including
// local cache updates that might otherwise restore a wallpaper after a reset.
export function withStorageLock<T>(commit: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request(SYNC_KEY, commit);
  const result = previewWrites.then(commit);
  previewWrites = result.then(() => undefined, () => undefined);
  return result;
}

export function updateAppData(
  update: (latest: StoredAppData) => StoredAppData | Promise<StoredAppData>,
  updateAssets?: (assets: LocalAssets) => LocalAssets,
  mode: 'update' | 'replace' = 'update',
  afterSave?: () => Promise<void>,
) {
  return withStorageLock(async () => {
    const raw = await readSnapshot(mode);
    if (mode === 'update' && raw !== undefined && !isRecord(raw)) throw new Error('无法读取已有配置');
    const latest = mergeAppData(raw);
    const next = await update(latest);
    if (next === latest) return false;
    // Tasks replace only the arrays they edit. Keep the original bytes of
    // untouched lists, including entries too damaged to render in this tab.
    const dataToSave = { ...next };
    if (mode === 'update' && isRecord(raw)) {
      for (const key of LIST_KEYS) {
        if (next[key] === latest[key] && key in raw) Object.assign(dataToSave, { [key]: raw[key] });
      }
      if (next.todos !== latest.todos && Array.isArray(raw.todos)) {
        dataToSave.todos = reconcileList(raw.todos, latest.todos, next.todos, readTodo);
      }
      if (next.notes !== latest.notes && Array.isArray(raw.notes)) {
        dataToSave.notes = reconcileList(raw.notes, latest.notes, next.notes, readNote);
      }
    }
    if (updateAssets) {
      await saveWithAssets(dataToSave, updateAssets(await loadLocalAssets(mode)));
    } else {
      await saveAppData(dataToSave);
    }
    await afterSave?.();
    return true;
  });
}

const emptyAssets: LocalAssets = { localWallpaperDataUrl: null };

async function saveWithAssets(data: AppData, assets: LocalAssets) {
  if (hasChromeStorage()) {
    const stored = stampedData(data);
    // Commit image and settings together, even if the sync quota is exhausted.
    await chrome.storage.local.set({ [SYNC_KEY]: stored, [LOCAL_KEY]: assets });
    await chrome.storage.sync.set({ [SYNC_KEY]: stored }).catch(() => undefined);
    return;
  }
  const previous = window.localStorage.getItem(SYNC_KEY);
  await saveAppData(data);
  try {
    window.localStorage.setItem(LOCAL_KEY, JSON.stringify(assets));
  } catch (error) {
    if (previous === null) window.localStorage.removeItem(SYNC_KEY);
    else window.localStorage.setItem(SYNC_KEY, previous);
    throw error;
  }
}

export async function loadLocalAssets(mode: ReadMode = 'read'): Promise<LocalAssets> {
  if (hasChromeStorage()) {
    try {
      const res = await chrome.storage.local.get(LOCAL_KEY);
      return { ...emptyAssets, ...(res[LOCAL_KEY] as Partial<LocalAssets>) };
    } catch (error) {
      if (mode !== 'read') throw error;
      return emptyAssets;
    }
  }

  return { ...emptyAssets, ...readPreviewData<LocalAssets>(LOCAL_KEY, mode) };
}

export function updateStoredAssets(update: (latest: LocalAssets) => LocalAssets) {
  return withStorageLock(async () => {
    const next = update(await loadLocalAssets('update'));
    if (hasChromeStorage()) await chrome.storage.local.set({ [LOCAL_KEY]: next });
    else window.localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
    return next;
  });
}

export function subscribeAppDataChanges(callback: () => void, onAssets: (assets: LocalAssets) => void): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => {
      if ((areaName === 'sync' || areaName === 'local') && SYNC_KEY in changes) callback();
      if (areaName === 'local' && LOCAL_KEY in changes) {
        onAssets((changes[LOCAL_KEY].newValue as LocalAssets | undefined) ?? emptyAssets);
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const onStorage = (e: StorageEvent) => {
    if (e.key === SYNC_KEY) callback();
    if (e.key === LOCAL_KEY) void loadLocalAssets().then(onAssets);
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

export interface ExportPayload {
  app: 'lumen-tab';
  exportedAt: string;
  data: AppData;
}

export function serializeExport({ __lumenGeneration, __lumenPromotions, ...data }: StoredAppData): string {
  const payload: ExportPayload = {
    app: 'lumen-tab',
    exportedAt: new Date().toISOString(),
    data,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseImport(jsonText: string): AppData {
  const parsed: unknown = JSON.parse(jsonText);
  if (!isRecord(parsed)) throw new Error('无效的配置文件格式');
  const wrapped = parsed.app === 'lumen-tab';
  if ('app' in parsed && !wrapped) throw new Error('无效的配置文件格式');
  const data = wrapped ? parsed.data : parsed;
  if (!isRecord(data)) throw new Error('无效的配置文件格式');
  const recognized = wrapped
    ? Object.keys(DEFAULT_APP_DATA).some(key => key !== 'version' && key in data)
    : 'links' in data || 'layout' in data;
  if (!recognized) {
    throw new Error('备份中没有配置数据');
  }
  return mergeAppData(data, true);
}
