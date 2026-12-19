import type { AppData, LocalAssets, NoteItem, SearchEngine, TodoItem } from '../types';
import { CURATED_WALLPAPERS, DEFAULT_APP_DATA } from './defaults';
import { applyQuickChange, isFolder, refreshFolderTitles, type QuickChange } from './quickLinks';
import { updateAppData, withStorageLock, type StoredAppData } from './storage';
import { loadRecoveryDrafts, updateRecoveryDrafts, type RecoveryDraft } from './noteRecovery';
import { uid } from './utils';

type NotePatch = Partial<Pick<NoteItem, 'title' | 'content'>>;

export interface NoteWrite {
  type: 'saveNote';
  id: string;
  draft: RecoveryDraft;
  resolve?: boolean;
  expected: NotePatch;
  predecessor: NotePatch;
  patch: NotePatch;
  updatedAt: number;
  create?: boolean;
}

export type NoteChange = NoteWrite | { type: 'deleteNote'; id: string; expected: NoteItem };
export type ReplaceConfig = { type: 'reset' } | { type: 'import'; data: AppData };

export type TodoChange =
  | { type: 'addTodo'; todo: TodoItem }
  | { type: 'toggleTodo'; id: string; completed: boolean }
  | { type: 'deleteTodo'; id: string }
  | { type: 'clearCompleted'; ids: string[] };

export type SettingsPatch = Partial<Pick<AppData, 'userName' | 'theme' | 'weatherLocation' | 'activeEngineId'>> & {
  [K in 'layout' | 'font' | 'wallpaper' | 'pomodoro']?: Partial<AppData[K]>;
};

export type SettingsChange = ReplaceConfig
  | { type: 'settings'; patch: SettingsPatch }
  | { type: 'addEngine'; engine: SearchEngine }
  | { type: 'removeEngine'; id: string }
  | { type: 'nextWallpaper' }
  | { type: 'localWallpaper'; image: string | null };

export type StorageTask = SettingsChange | TodoChange | NoteChange | { type: 'links'; change: QuickChange };
type DraftTask = { type: 'keepDraft'; draft: RecoveryDraft } | { type: 'discardDraft'; draft: RecoveryDraft };
export type StorageRequest = { task: StorageTask | DraftTask; generation?: string };
export type SaveResult = 'saved' | 'failed' | 'missing' | 'stale' | 'conflict';

function applyNoteChange(notes: NoteItem[], change: NoteChange): NoteItem[] {
  if (change.type === 'deleteNote') return notes.filter(note => note.id !== change.id);
  const { id, patch, updatedAt } = change;
  if (!notes.some(note => note.id === id)) {
    if (!change.create) return notes;
    return [{ id, title: '未命名便签', content: '', ...patch, updatedAt }, ...notes];
  }
  return notes.map(note => note.id === id ? { ...note, ...patch, updatedAt } : note);
}

function updateLinks(data: StoredAppData, change: QuickChange): StoredAppData {
  // Only a committed sibling deletion can authorize a queued deletion at home.
  // Explicit moves, dissolution and configuration replacement do not grant it.
  const promotions = data.__lumenPromotions ?? [];
  if (change.type === 'remove' && change.parentId) {
    const { parentId, id } = change;
    if (promotions.some(entry => entry.folderId === parentId && entry.linkId === id)) {
      change = { ...change, parentId: undefined };
    }
  }
  const links = applyQuickChange(data.links, change);
  if (links === data.links) return data;
  const remaining = promotions.filter(entry => {
    if (change.type === 'drop' && change.id === entry.linkId) return false;
    if (change.type === 'saveLink' && change.link.id === entry.linkId) return false;
    return links.some(item => item.id === entry.linkId && !isFolder(item));
  });
  if (change.type === 'remove' && change.parentId) {
    const folder = data.links.find(item => item.id === change.parentId);
    if (folder && isFolder(folder) && folder.children.length === 2) {
      const survivor = folder.children.find(child => child.id !== change.id);
      if (survivor) remaining.push({ folderId: folder.id, linkId: survivor.id });
    }
  }
  return { ...data, links: refreshFolderTitles(links), __lumenPromotions: remaining.length ? remaining : undefined };
}

function patchSettings(data: StoredAppData, patch: SettingsPatch): StoredAppData {
  const { layout, font, wallpaper, pomodoro, ...fields } = patch;
  if (fields.activeEngineId && !data.searchEngines.some(engine => engine.id === fields.activeEngineId)) return data;
  return {
    ...data, ...fields,
    layout: layout ? { ...data.layout, ...layout } : data.layout,
    font: font ? { ...data.font, ...font } : data.font,
    wallpaper: wallpaper ? { ...data.wallpaper, ...wallpaper } : data.wallpaper,
    pomodoro: pomodoro ? { ...data.pomodoro, ...pomodoro } : data.pomodoro,
  };
}

export function applyTask(data: StoredAppData, task: StorageTask): StoredAppData {
  switch (task.type) {
    case 'reset':
    case 'import':
      return {
        ...(task.type === 'reset' ? DEFAULT_APP_DATA : task.data),
        __lumenGeneration: uid('config'), __lumenPromotions: undefined,
      };
    case 'links':
      return updateLinks(data, task.change);
    case 'settings':
      return patchSettings(data, task.patch);
    case 'localWallpaper':
      return task.image === null ? { ...data } : patchSettings(data, { wallpaper: { type: 'local' } });
    case 'nextWallpaper':
      return patchSettings(data, { wallpaper: {
        onlineIndex: (data.wallpaper.onlineIndex + 1) % CURATED_WALLPAPERS.length, customOnlineUrl: '',
      } });
    case 'addEngine':
      return { ...data, searchEngines: [...data.searchEngines, task.engine] };
    case 'removeEngine': {
      const searchEngines = data.searchEngines.filter(engine => engine.id !== task.id);
      if (!searchEngines.length) return data;
      const activeEngineId = data.activeEngineId === task.id ? searchEngines[0].id : data.activeEngineId;
      return { ...data, searchEngines, activeEngineId };
    }
    case 'addTodo':
      if (data.todos.some(todo => todo.id === task.todo.id)) return data;
      return { ...data, todos: [task.todo, ...data.todos] };
    case 'toggleTodo':
      return { ...data, todos: data.todos.map(todo => todo.id === task.id ? { ...todo, completed: task.completed } : todo) };
    case 'deleteTodo':
      return { ...data, todos: data.todos.filter(todo => todo.id !== task.id) };
    case 'clearCompleted': {
      const ids = new Set(task.ids);
      const todos = data.todos.filter(todo => !(todo.completed && ids.has(todo.id)));
      return todos.length === data.todos.length ? data : { ...data, todos };
    }
    case 'saveNote':
    case 'deleteNote': {
      const notes = applyNoteChange(data.notes, task);
      return notes === data.notes ? data : { ...data, notes };
    }
  }
}

function assetsForTask(task: StorageTask) {
  if (task.type === 'reset') return () => ({ localWallpaperDataUrl: null });
  if (task.type === 'localWallpaper') {
    return (assets: LocalAssets) => ({ ...assets, localWallpaperDataUrl: task.image });
  }
}

// Coalesce only adjacent edits waiting for the locked read. Other commands
// (especially delete and reset) form ordering barriers between batches.
let pending: { request: StorageRequest; result: Promise<SaveResult> } | undefined;

function combine(previous: StorageRequest['task'], next: StorageRequest['task']) {
  if (previous.type === 'saveNote' && next.type === 'saveNote' && previous.id === next.id
    && previous.draft.id === next.draft.id && !next.create && !previous.resolve && !next.resolve) {
    // Compare against the value before this batch, even after many keystrokes.
    for (const field of ['title', 'content'] as const) {
      if (previous.patch[field] !== undefined || next.patch[field] === undefined) continue;
      previous.expected[field] = next.expected[field];
      previous.predecessor[field] = next.predecessor[field];
    }
    Object.assign(previous.patch, next.patch);
    previous.draft = next.draft;
    previous.updatedAt = next.updatedAt;
    return true;
  }
  if (previous.type === 'settings' && next.type === 'settings') {
    // An engine selection can become invalid independently of ordinary settings.
    if (previous.patch.activeEngineId || next.patch.activeEngineId) return false;
    const { layout, font, wallpaper, pomodoro, ...fields } = next.patch;
    if (layout) previous.patch.layout = { ...previous.patch.layout, ...layout };
    if (font) previous.patch.font = { ...previous.patch.font, ...font };
    if (wallpaper) previous.patch.wallpaper = { ...previous.patch.wallpaper, ...wallpaper };
    if (pomodoro) previous.patch.pomodoro = { ...previous.patch.pomodoro, ...pomodoro };
    Object.assign(previous.patch, fields);
    return true;
  }
  return false;
}

function sameText(a: NoteItem, b: NoteItem) {
  return a.title === b.title && a.content === b.content;
}

async function findDraft(id: string) {
  return (await loadRecoveryDrafts()).find(entry => entry.id === id);
}

export async function executeStorageTask(request: StorageRequest): Promise<SaveResult> {
  const { task, generation } = request;
  if (pending && pending.request.generation === generation && combine(pending.request.task, task)) {
    return pending.result;
  }
  pending = undefined;
  if (task.type === 'keepDraft' || task.type === 'discardDraft') {
    return withStorageLock<SaveResult>(async () => {
      if (task.type === 'discardDraft') {
        const current = await findDraft(task.draft.id);
        if (!current) return 'saved';
        if (!sameText(current.note, task.draft.note)) return 'missing';
      }
      await updateRecoveryDrafts(task.draft.id, task.type === 'keepDraft' ? task.draft.note : undefined);
      return 'saved';
    });
  }
  let rejected: 'stale' | 'conflict' | undefined;
  const replacing = task.type === 'reset' || task.type === 'import';
  const resolving = task.type === 'saveNote' && task.resolve ? task.draft : undefined;
  // A failed creation can be followed by edits to the still-missing note.
  // Retrying that creation also settles the recovery copy of those edits.
  const afterSave = task.type === 'saveNote' && (task.resolve || task.create)
    ? () => updateRecoveryDrafts(task.draft.id) : undefined;
  const result = updateAppData(async latest => {
    if (pending?.request === request) pending = undefined;
    if (!replacing && latest.__lumenGeneration !== generation) {
      rejected = 'stale';
      if (task.type === 'saveNote' && !resolving) await updateRecoveryDrafts(task.draft.id, task.draft.note);
      return latest;
    }
    if (task.type === 'deleteNote') {
      const note = latest.notes.find(entry => entry.id === task.id);
      if (note && !sameText(note, task.expected)) {
        rejected = 'conflict';
        return latest;
      }
    }
    if (task.type === 'saveNote') {
      if (resolving) {
        const current = await findDraft(resolving.id);
        if (!current || !sameText(current.note, resolving.note)) return latest;
      }
      const note = latest.notes.find(entry => entry.id === task.id);
      // Check only edited fields, inside the same lock as the write. A lost
      // reply can leave the requested value already present in storage.
      const changed = note && (['title', 'content'] as const).some(field => {
        if (task.patch[field] === undefined || task.patch[field] === note[field]) return false;
        // A preceding write from this tab may have committed while this one waited.
        return task.create || (task.expected[field] !== note[field] && task.predecessor[field] !== note[field]);
      });
      if (changed || (!note && !task.create)) {
        // Persist before replying, even when the originating tab has closed.
        if (!resolving) await updateRecoveryDrafts(task.draft.id, task.draft.note);
        if (changed) rejected = 'conflict';
        return latest;
      }
    }
    return applyTask(latest, task);
  }, assetsForTask(task), replacing ? 'replace' : 'update', afterSave).then<SaveResult>(changed => {
    if (rejected) return rejected;
    // A retry may find that the original add committed before the reply was lost.
    return changed || task.type === 'addTodo' ? 'saved' : 'missing';
  });
  if (task.type === 'saveNote' || task.type === 'settings') pending = { request, result };
  try {
    return await result;
  } finally {
    if (pending?.request === request) pending = undefined;
  }
}

export async function sendStorageTask(request: StorageRequest): Promise<SaveResult> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id) {
    return await chrome.runtime.sendMessage({ storageTask: request }) ?? 'failed';
  }
  return executeStorageTask(structuredClone(request));
}
