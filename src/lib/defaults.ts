import type { AppData, ClockFontPresetId, FontPresetId, SearchEngine, WallpaperPattern } from '../types';

export interface FontPreset {
  id: Exclude<FontPresetId, 'custom'>;
  name: string;
  desc: string;
  sample: string;
  stack: string;
}

export const FONT_PRESETS: FontPreset[] = [
  {
    id: 'system',
    name: '系统默认',
    desc: '原生无衬线，清晰克制',
    sample: 'Aa 永 23:05',
    stack:
      '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
  },
  {
    id: 'modern',
    name: '现代几何',
    desc: 'HarmonyOS / MiSans / Segoe',
    sample: 'Aa 永 23:05',
    stack:
      '"HarmonyOS Sans SC", "MiSans", "Inter", "Segoe UI Variable Display", "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
  {
    id: 'serif',
    name: '优雅衬线',
    desc: '书卷杂志质感',
    sample: 'Aa 永 23:05',
    stack:
      'Georgia, Cambria, "Source Han Serif SC", "Noto Serif SC", "Songti SC", "STSong", "SimSun", serif',
  },
  {
    id: 'mono',
    name: '极客等宽',
    desc: '代码与终端风格',
    sample: 'Aa 永 23:05',
    stack:
      '"JetBrains Mono", "Cascadia Code", "Fira Code", "SF Mono", Consolas, "Sarasa Mono SC", "Microsoft YaHei", monospace',
  },
  {
    id: 'rounded',
    name: '柔和圆体',
    desc: '轻盈圆润，亲和舒缓',
    sample: 'Aa 永 23:05',
    stack:
      '"SF Pro Rounded", "Quicksand", "YouYuan", "STYuanti", "PingFang SC", "Microsoft YaHei", sans-serif',
  },
];

export const GREETING_SIZE = { min: 10, max: 36, default: 15 };

export const MAX_LINK_COLUMNS = 12;

export const CLOCK_FONT_PRESETS: Array<{
  id: Exclude<ClockFontPresetId, 'custom'>;
  name: string;
  stack?: string;
}> = [
  { id: 'inherit', name: '跟随全局' },
  {
    id: 'modern',
    name: '几何无衬线',
    stack:
      '"SF Pro Display", "Inter", "Segoe UI Variable Display", "HarmonyOS Sans SC", system-ui, sans-serif',
  },
  {
    id: 'serif',
    name: '优雅衬线',
    stack: 'Georgia, "Times New Roman", "Songti SC", serif',
  },
  {
    id: 'mono',
    name: '等宽数字',
    stack:
      '"JetBrains Mono", "Cascadia Code", "SF Mono", Consolas, ui-monospace, monospace',
  },
];

function formatCustomFamily(customFamily: string, fallback: string): string {
  const clean = customFamily.trim();
  if (!clean) return fallback;
  const quoted = clean
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) =>
      /^['"].*['"]$/.test(s) ||
      /^(sans-serif|serif|monospace|system-ui)$/i.test(s)
        ? s
        : `"${s}"`,
    )
    .join(', ');
  return `${quoted}, ${fallback}`;
}

export function resolveFontStack(
  preset: FontPresetId | 'inherit',
  customFamily: string,
  fallback = FONT_PRESETS[0].stack,
): string {
  if (preset === 'inherit') return fallback;
  if (preset === 'custom') {
    return formatCustomFamily(customFamily, fallback);
  }
  return FONT_PRESETS.find((f) => f.id === preset)?.stack ?? fallback;
}

export function resolveClockFontStack(
  clockFont: ClockFontPresetId,
  clockCustomFamily: string,
  globalStack: string,
): string {
  if (clockFont === 'inherit') return globalStack;
  if (clockFont === 'custom') {
    return formatCustomFamily(clockCustomFamily, globalStack);
  }
  return (
    CLOCK_FONT_PRESETS.find((c) => c.id === clockFont)?.stack ?? globalStack
  );
}

export interface GradientPreset {
  id: string;
  name: string;
  lightCss: string;
  darkCss: string;
}

export interface CuratedWallpaper {
  id: string;
  title: string;
  author: string;
  url: string;
}

export const WALLPAPER_PATTERNS: Array<{ id: WallpaperPattern; name: string }> = [
  { id: 'none', name: '无图案' },
  { id: 'dots', name: '点阵' },
  { id: 'grid', name: '方格' },
  { id: 'stars', name: '星屑' },
  { id: 'waves', name: '流线' },
  { id: 'hills', name: '远山' },
];

export const SOLID_PRESETS: Array<{ id: string; name: string; color: string }> = [
  { id: 'obsidian', name: '黑曜石', color: '#0B0C0E' },
  { id: 'graphite', name: '石墨灰', color: '#141519' },
  { id: 'midnight', name: '深海蓝', color: '#0D1321' },
  { id: 'pine', name: '冷杉绿', color: '#0F1916' },
  { id: 'iris', name: '鸢尾紫', color: '#292545' },
  { id: 'lagoon', name: '孔雀蓝', color: '#103745' },
  { id: 'claret', name: '桑葚红', color: '#422335' },
  { id: 'mocha', name: '摩卡棕', color: '#362820' },
  { id: 'alabaster', name: '宣纸白', color: '#F6F6F7' },
  { id: 'warm-paper', name: '暖米白', color: '#F5F2EC' },
  { id: 'mist', name: '晨雾蓝', color: '#EEF2F6' },
  { id: 'sage', name: '鼠尾草', color: '#EEF3EF' },
  { id: 'lilac', name: '丁香紫', color: '#E7E1FA' },
  { id: 'seafoam', name: '海盐青', color: '#D5EFEC' },
  { id: 'blush', name: '樱花粉', color: '#F9DFE6' },
  { id: 'butter', name: '奶油黄', color: '#FAECCB' },
];

export const GRADIENT_PRESETS: GradientPreset[] = [
  {
    id: 'arc-aura',
    name: 'Arc 极光',
    lightCss:
      'radial-gradient(circle at 18% 18%, rgba(129, 140, 248, 0.24), transparent 44%), radial-gradient(circle at 82% 24%, rgba(56, 189, 248, 0.2), transparent 46%), radial-gradient(circle at 52% 85%, rgba(244, 114, 182, 0.16), transparent 48%), linear-gradient(135deg, #F7F8FC 0%, #F1F4FA 100%)',
    darkCss:
      'radial-gradient(circle at 18% 18%, rgba(99, 102, 241, 0.28), transparent 42%), radial-gradient(circle at 82% 24%, rgba(14, 165, 233, 0.2), transparent 44%), radial-gradient(circle at 50% 88%, rgba(217, 70, 239, 0.14), transparent 48%), linear-gradient(135deg, #090A0F 0%, #10121B 100%)',
  },
  {
    id: 'raycast-ember',
    name: 'Raycast 暮光',
    lightCss:
      'radial-gradient(circle at 20% 20%, rgba(251, 113, 133, 0.22), transparent 45%), radial-gradient(circle at 80% 75%, rgba(251, 146, 60, 0.2), transparent 48%), linear-gradient(135deg, #FBF8F7 0%, #F6EFF0 100%)',
    darkCss:
      'radial-gradient(circle at 20% 18%, rgba(244, 63, 94, 0.24), transparent 44%), radial-gradient(circle at 82% 76%, rgba(249, 115, 22, 0.18), transparent 46%), linear-gradient(135deg, #0D0B0E 0%, #171115 100%)',
  },
  {
    id: 'nordic-frost',
    name: '北欧霜蓝',
    lightCss:
      'radial-gradient(circle at 25% 15%, rgba(56, 189, 248, 0.22), transparent 46%), radial-gradient(circle at 75% 80%, rgba(45, 212, 191, 0.18), transparent 48%), linear-gradient(145deg, #F4F9FC 0%, #EDF3F7 100%)',
    darkCss:
      'radial-gradient(circle at 24% 16%, rgba(56, 189, 248, 0.2), transparent 44%), radial-gradient(circle at 78% 82%, rgba(20, 184, 166, 0.16), transparent 46%), linear-gradient(145deg, #080E14 0%, #0E1721 100%)',
  },
  {
    id: 'moss-studio',
    name: '静谧苔藓',
    lightCss:
      'radial-gradient(circle at 18% 75%, rgba(52, 211, 153, 0.18), transparent 46%), radial-gradient(circle at 82% 20%, rgba(163, 230, 53, 0.16), transparent 44%), linear-gradient(140deg, #F5F8F6 0%, #EEF3EF 100%)',
    darkCss:
      'radial-gradient(circle at 18% 75%, rgba(16, 185, 129, 0.18), transparent 45%), radial-gradient(circle at 82% 20%, rgba(132, 204, 22, 0.12), transparent 42%), linear-gradient(140deg, #090E0C 0%, #101815 100%)',
  },
  {
    id: 'monochrome-silk',
    name: '极简绸灰',
    lightCss:
      'radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.9), transparent 55%), linear-gradient(180deg, #F3F4F6 0%, #E7E9EE 100%)',
    darkCss:
      'radial-gradient(circle at 50% 0%, rgba(255, 255, 255, 0.08), transparent 52%), linear-gradient(180deg, #111215 0%, #09090B 100%)',
  },
  {
    id: 'violet-dusk',
    name: '紫罗兰夜',
    lightCss:
      'radial-gradient(circle at 30% 20%, rgba(167, 139, 250, 0.24), transparent 48%), radial-gradient(circle at 78% 78%, rgba(99, 102, 241, 0.18), transparent 46%), linear-gradient(135deg, #F8F6FC 0%, #F1EFF9 100%)',
    darkCss:
      'radial-gradient(circle at 30% 20%, rgba(139, 92, 246, 0.26), transparent 46%), radial-gradient(circle at 78% 78%, rgba(79, 70, 229, 0.2), transparent 46%), linear-gradient(135deg, #0B0914 0%, #130F21 100%)',
  },
  {
    id: 'apricot-sky',
    name: '杏色晚霞',
    lightCss: 'radial-gradient(ellipse at 80% 85%, #ffcb8b, transparent 50%), linear-gradient(165deg, #b8c9f3, #f8dee7 48%, #fff0d5)',
    darkCss: 'radial-gradient(ellipse at 80% 100%, #984328, transparent 54%), linear-gradient(165deg, #111932, #322038 55%, #642938)',
  },
  {
    id: 'tide-pool',
    name: '海湾浅滩',
    lightCss: 'radial-gradient(ellipse at 0% 90%, #ffe1aa, transparent 48%), linear-gradient(42deg, #fff7df 10%, #d9f6eb 48%, #80d9e4)',
    darkCss: 'radial-gradient(ellipse at 0% 100%, #836047, transparent 45%), linear-gradient(42deg, #102e34, #092033 55%, #086575)',
  },
  {
    id: 'orchid',
    name: '兰花薄暮',
    lightCss: 'radial-gradient(ellipse at 10% 5%, #ffbddb, transparent 56%), radial-gradient(ellipse at 89% 95%, #aeabfa, transparent 58%), linear-gradient(120deg, #f3dffb, #fff4ed)',
    darkCss: 'radial-gradient(ellipse at 10% 5%, #762d59, transparent 56%), radial-gradient(ellipse at 89% 95%, #40328a, transparent 58%), linear-gradient(120deg, #1e132b, #151222)',
  },
  {
    id: 'matcha',
    name: '抹茶柚子',
    lightCss: 'radial-gradient(ellipse at 90% 0%, #ffe7a2, transparent 54%), linear-gradient(145deg, #d9eed3, #faf5dc 50%, #b0dac2)',
    darkCss: 'radial-gradient(ellipse at 90% 0%, #6c5723, transparent 54%), linear-gradient(145deg, #203723, #131d17 50%, #124b40)',
  },
  {
    id: 'polar-lights',
    name: '极夜星河',
    lightCss: 'radial-gradient(ellipse at 28% 0%, #9ceedd, transparent 49%), radial-gradient(ellipse at 100% 84%, #afbcff, transparent 57%), linear-gradient(135deg, #d8ecff, #eef1ff)',
    darkCss: 'radial-gradient(ellipse at 28% 0%, #136560, transparent 49%), radial-gradient(ellipse at 100% 84%, #443695, transparent 57%), linear-gradient(135deg, #07182c, #0d1130)',
  },
  {
    id: 'sandstone',
    name: '砂岩陶土',
    lightCss: 'radial-gradient(ellipse at 18% 100%, #e6a68f, transparent 52%), linear-gradient(155deg, #fff3db, #f3e0d2 58%, #d7bcc1)',
    darkCss: 'radial-gradient(ellipse at 18% 100%, #75392e, transparent 52%), linear-gradient(155deg, #3b2d23, #221917 58%, #422b39)',
  },
];

export const CURATED_WALLPAPERS: CuratedWallpaper[] = [
  {
    id: 'alpine-mist',
    title: '晨雾山脊',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=2400&q=85',
  },
  {
    id: 'minimal-dunes',
    title: '极简沙丘',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1509316975850-ff9c5deb0cd9?auto=format&fit=crop&w=2400&q=85',
  },
  {
    id: 'nordic-lake',
    title: '静谧湖面',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1470770841072-f978cf4d019e?auto=format&fit=crop&w=2400&q=85',
  },
  {
    id: 'tokyo-twilight',
    title: '暮色天际',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=2400&q=85',
  },
  {
    id: 'forest-fog',
    title: '林间雾气',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=2400&q=85',
  },
  {
    id: 'abstract-glass',
    title: '柔光建筑',
    author: 'Unsplash Curated',
    url: 'https://images.unsplash.com/photo-1518005020951-eccb494ad742?auto=format&fit=crop&w=2400&q=85',
  },
];

export const DEFAULT_SEARCH_ENGINES: SearchEngine[] = [
  {
    id: 'google',
    name: 'Google',
    urlTemplate: 'https://www.google.com/search?q={query}',
    shortcut: 'g',
    accent: '#4285F4',
  },
  {
    id: 'bing',
    name: 'Bing',
    urlTemplate: 'https://www.bing.com/search?q={query}',
    shortcut: 'b',
    accent: '#008373',
  },
  {
    id: 'baidu',
    name: '百度',
    urlTemplate: 'https://www.baidu.com/s?wd={query}',
    shortcut: 'bd',
    accent: '#2932E1',
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    urlTemplate: 'https://duckduckgo.com/?q={query}',
    shortcut: 'd',
    accent: '#DE5833',
  },
  {
    id: 'github',
    name: 'GitHub',
    urlTemplate: 'https://github.com/search?q={query}',
    shortcut: 'gh',
    accent: '#6E7681',
  },
  {
    id: 'bilibili',
    name: 'Bilibili',
    urlTemplate: 'https://search.bilibili.com/all?keyword={query}',
    shortcut: 'bl',
    accent: '#FB7299',
  },
];

export const DEFAULT_APP_DATA: AppData = {
  version: 1,
  userName: '',
  theme: 'system',
  activeEngineId: 'google',
  searchEngines: DEFAULT_SEARCH_ENGINES,
  links: [
    { id: 'lnk-github', title: 'GitHub', url: 'https://github.com', accent: '#24292F' },
    { id: 'lnk-chatgpt', title: 'ChatGPT', url: 'https://chatgpt.com', accent: '#10A37F' },
    { id: 'lnk-youtube', title: 'YouTube', url: 'https://www.youtube.com', accent: '#FF0000' },
    { id: 'lnk-bilibili', title: 'Bilibili', url: 'https://www.bilibili.com', accent: '#FB7299' },
    { id: 'lnk-notion', title: 'Notion', url: 'https://www.notion.so', accent: '#191919' },
    { id: 'lnk-gmail', title: 'Gmail', url: 'https://mail.google.com', accent: '#EA4335' },
    { id: 'lnk-x', title: 'X', url: 'https://x.com', accent: '#111111' },
    { id: 'lnk-mdn', title: 'MDN', url: 'https://developer.mozilla.org', accent: '#1B1B1B' },
  ],
  todos: [
    {
      id: 'todo-welcome',
      text: '按 / 快速聚焦搜索，按 , 打开设置',
      completed: false,
      createdAt: Date.now(),
    },
  ],
  notes: [
    {
      id: 'note-welcome',
      title: '随手记',
      content: '在这里记录临时灵感、链接或会议要点，数据会自动同步保存。',
      updatedAt: Date.now(),
    },
  ],
  wallpaper: {
    type: 'gradient',
    solidColor: '#0B0C0E',
    gradientId: 'arc-aura',
    pattern: 'dots',
    onlineSource: 'curated',
    onlineIndex: 0,
    customOnlineUrl: '',
    blur: 0,
    dim: 24,
  },
  font: {
    preset: 'system',
    customFamily: '',
    clockFont: 'inherit',
    clockCustomFamily: '',
    greetingFont: 'inherit',
    greetingCustomFamily: '',
    greetingSize: null,
    scale: 100,
  },
  weatherLocation: {
    name: '上海',
    admin: 'Shanghai',
    country: 'China',
    latitude: 31.2304,
    longitude: 121.4737,
  },
  pomodoro: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    soundEnabled: true,
  },
  layout: {
    showClock: true,
    showGreeting: true,
    showSeconds: false,
    use24Hour: true,
    showSearch: true,
    showSearchSuggestions: true,
    showLinks: true,
    showAddLinkButton: true,
    showWeather: true,
    showWeatherEffects: true,
    showPomodoro: true,
    showTodoButton: true,
    showPendingTodos: true,
    openLinksInNewTab: false,
    compactLinks: false,
    linkColumns: null,
  },
};
