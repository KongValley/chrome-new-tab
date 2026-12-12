import type { LocalAssets, WeatherLocation } from '../types';

export type WeatherData = NonNullable<LocalAssets['weatherCache']>;

export type WeatherKind = 'sun' | 'cloud' | 'fog' | 'rain' | 'snow' | 'storm';

export function describeWeather(code: number): { label: string; kind: WeatherKind } {
  if (code === 0) return { label: '晴朗', kind: 'sun' };
  if (code <= 3) return { label: '多云', kind: 'cloud' };
  if (code === 45 || code === 48) return { label: '有雾', kind: 'fog' };
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return { label: '降雨', kind: 'rain' };
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return { label: '降雪', kind: 'snow' };
  if (code >= 95) return { label: '雷暴', kind: 'storm' };
  return { label: '阴天', kind: 'cloud' };
}

export interface GeoCityResult {
  id: string;
  name: string;
  admin?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

function mapWwoToWmo(wwoRaw: string | number | undefined): number {
  const code = Number(wwoRaw);
  if (code === 113) return 0; // Sunny / Clear
  if (code === 116 || code === 119 || code === 122) return 2; // Partly cloudy / Cloudy / Overcast
  if (code === 143 || code === 248 || code === 260) return 45; // Mist / Fog
  if (code === 200 || (code >= 386 && code <= 395)) return 95; // Thunder
  if (
    code === 179 ||
    code === 182 ||
    code === 185 ||
    code === 227 ||
    code === 230 ||
    (code >= 317 && code <= 338) ||
    (code >= 362 && code <= 377)
  ) {
    return 71; // Snow / Sleet
  }
  if (
    code === 176 ||
    (code >= 263 && code <= 314) ||
    (code >= 350 && code <= 359)
  ) {
    return 61; // Rain / Drizzle / Showers
  }
  return 2;
}

function mapMetSymbolToWmo(symbol = ''): number {
  const s = symbol.toLowerCase();
  if (s.includes('thunder')) return 95;
  if (s.includes('snow') || s.includes('sleet')) return 71;
  if (s.includes('rain') || s.includes('drizzle')) return 61;
  if (s.includes('fog')) return 45;
  if (s.includes('clearsky') || s.includes('fair')) return 0;
  return 2;
}

async function fetchFromWttr(
  location: WeatherLocation,
  locationKey: string,
): Promise<WeatherData> {
  const url = `https://wttr.in/${location.latitude},${location.longitude}?format=j1`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`wttr HTTP ${res.status}`);

  const json = (await res.json()) as {
    current_condition?: Array<{
      temp_C: string;
      FeelsLikeC: string;
      humidity: string;
      windspeedKmph: string;
      weatherCode: string;
    }>;
    weather?: Array<{
      date: string;
      maxtempC: string;
      mintempC: string;
      hourly?: Array<{ weatherCode?: string }>;
    }>;
  };

  const cur = json.current_condition?.[0];
  if (!cur) throw new Error('wttr missing current_condition');

  const daily = (json.weather ?? []).slice(0, 3).map((d) => ({
    date: d.date,
    weatherCode: mapWwoToWmo(d.hourly?.[4]?.weatherCode ?? d.hourly?.[0]?.weatherCode),
    tempMax: Math.round(Number(d.maxtempC)),
    tempMin: Math.round(Number(d.mintempC)),
  }));

  return {
    timestamp: Date.now(),
    locationKey,
    currentTemp: Math.round(Number(cur.temp_C)),
    apparentTemp: Math.round(Number(cur.FeelsLikeC)),
    weatherCode: mapWwoToWmo(cur.weatherCode),
    windSpeed: Math.round(Number(cur.windspeedKmph)),
    humidity: Math.round(Number(cur.humidity)),
    daily,
  };
}

async function fetchFromOpenMeteo(
  location: WeatherLocation,
  locationKey: string,
): Promise<WeatherData> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${location.latitude}&longitude=${location.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=4`;
  const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`open-meteo HTTP ${res.status}`);

  const json = (await res.json()) as {
    current?: {
      temperature_2m: number;
      apparent_temperature: number;
      weather_code: number;
      wind_speed_10m: number;
      relative_humidity_2m: number;
    };
    daily?: {
      time: string[];
      weather_code: number[];
      temperature_2m_max: number[];
      temperature_2m_min: number[];
    };
  };

  if (!json.current || !json.daily) throw new Error('open-meteo malformed');

  return {
    timestamp: Date.now(),
    locationKey,
    currentTemp: Math.round(json.current.temperature_2m),
    apparentTemp: Math.round(json.current.apparent_temperature),
    weatherCode: json.current.weather_code,
    windSpeed: Math.round(json.current.wind_speed_10m),
    humidity: Math.round(json.current.relative_humidity_2m),
    daily: json.daily.time.slice(0, 3).map((date, idx) => ({
      date,
      weatherCode: json.daily!.weather_code[idx],
      tempMax: Math.round(json.daily!.temperature_2m_max[idx]),
      tempMin: Math.round(json.daily!.temperature_2m_min[idx]),
    })),
  };
}

async function fetchFromMetNorway(
  location: WeatherLocation,
  locationKey: string,
): Promise<WeatherData> {
  const url = `https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=${location.latitude.toFixed(4)}&lon=${location.longitude.toFixed(4)}`;
  const res = await fetch(url, { signal: AbortSignal.timeout(9000) });
  if (!res.ok) throw new Error(`met.no HTTP ${res.status}`);

  const json = (await res.json()) as {
    properties?: {
      timeseries?: Array<{
        time: string;
        data: {
          instant: {
            details: {
              air_temperature: number;
              relative_humidity: number;
              wind_speed: number;
            };
          };
          next_1_hours?: { summary?: { symbol_code?: string } };
          next_6_hours?: { summary?: { symbol_code?: string } };
        };
      }>;
    };
  };

  const series = json.properties?.timeseries;
  if (!series || series.length === 0) throw new Error('met.no empty');

  const first = series[0];
  const d0 = first.data.instant.details;
  const curSymbol =
    first.data.next_1_hours?.summary?.symbol_code ??
    first.data.next_6_hours?.summary?.symbol_code ??
    '';

  // Aggregate by local calendar date
  const byDate = new Map<string, { temps: number[]; symbols: string[] }>();
  for (const item of series) {
    const dt = new Date(item.time);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate(),
    ).padStart(2, '0')}`;
    const bucket = byDate.get(key) ?? { temps: [], symbols: [] };
    bucket.temps.push(item.data.instant.details.air_temperature);
    const sym =
      item.data.next_6_hours?.summary?.symbol_code ??
      item.data.next_1_hours?.summary?.symbol_code;
    if (sym) bucket.symbols.push(sym);
    byDate.set(key, bucket);
  }

  const daily = Array.from(byDate.entries())
    .slice(0, 3)
    .map(([date, info]) => ({
      date,
      weatherCode: mapMetSymbolToWmo(info.symbols[Math.floor(info.symbols.length / 2)] ?? curSymbol),
      tempMax: Math.round(Math.max(...info.temps)),
      tempMin: Math.round(Math.min(...info.temps)),
    }));

  return {
    timestamp: Date.now(),
    locationKey,
    currentTemp: Math.round(d0.air_temperature),
    apparentTemp: Math.round(d0.air_temperature),
    weatherCode: mapMetSymbolToWmo(curSymbol),
    windSpeed: Math.round(d0.wind_speed * 3.6), // m/s -> km/h
    humidity: Math.round(d0.relative_humidity),
    daily,
  };
}

export async function fetchWeatherData(
  location: WeatherLocation,
  locationKey: string,
): Promise<WeatherData> {
  const providers = [fetchFromWttr, fetchFromOpenMeteo, fetchFromMetNorway];
  let lastError: unknown;

  for (const provider of providers) {
    try {
      return await provider(location, locationKey);
    } catch (err) {
      lastError = err;
    }
  }

  throw lastError instanceof Error ? lastError : new Error('所有天气源均不可用');
}

export async function searchCities(query: string): Promise<GeoCityResult[]> {
  const q = query.trim();
  if (!q) return [];

  // 1. Try Open-Meteo Geocoding
  try {
    const res = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=5&language=zh&format=json`,
      { signal: AbortSignal.timeout(7000) },
    );
    if (res.ok) {
      const json = (await res.json()) as {
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      if (json.results && json.results.length > 0) {
        return json.results.map((r) => ({
          id: `om-${r.id}`,
          name: r.name,
          admin: r.admin1,
          country: r.country,
          latitude: r.latitude,
          longitude: r.longitude,
        }));
      }
    }
  } catch {
    // Fall through to Nominatim
  }

  // 2. Fallback to OpenStreetMap Nominatim
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&accept-language=zh-CN`,
    { signal: AbortSignal.timeout(7000) },
  );
  if (!res.ok) return [];
  const items = (await res.json()) as Array<{
    place_id: number;
    name?: string;
    display_name: string;
    lat: string;
    lon: string;
  }>;

  return items.map((item) => {
    const parts = item.display_name.split(',').map((s) => s.trim());
    return {
      id: `osm-${item.place_id}`,
      name: item.name || parts[0] || q,
      admin: parts[1],
      country: parts[parts.length - 1],
      latitude: Number(item.lat),
      longitude: Number(item.lon),
    };
  });
}
