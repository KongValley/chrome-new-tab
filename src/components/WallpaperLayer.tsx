import { useEffect, useState } from 'react';
import type { LocalAssets, WallpaperSettings } from '../types';
import { CURATED_WALLPAPERS, GRADIENT_PRESETS } from '../lib/defaults';

interface WallpaperLayerProps {
  wallpaper: WallpaperSettings;
  isDark: boolean;
  localAssets: LocalAssets;
  onUpdateLocalAssets: (updater: (prev: LocalAssets) => LocalAssets) => void;
  onCaptionChange?: (caption: string | null) => void;
}

function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function WallpaperLayer({
  wallpaper,
  isDark,
  localAssets,
  onUpdateLocalAssets,
  onCaptionChange,
}: WallpaperLayerProps) {
  const [bingUrl, setBingUrl] = useState<string | null>(
    localAssets.bingWallpaperCache?.url ?? null,
  );
  const [bingCopyright, setBingCopyright] = useState<string | null>(
    localAssets.bingWallpaperCache?.copyright ?? null,
  );
  const [imgLoaded, setImgLoaded] = useState(false);

  // Fetch Bing Daily Wallpaper when selected
  useEffect(() => {
    if (wallpaper.type !== 'online' || wallpaper.onlineSource !== 'bing') return;

    const today = getTodayKey();
    if (localAssets.bingWallpaperCache?.date === today) {
      setBingUrl(localAssets.bingWallpaperCache.url);
      setBingCopyright(localAssets.bingWallpaperCache.copyright);
      return;
    }

    let cancelled = false;
    fetch('https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN')
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Bing fetch failed'))))
      .then((json: { images?: Array<{ url?: string; copyright?: string }> }) => {
        if (cancelled) return;
        const first = json.images?.[0];
        if (first?.url) {
          const fullUrl = first.url.startsWith('http')
            ? first.url
            : `https://www.bing.com${first.url}`;
          const copyright = first.copyright ?? 'Bing 每日壁纸';
          setBingUrl(fullUrl);
          setBingCopyright(copyright);
          onUpdateLocalAssets((prev) => ({
            ...prev,
            bingWallpaperCache: { date: today, url: fullUrl, copyright },
          }));
        }
      })
      .catch(() => {
        // Silently fall back to curated wallpaper if CORS/offline blocks Bing in dev preview
      });

    return () => {
      cancelled = true;
    };
  }, [wallpaper.type, wallpaper.onlineSource, localAssets.bingWallpaperCache, onUpdateLocalAssets]);

  const curated =
    CURATED_WALLPAPERS[
      ((wallpaper.onlineIndex % CURATED_WALLPAPERS.length) +
        CURATED_WALLPAPERS.length) %
        CURATED_WALLPAPERS.length
    ];

  let photoUrl: string | null = null;
  let caption: string | null = null;

  if (wallpaper.type === 'local' && localAssets.localWallpaperDataUrl) {
    photoUrl = localAssets.localWallpaperDataUrl;
    caption = '本地壁纸';
  } else if (wallpaper.type === 'online') {
    if (wallpaper.customOnlineUrl.trim()) {
      photoUrl = wallpaper.customOnlineUrl.trim();
      caption = '自定义在线壁纸';
    } else if (wallpaper.onlineSource === 'bing' && bingUrl) {
      photoUrl = bingUrl;
      caption = bingCopyright ?? 'Bing 每日壁纸';
    } else {
      photoUrl = curated.url;
      caption = `${curated.title} · ${curated.author}`;
    }
  }

  useEffect(() => {
    setImgLoaded(false);
  }, [photoUrl]);

  useEffect(() => {
    onCaptionChange?.(caption);
  }, [caption, onCaptionChange]);

  const gradientPreset =
    GRADIENT_PRESETS.find((g) => g.id === wallpaper.gradientId) ??
    GRADIENT_PRESETS[0];

  const baseStyle: React.CSSProperties =
    wallpaper.type === 'solid'
      ? { backgroundColor: wallpaper.solidColor }
      : {
          backgroundImage: isDark
            ? gradientPreset.darkCss
            : gradientPreset.lightCss,
        };

  return (
    <div
      className="fixed inset-0 -z-10 overflow-hidden transition-colors duration-500"
      style={baseStyle}
      aria-hidden="true"
    >
      {/* Subtle architectural noise/grid sheen for solid & gradient themes */}
      {!photoUrl && (
        <div
          className="absolute inset-0 opacity-[0.035] dark:opacity-[0.045]"
          style={{
            backgroundImage:
              'radial-gradient(circle at 1px 1px, currentColor 1px, transparent 0)',
            backgroundSize: '28px 28px',
          }}
        />
      )}

      {/* Photographic wallpaper */}
      {photoUrl && (
        <>
          <img
            src={photoUrl}
            alt=""
            onLoad={() => setImgLoaded(true)}
            className={`h-full w-full object-cover transition-opacity duration-700 ${
              imgLoaded ? 'opacity-100' : 'opacity-0'
            }`}
            style={{
              filter: wallpaper.blur > 0 ? `blur(${wallpaper.blur}px)` : undefined,
              transform: wallpaper.blur > 0 ? 'scale(1.06)' : undefined,
            }}
          />
          <div
            className="absolute inset-0 transition-opacity duration-300"
            style={{
              backgroundColor: `rgba(0, 0, 0, ${Math.min(0.75, Math.max(0, wallpaper.dim / 100))})`,
            }}
          />
        </>
      )}
    </div>
  );
}
