import { useEffect, useRef, useState } from 'react';
import {
  ArrowUpLeft,
  ChevronDown,
  CornerDownLeft,
  Globe,
  Search,
} from 'lucide-react';
import type { CachedFavicon, SearchEngine } from '../types';
import { looksLikeUrl, normalizeUrl } from '../lib/utils';
import {
  fetchSearchSuggestions,
  getCachedSuggestions,
} from '../lib/suggestions';
import { SearchEngineIcon } from './SearchEngineIcon';

interface SearchBarProps {
  engines: SearchEngine[];
  activeEngineId: string;
  showSuggestions: boolean;
  hydrated: boolean;
  faviconCache?: Record<string, CachedFavicon>;
  onCacheFavicon: (key: string, entry: CachedFavicon) => void;
  onSelectEngine: (id: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

interface SuggestionState {
  items: string[];
  engineId: string;
  query: string;
}

const DEBOUNCE_MS = 150;
const EMPTY_SUGGESTION_STATE: SuggestionState = {
  items: [],
  engineId: '',
  query: '',
};

function hasPrefixOverlap(a: string, b: string): boolean {
  const left = a.trim().toLowerCase();
  const right = b.trim().toLowerCase();
  if (!left || !right) return false;
  return left.startsWith(right) || right.startsWith(left);
}

function SuggestionText({
  text,
  query,
}: {
  text: string;
  query: string;
}) {
  const cleanQuery = query.trim();
  if (
    cleanQuery &&
    text.toLowerCase().startsWith(cleanQuery.toLowerCase()) &&
    cleanQuery.length < text.length
  ) {
    return (
      <>
        <span className="text-zinc-500 dark:text-zinc-400">
          {text.slice(0, cleanQuery.length)}
        </span>
        <span className="font-medium text-zinc-900 dark:text-zinc-50">
          {text.slice(cleanQuery.length)}
        </span>
      </>
    );
  }
  return <span className="text-zinc-800 dark:text-zinc-100">{text}</span>;
}

export function SearchBar({
  engines,
  activeEngineId,
  showSuggestions,
  hydrated,
  faviconCache,
  onCacheFavicon,
  onSelectEngine,
  inputRef,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const [suggestionState, setSuggestionState] = useState<SuggestionState>(
    EMPTY_SUGGESTION_STATE,
  );
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isComposing, setIsComposing] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const optionRefs = useRef<Array<HTMLDivElement | null>>([]);
  const keyboardNavRef = useRef(false);

  const activeEngine =
    engines.find((e) => e.id === activeEngineId) ?? engines[0];

  // Detect shortcut prefix like "gh react"
  const prefixMatch = query.match(/^([a-zA-Z]{1,4})\s+(.*)$/);
  const matchedPrefixEngine = prefixMatch
    ? engines.find(
        (e) => e.shortcut.toLowerCase() === prefixMatch[1].toLowerCase(),
      )
    : undefined;

  const effectiveEngine = matchedPrefixEngine ?? activeEngine;
  const effectiveEngineId = effectiveEngine?.id ?? '';
  const effectiveEngineUrlTemplate = effectiveEngine?.urlTemplate ?? '';
  const effectiveQuery = matchedPrefixEngine ? prefixMatch![2] : query;
  const isDirectUrl = !matchedPrefixEngine && looksLikeUrl(query);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
        setSuggestionsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  useEffect(() => {
    const trimmed = effectiveQuery.trim();
    if (!showSuggestions || isDirectUrl || !trimmed) {
      setSuggestionState(EMPTY_SUGGESTION_STATE);
      setActiveIndex(-1);
      return;
    }

    if (!focused || !suggestionsOpen || menuOpen || isComposing) return;

    const engineRef = effectiveEngineId
      ? { id: effectiveEngineId, urlTemplate: effectiveEngineUrlTemplate }
      : undefined;

    const cached = getCachedSuggestions(trimmed, engineRef);
    if (cached !== undefined) {
      setSuggestionState({
        items: cached,
        engineId: effectiveEngineId,
        query: trimmed,
      });
      setActiveIndex(-1);
      return;
    }

    // Clear immediately when switching engines or replacing with an unrelated query
    setSuggestionState((prev) => {
      if (
        prev.engineId === effectiveEngineId &&
        hasPrefixOverlap(prev.query, trimmed)
      ) {
        return prev;
      }
      return EMPTY_SUGGESTION_STATE;
    });

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void fetchSearchSuggestions(
        trimmed,
        engineRef,
        controller.signal,
      ).then((items) => {
        if (controller.signal.aborted) return;
        setSuggestionState({
          items,
          engineId: effectiveEngineId,
          query: trimmed,
        });
        setActiveIndex(-1);
      });
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    showSuggestions,
    isDirectUrl,
    effectiveQuery,
    effectiveEngineId,
    effectiveEngineUrlTemplate,
    focused,
    suggestionsOpen,
    menuOpen,
    isComposing,
  ]);

  const suggestions =
    suggestionState.engineId === effectiveEngineId ? suggestionState.items : [];

  const showSuggestionsPanel =
    showSuggestions &&
    focused &&
    !menuOpen &&
    !isDirectUrl &&
    suggestionsOpen &&
    effectiveQuery.trim().length > 0 &&
    suggestions.length > 0;

  useEffect(() => {
    if (showSuggestionsPanel && activeIndex >= 0 && keyboardNavRef.current) {
      optionRefs.current[activeIndex]?.scrollIntoView({ block: 'nearest' });
      keyboardNavRef.current = false;
    }
  }, [activeIndex, showSuggestionsPanel]);

  const runSearch = (rawText: string, allowDirectUrl = true) => {
    const trimmed = rawText.trim();
    if (!trimmed) return;

    if (allowDirectUrl && isDirectUrl) {
      window.location.href = normalizeUrl(trimmed);
      return;
    }

    if (!effectiveEngine) return;
    const targetUrl = effectiveEngine.urlTemplate.replace(
      '{query}',
      encodeURIComponent(trimmed),
    );
    window.location.href = targetUrl;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (showSuggestionsPanel && activeIndex >= 0 && suggestions[activeIndex]) {
      runSearch(suggestions[activeIndex], false);
      return;
    }
    runSearch(effectiveQuery, true);
  };

  const handleFillSuggestion = (text: string) => {
    const nextValue = matchedPrefixEngine ? `${prefixMatch![1]} ${text}` : text;
    setQuery(nextValue);
    setActiveIndex(-1);
    setSuggestionsOpen(true);
    inputRef.current?.focus();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || isComposing) return;

    if (e.key === 'ArrowDown' && showSuggestionsPanel) {
      e.preventDefault();
      keyboardNavRef.current = true;
      setActiveIndex((prev) => (prev + 1 >= suggestions.length ? -1 : prev + 1));
      return;
    }

    if (e.key === 'ArrowUp' && showSuggestionsPanel) {
      e.preventDefault();
      keyboardNavRef.current = true;
      setActiveIndex((prev) => (prev <= -1 ? suggestions.length - 1 : prev - 1));
      return;
    }

    if (e.key === 'Tab' && engines.length > 1) {
      e.preventDefault();
      const idx = engines.findIndex((eng) => eng.id === activeEngine?.id);
      const next = engines[(idx + 1) % engines.length];
      if (next) onSelectEngine(next.id);
      return;
    }

    if (e.key === 'Escape') {
      if (showSuggestionsPanel) {
        e.preventDefault();
        setSuggestionsOpen(false);
        setActiveIndex(-1);
        return;
      }
      if (menuOpen) {
        e.preventDefault();
        setMenuOpen(false);
        return;
      }
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative z-30 w-full max-w-[600px]">
      <form
        onSubmit={handleSubmit}
        className={`glass-surface relative flex items-center gap-2 rounded-2xl px-2.5 py-2 transition-all duration-200 ${
          focused
            ? 'ring-2 ring-indigo-500/35 dark:ring-indigo-400/35 scale-[1.005]'
            : 'hover:border-zinc-400/30 dark:hover:border-white/15'
        }`}
      >
        {/* Engine Selector Button */}
        <button
          type="button"
          onClick={() => {
            setMenuOpen((v) => !v);
            setActiveIndex(-1);
          }}
          title="切换搜索引擎（输入框中按 Tab 快速切换）"
          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors shrink-0 cursor-pointer"
        >
          {isDirectUrl ? (
            <Globe className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
          ) : (
            <SearchEngineIcon
              engine={effectiveEngine}
              size={16}
              hydrated={hydrated}
              faviconCache={faviconCache}
              onCacheFavicon={onCacheFavicon}
            />
          )}
          <span className="max-w-[76px] truncate">
            {isDirectUrl ? '网址' : effectiveEngine?.name}
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 opacity-55 transition-transform duration-150 ${
              menuOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        <div className="h-5 w-px bg-zinc-900/10 dark:bg-white/10 shrink-0" />

        {/* Input */}
        <div className="relative flex-1 flex items-center">
          {isDirectUrl ? (
            <Globe className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0 mr-2.5" />
          ) : (
            <Search className="h-4 w-4 text-zinc-400 dark:text-zinc-500 shrink-0 mr-2.5" />
          )}
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={showSuggestionsPanel}
            aria-controls={
              showSuggestionsPanel ? 'search-suggestions-listbox' : undefined
            }
            aria-activedescendant={
              showSuggestionsPanel && activeIndex >= 0
                ? `search-suggestion-${activeIndex}`
                : undefined
            }
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSuggestionsOpen(true);
              setActiveIndex(-1);
            }}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={() => setIsComposing(false)}
            onFocus={() => {
              setFocused(true);
              setSuggestionsOpen(true);
            }}
            onBlur={() => {
              setFocused(false);
              setIsComposing(false);
              setActiveIndex(-1);
            }}
            onKeyDown={handleKeyDown}
            placeholder={`在 ${activeEngine?.name ?? 'Google'} 中搜索，或输入网址...`}
            className="w-full bg-transparent text-[15px] text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 dark:placeholder:text-zinc-500 focus:outline-none py-1.5"
            autoComplete="off"
            spellCheck={false}
          />
        </div>

        {/* Right Hint / Submit */}
        {query.trim() ? (
          <button
            type="submit"
            className="flex items-center gap-1 rounded-xl bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 px-3 py-1.5 text-xs font-medium hover:opacity-90 transition-opacity shrink-0 cursor-pointer"
          >
            <span>{isDirectUrl ? '访问' : '搜索'}</span>
            <CornerDownLeft className="h-3 w-3 opacity-80" />
          </button>
        ) : (
          <div className="hidden sm:flex items-center gap-1 pr-1.5 text-[11px] text-zinc-400 dark:text-zinc-500 select-none shrink-0">
            <kbd className="rounded-md border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px]">
              /
            </kbd>
            <span className="opacity-60">或</span>
            <kbd className="rounded-md border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px]">
              Tab
            </kbd>
          </div>
        )}
      </form>

      {/* Search Suggestions Dropdown */}
      {showSuggestionsPanel && (
        <div
          id="search-suggestions-listbox"
          role="listbox"
          aria-label="搜索建议"
          onMouseDown={(e) => e.preventDefault()}
          className="glass-panel animate-fade-scale absolute left-0 right-0 top-[calc(100%+8px)] z-40 overflow-hidden rounded-2xl p-1.5"
        >
          <div
            className="max-h-[min(340px,45vh)] overflow-y-auto thin-scroll space-y-0.5"
            onMouseLeave={() => {
              keyboardNavRef.current = false;
              setActiveIndex(-1);
            }}
          >
            {suggestions.map((item, idx) => {
              const isActive = idx === activeIndex;
              return (
                <div
                  key={item}
                  ref={(el) => {
                    optionRefs.current[idx] = el;
                  }}
                  id={`search-suggestion-${idx}`}
                  role="option"
                  aria-selected={isActive}
                  onMouseEnter={() => {
                    keyboardNavRef.current = false;
                    setActiveIndex(idx);
                  }}
                  className={`group flex items-center gap-1 rounded-xl transition-colors ${
                    isActive
                      ? 'bg-zinc-900/8 dark:bg-white/10'
                      : 'hover:bg-zinc-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => runSearch(item, false)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left text-sm cursor-pointer"
                  >
                    <Search
                      className={`h-3.5 w-3.5 shrink-0 transition-colors ${
                        isActive
                          ? 'text-indigo-500 dark:text-indigo-400'
                          : 'text-zinc-400 dark:text-zinc-500'
                      }`}
                    />
                    <span className="truncate">
                      <SuggestionText text={item} query={effectiveQuery} />
                    </span>
                  </button>
                  <button
                    type="button"
                    tabIndex={-1}
                    title="填入搜索框"
                    aria-label={`将「${item}」填入搜索框`}
                    onClick={() => handleFillSuggestion(item)}
                    className={`mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 transition-opacity cursor-pointer ${
                      isActive
                        ? 'opacity-100'
                        : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <ArrowUpLeft className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex items-center justify-between gap-2 border-t border-zinc-900/6 dark:border-white/8 px-2.5 pt-1.5 pb-0.5 text-[11px] text-zinc-400 dark:text-zinc-500 select-none">
            <span className="truncate">
              搜索建议 · 使用 {effectiveEngine?.name ?? '当前引擎'} 搜索
            </span>
            <span className="hidden shrink-0 sm:inline">
              ↑↓ 选择 · Enter 搜索 · Esc 收起
            </span>
          </div>
        </div>
      )}

      {/* Engine Dropdown */}
      {menuOpen && (
        <div className="glass-panel animate-fade-scale absolute left-0 top-[calc(100%+8px)] z-40 w-64 rounded-2xl p-1.5">
          <div className="px-2.5 py-1.5 text-[11px] font-medium text-zinc-400 dark:text-zinc-500">
            选择搜索引擎（支持前缀如 gh + 空格）
          </div>
          <div className="space-y-0.5">
            {engines.map((engine) => {
              const isActive = engine.id === activeEngine?.id;
              return (
                <button
                  key={engine.id}
                  type="button"
                  onClick={() => {
                    onSelectEngine(engine.id);
                    setMenuOpen(false);
                    inputRef.current?.focus();
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-sm transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-zinc-900/8 dark:bg-white/10 text-zinc-900 dark:text-white font-medium'
                      : 'text-zinc-600 dark:text-zinc-300 hover:bg-zinc-900/5 dark:hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <SearchEngineIcon
                      engine={engine}
                      size={16}
                      hydrated={hydrated}
                      faviconCache={faviconCache}
                      onCacheFavicon={onCacheFavicon}
                    />
                    <span>{engine.name}</span>
                  </span>
                  <kbd className="rounded border border-zinc-900/10 dark:border-white/10 px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 dark:text-zinc-500">
                    {engine.shortcut}
                  </kbd>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
