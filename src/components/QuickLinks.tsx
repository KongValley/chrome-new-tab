import { useLayoutEffect, useState, type CSSProperties } from 'react';
import { ArrowUpFromLine, FolderPlus, Pencil, Plus, Trash2, type LucideIcon } from 'lucide-react';
import { QuickLinkEditor } from './QuickLinkEditor';
import { QuickLinkDialog } from './QuickLinkDialog';
import { useQuickLinkMotion, type DropTarget } from './useQuickLinkMotion';
import './QuickLinks.css';
import {
  findLink, isFolder, suggestFolderTitle, type QuickChange,
} from '../lib/quickLinks';
import type { SaveResult } from '../lib/storageTasks';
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
  onChange: (change: QuickChange) => Promise<SaveResult>;
  onNotify: (message: string) => void;
}

const DARK_LOGO_FALLBACKS = new Set(['github.com', 'chatgpt.com', 'chat.openai.com']);
const MISSING_DROP = '快捷方式位置已变化，请重试';

const iconSizes = {
  tile: { image: 'size-6 rounded-md', emoji: 'text-xl/[1.2]', initial: 'size-7 rounded-lg text-xs' },
  app: { image: 'size-8 rounded-lg', emoji: 'text-3xl/[1.2]', initial: 'size-9 rounded-xl text-base' },
  pair: { image: 'size-8 rounded-lg', emoji: 'text-2xl/normal', initial: 'size-8 rounded-lg text-base' },
  mini: { image: 'size-[1.375rem] rounded-md', emoji: 'text-lg/[1.2]', initial: 'size-[1.375rem] rounded-md text-xs' },
  tiny: { image: 'size-3.5 rounded-sm', emoji: 'text-xs/[1.2]', initial: 'size-3.5 rounded-sm text-[0.625rem]' },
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
    return <span className={`max-w-full overflow-hidden ${styles.emoji}`}>{emoji}</span>;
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

function returnedToOriginalFolder(change: Extract<QuickChange, { type: 'drop' }>) {
  return !change.insideFolder && change.position === 'center'
    && change.parentId !== undefined && change.targetId === change.parentId;
}

interface EditorState {
  item?: QuickLinkItem;
  folderId?: string;
  newFolderWith?: QuickLink;
}

interface FolderDialogState {
  id: string;
  saving?: boolean;
  notice?: string;
}

interface OpenedFolderState extends FolderDialogState {
  origin: HTMLButtonElement;
  closing?: boolean;
}

function Action({ icon: Icon, title, onClick, disabled = false }: {
  icon: LucideIcon;
  title: string;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      onClick={onClick}
      disabled={disabled}
      className={`flex size-6 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-600 shadow-sm disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:bg-zinc-800 dark:text-zinc-300 ${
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
  onChange,
  onNotify,
}: QuickLinksProps) {
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [dissolve, setDissolve] = useState<FolderDialogState>();
  const [opened, setOpened] = useState<OpenedFolderState>();
  const [drag, setDrag] = useState<{ id: string; folderId?: string }>();
  const [collapsed, setCollapsed] = useState(false);
  const [drop, setDrop] = useState<DropTarget>();
  const [savingEditor, setSavingEditor] = useState(false);
  const [dropBusy, setDropBusy] = useState(false);
  const [missingDrop, setMissingDrop] = useState<{
    change: Extract<QuickChange, { type: 'drop' }>;
    opened?: OpenedFolderState;
  }>();
  const folders = links.filter(isFolder);
  const folder = folders.find((item) => item.id === opened?.id);
  const dissolving = dissolve ? folders.find((item) => item.id === dissolve.id) : undefined;
  const folderBusy = Boolean(opened?.saving || opened?.closing);
  const dragging = drag && drag.folderId === folder?.id
    ? (folder?.children ?? links).find((item) => item.id === drag.id)
    : undefined;
  const dragId = dragging?.id;
  const [pendingDrop, setPendingDrop] = useState<{
    links: QuickLinkItem[];
    sourceId: string;
    target: DropTarget;
    folderId?: string;
  }>();
  // Hold the last preview until storage publishes the new order, avoiding a snap back.
  const preview = !drag && pendingDrop?.links === links && pendingDrop.folderId === folder?.id
    ? pendingDrop : undefined;
  const previewId = preview?.sourceId ?? dragId;
  const previewDrop = preview?.target ?? drop;
  const homeRef = useQuickLinkMotion(hydrated ? links : undefined, folder ? undefined : previewId, previewDrop);
  const folderRef = useQuickLinkMotion(collapsed ? undefined : folder?.children, previewId, previewDrop, true);
  const mergeFolders = collapsed && folder?.children.length === 2
    ? folders.filter(entry => entry !== folder) : folders;

  const editingLink = editor?.item && !isFolder(editor.item) ? editor.item : undefined;
  const current = editingLink && findLink(links, editingLink.id);
  const editingFolder = editor?.item && isFolder(editor.item) ? editor.item : undefined;
  const currentFolder = folders.find((entry) => entry.id === editingFolder?.id);
  const source = editor?.newFolderWith && findLink(links, editor.newFolderWith.id);
  let invalidEditor: string | undefined;
  if (editingLink && !current) invalidEditor = '该网站已在其他标签页或设备上删除';
  if (editingFolder && !currentFolder) invalidEditor = '该文件夹已解散或删除';
  if (editor?.newFolderWith && (!source || source.folderId)) invalidEditor = '原网站已移动或删除，无法移入新文件夹';

  useLayoutEffect(() => {
    if (opened && !folder) {
      setOpened(undefined);
      if (opened.notice === MISSING_DROP) onNotify(MISSING_DROP);
    }
    if (invalidEditor && !savingEditor) {
      setOpened(undefined);
      setEditor(null);
      onNotify(invalidEditor);
    }
    if (dissolve && !dissolving) {
      setDissolve(undefined);
      if (!dissolve.saving) onNotify('该文件夹已解散或删除');
    }
  }, [opened, folder, invalidEditor, savingEditor, dissolve, dissolving, onNotify]);

  useLayoutEffect(() => {
    if (!missingDrop) return;
    setMissingDrop(undefined);
    const { change, opened: origin } = missingDrop;
    const sourceFolder = change.parentId
      ? folders.find((item) => item.id === change.parentId) : undefined;
    if (returnedToOriginalFolder(change)) {
      if (!sourceFolder) onNotify(MISSING_DROP);
      return;
    }
    if (sourceFolder && origin && (!opened || opened.id === origin.id)) {
      setOpened({ ...origin, saving: false, closing: false, notice: MISSING_DROP });
      setCollapsed(false);
    } else {
      if (opened && opened.id === origin?.id) setOpened(undefined);
      onNotify(MISSING_DROP);
    }
  }, [missingDrop, folders, opened, onNotify]);

  const saveItem = async (item: QuickLinkItem, destination?: string, destinationChosen = false) => {
    setSavingEditor(true);
    const result = isFolder(item)
      ? await onChange({ type: 'saveFolder', folder: item, original: currentFolder, sourceId: source?.link.id })
      : await onChange({ type: 'saveLink', link: item, original: current?.link, destination, destinationChosen });
    if (result === 'saved') {
      setEditor(active => active === editor ? null : active);
      if (opened && editingLink && destination !== opened.id) {
        setOpened(active => active === opened ? { ...active, closing: true } : active);
      }
    }
    setSavingEditor(false);
    return result === 'saved';
  };

  // Only the dialog that submitted the request can consume its result.
  const changeFolder = async (change: Extract<QuickChange, { type: 'remove' | 'drop' }>) => {
    const isDrop = change.type === 'drop';
    if (isDrop) {
      if (dropBusy) return;
      setDropBusy(true);
    }
    try {
      if (!opened || collapsed) {
        const result = await onChange(change);
        if (result === 'failed' || result === 'conflict') {
          onNotify('保存失败，请重试');
        } else if (result === 'missing' && change.type === 'drop') {
          setMissingDrop({ change, opened });
        }
        return;
      }
      if (folderBusy) return;
      const pending = { ...opened, saving: true, notice: undefined };
      setOpened(pending);
      const result = await onChange(change);
      if (result === 'missing' && change.type === 'drop') {
        setMissingDrop({ change, opened });
        return;
      }
      setOpened(active => {
        if (active !== pending) return active;
        if (result === 'stale' || result === 'missing') return undefined;
        if (result === 'failed' || result === 'conflict') {
          return { ...opened, notice: '保存失败，请重试' };
        }
        const movedOut = change.type === 'drop' && !change.insideFolder;
        return { ...opened, notice: undefined, closing: movedOut };
      });
    } finally {
      if (isDrop) setDropBusy(false);
    }
  };

  const moveHome = (id: string, parentId: string) =>
    changeFolder({ type: 'drop', id, parentId, position: 'center', insideFolder: false });

  const removeItem = (item: QuickLinkItem, parentId?: string) => {
    if (isFolder(item) && item.children.length) {
      setDissolve({ id: item.id });
      return;
    }
    void changeFolder({ type: 'remove', id: item.id, parentId, folder: isFolder(item) });
  };

  const confirmDissolve = async () => {
    if (!dissolve || dissolve.saving) return;
    const pending = { id: dissolve.id, saving: true };
    setDissolve(pending);
    const result = await onChange({ type: 'remove', id: dissolve.id, folder: true });
    setDissolve(active => {
      if (active !== pending) return active;
      return result === 'failed' ? { id: dissolve.id, notice: '解散失败，请重试' } : undefined;
    });
  };

  const clearDrag = () => {
    if (collapsed) setOpened(undefined);
    setCollapsed(false);
    setDrag(undefined);
    setDrop(undefined);
  };

  useLayoutEffect(() => {
    if (!drag) return;
    if (!dragging) {
      // Removing the original DOM node can prevent the browser firing dragend on it.
      clearDrag();
      return;
    }
    window.addEventListener('dragend', clearDrag);
    return () => window.removeEventListener('dragend', clearDrag);
  }, [drag, dragging, collapsed]);

  useLayoutEffect(() => {
    if (!collapsed || !folder || !dragging || isFolder(dragging)) return;
    // A drop on a card is handled by its own handler. Blank space returns the site to home.
    const allowDrop = (event: DragEvent) => event.preventDefault();
    const dropOnBackground = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      event.preventDefault();
      clearDrag();
      void moveHome(dragging.id, folder.id);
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

  const dragProps = (item: QuickLinkItem, disabled = false) => {
    const locked = disabled || dropBusy;
    return {
      draggable: !locked,
      onDragStart: (event: React.DragEvent) => {
        if (locked) {
          event.preventDefault();
          return;
        }
        event.dataTransfer.effectAllowed = 'move';
        setPendingDrop(undefined);
        setDrag({ id: item.id, folderId: folder?.id });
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
      onDrop: async (event: React.DragEvent) => {
        event.preventDefault();
        clearDrag();
        if (!dragging || dragging.id === item.id) return;
        const position = dropPosition(event, drop?.id === item.id ? drop.position : undefined);
        const pending = { links, sourceId: dragging.id, target: { id: item.id, position }, folderId: folder?.id };
        if (!collapsed && (folder || isFolder(dragging) || position !== 'center')) setPendingDrop(pending);
        await changeFolder({
          type: 'drop', id: dragging.id, parentId: folder?.id, targetId: item.id,
          position, insideFolder: !!folder && !collapsed,
        });
        setPendingDrop(active => active === pending ? undefined : active);
      },
    };
  };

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
        className={`-my-1 h-12 ${
          singleRow ? 'flex max-w-[calc(100%+1rem)] items-center justify-center gap-2' : dense
            ? 'grid w-12 max-w-full grid-cols-3 grid-rows-3 place-items-center gap-[0.1875rem]'
            : 'grid w-12 max-w-full grid-cols-2 grid-rows-2 place-items-center gap-1'
        }`}
      >
        {children.length === 0 && <FolderPlus className="size-7 text-indigo-500 dark:text-indigo-300" />}
        {children.slice(0, 9).map((link) => linkIcon(link, size))}
      </span>
    );
  };

  const actions = (item: QuickLinkItem, parentId?: string, disabled = false) => (
    <div className={`pointer-events-none flex items-center gap-1 opacity-0 transition-opacity group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100 ${
      parentId ? 'absolute -top-1 left-1/2 -translate-x-1/2' : 'absolute -top-1.5 -right-1.5'
    }`}>
      {!isFolder(item) && (parentId ? (
        <Action icon={ArrowUpFromLine} title="移回首页" disabled={disabled}
          onClick={() => void moveHome(item.id, parentId)} />
      ) : (
        <Action icon={FolderPlus} title="移入新文件夹" disabled={disabled}
          onClick={() => setEditor({ newFolderWith: item })} />
      ))}
      <Action
        icon={Pencil}
        title={isFolder(item) ? '编辑文件夹' : '编辑'}
        disabled={disabled}
        onClick={() => setEditor({ item, folderId: parentId })}
      />
      <Action
        icon={Trash2}
        title={isFolder(item) && item.children.length ? '解散文件夹并保留网站' : '删除'}
        disabled={disabled}
        onClick={() => void removeItem(item, parentId)}
      />
    </div>
  );

  if (!links.length && !showAddButton && !editor) return null;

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
        className="quick-grid quick-home grid w-full justify-center"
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
                    onClick={(event) => setOpened({
                      id: item.id,
                      origin: event.currentTarget,
                    })}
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
                      {merge ? suggestFolderTitle([item, dragging], mergeFolders) : item.title}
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

      {folder && opened && (
        <QuickLinkDialog
          title={folder.title}
          origin={opened.origin}
          onClose={() => {
            clearDrag();
            setOpened(undefined);
          }}
          onRename={() => setEditor({ item: folder })}
          closeDisabled={folderBusy}
          notice={opened.notice}
          closing={opened.closing}
          collapsed={collapsed}
          onDragOutside={dragging ? () => {
            setDrop(undefined);
            setCollapsed(true);
          } : undefined}
        >
          <div
            ref={folderRef}
            data-dragging={!!dragging || undefined}
            className="quick-grid folder-grid thin-scroll grid max-h-[22rem] gap-y-3 overflow-y-auto px-3 pt-2 pb-5"
          >
            {folder.children.map((link) => (
              <div
                key={link.id}
                {...dragProps(link, folderBusy)}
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
                  {!dragging && actions(link, folder.id, folderBusy)}
                </div>
              </div>
            ))}
            <button
              type="button"
              disabled={folderBusy}
              onClick={() => setEditor({ folderId: folder.id })}
              className="group flex cursor-pointer flex-col items-center gap-2 rounded-2xl pt-3 pb-1 text-zinc-600 disabled:cursor-not-allowed disabled:opacity-40 dark:text-zinc-300"
            >
              <span className="flex size-14 items-center justify-center rounded-[1rem] border border-dashed border-zinc-500/30 bg-white/25 transition-colors group-hover:bg-white/70 dark:border-white/30 dark:bg-white/5 dark:group-hover:bg-white/15">
                <Plus className="size-6" />
              </span>
              <span className="text-xs font-medium">添加网站</span>
            </button>
          </div>
        </QuickLinkDialog>
      )}

      {dissolve && dissolving && (
        <QuickLinkDialog
          title="解散文件夹"
          onClose={() => setDissolve(undefined)}
          closeDisabled={Boolean(dissolve.saving)}
          notice={dissolve.notice}
        >
          <p className="break-words px-5 text-sm text-zinc-700 dark:text-zinc-200">
            解散“{dissolving.title}”后，其中的 {dissolving.children.length} 个网站将移回首页。
          </p>
          <div className="flex justify-end gap-2 px-5 py-4 text-sm">
            <button
              type="button"
              disabled={Boolean(dissolve.saving)}
              className="cursor-pointer rounded-xl px-3 py-2 disabled:cursor-not-allowed disabled:opacity-40"
              onClick={() => setDissolve(undefined)}
            >
              取消
            </button>
            <button
              type="button"
              disabled={Boolean(dissolve.saving)}
              aria-label="解散"
              aria-busy={dissolve.saving || undefined}
              className="cursor-pointer rounded-xl bg-rose-600 px-3 py-2 text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-50"
              onClick={() => void confirmDissolve()}
            >
              {dissolve.saving ? '解散中…' : '解散'}
            </button>
          </div>
        </QuickLinkDialog>
      )}

      {editor && !invalidEditor && (
        <QuickLinkEditor
          item={current?.link ?? currentFolder}
          newFolderWith={source?.link}
          folderId={editingLink ? current?.folderId : editor.folderId}
          folders={folders}
          onSave={saveItem}
          onClose={() => setEditor((active) => active === editor ? null : active)}
        />
      )}
    </>
  );
}
