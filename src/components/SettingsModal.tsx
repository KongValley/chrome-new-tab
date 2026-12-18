import { useRef, useState, type CSSProperties } from 'react';
import { version } from '../../package.json';
import {
  Database,
  Download,
  Image as ImageIcon,
  LayoutGrid,
  Monitor,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Type,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppData,
  CachedFavicon,
  ClockFontPresetId,
  FontSettings,
  LocalAssets,
  WallpaperType,
} from '../types';
import {
  CLOCK_FONT_PRESETS,
  CURATED_WALLPAPERS,
  DEFAULT_APP_DATA,
  FONT_PRESETS,
  GRADIENT_PRESETS,
  GREETING_SIZE,
  MAX_LINK_COLUMNS,
  SOLID_PRESETS,
  WALLPAPER_PATTERNS,
} from '../lib/defaults';
import { parseImport, serializeExport } from '../lib/storage';
import { usePanelTransition } from '../lib/usePanelTransition';
import { isDarkWallpaper, uid } from '../lib/utils';
import { DateGreeting } from './ClockGreeting';
import { SearchEngineIcon } from './SearchEngineIcon';
import { MoonIcon, SunIcon } from './ThemeIcons';
import { ToggleRow } from './ToggleRow';
import { WallpaperTexture } from './WallpaperTexture';

interface SettingsModalProps {
  open: boolean;
  isDark: boolean;
  hydrated: boolean;
  onClose: () => void;
  data: AppData;
  localAssets: LocalAssets;
  onUpdateData: (updater: (prev: AppData) => AppData) => void;
  onUpdateLocalAssets: (updater: (prev: LocalAssets) => LocalAssets) => void;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
  onNotify: (message: string) => void;
}

type Section = 'appearance' | 'typography' | 'modules' | 'search' | 'backup';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解析失败'));
      img.onload = () => {
        const maxDim = 2560;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  });
}

function SettingsSlider({
  label, min, max, value, onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const progress = Math.max(0, Math.min(1, (value - min) / (max - min)));
  return (
    <input
      type="range"
      aria-label={label}
      min={min}
      max={max}
      value={value}
      onChange={(event) => onChange(event.target.valueAsNumber)}
      className="settings-slider block w-full min-w-16 flex-1 cursor-pointer"
      style={{ '--progress': progress } as CSSProperties}
    />
  );
}

function GreetingTypography({ data, onUpdateData }: Pick<SettingsModalProps, 'data' | 'onUpdateData'>) {
  const { greetingFont, greetingCustomFamily, greetingSize } = data.font;
  const update = (changes: Partial<FontSettings>) =>
    onUpdateData((prev) => ({ ...prev, font: { ...prev.font, ...changes } }));

  return (
    <fieldset className="min-w-0 space-y-2.5">
      <legend className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
        日期与问候语
      </legend>
      <div className="rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-3">
        <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-700 dark:text-zinc-200">
          <select
            aria-label="日期与问候语字体"
            value={greetingFont}
            onChange={(event) => update({ greetingFont: event.target.value as FontSettings['greetingFont'] })}
            className="max-w-full cursor-pointer rounded-lg border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900 px-2 py-1.5 focus:ring-2 focus:ring-indigo-500/35"
          >
            <option value="inherit">跟随全局</option>
            {FONT_PRESETS.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            <option value="custom">自定义字体</option>
          </select>
          <label className="flex flex-1 items-center gap-2">
            <span className="shrink-0">字号</span>
            <SettingsSlider
              label="日期与问候语字号"
              min={GREETING_SIZE.min}
              max={GREETING_SIZE.max}
              value={greetingSize ?? GREETING_SIZE.default}
              onChange={(greetingSize) => update({ greetingSize })}
            />
            <span className="w-10 text-right tabular-nums">
              {greetingSize === null ? '自动' : `${greetingSize}px`}
            </span>
          </label>
          <button
            type="button"
            aria-label="重置日期与问候语字号"
            disabled={greetingSize === null}
            onClick={() => update({ greetingSize: null })}
            className="text-indigo-600 dark:text-indigo-300 cursor-pointer hover:underline disabled:opacity-45 disabled:cursor-default"
          >
            重置
          </button>
        </div>
        {greetingFont === 'custom' && (
          <input
            type="text"
            aria-label="日期与问候语本机字体"
            value={greetingCustomFamily}
            onChange={(event) => update({ greetingCustomFamily: event.target.value })}
            placeholder="输入本机字体名称，多个字体用英文逗号分隔"
            className="w-full rounded-lg border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
          />
        )}
        <div className="border-t border-zinc-900/8 dark:border-white/8 pt-3 text-zinc-700 dark:text-zinc-200">
          <DateGreeting now={new Date()} userName={data.userName} />
        </div>
      </div>
    </fieldset>
  );
}

export function SettingsModal({
  open,
  isDark,
  hydrated,
  onClose,
  data,
  localAssets,
  onUpdateData,
  onUpdateLocalAssets,
  onCacheFavicon,
  onNotify,
}: SettingsModalProps) {
  const [section, setSection] = useState<Section>('appearance');
  const [newEngName, setNewEngName] = useState('');
  const [newEngUrl, setNewEngUrl] = useState('');
  const [newEngShortcut, setNewEngShortcut] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const { mounted, panelProps } = usePanelTransition(open);
  const wallpaperFileRef = useRef<HTMLInputElement>(null);
  const importFileRef = useRef<HTMLInputElement>(null);

  if (!mounted) return null;

  const darkWallpaper = isDarkWallpaper(data.wallpaper, isDark);
  const gradient = GRADIENT_PRESETS.find((item) => item.id === data.wallpaper.gradientId) ?? GRADIENT_PRESETS[0];
  const patternBackground = data.wallpaper.type === 'solid'
    ? data.wallpaper.solidColor
    : isDark ? gradient.darkCss : gradient.lightCss;

  const handleUploadWallpaper = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onUpdateLocalAssets((prev) => ({
        ...prev,
        localWallpaperDataUrl: dataUrl,
      }));
      onUpdateData((prev) => ({
        ...prev,
        wallpaper: { ...prev.wallpaper, type: 'local' },
      }));
      onNotify('本地壁纸已应用');
    } catch {
      onNotify('图片加载失败，请重试');
    } finally {
      e.target.value = '';
    }
  };

  const handleExport = () => {
    const json = serializeExport(data);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const date = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `lumen-tab-backup-${date}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('配置已导出为 JSON');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseImport(text);
      onUpdateData(() => imported);
      onNotify('配置导入成功');
    } catch {
      onNotify('导入失败：JSON 格式无效');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddEngine = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newEngName.trim();
    const urlTemplate = newEngUrl.trim();
    const shortcut = newEngShortcut.trim().toLowerCase() || name.slice(0, 2).toLowerCase();
    if (!name || !urlTemplate.includes('{query}')) {
      onNotify('搜索引擎 URL 必须包含 {query} 占位符');
      return;
    }
    onUpdateData((prev) => ({
      ...prev,
      searchEngines: [
        ...prev.searchEngines,
        {
          id: uid('eng'),
          name,
          urlTemplate,
          shortcut,
          accent: '#6366F1',
        },
      ],
    }));
    setNewEngName('');
    setNewEngUrl('');
    setNewEngShortcut('');
    onNotify(`已添加搜索引擎「${name}」`);
  };

  const navItems: Array<{ id: Section; label: string; icon: React.ReactNode }> = [
    { id: 'appearance', label: '外观与壁纸', icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'typography', label: '字体排版', icon: <Type className="h-4 w-4" /> },
    { id: 'modules', label: '组件与偏好', icon: <LayoutGrid className="h-4 w-4" /> },
    { id: 'search', label: '搜索引擎', icon: <Search className="h-4 w-4" /> },
    { id: 'backup', label: '数据与备份', icon: <Database className="h-4 w-4" /> },
  ];

  return (
    <div
      {...panelProps}
      className="panel-overlay fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="glass-panel settings-panel flex h-[min(640px,88vh)] w-full max-w-[740px] overflow-hidden rounded-2xl">
        {/* Sidebar */}
        <nav className="w-44 shrink-0 border-r border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.02] p-3 flex flex-col">
          <div className="px-2.5 py-2 text-xs font-semibold tracking-wider text-zinc-400 dark:text-zinc-500 uppercase">
            设置
          </div>
          <div className="mt-1 space-y-1 flex-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                  section === item.id
                    ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                    : 'text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/6'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
          </div>
          <div className="px-2.5 py-1 text-[11px] text-zinc-400 dark:text-zinc-500">
            Lumen Tab v{version}
          </div>
        </nav>

        {/* Main Content */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-900/8 dark:border-white/8 px-6 py-4">
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              {navItems.find((i) => i.id === section)?.label}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1 text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto thin-scroll px-6 py-5 space-y-6">
            {/* Appearance & Wallpaper */}
            {section === 'appearance' && (
              <>
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2.5">
                    主题模式
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ['system', '跟随系统', Monitor],
                        ['light', '浅色模式', SunIcon],
                        ['dark', '深色模式', MoonIcon],
                      ] as const
                    ).map(([mode, label, Icon]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({ ...prev, theme: mode }))
                        }
                        className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 text-xs font-medium transition-all cursor-pointer ${
                          data.theme === mode
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/4 dark:hover:bg-white/5'
                        }`}
                      >
                        <Icon className="size-4" />
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2.5">
                    壁纸类型
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {(
                      [
                        ['gradient', '极简渐变'],
                        ['solid', '纯色'],
                        ['online', '在线壁纸'],
                        ['local', '本地上传'],
                      ] as Array<[WallpaperType, string]>
                    ).map(([type, label]) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: { ...prev.wallpaper, type },
                          }))
                        }
                        className={`rounded-xl border py-2 text-xs font-medium transition-all cursor-pointer ${
                          data.wallpaper.type === type
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/4 dark:hover:bg-white/5'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {(data.wallpaper.type === 'gradient' || data.wallpaper.type === 'solid') && (
                  <fieldset>
                    <legend className="mb-2.5 text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      背景图案
                    </legend>
                    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                      {WALLPAPER_PATTERNS.map(({ id, name }) => (
                        <button
                          key={id}
                          type="button"
                          aria-pressed={data.wallpaper.pattern === id}
                          onClick={() => onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: { ...prev.wallpaper, pattern: id },
                          }))}
                          className="cursor-pointer rounded-xl border border-zinc-900/10 text-xs text-zinc-700 transition-colors hover:border-indigo-400 aria-pressed:border-indigo-500 aria-pressed:ring-2 aria-pressed:ring-indigo-500/25 dark:border-white/10 dark:text-zinc-200"
                        >
                          <span className="relative block h-9 overflow-hidden rounded-t-[11px]" style={{ background: patternBackground }}>
                            <WallpaperTexture pattern={id} dark={darkWallpaper} preview />
                          </span>
                          <span className="block py-1">{name}</span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}

                {/* Gradient Picker */}
                {data.wallpaper.type === 'gradient' && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {GRADIENT_PRESETS.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        aria-pressed={data.wallpaper.gradientId === g.id}
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: { ...prev.wallpaper, gradientId: g.id },
                          }))
                        }
                        className={`group overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                          data.wallpaper.gradientId === g.id
                            ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                            : 'border-zinc-900/10 dark:border-white/10'
                        }`}
                      >
                        <div
                          className="h-10 w-full"
                          style={{ backgroundImage: isDark ? g.darkCss : g.lightCss }}
                        />
                        <div className="px-2.5 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200">
                          {g.name}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {/* Solid Color Picker */}
                {data.wallpaper.type === 'solid' && (
                  <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {SOLID_PRESETS.map((s) => (
                        <button
                          key={s.id}
                          type="button"
                          aria-pressed={data.wallpaper.solidColor === s.color}
                          onClick={() =>
                            onUpdateData((prev) => ({
                              ...prev,
                              wallpaper: { ...prev.wallpaper, solidColor: s.color },
                            }))
                          }
                          className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-xs transition-all cursor-pointer ${
                            data.wallpaper.solidColor === s.color
                              ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                              : 'border-zinc-900/10 dark:border-white/10'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                            style={{ backgroundColor: s.color }}
                          />
                          <span className="truncate text-zinc-700 dark:text-zinc-200">
                            {s.name}
                          </span>
                        </button>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-zinc-500">
                      <span>自定义颜色：</span>
                      <input
                        type="color"
                        value={data.wallpaper.solidColor}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: {
                              ...prev.wallpaper,
                              solidColor: e.target.value,
                            },
                          }))
                        }
                        className="h-7 w-12 rounded border-0 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono uppercase">
                        {data.wallpaper.solidColor}
                      </span>
                    </div>
                  </div>
                )}

                {/* Online Wallpaper */}
                {data.wallpaper.type === 'online' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: {
                              ...prev.wallpaper,
                              onlineSource: 'curated',
                              customOnlineUrl: '',
                            },
                          }))
                        }
                        className={`rounded-xl border py-2 text-xs font-medium cursor-pointer ${
                          data.wallpaper.onlineSource === 'curated' &&
                          !data.wallpaper.customOnlineUrl
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        精选极简图库
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: {
                              ...prev.wallpaper,
                              onlineSource: 'bing',
                              customOnlineUrl: '',
                            },
                          }))
                        }
                        className={`rounded-xl border py-2 text-xs font-medium cursor-pointer ${
                          data.wallpaper.onlineSource === 'bing' &&
                          !data.wallpaper.customOnlineUrl
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300'
                        }`}
                      >
                        Bing 每日一图
                      </button>
                    </div>

                    {data.wallpaper.onlineSource === 'curated' && (
                      <div className="grid grid-cols-3 gap-2">
                        {CURATED_WALLPAPERS.map((wp, idx) => (
                          <button
                            key={wp.id}
                            type="button"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                wallpaper: {
                                  ...prev.wallpaper,
                                  onlineSource: 'curated',
                                  onlineIndex: idx,
                                  customOnlineUrl: '',
                                },
                              }))
                            }
                            className={`overflow-hidden rounded-xl border text-left cursor-pointer ${
                              data.wallpaper.onlineIndex === idx &&
                              !data.wallpaper.customOnlineUrl
                                ? 'border-indigo-500 ring-2 ring-indigo-500/25'
                                : 'border-zinc-900/10 dark:border-white/10'
                            }`}
                          >
                            <img
                              src={wp.url.replace('w=2400', 'w=400')}
                              alt={wp.title}
                              className="h-16 w-full object-cover"
                              loading="lazy"
                            />
                            <div className="px-2 py-1 text-[11px] font-medium text-zinc-700 dark:text-zinc-200 truncate">
                              {wp.title}
                            </div>
                          </button>
                        ))}
                      </div>
                    )}

                    <div>
                      <label className="block text-xs text-zinc-500 dark:text-zinc-400 mb-1">
                        或粘贴自定义图片 URL（留空使用上方预设）
                      </label>
                      <input
                        type="url"
                        value={data.wallpaper.customOnlineUrl}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: {
                              ...prev.wallpaper,
                              customOnlineUrl: e.target.value,
                            },
                          }))
                        }
                        placeholder="https://images.unsplash.com/..."
                        className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                      />
                    </div>
                  </div>
                )}

                {/* Local Upload */}
                {data.wallpaper.type === 'local' && (
                  <div className="rounded-2xl border border-dashed border-zinc-900/15 dark:border-white/15 p-5 text-center">
                    <input
                      ref={wallpaperFileRef}
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={handleUploadWallpaper}
                    />
                    {localAssets.localWallpaperDataUrl ? (
                      <div className="space-y-3">
                        <img
                          src={localAssets.localWallpaperDataUrl}
                          alt="本地壁纸预览"
                          className="mx-auto h-32 w-full max-w-xs rounded-xl object-cover"
                        />
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => wallpaperFileRef.current?.click()}
                            className="rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-1.5 text-xs font-medium cursor-pointer"
                          >
                            更换图片
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateLocalAssets((prev) => ({
                                ...prev,
                                localWallpaperDataUrl: null,
                              }))
                            }
                            className="rounded-xl border border-zinc-900/10 dark:border-white/10 px-3.5 py-1.5 text-xs text-rose-500 cursor-pointer"
                          >
                            清除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => wallpaperFileRef.current?.click()}
                        className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-4 py-2 text-xs font-medium cursor-pointer"
                      >
                        <Upload className="h-3.5 w-3.5" />
                        选择本地图片（自动优化压缩并本地保存）
                      </button>
                    )}
                  </div>
                )}

                {/* Photo Blur & Dim */}
                {(data.wallpaper.type === 'online' ||
                  data.wallpaper.type === 'local') && (
                  <div className="grid grid-cols-2 gap-4 pt-1">
                    <div>
                      <div className="flex justify-between text-xs text-zinc-500 mb-1.5">
                        <span>背景模糊</span>
                        <span className="tabular-nums">{data.wallpaper.blur}px</span>
                      </div>
                      <SettingsSlider
                        label="背景模糊"
                        min={0}
                        max={20}
                        value={data.wallpaper.blur}
                        onChange={(blur) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: { ...prev.wallpaper, blur },
                          }))
                        }
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs text-zinc-500 mb-1.5">
                        <span>遮罩暗度</span>
                        <span className="tabular-nums">{data.wallpaper.dim}%</span>
                      </div>
                      <SettingsSlider
                        label="遮罩暗度"
                        min={0}
                        max={70}
                        value={data.wallpaper.dim}
                        onChange={(dim) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            wallpaper: { ...prev.wallpaper, dim },
                          }))
                        }
                      />
                    </div>
                  </div>
                )}
              </>
            )}

            {/* Typography */}
            {section === 'typography' && (
              <div className="space-y-6">
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2.5">
                    全局字体预设
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    {FONT_PRESETS.map((preset) => {
                      const active = data.font.preset === preset.id;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateData((prev) => ({
                              ...prev,
                              font: { ...prev.font, preset: preset.id },
                            }))
                          }
                          className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                            active
                              ? 'border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/20'
                              : 'border-zinc-900/10 dark:border-white/10 hover:bg-black/4 dark:hover:bg-white/5'
                          }`}
                        >
                          <div
                            className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                            style={{ fontFamily: preset.stack }}
                          >
                            {preset.sample}
                          </div>
                          <div className="mt-1.5 flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                              {preset.name}
                            </span>
                            <span className="text-[11px] text-zinc-400 dark:text-zinc-500 truncate max-w-[120px]">
                              {preset.desc}
                            </span>
                          </div>
                        </button>
                      );
                    })}

                    {/* Custom Local Font Card */}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData((prev) => ({
                          ...prev,
                          font: { ...prev.font, preset: 'custom' },
                        }))
                      }
                      className={`rounded-xl border p-3 text-left transition-all cursor-pointer ${
                        data.font.preset === 'custom'
                          ? 'border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/20'
                          : 'border-zinc-900/10 dark:border-white/10 hover:bg-black/4 dark:hover:bg-white/5'
                      }`}
                    >
                      <div
                        className="text-base font-semibold text-zinc-900 dark:text-zinc-50 tracking-tight"
                        style={{
                          fontFamily: data.font.customFamily.trim() || undefined,
                        }}
                      >
                        Aa 永 23:05
                      </div>
                      <div className="mt-1.5 flex items-center justify-between">
                        <span className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                          自定义字体
                        </span>
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                          本机已安装字体
                        </span>
                      </div>
                    </button>
                  </div>

                  {data.font.preset === 'custom' && (
                    <div className="mt-3 rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-2.5">
                      <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                        输入本机已安装的字体名称（多个可用英文逗号分隔）
                      </label>
                      <input
                        type="text"
                        value={data.font.customFamily}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            font: { ...prev.font, customFamily: e.target.value },
                          }))
                        }
                        placeholder="例如：LXGW WenKai, HarmonyOS Sans SC, MiSans"
                        className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900/60 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-zinc-400">常用推荐：</span>
                        {[
                          'LXGW WenKai',
                          'HarmonyOS Sans SC',
                          'MiSans',
                          'Cascadia Code',
                          'Source Han Sans SC',
                          'KaiTi',
                        ].map((name) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                font: {
                                  ...prev.font,
                                  preset: 'custom',
                                  customFamily: name,
                                },
                              }))
                            }
                            className="rounded-lg border border-zinc-900/10 dark:border-white/10 px-2 py-0.5 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Independent Clock Font */}
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2.5">
                    时钟独立字体
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {CLOCK_FONT_PRESETS.map((cf) => (
                      <button
                        key={cf.id}
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            font: {
                              ...prev.font,
                              clockFont: cf.id as ClockFontPresetId,
                            },
                          }))
                        }
                        className={`rounded-xl border py-2.5 px-1.5 text-center transition-all cursor-pointer ${
                          data.font.clockFont === cf.id
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/4 dark:hover:bg-white/5'
                        }`}
                      >
                        <div
                          className="tabular-nums text-sm font-semibold leading-tight"
                          style={cf.stack ? { fontFamily: cf.stack } : undefined}
                        >
                          23:05
                        </div>
                        <div className="mt-1 text-[11px] opacity-80 truncate">
                          {cf.name}
                        </div>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdateData((prev) => ({
                          ...prev,
                          font: { ...prev.font, clockFont: 'custom' },
                        }))
                      }
                      className={`rounded-xl border py-2.5 px-1.5 text-center transition-all cursor-pointer ${
                        data.font.clockFont === 'custom'
                          ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                          : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/4 dark:hover:bg-white/5'
                      }`}
                    >
                      <div
                        className="tabular-nums text-sm font-semibold leading-tight"
                        style={{
                          fontFamily:
                            data.font.clockCustomFamily.trim() || undefined,
                        }}
                      >
                        23:05
                      </div>
                      <div className="mt-1 text-[11px] opacity-80 truncate">
                        自定义
                      </div>
                    </button>
                  </div>

                  {data.font.clockFont === 'custom' && (
                    <div className="mt-3 rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3 space-y-2.5">
                      <label className="block text-xs text-zinc-500 dark:text-zinc-400">
                        输入时钟专用的本机字体名称（多个可用英文逗号分隔）
                      </label>
                      <input
                        type="text"
                        value={data.font.clockCustomFamily}
                        onChange={(e) =>
                          onUpdateData((prev) => ({
                            ...prev,
                            font: {
                              ...prev.font,
                              clockCustomFamily: e.target.value,
                            },
                          }))
                        }
                        placeholder="例如：JetBrainsMono NF, Cascadia Code, Georgia"
                        className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900/60 px-3 py-2 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                      />
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] text-zinc-400">常用推荐：</span>
                        {[
                          'Cascadia Code',
                          'JetBrainsMono NF',
                          'Fira Code',
                          'Georgia',
                          'HarmonyOS Sans SC',
                          'MiSans',
                          'LXGW WenKai',
                        ].map((name) => (
                          <button
                            key={name}
                            type="button"
                            onClick={() =>
                              onUpdateData((prev) => ({
                                ...prev,
                                font: {
                                  ...prev.font,
                                  clockFont: 'custom',
                                  clockCustomFamily: name,
                                },
                              }))
                            }
                            className="rounded-lg border border-zinc-900/10 dark:border-white/10 px-2 py-0.5 text-[11px] text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                          >
                            {name}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <GreetingTypography data={data} onUpdateData={onUpdateData} />

                {/* Font Scale */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
                      界面字号比例
                    </div>
                    <div className="flex items-center gap-2">
                      {data.font.scale !== 100 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateData((prev) => ({
                              ...prev,
                              font: { ...prev.font, scale: 100 },
                            }))
                          }
                          className="text-[11px] text-indigo-500 hover:underline cursor-pointer"
                        >
                          重置
                        </button>
                      )}
                      <span className="tabular-nums text-xs font-medium text-zinc-700 dark:text-zinc-200">
                        {data.font.scale}%
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        [94, '紧凑'],
                        [100, '标准'],
                        [106, '舒适'],
                      ] as Array<[number, string]>
                    ).map(([scale, label]) => (
                      <button
                        key={scale}
                        type="button"
                        onClick={() =>
                          onUpdateData((prev) => ({
                            ...prev,
                            font: { ...prev.font, scale },
                          }))
                        }
                        className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-all cursor-pointer ${
                          data.font.scale === scale
                            ? 'border-indigo-500 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                            : 'border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/4 dark:hover:bg-white/5'
                        }`}
                      >
                        <span>{label}</span>
                        <span className="tabular-nums text-[11px] opacity-60">
                          {scale}%
                        </span>
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-3 rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] px-3 py-2.5">
                    <span className="text-[11px] text-zinc-400 shrink-0">
                      自定义
                    </span>
                    <SettingsSlider
                      label="界面字号比例"
                      min={75}
                      max={140}
                      value={data.font.scale}
                      onChange={(scale) =>
                        onUpdateData((prev) => ({
                          ...prev,
                          font: { ...prev.font, scale },
                        }))
                      }
                    />
                    <div className="flex items-center gap-1 shrink-0">
                      <input
                        type="number"
                        min={75}
                        max={140}
                        value={data.font.scale}
                        onChange={(e) => {
                          const raw = Number(e.target.value);
                          if (!Number.isFinite(raw)) return;
                          onUpdateData((prev) => ({
                            ...prev,
                            font: {
                              ...prev.font,
                              scale: Math.min(140, Math.max(75, Math.round(raw))),
                            },
                          }));
                        }}
                        className="w-14 rounded-lg border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900/60 px-2 py-1 text-center text-xs tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                      />
                      <span className="text-xs text-zinc-400">%</span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Modules & Preferences */}
            {section === 'modules' && (
              <>
                <div>
                  <label className="block text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-1.5">
                    问候语称呼（可选）
                  </label>
                  <input
                    type="text"
                    value={data.userName}
                    onChange={(e) =>
                      onUpdateData((prev) => ({
                        ...prev,
                        userName: e.target.value,
                      }))
                    }
                    placeholder="例如：Alex"
                    className="w-full max-w-xs rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                  />
                </div>

                <div className="divide-y divide-zinc-900/6 dark:divide-white/6">
                  <ToggleRow
                    label="显示时钟与日期"
                    checked={data.layout.showClock}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showClock: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示问候语"
                    checked={data.layout.showGreeting}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showGreeting: v },
                      }))
                    }
                  />
                  <div className="flex items-center justify-between gap-4 py-2">
                    <div>
                      <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                        时间制式
                      </div>
                      <div className="text-xs text-zinc-400 dark:text-zinc-500">
                        12 小时制显示凌晨 / 上午 / 中午 / 下午 / 晚上提示
                      </div>
                    </div>
                    <div
                      role="radiogroup"
                      aria-label="时间制式"
                      className="flex shrink-0 items-center rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-0.5 text-xs font-medium"
                    >
                      {(
                        [
                          [true, '24 小时'],
                          [false, '12 小时'],
                        ] as const
                      ).map(([is24, label]) => (
                        <button
                          key={label}
                          type="button"
                          role="radio"
                          aria-checked={data.layout.use24Hour === is24}
                          onClick={() =>
                            onUpdateData((p) => ({
                              ...p,
                              layout: { ...p.layout, use24Hour: is24 },
                            }))
                          }
                          className={`rounded-[10px] px-2.5 py-1 transition-all cursor-pointer ${
                            data.layout.use24Hour === is24
                              ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                              : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <ToggleRow
                    label="显示秒数"
                    checked={data.layout.showSeconds}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showSeconds: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示搜索框"
                    checked={data.layout.showSearch}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showSearch: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示搜索建议"
                    hint="输入关键词时自动联想搜索词，支持方向键选择与一键填入"
                    checked={data.layout.showSearchSuggestions}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showSearchSuggestions: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示常用网站网格"
                    checked={data.layout.showLinks}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showLinks: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示添加快捷方式按钮"
                    hint="关闭后仍可将网站拖到另一张卡片中央创建文件夹，拖到卡片边缘可排序"
                    checked={data.layout.showAddLinkButton}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showAddLinkButton: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="紧凑快捷方式布局"
                    hint="缩小卡片间距，自动布局时每行可显示更多卡片"
                    checked={data.layout.compactLinks}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, compactLinks: v },
                      }))
                    }
                  />
                  <div className="flex items-center justify-between gap-4 py-2">
                    <div>
                      <label
                        htmlFor="link-columns-select"
                        className="text-sm font-medium text-zinc-800 dark:text-zinc-100"
                      >
                        每行卡片数
                      </label>
                      <div className="text-xs text-zinc-400 dark:text-zinc-500">
                        窄窗口自动减少列数
                      </div>
                    </div>
                    <select
                      id="link-columns-select"
                      value={data.layout.linkColumns ?? 'auto'}
                      onChange={(e) => {
                        const value = e.target.value;
                        onUpdateData((p) => ({
                          ...p,
                          layout: {
                            ...p.layout,
                            linkColumns: value === 'auto' ? null : Number(value),
                          },
                        }));
                      }}
                      className="shrink-0 cursor-pointer rounded-xl border border-zinc-900/10 dark:border-white/10 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                    >
                      <option value="auto">自动</option>
                      {Array.from({ length: MAX_LINK_COLUMNS }, (_, i) => i + 1).map((count) => (
                        <option key={count} value={count}>
                          {count} 张
                        </option>
                      ))}
                    </select>
                  </div>
                  <ToggleRow
                    label="新标签页打开快捷方式"
                    checked={data.layout.openLinksInNewTab}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, openLinksInNewTab: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示天气小组件"
                    checked={data.layout.showWeather}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showWeather: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="天气卡片动效"
                    hint="仅在左上角天气图标和展开的卡片中播放，关闭后保留静态图标"
                    checked={data.layout.showWeatherEffects}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showWeatherEffects: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示番茄钟"
                    checked={data.layout.showPomodoro}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showPomodoro: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="显示待办与便签入口"
                    checked={data.layout.showTodoButton}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showTodoButton: v },
                      }))
                    }
                  />
                  <ToggleRow
                    label="有待办时常驻展示"
                    hint="待办中存在未完成事项时，在主页直接展示以便快速查看与勾选"
                    checked={data.layout.showPendingTodos}
                    onChange={(v) =>
                      onUpdateData((p) => ({
                        ...p,
                        layout: { ...p.layout, showPendingTodos: v },
                      }))
                    }
                  />
                </div>

                {/* Pomodoro Durations */}
                <div>
                  <div className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 mb-2">
                    番茄钟时长（分钟）
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    {(
                      [
                        ['focusMinutes', '专注'],
                        ['shortBreakMinutes', '短休'],
                        ['longBreakMinutes', '长休'],
                      ] as const
                    ).map(([key, label]) => (
                      <div key={key}>
                        <label className="block text-[11px] text-zinc-400 mb-1">
                          {label}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={120}
                          value={data.pomodoro[key]}
                          onChange={(e) =>
                            onUpdateData((prev) => ({
                              ...prev,
                              pomodoro: {
                                ...prev.pomodoro,
                                [key]: Math.max(1, Number(e.target.value) || 1),
                              },
                            }))
                          }
                          className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1.5 text-sm tabular-nums text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            {/* Search Engines */}
            {section === 'search' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  {data.searchEngines.map((eng) => (
                    <div
                      key={eng.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] px-3 py-2.5"
                    >
                      <div className="min-w-0 flex-1 flex items-center gap-3">
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-black/[0.04] dark:bg-white/[0.06]">
                          <SearchEngineIcon
                            engine={eng}
                            size={18}
                            hydrated={hydrated}
                            faviconCache={localAssets.faviconCache}
                            onCacheFavicon={onCacheFavicon}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                              {eng.name}
                            </span>
                            <kbd className="rounded border border-zinc-900/10 dark:border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
                              {eng.shortcut}
                            </kbd>
                          </div>
                          <div className="mt-0.5 truncate text-[11px] text-zinc-400 font-mono">
                            {eng.urlTemplate}
                          </div>
                        </div>
                      </div>
                      {data.searchEngines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateData((prev) => {
                              const next = prev.searchEngines.filter(
                                (item) => item.id !== eng.id,
                              );
                              return {
                                ...prev,
                                searchEngines: next,
                                activeEngineId:
                                  prev.activeEngineId === eng.id
                                    ? next[0].id
                                    : prev.activeEngineId,
                              };
                            })
                          }
                          className="rounded-lg p-1.5 text-zinc-400 hover:text-rose-500 cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form
                  onSubmit={handleAddEngine}
                  className="rounded-2xl border border-zinc-900/8 dark:border-white/8 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold text-zinc-600 dark:text-zinc-300">
                    添加自定义搜索引擎
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={newEngName}
                      onChange={(e) => setNewEngName(e.target.value)}
                      placeholder="名称（如 Perplexity）"
                      className="col-span-2 rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newEngShortcut}
                      onChange={(e) => setNewEngShortcut(e.target.value)}
                      placeholder="前缀（如 px）"
                      maxLength={4}
                      className="rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newEngUrl}
                      onChange={(e) => setNewEngUrl(e.target.value)}
                      placeholder="https://www.perplexity.ai/search?q={query}"
                      className="flex-1 rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1.5 text-xs font-mono text-zinc-900 dark:text-zinc-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3 py-1.5 text-xs font-medium cursor-pointer shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" /> 添加
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* Data & Backup */}
            {section === 'backup' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-zinc-900/8 dark:border-white/8 p-4 space-y-3">
                  <div>
                    <div className="text-sm font-medium text-zinc-800 dark:text-zinc-100">
                      JSON 配置导出 / 导入
                    </div>
                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                      包含快捷方式及文件夹、搜索引擎、待办、便签、主题与组件布局（本地壁纸图片单独保存在浏览器本地）。
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleExport}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3.5 py-2 text-xs font-medium hover:opacity-90 cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" /> 导出配置 JSON
                    </button>
                    <input
                      ref={importFileRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={handleImport}
                    />
                    <button
                      type="button"
                      onClick={() => importFileRef.current?.click()}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-900/15 dark:border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    >
                      <Upload className="h-3.5 w-3.5" /> 导入配置 JSON
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl border border-rose-500/20 bg-rose-500/[0.04] p-4 space-y-2.5">
                  <div className="text-sm font-medium text-rose-600 dark:text-rose-400">
                    重置所有设置
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    将所有配置恢复为初始默认状态，建议先导出备份。
                  </p>
                  {!confirmReset ? (
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 px-3 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> 恢复默认配置
                    </button>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateData(() => structuredClone(DEFAULT_APP_DATA));
                          onUpdateLocalAssets(() => ({
                            localWallpaperDataUrl: null,
                          }));
                          setConfirmReset(false);
                          onNotify('已恢复默认配置');
                        }}
                        className="rounded-xl bg-rose-600 text-white px-3 py-1.5 text-xs font-medium cursor-pointer"
                      >
                        确认重置
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="rounded-xl px-3 py-1.5 text-xs text-zinc-500 cursor-pointer"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
