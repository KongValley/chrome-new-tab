import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { ArrowUpFromLine, FolderPlus, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { QuickLinkEditor } from './QuickLinkEditor';
import { QuickLinkDialog } from './QuickLinkDialog';
import { useQuickLinkMotion, type DropTarget } from './useQuickLinkMotion';
import './QuickLinks.css';
import { dropOnHome, isFolder, refreshFolderTitles, reorder, saveLink, suggestFolderTitle, updateFolder } from '../lib/quickLinks';
import type { CachedFavicon, QuickLink, QuickLinkItem } from '../types';
import { getDomain } from '../lib/utils';
import { getFaviconCacheKey, getFaviconTone } from '../lib/favicon';
import { useResolvedFavicon } from '../lib/useResolvedFavicon';

interface QuickLinksProps {
  links: QuickLinkItem[];
  openInNewTab: boolean;
  compact: boolean;
  columns: number | null;
  showAddButton: boolean;
  hydrated: boolean;
  faviconCache?: Record<string, CachedFavicon>;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
  onChange: (links: QuickLinkItem[]) => void;
}

const DARK_LOGO_FALLBACKS = new Set(['github.com', 'chatgpt.com', 'chat.openai.com']);

const iconSizes = {
  tile: { image: 'size-6 rounded-md', emoji: 'text-xl', initial: 'size-7 rounded-lg text-xs' },
  app: { image: 'size-8 rounded-lg', emoji: 'text-3xl', initial: 'size-9 rounded-xl text-base' },
  pair: { image: 'size-8 rounded-lg', emoji: 'text-[1.75rem]', initial: 'size-8 rounded-lg text-base' },
  mini: { image: 'size-[1.375rem] rounded-md', emoji: 'text-lg', initial: 'size-[1.375rem] rounded-md text-xs' },
  tiny: { image: 'size-3.5 rounded-sm', emoji: 'text-xs', initial: 'size-3.5 rounded-sm text-[0.625rem]' },
};
type IconSize = keyof typeof iconSizes;

function LinkTileIcon({
  link,
  size,
  hydrated,
  cached,
  onCacheFavicon,
}: {
  link: QuickLink;
  size: IconSize;
  hydrated: boolean;
  cached?: CachedFavicon;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
}) {
  const styles = iconSizes[size];
  const emoji = link.emoji?.trim();
  const { iconSrc, failed, onError } = useResolvedFavicon({
    url: link.url,
    enabled: !emoji,
    hydrated,
    cached,
    onCacheFavicon,
  });

  if (emoji) {
    return <span className={`max-w-full overflow-hidden leading-[1.2] ${styles.emoji}`}>{emoji}</span>;
  }

  if (iconSrc && !failed) {
    return (
      <img
        key={iconSrc}
        src={iconSrc}
        alt=""
        className={`object-contain ${styles.image}`}
        loading="lazy"
        draggable={false}
        onLoad={({ currentTarget }) => {
          currentTarget.dataset.faviconTone = getFaviconTone(currentTarget) ??
            (DARK_LOGO_FALLBACKS.has(getDomain(link.url)) ? 'dark' : 'mixed');
        }}
        onError={onError}
      />
    );
  }

  const initial = (link.title.trim()[0] || getDomain(link.url)[0] || '?').toUpperCase();
  return (
    <span
      className={`flex items-center justify-center font-semibold text-white ${styles.initial}`}
      style={{ backgroundColor: link.accent || '#6366F1' }}
    >
      {initial}
    </span>
  );
}

function dropPosition(event: React.DragEvent, previous?: DropTarget['position']): DropTarget['position'] {
  const { left, width } = event.currentTarget.getBoundingClientRect();
  const fraction = (event.clientX - left) / width;
  // Keep the preview steady when the pointer hovers near a merge boundary.
  if (fraction < (previous === 'before' ? 0.28 : 0.24)) return 'before';
  if (fraction > (previous === 'after' ? 0.72 : 0.76)) return 'after';
  return 'center';
}

interface EditorState {
  item?: QuickLinkItem;
  folderId?: string;
  newFolderWith?: QuickLink;
}

function Action({ icon: Icon, title, onClick }: {
  icon: LucideIcon;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`flex size-6 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-sm dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-300 ${
        Icon === Trash2 ? 'hover:text-rose-500' : 'hover:text-indigo-500 dark:hover:text-indigo-400'
      }`}
    >
      <Icon className="size-3" />
    </button>
  );
}

export function QuickLinks({
  links,
  openInNewTab,
  compact,
  columns,
  showAddButton,
  hydrated,
  faviconCache,
  onCacheFavicon,
  onChange: onLinksChange,
}: QuickLinksProps) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [opened, setOpened] = useState<{ id: string; origin: HTMLButtonElement }>();
  const [dragId, setDragId] = useState<string>();
  const [collapsed, setCollapsed] = useState(false);
  const [drop, setDrop] = useState<DropTarget>();
  const folders = links.filter(isFolder);
  const folder = folders.find((item) => item.id === opened?.id);
  const dragging = (folder?.children ?? links).find((item) => item.id === dragId);
  const homeRef = useQuickLinkMotion(hydrated ? links : undefined, folder ? undefined : dragId, drop);
  const folderRef = useQuickLinkMotion(collapsed ? undefined : folder?.children, dragId, drop, true);
  const onChange = (next: QuickLinkItem[]) => onLinksChange(refreshFolderTitles(next));

  const saveItem = (item: QuickLinkItem, destination?: string) => {
    if (!isFolder(item)) {
      onChange(saveLink(links, item, destination));
    } else if (editor?.newFolderWith) {
      // Use the latest copy of the website if another tab edited it while naming the folder.
      onChange(links.map((current) =>
        current.id === editor.newFolderWith?.id && !isFolder(current)
          ? updateFolder(item, [current])
          : current,
      ));
    } else if (editor?.item && isFolder(editor.item)) {
      const original = editor.item;
      const renamed = item.title !== original.title || Boolean(item.autoTitle) !== Boolean(original.autoTitle);
      onChange(links.map((current) => {
        if (current.id !== item.id || !isFolder(current)) return current;
        return {
          ...current,
          ...(renamed && { title: item.title, autoTitle: item.autoTitle }),
          ...(item.showTitle !== (original.showTitle !== false) && { showTitle: item.showTitle }),
        };
      }));
    } else {
      onChange([...links, item]);
    }
  };

  const removeItem = (item: QuickLinkItem) => {
    if (isFolder(item) && item.children.length > 0) {
      if (!window.confirm(`解散“${item.title}”？其中的 ${item.children.length} 个网站将移回首页。`)) return;
    }
    onChange(links.flatMap<QuickLinkItem>((entry) => {
      if (entry.id === item.id) return isFolder(entry) ? entry.children : [];
      if (entry === folder) {
        return updateFolder(entry, entry.children.filter((child) => child.id !== item.id));
      }
      return entry;
    }));
  };

  const clearDrag = () => {
    if (collapsed) setOpened(undefined);
    setCollapsed(false);
    setDragId(undefined);
    setDrop(undefined);
  };

  useLayoutEffect(() => {
    if (dragId && !dragging) {
      // The source may have been moved or deleted in a different tab.
      clearDrag();
      return;
    }
    if (!collapsed || !folder || !dragging || isFolder(dragging)) return;
    // A drop on a card is handled by its own handler. Blank space returns the site to home.
    const allowDrop = (event: DragEvent) => event.preventDefault();
    const dropOnBackground = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      clearDrag();
      saveItem(dragging);
    };
    window.addEventListener('dragenter', allowDrop);
    window.addEventListener('dragover', allowDrop);
    window.addEventListener('drop', dropOnBackground);
    return () => {
      window.removeEventListener('dragenter', allowDrop);
      window.removeEventListener('dragover', allowDrop);
      window.removeEventListener('drop', dropOnBackground);
    };
  }, [collapsed, dragId, dragging, folder, links]);

  const dragProps = (item: QuickLinkItem) => ({
    draggable: true,
    onDragStart: (event: React.DragEvent) => {
      event.dataTransfer.effectAllowed = 'move';
      setDragId(item.id);
    },
    onDragOver: (event: React.DragEvent) => {
      if (!dragging) return;
      event.preventDefault();
      const previous = drop?.id === item.id ? drop.position : undefined;
      const position = folder && !collapsed ? 'center' : dropPosition(event, previous);
      if (drop?.id !== item.id || drop.position !== position) setDrop({ id: item.id, position });
    },
    onDragLeave: (event: React.DragEvent) => {
      if (drop?.id === item.id && !event.currentTarget.contains(event.relatedTarget as Node | null)) {
        setDrop(undefined);
      }
    },
    onDragEnd: clearDrag,
    onDrop: (event: React.DragEvent) => {
      event.preventDefault();
      clearDrag();
      if (!dragging || dragging.id === item.id) return;
      const position = dropPosition(event, drop?.id === item.id ? drop.position : undefined);
      if (folder && !collapsed) {
        const children = reorder(folder.children, dragging.id, item.id);
        onChange(links.map((entry) => entry === folder ? { ...folder, children } : entry));
      } else if (folder && !isFolder(dragging)) {
        if (position === 'center' && item === folder) return;
        const home = saveLink(links, dragging);
        // A two-site folder becomes its remaining link in the same slot.
        const target = home[links.indexOf(item)];
        onChange(dropOnHome(home, dragging.id, target.id, position));
      } else {
        onChange(dropOnHome(links, dragging.id, item.id, position));
      }
    },
  });

  const linkIcon = (link: QuickLink, size: IconSize = 'tile') => (
    <LinkTileIcon
      key={link.id}
      link={link}
      size={size}
      hydrated={hydrated}
      cached={faviconCache?.[getFaviconCacheKey(link.url)]}
      onCacheFavicon={onCacheFavicon}
    />
  );

  const folderIcon = (children: QuickLink[]) => {
    const dense = children.length > 4;
    const singleRow = children.length <= 2;
    const size = singleRow ? 'pair' : dense ? 'tiny' : 'mini';
    return (
      <span
        aria-hidden="true"
        className={`-my-1 h-12 max-w-full ${
          singleRow ? 'flex items-center justify-center gap-2' : dense
            ? 'grid w-12 grid-cols-3 grid-rows-3 place-items-center gap-[0.1875rem]'
            : 'grid w-12 grid-cols-2 grid-rows-2 place-items-center gap-1'
        }`}
      >
        {children.length === 0 && <FolderPlus className="size-7 text-indigo-500 dark:text-indigo-300" />}
        {children.slice(0, 9).map((link) => linkIcon(link, size))}
      </span>
    );
  };

  const actions = (item: QuickLinkItem, parentId?: string) => (
    <div className={`pointer-events-none flex items-center gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 ${
      parentId ? 'absolute -top-1 left-1/2 -translate-x-1/2' : 'absolute -top-1.5 -right-1.5'
    }`}>
      {!isFolder(item) && (parentId ? (
        <Action icon={ArrowUpFromLine} title="移回首页" onClick={() => saveItem(item)} />
      ) : (
        <Action icon={FolderPlus} title="移入新文件夹" onClick={() => setEditor({ newFolderWith: item })} />
      ))}
      <Action
        icon={Pencil}
        title={isFolder(item) ? '编辑文件夹' : '编辑'}
        onClick={() => setEditor({ item, folderId: parentId })}
      />
      <Action
        icon={Trash2}
        title={isFolder(item) && item.children.length ? '解散文件夹并保留网站' : '删除'}
        onClick={() => removeItem(item)}
      />
    </div>
  );

  if (!links.length && !showAddButton) return null;

  const tileClass = `glass-surface flex h-full w-full cursor-pointer flex-col items-center justify-center rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-400/35 dark:hover:border-white/20 *:pointer-events-none ${
    compact ? 'py-3 px-2 gap-1.5' : 'py-3.5 px-2.5 gap-2'
  }`;
  const titleClass = 'max-w-full truncate text-xs font-medium text-zinc-700 dark:text-zinc-200';
  const linkProps = {
    draggable: false,
    target: openInNewTab ? '_blank' : '_self',
    rel: openInNewTab ? 'noopener noreferrer' : undefined,
  };

  return (
    <>
      <div
        ref={homeRef}
        data-dragging={!!dragging || undefined}
        className="quick-grid quick-home flex w-full flex-wrap justify-center"
        data-compact={compact || undefined}
        data-custom-columns={columns ?? undefined}
        style={columns ? { '--link-columns': columns } as CSSProperties : undefined}
      >
        {links.map((item) => {
          const position = drop?.id === item.id && dragging && dragging.id !== item.id ? drop.position : null;
          const merge = position === 'center' && dragging && !isFolder(dragging) && item !== folder;
          const highlight = merge ? 'quick-merge' : '';
          return (
            <div
              key={item.id}
              {...dragProps(item)}
              className="group relative"
              data-source={dragId === item.id || undefined}
              data-insert={collapsed ? position : undefined}
            >
              <div className="quick-face h-full">
                {isFolder(item) ? (
                  <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-label={`${item.title}，文件夹，${item.children.length} 个网站`}
                    title={item.title}
                    className={`${tileClass} ${highlight} ${compact ? 'min-h-[calc(5.375rem+2px)]' : 'min-h-[calc(5.75rem+2px)]'}`}
                    onClick={(event) => setOpened({ id: item.id, origin: event.currentTarget })}
                  >
                    {folderIcon(merge ? [...item.children, dragging] : item.children)}
                    {(merge || item.showTitle !== false) && (
                      <span className={titleClass}>{merge ? '移入文件夹' : item.title}</span>
                    )}
                  </button>
                ) : (
                  <a {...linkProps} href={item.url} className={`${tileClass} ${highlight}`}>
                    {merge ? folderIcon([item, dragging]) : (
                      <span className="flex size-10 items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                        {linkIcon(item)}
                      </span>
                    )}
                    <span className={titleClass}>
                      {merge ? suggestFolderTitle([item, dragging], folders) : item.title}
                    </span>
                  </a>
                )}
                {!dragging && actions(item)}
              </div>
              {collapsed && (position === 'before' || position === 'after') && (
                <span className={`quick-insert pointer-events-none absolute inset-y-2 w-1 rounded-full bg-indigo-500 ${
                  position === 'before' ? '-left-2' : '-right-2'
                }`} />
              )}
            </div>
          );
        })}

        {showAddButton && (
          <button
            type="button"
            onClick={() => setEditor({})}
            className={`flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-900/15 dark:border-white/15 bg-white/30 dark:bg-white/[0.03] hover:bg-white/55 dark:hover:bg-white/[0.07] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-colors cursor-pointer ${
              compact ? 'py-3 px-2 gap-1.5' : 'py-3.5 px-2.5 gap-2'
            }`}
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl">
              <Plus className="h-5 w-5" />
            </div>
            <span className="text-xs font-medium">添加</span>
          </button>
        )}
      </div>

      {folder && (
        <QuickLinkDialog
          title={folder.title}
          origin={opened?.origin}
          onClose={() => {
            clearDrag();
            setOpened(undefined);
          }}
          onRename={() => setEditor({ item: folder })}
          collapsed={collapsed}
          onDragOutside={dragging ? () => {
            setDrop(undefined);
            setCollapsed(true);
          } : undefined}
        >
          <div
            ref={folderRef}
            data-dragging={!!dragging || undefined}
            className="quick-grid folder-grid thin-scroll grid max-h-[22rem] grid-cols-3 gap-y-3 overflow-y-auto px-3 pt-2 pb-5"
          >
            {folder.children.map((link) => (
              <div
                key={link.id}
                {...dragProps(link)}
                className="group relative min-w-0"
                data-source={dragId === link.id || undefined}
              >
                <div className="quick-face">
                  <a
                    {...linkProps}
                    href={link.url}
                    title={link.title}
                    className="flex flex-col items-center gap-2 rounded-2xl px-1 pt-3 pb-1"
                  >
                    <span className="flex size-14 items-center justify-center rounded-[1rem] bg-white/90 shadow-sm ring-1 ring-black/5 transition-transform group-hover:scale-105 dark:bg-white/10 dark:ring-white/10">
                      {linkIcon(link, 'app')}
                    </span>
                    <span className={titleClass}>{link.title}</span>
                  </a>
                  {!dragging && actions(link, folder.id)}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setEditor({ folderId: folder.id })}
              className="group flex cursor-pointer flex-col items-center gap-2 rounded-2xl pt-3 pb-1 text-zinc-600 dark:text-zinc-300"
            >
              <span className="flex size-14 items-center justify-center rounded-[1rem] border border-dashed border-zinc-500/30 bg-white/25 transition-colors group-hover:bg-white/70 dark:border-white/30 dark:bg-white/5 dark:group-hover:bg-white/15">
                <Plus className="size-6" />
              </span>
              <span className="text-xs font-medium">添加网站</span>
            </button>
          </div>
        </QuickLinkDialog>
      )}

      {editor && (
        <QuickLinkEditor
          {...editor}
          folders={folders}
          onSave={saveItem}
          onClose={() => setEditor(null)}
        />
      )}
    </>
  );
}
