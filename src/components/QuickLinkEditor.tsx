import { useId, useState, type FormEvent } from 'react';
import { ChevronDown, Folder, Globe } from 'lucide-react';
import type { QuickLink, QuickLinkFolder, QuickLinkItem } from '../types';
import { getDomain, normalizeUrl, uid } from '../lib/utils';
import { isFolder, suggestFolderTitle } from '../lib/quickLinks';
import { QuickLinkDialog } from './QuickLinkDialog';
import { ToggleRow } from './ToggleRow';

interface QuickLinkEditorProps {
  item?: QuickLinkItem;
  folders: QuickLinkFolder[];
  folderId?: string;
  newFolderWith?: QuickLink;
  onSave: (item: QuickLinkItem, folderId?: string) => void;
  onClose: () => void;
}

const ACCENT_SWATCHES = [
  '#6366F1',
  '#0EA5E9',
  '#10B981',
  '#F59E0B',
  '#F43F5E',
  '#8B5CF6',
  '#27272A',
  '#EC4899',
];

type EditorMode = 'link' | 'folder';

export function QuickLinkEditor({
  item,
  folders,
  folderId,
  newFolderWith,
  onSave,
  onClose,
}: QuickLinkEditorProps) {
  const idPrefix = useId();

  const movingIntoNewFolder = newFolderWith !== undefined;
  const editingFolder = item && isFolder(item);
  const editingLink = item && !isFolder(item);
  const canChooseMode = !item && !folderId && !movingIntoNewFolder;

  const [mode, setMode] = useState<EditorMode>(
    editingFolder || movingIntoNewFolder ? 'folder' : 'link',
  );
  const [linkTitle, setLinkTitle] = useState(editingLink ? item.title : '');
  const [folderTitle, setFolderTitle] = useState(editingFolder && !item.autoTitle ? item.title : '');
  const folderChildren = editingFolder ? item.children : newFolderWith ? [newFolderWith] : [];
  const suggestedTitle = editingFolder && item.autoTitle
    ? item.title
    : suggestFolderTitle(folderChildren, folders.filter((folder) => folder.id !== item?.id));
  const [showTitle, setShowTitle] = useState(!editingFolder || item.showTitle !== false);
  const [url, setUrl] = useState(editingLink ? item.url : '');
  const [emoji, setEmoji] = useState(editingLink ? item.emoji ?? '' : '');
  const [accent, setAccent] = useState(
    editingLink ? item.accent ?? ACCENT_SWATCHES[0] : ACCENT_SWATCHES[0],
  );
  const [selectedFolderId, setSelectedFolderId] = useState(folderId ?? '');
  const effectiveFolderId =
    selectedFolderId && folders.some((folder) => folder.id === selectedFolderId)
      ? selectedFolderId
      : '';

  const handleSave = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (mode === 'folder') {
      const cleanTitle = folderTitle.trim();
      const nextFolder: QuickLinkFolder = {
        id: editingFolder ? item.id : uid('fld'),
        title: cleanTitle || suggestedTitle,
        autoTitle: !cleanTitle,
        showTitle,
        children: folderChildren,
      };

      onSave(nextFolder, undefined);
      onClose();
      return;
    }

    const cleanUrl = normalizeUrl(url);
    if (!cleanUrl) return;

    const cleanTitle = linkTitle.trim() || getDomain(cleanUrl);
    const cleanEmoji = emoji.trim() || undefined;
    const nextFolderId = effectiveFolderId || undefined;

    onSave({
      id: item?.id ?? uid('lnk'),
      title: cleanTitle,
      url: cleanUrl,
      emoji: cleanEmoji,
      accent,
    }, nextFolderId);
    onClose();
  };

  const heading = editingFolder
    ? '编辑文件夹'
    : movingIntoNewFolder || mode === 'folder'
      ? '新建文件夹'
      : item
        ? '编辑快捷方式'
        : '添加快捷方式';
  const movedLinkName = movingIntoNewFolder
    ? newFolderWith.title.trim() || getDomain(newFolderWith.url)
    : '';

  const inputClassName =
    'w-full min-w-0 rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40';

  return (
    <QuickLinkDialog title={heading} onClose={onClose}>
      <form onSubmit={handleSave} className="flex min-h-0 flex-1 flex-col">
        <div className="thin-scroll min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 pb-1">
          {canChooseMode && (
            <div>
              <span className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                类型
              </span>
              <div
                role="group"
                aria-label="快捷方式类型"
                className="grid grid-cols-2 gap-1 rounded-xl bg-black/[0.04] p-1 dark:bg-white/[0.05]"
              >
                <button
                  type="button"
                  aria-pressed={mode === 'link'}
                  onClick={() => setMode('link')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'link'
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-50'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  网站
                </button>
                <button
                  type="button"
                  aria-pressed={mode === 'folder'}
                  onClick={() => setMode('folder')}
                  className={`flex items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    mode === 'folder'
                      ? 'bg-white text-zinc-900 shadow-sm dark:bg-zinc-700 dark:text-zinc-50'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  }`}
                >
                  <Folder className="h-3.5 w-3.5" />
                  文件夹
                </button>
              </div>
            </div>
          )}

          {mode === 'folder' ? (
            <div>
              <label
                htmlFor={`${idPrefix}-folder-title`}
                className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
              >
                文件夹名称
              </label>
              <input
                id={`${idPrefix}-folder-title`}
                type="text"
                autoFocus
                value={folderTitle}
                onChange={(event) => setFolderTitle(event.target.value)}
                placeholder={suggestedTitle}
                className={inputClassName}
              />
              <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
                留空时按网站类别自动命名
              </p>
              {movingIntoNewFolder && (
                <p className="mt-1.5 break-all text-xs leading-4 text-zinc-500 dark:text-zinc-400">
                  {`将“${movedLinkName}”移入新文件夹`}
                </p>
              )}
              <div className="mt-3">
                <ToggleRow label="显示文件夹名" checked={showTitle} onChange={setShowTitle} />
              </div>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor={`${idPrefix}-url`}
                  className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
                >
                  网址 URL
                </label>
                <input
                  id={`${idPrefix}-url`}
                  type="text"
                  required
                  autoFocus
                  value={url}
                  onChange={(event) => setUrl(event.target.value)}
                  placeholder="https://example.com"
                  className={inputClassName}
                />
              </div>

              <div>
                <label
                  htmlFor={`${idPrefix}-link-title`}
                  className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
                >
                  名称
                </label>
                <input
                  id={`${idPrefix}-link-title`}
                  type="text"
                  value={linkTitle}
                  onChange={(event) => setLinkTitle(event.target.value)}
                  placeholder="留空自动使用域名"
                  className={inputClassName}
                />
              </div>

              {folders.length > 0 && (
                <div>
                  <label
                    htmlFor={`${idPrefix}-folder`}
                    className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    所属文件夹
                  </label>
                  <div className="relative">
                    <select
                      id={`${idPrefix}-folder`}
                      value={effectiveFolderId}
                      onChange={(event) => setSelectedFolderId(event.target.value)}
                      className={`${inputClassName} appearance-none pr-9 cursor-pointer`}
                    >
                      <option value="">首页</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.title.trim() || '未命名文件夹'}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 right-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="min-w-0">
                  <label
                    htmlFor={`${idPrefix}-emoji`}
                    className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400"
                  >
                    自定义 Emoji（可选）
                  </label>
                  <input
                    id={`${idPrefix}-emoji`}
                    type="text"
                    value={emoji}
                    onChange={(event) => setEmoji(event.target.value)}
                    placeholder="留空自动抓取图标"
                    maxLength={4}
                    className={inputClassName}
                  />
                </div>
                <div className="min-w-0">
                  <span className="mb-1 block text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    回退色标
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5 pt-1.5">
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        aria-label={`选择回退色 ${swatch}`}
                        aria-pressed={accent === swatch}
                        onClick={() => setAccent(swatch)}
                        className={`h-5 w-5 rounded-full transition-transform cursor-pointer ${
                          accent === swatch
                            ? 'scale-110 ring-2 ring-indigo-500 ring-offset-2 dark:ring-offset-zinc-900'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex shrink-0 justify-end gap-2 px-5 pt-3 pb-5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-600 hover:bg-black/5 dark:text-zinc-300 dark:hover:bg-white/10 cursor-pointer"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={mode === 'link' && !url.trim()}
            className="disabled:cursor-not-allowed disabled:opacity-40 rounded-xl bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:opacity-90 dark:bg-white dark:text-zinc-950 cursor-pointer"
          >
            保存
          </button>
        </div>
      </form>
    </QuickLinkDialog>
  );
}
