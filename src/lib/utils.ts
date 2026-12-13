import type { WallpaperSettings } from '../types';

export function isDarkWallpaper(wallpaper: WallpaperSettings, darkTheme: boolean) {
  if (wallpaper.type !== 'solid') return darkTheme;
  const [red, green, blue] = [1, 3, 5].map((start) => {
    const channel = parseInt(wallpaper.solidColor.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return red * 0.2126 + green * 0.7152 + blue * 0.0722 < 0.18;
}

export function normalizeUrl(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  if (/^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function looksLikeUrl(input: string): boolean {
  const trimmed = input.trim();
  if (!trimmed || /\s/.test(trimmed)) return false;
  if (/^https?:\/\//i.test(trimmed)) return true;
  if (/^localhost(:\d+)?(\/.*)?$/i.test(trimmed)) return true;
  return /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(\/.*)?$/.test(trimmed);
}

export function getDomain(url: string): string {
  try {
    return new URL(normalizeUrl(url)).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function getFaviconUrl(url: string): string {
  try {
    const u = new URL(normalizeUrl(url));
    return `https://favicon.im/${encodeURIComponent(u.hostname)}?larger=true&throw-error-on-404=true`;
  } catch {
    return '';
  }
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function getTimePeriod(hour: number): string {
  if (hour < 6) return '凌晨';
  if (hour < 12) return '上午';
  if (hour < 13) return '中午';
  if (hour < 18) return '下午';
  return '晚上';
}

export function formatShortTime(timestamp: number, use24Hour: boolean): string {
  const date = new Date(timestamp);
  const rawHours = date.getHours();
  const displayHours = use24Hour ? rawHours : rawHours % 12 || 12;
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return use24Hour ? `${hh}:${mm}` : `${getTimePeriod(rawHours)} ${hh}:${mm}`;
}

export function getGreeting(hour: number, userName: string): string {
  let base = '你好';
  if (hour >= 5 && hour < 11) base = '早上好';
  else if (hour >= 11 && hour < 14) base = '中午好';
  else if (hour >= 14 && hour < 18) base = '下午好';
  else if (hour >= 18 && hour < 23) base = '晚上好';
  else base = '夜深了';

  const name = userName.trim();
  return name ? `${base}，${name}` : base;
}

export function playSoftChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.14);

      gain.gain.setValueAtTime(0.0001, now + i * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.12, now + i * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.65);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.14);
      osc.stop(now + i * 0.14 + 0.7);
    });
  } catch {
    // Ignore audio context restriction
  }
}
