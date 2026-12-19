import type { QuickLink, QuickLinkFolder, QuickLinkItem } from '../types';
import { siteCategory } from './siteCategory';
import { uid } from './utils';

export function isFolder(item: QuickLinkItem): item is QuickLinkFolder {
  return 'children' in item;
}

export function findLink(items: QuickLinkItem[], id: string) {
  for (const item of items) {
    if (isFolder(item)) {
      const link = item.children.find((child) => child.id === id);
      if (link) return { link, folderId: item.id };
    } else if (item.id === id) {
      return { link: item, folderId: undefined };
    }
  }
}

export function updateFolder(folder: QuickLinkFolder, children: QuickLink[]): QuickLinkItem {
  const { collecting: _collecting, ...current } = folder;
  if (children.length === 1) {
    if (folder.children.length >= 2) return children[0];
    return { ...current, children, collecting: true };
  }
  return { ...current, children };
}

export function reorder<T extends QuickLinkItem>(items: T[], sourceId: string, targetId: string): T[] {
  const from = items.findIndex((item) => item.id === sourceId);
  const to = items.findIndex((item) => item.id === targetId);
  if (from < 0 || to < 0 || from === to) return items;
  const next = [...items];
  const [moved] = next.splice(from, 1);
  next.splice(to, 0, moved);
  return next;
}

function categoryTitle(children: QuickLink[]): string {
  if (!children.length) return '新建文件夹';
  const counts = new Map<string, number>();
  for (const link of children) {
    const category = siteCategory(link);
    if (category) counts.set(category, (counts.get(category) ?? 0) + 1);
  }
  const highest = Math.max(0, ...counts.values());
  const leaders = [...counts.keys()].filter((category) => counts.get(category) === highest);
  if (leaders.length === 1) return leaders[0];
  if (leaders.length === 2) return leaders.sort().join(' · ');
  return '常用网站';
}

function availableTitle(base: string, titles: Set<string>): string {
  let title = base;
  let suffix = 2;
  while (titles.has(title)) title = `${base} ${suffix++}`;
  return title;
}

export function suggestFolderTitle(children: QuickLink[], folders: QuickLinkFolder[]): string {
  return availableTitle(categoryTitle(children), new Set(folders.map((folder) => folder.title)));
}

export function refreshFolderTitles(items: QuickLinkItem[]): QuickLinkItem[] {
  // Reserve custom names and keep existing suffixes stable when cards are reordered.
  const titles = new Set<string>();
  const automatic = new Map<QuickLinkFolder, string>();
  for (const item of items) {
    if (!isFolder(item)) continue;
    if (item.autoTitle) automatic.set(item, categoryTitle(item.children));
    else titles.add(item.title);
  }
  for (const [folder, base] of automatic) {
    if (folder.title.replace(/ \d+$/, '') === base && !titles.has(folder.title)) {
      titles.add(folder.title);
      automatic.delete(folder);
    }
  }
  if (!automatic.size) return items;
  return items.map((item) => {
    if (!isFolder(item)) return item;
    const base = automatic.get(item);
    if (!base) return item;
    const title = availableTitle(base, titles);
    titles.add(title);
    return { ...item, title };
  });
}

export function dropOnHome(
  items: QuickLinkItem[],
  sourceId: string,
  targetId: string,
  position: 'before' | 'after' | 'center',
): QuickLinkItem[] {
  const from = items.findIndex((item) => item.id === sourceId);
  const to = items.findIndex((item) => item.id === targetId);
  if (from < 0 || to < 0 || from === to) return items;

  const source = items[from];
  const target = items[to];

  if (position === 'center') {
    if (isFolder(source)) return reorder(items, sourceId, targetId);
    if (isFolder(target)) return saveLink(items, source, targetId);

    const next = [...items];
    next.splice(from, 1);
    const targetIndex = next.findIndex((item) => item.id === targetId);
    next.splice(targetIndex, 1, {
      id: uid('fld'),
      title: suggestFolderTitle([target, source], items.filter(isFolder)),
      autoTitle: true,
      children: [target, source],
    });
    return next;
  }

  const next = [...items];
  const [moved] = next.splice(from, 1);
  const targetIndex = next.findIndex((item) => item.id === targetId);
  next.splice(position === 'after' ? targetIndex + 1 : targetIndex, 0, moved);
  return next;
}

// Replace in place when editing, append when moving into a different container.
function setLink<T extends QuickLinkItem>(items: T[], link: T, belongsHere: boolean): T[] {
  const index = items.findIndex((item) => item.id === link.id);
  if (index === -1) return belongsHere ? [...items, link] : items;
  const next = [...items];
  if (belongsHere) next[index] = link;
  else next.splice(index, 1);
  return next;
}

export function saveLink(items: QuickLinkItem[], link: QuickLink, folderId?: string): QuickLinkItem[] {
  const target = items.find((item) => item.id === folderId && isFolder(item));
  const root = setLink(items, link, !target);
  return root.map((item) => {
    if (!isFolder(item)) return item;
    const children = setLink(item.children, link, item === target);
    return children === item.children ? item : updateFolder(item, children);
  });
}

function removeQuickItem(items: QuickLinkItem[], id: string, parentId?: string): QuickLinkItem[] {
  const entry = items.find((item) => item.id === (parentId ?? id));
  if (!entry) return items;
  if (parentId === undefined) {
    const replacement = isFolder(entry) ? entry.children : [];
    return items.flatMap<QuickLinkItem>((item) => item === entry ? replacement : item);
  }

  if (!isFolder(entry)) return items;
  const children = entry.children.filter((child) => child.id !== id);
  if (children.length === entry.children.length) return items;
  return items.map((item) => item === entry ? updateFolder(entry, children) : item);
}

export function applyQuickDrop(
  items: QuickLinkItem[],
  sourceId: string,
  sourceFolderId: string | undefined,
  targetId: string | undefined,
  position: 'before' | 'after' | 'center',
  insideFolder: boolean,
): QuickLinkItem[] {
  if (sourceFolderId === undefined) {
    if (insideFolder || targetId === undefined) return items;
    return dropOnHome(items, sourceId, targetId, position);
  }

  const folder = items.find((item) => item.id === sourceFolderId);
  if (!folder || !isFolder(folder)) return items;
  if (insideFolder) {
    if (targetId === undefined) return items;
    const children = reorder(folder.children, sourceId, targetId);
    if (children === folder.children) return items;
    return items.map((item) => item === folder ? { ...folder, children } : item);
  }

  const source = folder.children.find((child) => child.id === sourceId);
  if (!source) return items;
  if (targetId === undefined) return saveLink(items, source);
  if (targetId === sourceFolderId && position === 'center') return items;

  // Moving out of a two-site folder replaces it with the remaining site in the same slot.
  const targetIndex = items.findIndex((item) => item.id === targetId);
  if (targetIndex < 0) return items;
  const home = saveLink(items, source);
  return dropOnHome(home, sourceId, home[targetIndex].id, position);
}

export type QuickChange =
  | { type: 'remove'; id: string; parentId?: string; folder: boolean }
  | { type: 'drop'; id: string; parentId?: string; targetId?: string;
      position: 'before' | 'after' | 'center'; insideFolder: boolean }
  | { type: 'saveLink'; link: QuickLink; original?: QuickLink; destination?: string; destinationChosen: boolean }
  | { type: 'saveFolder'; folder: QuickLinkFolder; original?: QuickLinkFolder; sourceId?: string };

function saveFolder(items: QuickLinkItem[], { folder, original, sourceId }: Extract<QuickChange, { type: 'saveFolder' }>) {
  if (sourceId) {
    const source = items.find(entry => entry.id === sourceId);
    if (!source || isFolder(source)) return items;
    return items.map(entry => entry === source ? updateFolder(folder, [source]) : entry);
  }
  if (!original) return [...items, folder];
  const current = items.find(entry => entry.id === folder.id);
  if (!current || !isFolder(current)) return items;
  const renamed = folder.title !== original.title || folder.autoTitle !== original.autoTitle;
  const visibilityChanged = folder.showTitle !== (original.showTitle !== false);
  return items.map(entry => entry === current ? {
    ...current,
    ...(renamed && { title: folder.title, autoTitle: folder.autoTitle }),
    ...(visibilityChanged && { showTitle: folder.showTitle }),
  } : entry);
}

export function applyQuickChange(items: QuickLinkItem[], change: QuickChange): QuickLinkItem[] {
  switch (change.type) {
    case 'remove': {
      const target = items.find(item => item.id === change.id);
      if (target && isFolder(target) !== change.folder) return items;
      return removeQuickItem(items, change.id, change.parentId);
    }
    case 'drop':
      return applyQuickDrop(items, change.id, change.parentId, change.targetId, change.position, change.insideFolder);
    case 'saveFolder':
      return saveFolder(items, change);
    case 'saveLink': {
      const { link, original, destination, destinationChosen } = change;
      const existing = findLink(items, link.id);
      if (original && !existing) return items;
      const target = existing && !destinationChosen ? existing.folderId : destination;
      if (target && !items.some(entry => entry.id === target && isFolder(entry))) return items;
      if (!existing || !original) return saveLink(items, link, target);
      // Only fields changed by this editor should supersede concurrent edits.
      const merged = { ...existing.link };
      if (link.title !== original.title) merged.title = link.title;
      if (link.url !== original.url) merged.url = link.url;
      if (link.emoji !== original.emoji) merged.emoji = link.emoji;
      if (link.accent !== original.accent) merged.accent = link.accent;
      return saveLink(items, merged, target);
    }
  }
}
