import { useEffect, useRef, useState } from 'react';
import { ChevronDown, CornerDownLeft, Globe, Search } from 'lucide-react';
import type { SearchEngine } from '../types';
import { looksLikeUrl, normalizeUrl } from '../lib/utils';
import { SearchEngineIcon } from './SearchEngineIcon';

interface SearchBarProps {
  engines: SearchEngine[];
  activeEngineId: string;
  onSelectEngine: (id: string) => void;
  inputRef: React.RefObject<HTMLInputElement | null>;
}

export function SearchBar({
  engines,
  activeEngineId,
  onSelectEngine,
  inputRef,
}: SearchBarProps) {
  const [query, setQuery] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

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
  const effectiveQuery = matchedPrefixEngine ? prefixMatch![2] : query;
  const isDirectUrl = !matchedPrefixEngine && looksLikeUrl(query);

  useEffect(() => {
    const onPointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = effectiveQuery.trim();
    if (!trimmed) return;

    if (isDirectUrl) {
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Tab' && engines.length > 1) {
      e.preventDefault();
      const idx = engines.findIndex((eng) => eng.id === activeEngine?.id);
      const next = engines[(idx + 1) % engines.length];
      if (next) onSelectEngine(next.id);
    } else if (e.key === 'Escape') {
      setMenuOpen(false);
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
          onClick={() => setMenuOpen((v) => !v)}
          title="切换搜索引擎（输入框中按 Tab 快速切换）"
          className="flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-zinc-700 dark:text-zinc-200 hover:bg-black/[0.05] dark:hover:bg-white/[0.07] transition-colors shrink-0 cursor-pointer"
        >
          {isDirectUrl ? (
            <Globe className="h-4 w-4 text-indigo-500 dark:text-indigo-400 shrink-0" />
          ) : (
            <SearchEngineIcon engine={effectiveEngine} size={16} />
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
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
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
                    <SearchEngineIcon engine={engine} size={16} />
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
