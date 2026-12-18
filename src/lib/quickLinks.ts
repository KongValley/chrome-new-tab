import type { QuickLink, QuickLinkFolder, QuickLinkItem } from '../types';
import { siteCategory } from './siteCategory';
import { uid } from './utils';

export function isFolder(item: QuickLinkItem): item is QuickLinkFolder {
  return 'children' in item;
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
