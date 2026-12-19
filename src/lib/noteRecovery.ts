import type { NoteItem } from '../types';
import { hasChromeStorage } from './storage';

// Kept apart from synced settings and exported backups. Each editing session
// has its own ID so two conflicting writers never replace each other's draft.
const KEY = 'lumen_tab_note_drafts_v1';

export interface RecoveryDraft {
  id: string;
  note: NoteItem;
}

export async function loadRecoveryDrafts(): Promise<RecoveryDraft[]> {
  const data: unknown = hasChromeStorage()
    ? (await chrome.storage.local.get(KEY))[KEY]
    : JSON.parse(localStorage.getItem(KEY) ?? '[]');
  if (data === undefined) return [];
  if (!Array.isArray(data) || !data.every(draft => typeof draft?.id === 'string'
    && typeof draft.note?.id === 'string' && typeof draft.note.title === 'string'
    && typeof draft.note.content === 'string')) throw new Error('无法读取便签草稿');
  return data;
}

export function watchRecoveryDrafts(refresh: () => void) {
  if (hasChromeStorage()) {
    const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === 'local' && KEY in changes) refresh();
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }
  const listener = (event: StorageEvent) => { if (event.key === KEY) refresh(); };
  window.addEventListener('storage', listener);
  return () => window.removeEventListener('storage', listener);
}

// Callers hold the app storage lock across the read and write.
export async function updateRecoveryDrafts(id: string, note?: NoteItem) {
  const current = await loadRecoveryDrafts();
  const next = current.filter(draft => draft.id !== id);
  if (note) next.unshift({ id, note });
  else if (next.length === current.length) return;
  if (hasChromeStorage()) {
    if (next.length) await chrome.storage.local.set({ [KEY]: next });
    else await chrome.storage.local.remove(KEY);
  } else {
    if (next.length) localStorage.setItem(KEY, JSON.stringify(next));
    else localStorage.removeItem(KEY);
    // Native storage events only reach the other documents.
    window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
  }
}
