import { useEffect, useRef, useState } from 'react';
import {
  Cloud,
  Droplets,
  LocateFixed,
  MapPin,
  RefreshCw,
  Search,
  Wind,
} from 'lucide-react';
import type { LocalAssets, WeatherLocation } from '../types';
import { usePanelTransition } from '../lib/usePanelTransition';
import {
  describeWeather,
  fetchWeatherData,
  searchCities,
  type GeoCityResult,
} from '../lib/weather';
import { AnimatedWeatherIcon } from './AnimatedWeatherIcon';
import { WeatherScene } from './WeatherScene';

interface WeatherWidgetProps {
  location: WeatherLocation;
  showEffects: boolean;
  localAssets: LocalAssets;
  hydrated: boolean;
  onChangeLocation: (loc: WeatherLocation) => void;
  onUpdateLocalAssets: (updater: (prev: LocalAssets) => LocalAssets) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const CACHE_TTL = 20 * 60 * 1000;

export function WeatherWidget({
  location,
  showEffects,
  localAssets,
  hydrated,
  onChangeLocation,
  onUpdateLocalAssets,
  open,
  onOpenChange,
}: WeatherWidgetProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [searchResults, setSearchResults] = useState<GeoCityResult[]>([]);
  const [searching, setSearching] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const requestIdRef = useRef(0);
  const { mounted, panelProps } = usePanelTransition(open);

  const locationKey = `${location.latitude.toFixed(3)},${location.longitude.toFixed(3)}`;
  const cached =
    localAssets.weatherCache?.locationKey === locationKey
      ? localAssets.weatherCache
      : undefined;

  const fetchWeather = async (force = false) => {
    if (!hydrated) return;
    const reqId = ++requestIdRef.current;
    if (!force && cached && Date.now() - cached.timestamp < CACHE_TTL) {
      setLoading(false);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const weatherCache = await fetchWeatherData(location, locationKey);
      if (reqId !== requestIdRef.current) return;
      onUpdateLocalAssets((prev) => ({ ...prev, weatherCache }));
    } catch {
      if (reqId !== requestIdRef.current) return;
      setError('无法获取天气，请检查网络后点击刷新');
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    if (!hydrated) return;
    void fetchWeather(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, locationKey]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, onOpenChange]);

  const handleCitySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    if (!q) return;
    setSearching(true);
    try {
      const results = await searchCities(q);
      setSearchResults(results);
    } catch {
      setSearchResults([]);
    } finally {
      setSearching(false);
    }
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setError('当前浏览器不支持定位');
      return;
    }
    setLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChangeLocation({
          name: '当前位置',
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
        });
        setSearchResults([]);
        setSearchTerm('');
      },
      () => {
        setLoading(false);
        setError('定位权限被拒绝，可手动搜索城市');
      },
      { timeout: 8000 },
    );
  };

  const formatShortDay = (dateStr: string) => {
    const today = new Date();
    const todayKey = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
      today.getDate(),
    ).padStart(2, '0')}`;
    if (dateStr === todayKey) return '今天';
    const d = new Date(`${dateStr}T00:00:00`);
    const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
    return days[d.getDay()];
  };

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        aria-expanded={open}
        className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-medium text-zinc-800 dark:text-zinc-100 hover:scale-[1.02] transition-all cursor-pointer"
        title="天气详情与城市切换 (W)"
      >
        {cached ? (
          <>
            <AnimatedWeatherIcon code={cached.weatherCode} size={20} animated={showEffects && !open} />
            <span className="tabular-nums font-semibold">{cached.currentTemp}°</span>
            <span className="opacity-30">|</span>
            <span className="max-w-[84px] truncate text-zinc-600 dark:text-zinc-300">
              {location.name}
            </span>
          </>
        ) : (
          <>
            <Cloud className="h-3.5 w-3.5 opacity-60" />
            <span className="text-zinc-600 dark:text-zinc-300">
              {loading ? '加载天气...' : location.name}
            </span>
          </>
        )}
      </button>

      {mounted && (
        <div
          {...panelProps}
          className="glass-panel widget-popover origin-top-left absolute left-0 top-[calc(100%+10px)] z-40 w-80 max-w-[calc(100vw-2.5rem)] overflow-hidden rounded-2xl p-4"
        >
          <div className="relative -mx-4 -mt-4 flex items-start justify-between p-4 pb-0">
            {cached && (
              <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
                {showEffects && <WeatherScene code={cached.weatherCode} windSpeed={cached.windSpeed} />}
                <AnimatedWeatherIcon
                  code={cached.weatherCode}
                  size={42}
                  animated={showEffects}
                  className="absolute right-[82px] top-6"
                />
              </div>
            )}
            <div className="relative min-w-0 flex-1">
              <div className="mr-[72px] flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-300">
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate" title={location.name}>
                  {location.name}
                  {location.country && <span className="opacity-65"> · {location.country}</span>}
                </span>
              </div>
              {cached ? (
                <div className="mt-3 flex items-center gap-3 pb-5">
                  <span className="tabular-nums text-4xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                    {cached.currentTemp}°
                  </span>
                  <div className="text-xs text-zinc-600 dark:text-zinc-300">
                    <div className="font-medium text-zinc-800 dark:text-zinc-100">
                      {describeWeather(cached.weatherCode).label}
                    </div>
                    <div>体感 {cached.apparentTemp}°</div>
                  </div>
                </div>
              ) : (
                <div className="mt-2 text-xs text-zinc-500">
                  {loading ? '正在获取实时天气...' : '暂无数据'}
                </div>
              )}
            </div>

            <div className="relative flex items-center gap-1">
              <button
                type="button"
                onClick={handleLocateMe}
                title="使用当前定位"
                className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
              >
                <LocateFixed className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => void fetchWeather(true)}
                title="刷新天气"
                className="rounded-lg p-1.5 text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-800 dark:hover:text-zinc-100 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {error && (
            <p className="mt-2 rounded-lg bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          {cached && (
            <>
              <div className="flex items-center gap-4 border-y border-zinc-900/8 dark:border-white/8 py-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                <span className="flex items-center gap-1.5">
                  <Droplets className="h-3.5 w-3.5 text-sky-500" />
                  湿度 {cached.humidity}%
                </span>
                <span className="flex items-center gap-1.5">
                  <Wind className="h-3.5 w-3.5 text-zinc-400" />
                  风速 {cached.windSpeed} km/h
                </span>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-2">
                {cached.daily.map((day) => (
                  <div
                    key={day.date}
                    className="flex flex-col items-center rounded-xl bg-black/[0.03] dark:bg-white/[0.04] py-2 px-1.5 text-center"
                  >
                    <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                      {formatShortDay(day.date)}
                    </span>
                    <div className="my-1.5">
                      <AnimatedWeatherIcon code={day.weatherCode} size={22} />
                    </div>
                    <span className="tabular-nums text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                      {day.tempMax}°{' '}
                      <span className="text-zinc-400 dark:text-zinc-500">
                        {day.tempMin}°
                      </span>
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* City search */}
          <form onSubmit={handleCitySearch} className="mt-3 flex items-center gap-1.5">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="切换城市，如 北京 / Tokyo..."
                className="w-full rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] pl-8 pr-2.5 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
            </div>
            <button
              type="submit"
              disabled={searching}
              className="rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-2.5 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              搜索
            </button>
          </form>

          {searchResults.length > 0 && (
            <div className="mt-2 max-h-36 overflow-y-auto thin-scroll space-y-0.5 rounded-xl border border-zinc-900/8 dark:border-white/8 p-1">
              {searchResults.map((city) => (
                <button
                  key={city.id}
                  type="button"
                  onClick={() => {
                    onChangeLocation({
                      name: city.name,
                      admin: city.admin,
                      country: city.country,
                      latitude: city.latitude,
                      longitude: city.longitude,
                    });
                    setSearchResults([]);
                    setSearchTerm('');
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-700 dark:text-zinc-200 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <span className="font-medium">{city.name}</span>
                  <span className="truncate max-w-[140px] text-[11px] text-zinc-400">
                    {[city.admin, city.country].filter(Boolean).join(', ')}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
