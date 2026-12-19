import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  CheckSquare,
  Keyboard,
  RefreshCw,
  Settings,
  X,
} from 'lucide-react';
import type { CachedFavicon, LocalAssets, TodoItem } from './types';
import { isDarkWallpaper } from './lib/utils';
import { pruneFaviconCache } from './lib/favicon';
import {
  DEFAULT_APP_DATA,
  resolveClockFontStack,
  resolveFontStack,
} from './lib/defaults';
import {
  loadAppData,
  loadLocalAssets,
  type StoredAppData,
  updateStoredAssets,
  subscribeAppDataChanges,
} from './lib/storage';
import {
  applyTask, sendStorageTask, type ReplaceConfig, type SaveResult, type StorageTask, type TodoChange,
} from './lib/storageTasks';
import { WallpaperLayer } from './components/WallpaperLayer';
import { ClockGreeting } from './components/ClockGreeting';
import { SearchBar } from './components/SearchBar';
import { QuickLinks } from './components/QuickLinks';
import { WeatherWidget } from './components/WeatherWidget';
import { PomodoroWidget } from './components/PomodoroWidget';
import { PendingTodosCard } from './components/PendingTodosCard';
import { FailedTodos } from './components/FailedTodos';
import { TodoNotesDrawer } from './components/TodoNotesDrawer';
import { SettingsModal } from './components/SettingsModal';
import { MoonIcon, SunIcon } from './components/ThemeIcons';

export function App() {
  const [data, setData] = useState<StoredAppData>(DEFAULT_APP_DATA);
  const [localAssets, setLocalAssets] = useState<LocalAssets>({
    localWallpaperDataUrl: null,
  });
  const [hydrated, setHydrated] = useState(false);
  const [systemDark, setSystemDark] = useState(() =>
    window.matchMedia('(prefers-color-scheme: dark)').matches,
  );

  const [weatherOpen, setWeatherOpen] = useState(false);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [failedTodos, setFailedTodos] = useState<TodoItem[]>([]);
  const [replacing, setReplacing] = useState<ReplaceConfig['type']>();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [wallpaperCaption, setWallpaperCaption] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const pendingWrites = useRef(0);
  const revision = useRef(0);

  const notify = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const refreshData = useCallback(async () => {
    // The final pending write always reloads the latest committed snapshot.
    if (pendingWrites.current) return;
    const request = ++revision.current;
    const nextData = await loadAppData();
    if (request === revision.current) setData(nextData);
  }, []);

  // Hydrate from chrome.storage / localStorage
  useEffect(() => {
    let mounted = true;
    let assetsChanged = false;
    const initialRevision = revision.current;
    Promise.all([loadAppData(), loadLocalAssets()]).then(([appData, assets]) => {
      if (!mounted) return;
      if (initialRevision === revision.current) setData(appData);
      if (!assetsChanged) setLocalAssets(assets);
      setHydrated(true);
    });

    const unsubscribe = subscribeAppDataChanges(refreshData, assets => {
      assetsChanged = true;
      setLocalAssets(assets);
    });
    return () => {
      mounted = false;
      revision.current++;
      unsubscribe();
    };
  }, [refreshData]);

  // Listen to OS dark mode changes
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const targetDark =
    data.theme === 'dark' || (data.theme === 'system' && systemDark);
  const [isDark, setIsDark] = useState(targetDark);
  const themeReady = useRef(false);

  useLayoutEffect(() => {
    if (!hydrated) return;

    const applyTheme = () => {
      document.documentElement.classList.toggle('dark', targetDark);
      setIsDark(targetDark);
    };
    if (
      !themeReady.current ||
      !document.startViewTransition ||
      document.hidden ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      themeReady.current = true;
      applyTheme();
      return;
    }

    // Capture the wallpaper and React-rendered icons together with the new CSS theme.
    let cancelled = false;
    const transition = document.startViewTransition(() => {
      if (!cancelled) flushSync(applyTheme);
    });
    return () => {
      cancelled = true;
      transition.skipTransition();
    };
  }, [hydrated, targetDark]);

  useEffect(() => {
    const root = document.documentElement;
    const globalStack = resolveFontStack(
      data.font.preset,
      data.font.customFamily,
    );
    const clockStack = resolveClockFontStack(
      data.font.clockFont,
      data.font.clockCustomFamily,
      globalStack,
    );
    root.style.setProperty('--font-sans', globalStack);
    root.style.setProperty('--font-clock', clockStack);
    root.style.setProperty('--font-greeting', resolveFontStack(
      data.font.greetingFont,
      data.font.greetingCustomFamily,
      globalStack,
    ));
    if (data.font.greetingSize === null) {
      root.style.removeProperty('--greeting-size');
    } else {
      root.style.setProperty('--greeting-size', `${data.font.greetingSize}px`);
    }
    const pct = Math.min(140, Math.max(75, Number(data.font.scale) || 100));
    root.style.fontSize = `${pct}%`;
  }, [data.font]);

  const generation = data.__lumenGeneration;
  const commit = useCallback(async (task: StorageTask): Promise<SaveResult> => {
    revision.current++;
    pendingWrites.current++;
    const replacesConfig = task.type === 'import' || task.type === 'reset';
    const waitForStorage = replacesConfig || task.type === 'links' || task.type === 'localWallpaper'
      || task.type === 'deleteNote' || (task.type === 'saveNote' && task.resolve);
    if (!waitForStorage) {
      setData(prev => applyTask(prev, task));
    }
    try {
      const result = await sendStorageTask({ task, generation });
      if (result === 'failed') throw new Error('Storage task failed');
      if (result === 'stale') {
        notify('配置已经更新，请确认后重试');
        return result;
      }
      if (result === 'missing' && task.type === 'links' && task.change.type === 'remove') {
        notify('该网站已移动，请在新位置确认删除');
      }
      if (result === 'missing' && task.type === 'settings' && task.patch.activeEngineId) {
        notify('该搜索引擎已被删除，请重新选择');
      }
      if (result === 'conflict' && task.type === 'deleteNote') {
        notify('便签已在其他页面修改，请确认最新内容后再删除');
      }
      if (task.type === 'reset' || task.type === 'localWallpaper') setLocalAssets(await loadLocalAssets());
      return result;
    } catch {
      if (task.type !== 'links') notify('保存失败，请重试');
      return 'failed';
    } finally {
      pendingWrites.current--;
      if (!pendingWrites.current) await refreshData();
    }
  }, [generation, notify, refreshData]);

  const updateData = async (task: StorageTask) => (await commit(task)) === 'saved';

  const dismissFailedTodo = (id: string) => {
    setFailedTodos(previous => previous.filter(todo => todo.id !== id));
  };

  const changeTodos = async (change: TodoChange) => {
    const saved = await updateData(change);
    if (!saved && change.type === 'addTodo') {
      setFailedTodos(previous => [...previous, change.todo]);
    }
  };

  const failedTodoList = failedTodos.length > 0 ? (
    <FailedTodos
      todos={failedTodos}
      onDiscard={dismissFailedTodo}
      onRetry={todo => {
        dismissFailedTodo(todo.id);
        void changeTodos({ type: 'addTodo', todo });
      }}
    />
  ) : null;

  const updateLocalAssets = useCallback(
    async (updater: (prev: LocalAssets) => LocalAssets) => {
      try {
        const next = await updateStoredAssets(updater);
        setLocalAssets(next);
        return true;
      } catch {
        return false;
      }
    },
    [],
  );

  const handleCacheFavicon = useCallback(
    (key: string, entry: CachedFavicon) => {
      updateLocalAssets((prev) => ({
        ...prev,
        faviconCache: pruneFaviconCache({
          ...(prev.faviconCache ?? {}),
          [key]: entry,
        }),
      }));
    },
    [updateLocalAssets],
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (replacing) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (e.key === 'Escape') {
        setWeatherOpen(false);
        setPomodoroOpen(false);
        setDrawerOpen(false);
        setSettingsOpen(false);
        setShortcutsOpen(false);
        return;
      }

      if (isTyping || e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 't' && data.layout.showTodoButton) {
        e.preventDefault();
        setDrawerOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'p' && data.layout.showPomodoro) {
        e.preventDefault();
        setPomodoroOpen((v) => !v);
      } else if (e.key.toLowerCase() === 'w' && data.layout.showWeather) {
        e.preventDefault();
        setWeatherOpen((v) => !v);
      } else if (e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      } else if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [data.layout.showPomodoro, data.layout.showTodoButton, data.layout.showWeather, replacing]);

  const darkWallpaper = isDarkWallpaper(data.wallpaper, isDark);
  const onPhotoBg =
    data.wallpaper.type === 'online' ||
    (data.wallpaper.type === 'local' && Boolean(localAssets.localWallpaperDataUrl));

  const pendingTodos = data.todos.filter((t) => !t.completed).length;

  const toggleThemeQuick = () => updateData({
    type: 'settings', patch: { theme: targetDark ? 'light' : 'dark' },
  });

  const nextCuratedWallpaper = () => updateData({ type: 'nextWallpaper' });

  return (
    <div
      className={`relative flex h-full w-full flex-col justify-between transition-opacity duration-300 ${
        hydrated ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <WallpaperLayer
        wallpaper={data.wallpaper}
        isDark={darkWallpaper}
        localAssets={localAssets}
        onUpdateLocalAssets={updateLocalAssets}
        onCaptionChange={setWallpaperCaption}
      />

      {/* Top Floating Bar */}
      <header inert={!!replacing} className="relative z-20 flex items-center justify-between px-5 pt-5 sm:px-7">
        <div className="flex items-center gap-2">
          {data.layout.showWeather && (
            <WeatherWidget
              location={data.weatherLocation}
              showEffects={data.layout.showWeatherEffects}
              localAssets={localAssets}
              hydrated={hydrated}
              onChangeLocation={(weatherLocation) =>
                updateData({ type: 'settings', patch: { weatherLocation } })
              }
              onUpdateLocalAssets={updateLocalAssets}
              open={weatherOpen}
              onOpenChange={(v) => {
                setWeatherOpen(v);
                if (v) setPomodoroOpen(false);
              }}
            />
          )}
        </div>

        <div className="flex items-center gap-2">
          {data.layout.showPomodoro && (
            <PomodoroWidget
              settings={data.pomodoro}
              onChangeSettings={({ soundEnabled }) =>
                updateData({ type: 'settings', patch: { pomodoro: { soundEnabled } } })
              }
              open={pomodoroOpen}
              onOpenChange={(v) => {
                setPomodoroOpen(v);
                if (v) setWeatherOpen(false);
              }}
            />
          )}

          {data.layout.showTodoButton && (
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:scale-[1.02] transition-all cursor-pointer"
              title="待办与便签 (T)"
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>待办</span>
              {pendingTodos > 0 && (
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[10px] font-semibold text-white tabular-nums">
                  {pendingTodos}
                </span>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={toggleThemeQuick}
            title={isDark ? '切换到浅色模式' : '切换到深色模式'}
            className="glass-pill theme-toggle flex h-8 w-8 items-center justify-center rounded-full cursor-pointer"
          >
            {isDark ? <SunIcon className="size-5" /> : <MoonIcon className="size-5" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="设置 (,)"
            className="glass-pill flex h-8 w-8 items-center justify-center rounded-full text-zinc-700 dark:text-zinc-200 hover:scale-[1.04] transition-all cursor-pointer"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Center Minimalist Stage */}
      <main inert={!!replacing} className="relative z-10 flex flex-1 flex-col items-center px-5 pt-4 pb-10 overflow-y-auto thin-scroll">
        <div className="my-auto flex w-full flex-col items-center gap-7 sm:gap-8">
          <ClockGreeting
            showClock={data.layout.showClock}
            showGreeting={data.layout.showGreeting}
            showSeconds={data.layout.showSeconds}
            use24Hour={data.layout.use24Hour}
            userName={data.userName}
            onPhotoBg={onPhotoBg}
            darkWallpaper={darkWallpaper}
          />

          {data.layout.showSearch && (
            <SearchBar
              engines={data.searchEngines}
              activeEngineId={data.activeEngineId}
              showSuggestions={data.layout.showSearchSuggestions}
              hydrated={hydrated}
              faviconCache={localAssets.faviconCache}
              onCacheFavicon={handleCacheFavicon}
              onSelectEngine={(activeEngineId) =>
                updateData({ type: 'settings', patch: { activeEngineId } })
              }
              inputRef={searchInputRef}
            />
          )}

          {data.layout.showLinks && (
            <QuickLinks
              key={generation}
              links={data.links}
              openInNewTab={data.layout.openLinksInNewTab}
              compact={data.layout.compactLinks}
              columns={data.layout.linkColumns}
              onNotify={notify}
              showAddButton={data.layout.showAddLinkButton}
              hydrated={hydrated}
              faviconCache={localAssets.faviconCache}
              onCacheFavicon={handleCacheFavicon}
              onChange={(change) => commit({ type: 'links', change })}
            />
          )}

          {data.layout.showTodoButton && data.layout.showPendingTodos && (
            <PendingTodosCard
              todos={data.todos}
              failedTodoList={failedTodoList}
              onChangeTodos={changeTodos}
              onOpenDrawer={() => setDrawerOpen(true)}
            />
          )}
        </div>
      </main>

      {/* Bottom Minimal Bar */}
      <footer inert={!!replacing} className="relative z-10 flex items-center justify-between px-5 pb-4 sm:px-7 text-[11px]">
        <div className="flex items-center gap-2">
          {wallpaperCaption && (
            <span
              className={`max-w-[260px] truncate ${
                onPhotoBg
                  ? 'text-white/75 hero-on-photo'
                  : 'text-zinc-400 dark:text-zinc-500'
              }`}
            >
              {wallpaperCaption}
            </span>
          )}
          {data.wallpaper.type === 'online' &&
            data.wallpaper.onlineSource === 'curated' &&
            !data.wallpaper.customOnlineUrl && (
              <button
                type="button"
                onClick={nextCuratedWallpaper}
                title="切换下一张精选壁纸"
                className="glass-pill flex h-6 w-6 items-center justify-center rounded-full text-zinc-600 dark:text-zinc-300 hover:scale-105 transition-transform cursor-pointer"
              >
                <RefreshCw className="h-3 w-3" />
              </button>
            )}
        </div>

        <button
          type="button"
          onClick={() => setShortcutsOpen(true)}
          className={`flex items-center gap-1.5 rounded-full px-2.5 py-1 transition-opacity opacity-70 hover:opacity-100 cursor-pointer ${
            onPhotoBg
              ? 'text-white hero-on-photo'
              : darkWallpaper ? 'text-zinc-400' : 'text-zinc-600'
          }`}
          title="键盘快捷键 (?)"
        >
          <Keyboard className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">快捷键</span>
          <kbd className="rounded border border-current/25 px-1 font-mono text-[10px]">
            ?
          </kbd>
        </button>
      </footer>

      {/* Drawers & Modals */}
      <TodoNotesDrawer
        generation={generation}
        open={drawerOpen && !replacing}
        onClose={() => setDrawerOpen(false)}
        todos={data.todos}
        notes={data.notes}
        use24Hour={data.layout.use24Hour}
        failedTodoList={failedTodoList}
        onChangeTodos={changeTodos}
        onChangeNotes={commit}
      />

      <SettingsModal
        open={settingsOpen}
        replacing={replacing}
        onReplacingChange={setReplacing}
        isDark={isDark}
        hydrated={hydrated}
        onClose={() => setSettingsOpen(false)}
        data={data}
        localAssets={localAssets}
        onUpdateData={updateData}
        onCacheFavicon={handleCacheFavicon}
        onNotify={notify}
      />

      {/* Keyboard Shortcuts Modal */}
      {shortcutsOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShortcutsOpen(false);
          }}
        >
          <div className="glass-panel animate-fade-scale w-full max-w-xs rounded-2xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                键盘快捷键
              </h3>
              <button
                type="button"
                onClick={() => setShortcutsOpen(false)}
                className="rounded-lg p-1 text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 text-xs">
              {[
                ['/ 或 Ctrl+K', '聚焦搜索框'],
                ['Tab', '搜索框内切换搜索引擎'],
                ['T', '打开 / 关闭待办与便签'],
                ['P', '打开 / 关闭番茄钟'],
                ['W', '打开 / 关闭天气详情'],
                [',', '打开设置'],
                ['Esc', '关闭所有浮层'],
              ].map(([key, desc]) => (
                <div key={key} className="flex items-center justify-between py-1">
                  <span className="text-zinc-600 dark:text-zinc-300">{desc}</span>
                  <kbd className="rounded-md border border-zinc-900/12 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.05] px-2 py-0.5 font-mono text-[11px] text-zinc-700 dark:text-zinc-200">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div className="glass-panel animate-fade-scale fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full px-4 py-2 text-xs font-medium text-zinc-800 dark:text-zinc-100">
          {toast}
        </div>
      )}
    </div>
  );
}
export default App;
