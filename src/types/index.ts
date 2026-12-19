export type ThemeMode = 'system' | 'light' | 'dark';

export type WallpaperType = 'solid' | 'gradient' | 'online' | 'local';

export type WallpaperPattern = 'none' | 'dots' | 'grid' | 'stars' | 'waves' | 'hills';

export type FontPresetId = 'system' | 'modern' | 'serif' | 'mono' | 'rounded' | 'custom';

export type ClockFontPresetId = 'inherit' | 'modern' | 'serif' | 'mono' | 'custom';

export interface FontSettings {
  preset: FontPresetId;
  customFamily: string;
  clockFont: ClockFontPresetId;
  clockCustomFamily: string;
  greetingFont: FontPresetId | 'inherit';
  greetingCustomFamily: string;
  greetingSize: number | null;
  scale: number; // Percentage, e.g. 75 - 140
}

export interface SearchEngine {
  id: string;
  name: string;
  urlTemplate: string; // Use {query} placeholder
  shortcut: string;
  accent: string;
}

export interface QuickLink {
  id: string;
  title: string;
  url: string;
  emoji?: string;
  accent?: string;
}

export interface QuickLinkFolder {
  id: string;
  title: string;
  autoTitle?: boolean;
  showTitle?: boolean;
  children: QuickLink[];
  // A manually created folder can start with one site while awaiting its second.
  collecting?: true;
}

export type QuickLinkItem = QuickLink | QuickLinkFolder;

export interface TodoItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: number;
}

export interface WeatherLocation {
  name: string;
  admin?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

export interface PomodoroSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  soundEnabled: boolean;
}

export interface WallpaperSettings {
  type: WallpaperType;
  solidColor: string;
  gradientId: string;
  pattern: WallpaperPattern;
  onlineSource: 'curated' | 'bing';
  onlineIndex: number;
  customOnlineUrl: string;
  blur: number; // 0 to 20
  dim: number; // 0 to 70
}

export interface LayoutSettings {
  showClock: boolean;
  showGreeting: boolean;
  showSeconds: boolean;
  use24Hour: boolean;
  showSearch: boolean;
  showSearchSuggestions: boolean;
  showLinks: boolean;
  showAddLinkButton: boolean;
  showWeather: boolean;
  showWeatherEffects: boolean;
  showPomodoro: boolean;
  showTodoButton: boolean;
  showPendingTodos: boolean;
  openLinksInNewTab: boolean;
  compactLinks: boolean;
  linkColumns: number | null; // null = auto
}

export interface AppData {
  version: number;
  userName: string;
  theme: ThemeMode;
  activeEngineId: string;
  searchEngines: SearchEngine[];
  links: QuickLinkItem[];
  todos: TodoItem[];
  notes: NoteItem[];
  wallpaper: WallpaperSettings;
  font: FontSettings;
  weatherLocation: WeatherLocation;
  pomodoro: PomodoroSettings;
  layout: LayoutSettings;
}

export interface CachedFavicon {
  dataUrl: string;
  source: 'chrome' | 'remote' | 'page';
  updatedAt: number;
}

export interface LocalAssets {
  localWallpaperDataUrl: string | null;
  bingWallpaperCache?: {
    date: string;
    url: string;
    copyright: string;
  };
  weatherCache?: {
    timestamp: number;
    locationKey: string;
    currentTemp: number;
    apparentTemp: number;
    weatherCode: number;
    windSpeed: number;
    humidity: number;
    daily: Array<{
      date: string;
      weatherCode: number;
      tempMax: number;
      tempMin: number;
    }>;
  };
  faviconCache?: Record<string, CachedFavicon>;
}
