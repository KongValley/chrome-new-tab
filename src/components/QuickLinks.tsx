import { useEffect, useState } from 'react';
import { Pencil, Plus, Trash2, X } from 'lucide-react';
import type { CachedFavicon, QuickLink } from '../types';
import { getDomain, getFaviconUrl, normalizeUrl, uid } from '../lib/utils';
import {
  getFaviconCacheKey,
  hasChromeFaviconApi,
  resolveLinkFavicon,
} from '../lib/favicon';

interface QuickLinksProps {
  links: QuickLink[];
  openInNewTab: boolean;
  compact: boolean;
  showAddButton: boolean;
  hydrated: boolean;
  faviconCache?: Record<string, CachedFavicon>;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
  onChange: (links: QuickLink[]) => void;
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

function LinkTileIcon({
  link,
  hydrated,
  cached,
  onCacheFavicon,
}: {
  link: QuickLink;
  hydrated: boolean;
  cached?: CachedFavicon;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const emoji = link.emoji?.trim();
  const cacheKey = getFaviconCacheKey(link.url);
  const inExtension = hasChromeFaviconApi();

  useEffect(() => {
    setImgFailed(false);
  }, [link.url, cached?.dataUrl]);

  useEffect(() => {
    if (!hydrated || emoji || !cacheKey || !inExtension) return;
    let cancelled = false;
    void resolveLinkFavicon(link.url, cached).then((resolved) => {
      if (cancelled || !resolved) return;
      onCacheFavicon(cacheKey, resolved);
    });
    return () => {
      cancelled = true;
    };
  }, [
    hydrated,
    emoji,
    cacheKey,
    inExtension,
    link.url,
    cached?.source,
    cached?.updatedAt,
    onCacheFavicon,
  ]);

  if (emoji) {
    return <span className="text-xl leading-none">{emoji}</span>;
  }

  const iconSrc =
    cached?.dataUrl || (!inExtension ? getFaviconUrl(link.url) : '');

  if (iconSrc && !imgFailed) {
    return (
      <img
        src={iconSrc}
        alt=""
        className="h-6 w-6 rounded-md object-contain"
        loading="lazy"
        onError={() => setImgFailed(true)}
      />
    );
  }

  const initial = (link.title.trim()[0] || getDomain(link.url)[0] || '?').toUpperCase();
  return (
    <span
      className="flex h-7 w-7 items-center justify-center rounded-lg text-xs font-semibold text-white"
      style={{ backgroundColor: link.accent || '#6366F1' }}
    >
      {initial}
    </span>
  );
}

export function QuickLinks({
  links,
  openInNewTab,
  compact,
  showAddButton,
  hydrated,
  faviconCache,
  onCacheFavicon,
  onChange,
}: QuickLinksProps) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<QuickLink | null>(null);

  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [emoji, setEmoji] = useState('');
  const [accent, setAccent] = useState(ACCENT_SWATCHES[0]);

  const openAdd = () => {
    setEditing(null);
    setTitle('');
    setUrl('');
    setEmoji('');
    setAccent(ACCENT_SWATCHES[0]);
    setModalOpen(true);
  };

  const openEdit = (link: QuickLink) => {
    setEditing(link);
    setTitle(link.title);
    setUrl(link.url);
    setEmoji(link.emoji ?? '');
    setAccent(link.accent ?? ACCENT_SWATCHES[0]);
    setModalOpen(true);
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = normalizeUrl(url);
    if (!cleanUrl) return;
    const cleanTitle = title.trim() || getDomain(cleanUrl);

    if (editing) {
      onChange(
        links.map((item) =>
          item.id === editing.id
            ? {
                ...item,
                title: cleanTitle,
                url: cleanUrl,
                emoji: emoji.trim() || undefined,
                accent,
              }
            : item,
        ),
      );
    } else {
      onChange([
        ...links,
        {
          id: uid('lnk'),
          title: cleanTitle,
          url: cleanUrl,
          emoji: emoji.trim() || undefined,
          accent,
        },
      ]);
    }
    setModalOpen(false);
  };

  const handleDelete = (id: string) => {
    onChange(links.filter((item) => item.id !== id));
  };

  const handleDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) return;
    const fromIdx = links.findIndex((l) => l.id === dragId);
    const toIdx = links.findIndex((l) => l.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const next = [...links];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChange(next);
    setDragId(null);
  };

  if (links.length === 0 && !showAddButton) return null;

  const tileWidthClass = compact
    ? 'w-[calc((100%-1.875rem)/4-0.5px)] sm:w-[calc((100%-3.125rem)/6-0.5px)]'
    : 'w-[calc((100%-2.25rem)/4-0.5px)] sm:w-[calc((100%-3rem)/5-0.5px)]';

  return (
    <>
      <div
        className={`w-full max-w-[680px] flex flex-wrap justify-center ${
          compact ? 'gap-2.5' : 'gap-3'
        }`}
      >
        {links.map((link) => (
          <div
            key={link.id}
            draggable
            onDragStart={() => setDragId(link.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(link.id)}
            onDragEnd={() => setDragId(null)}
            className={`group relative ${tileWidthClass} ${dragId === link.id ? 'opacity-40' : ''}`}
          >
            <a
              href={link.url}
              target={openInNewTab ? '_blank' : '_self'}
              rel={openInNewTab ? 'noopener noreferrer' : undefined}
              className={`glass-surface flex h-full flex-col items-center justify-center rounded-2xl transition-all duration-200 hover:-translate-y-0.5 hover:border-zinc-400/35 dark:hover:border-white/20 ${
                compact ? 'py-3 px-2 gap-1.5' : 'py-3.5 px-2.5 gap-2'
              }`}
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                <LinkTileIcon
                  link={link}
                  hydrated={hydrated}
                  cached={faviconCache?.[getFaviconCacheKey(link.url)]}
                  onCacheFavicon={onCacheFavicon}
                />
              </div>
              <span className="max-w-full truncate text-xs font-medium text-zinc-700 dark:text-zinc-200">
                {link.title}
              </span>
            </a>

            {/* Hover action buttons */}
            <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-hover:pointer-events-auto transition-opacity absolute -top-1.5 -right-1.5 flex items-center gap-1">
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  openEdit(link);
                }}
                title="编辑"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-white/15 text-zinc-600 dark:text-zinc-300 shadow-sm hover:text-zinc-900 dark:hover:text-white cursor-pointer"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleDelete(link.id);
                }}
                title="删除"
                className="flex h-6 w-6 items-center justify-center rounded-full bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-white/15 text-zinc-600 dark:text-zinc-300 shadow-sm hover:text-rose-500 cursor-pointer"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </div>
          </div>
        ))}

        {/* Add button */}
        {showAddButton && (
          <button
            type="button"
            onClick={openAdd}
            className={`${tileWidthClass} flex flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-900/15 dark:border-white/15 bg-white/30 dark:bg-white/[0.03] hover:bg-white/55 dark:hover:bg-white/[0.07] text-zinc-500 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 transition-all cursor-pointer ${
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

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="glass-panel animate-fade-scale w-full max-w-sm rounded-2xl p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {editing ? '编辑快捷方式' : '添加快捷方式'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  网址 URL
                </label>
                <input
                  type="text"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                  名称
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="留空自动使用域名"
                  className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    自定义 Emoji（可选）
                  </label>
                  <input
                    type="text"
                    value={emoji}
                    onChange={(e) => setEmoji(e.target.value)}
                    placeholder="留空自动抓取图标"
                    maxLength={4}
                    className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-500 dark:text-zinc-400 mb-1">
                    回退色标
                  </label>
                  <div className="flex items-center gap-1.5 pt-1.5 flex-wrap">
                    {ACCENT_SWATCHES.map((swatch) => (
                      <button
                        key={swatch}
                        type="button"
                        onClick={() => setAccent(swatch)}
                        className={`h-5 w-5 rounded-full transition-transform cursor-pointer ${
                          accent === swatch
                            ? 'ring-2 ring-offset-2 ring-indigo-500 dark:ring-offset-zinc-900 scale-110'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: swatch }}
                      />
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl px-3.5 py-2 text-xs font-medium text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 px-4 py-2 text-xs font-medium hover:opacity-90 cursor-pointer"
                >
                  保存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
