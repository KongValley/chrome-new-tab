import { useId, type CSSProperties } from 'react';
import { describeWeather, type WeatherKind } from '../lib/weather';

const colors: Record<WeatherKind, string> = {
  sun: 'text-sky-500 dark:text-blue-400',
  cloud: 'text-blue-500 dark:text-indigo-400',
  fog: 'text-slate-500 dark:text-slate-300',
  rain: 'text-sky-700 dark:text-sky-400',
  snow: 'text-cyan-600 dark:text-cyan-200',
  storm: 'text-indigo-600 dark:text-violet-400',
};

const horizon: Record<WeatherKind, string> = {
  sun: 'text-amber-300 dark:text-cyan-400',
  cloud: 'text-amber-300 dark:text-fuchsia-400',
  fog: 'text-orange-200 dark:text-slate-300',
  rain: 'text-teal-300 dark:text-teal-400',
  snow: 'text-indigo-300 dark:text-indigo-400',
  storm: 'text-violet-400 dark:text-violet-500',
};

export function WeatherScene({ code, windSpeed }: { code: number; windSpeed: number }) {
  const uid = useId();
  const { kind } = describeWeather(code);
  const snow = kind === 'snow';
  const rain = kind === 'rain' || kind === 'storm';
  const fog = kind === 'fog';
  const wind = Number.isFinite(windSpeed) ? Math.min(1, Math.max(0, windSpeed / 50)) : 0;

  return (
    <svg
      viewBox="0 0 320 104"
      preserveAspectRatio="xMaxYMax slice"
      className={`weather-scene absolute inset-0 h-full w-full ${colors[kind]}`}
      style={{ '--weather-drift': `${-5 - wind * 22}px` } as CSSProperties}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-sky`} x1="0" y1="1" x2=".7" y2="0">
          <stop stopColor="currentColor" stopOpacity="0" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".22" />
        </linearGradient>
        <linearGradient id={`${uid}-ridge`}>
          <stop offset=".29" stopColor="currentColor" stopOpacity="0" />
          <stop offset="1" stopColor="currentColor" stopOpacity=".85" />
        </linearGradient>
        <radialGradient id={`${uid}-horizon`} className={horizon[kind]}>
          <stop stopColor="currentColor" stopOpacity=".23" />
          <stop offset="1" stopColor="currentColor" stopOpacity="0" />
        </radialGradient>
        <path id={`${uid}-pine`} d="M0 0l-3 8h1.5L-5 14h2l-4 7H7l-4-7h2L1.5 8H3Z" />
      </defs>
      <path d="M0 0H320V104H0Z" fill={`url(#${uid}-sky)`} />
      <ellipse cx="204" cy="75" rx="110" ry="42" fill={`url(#${uid}-horizon)`} />
      {(kind === 'sun' || kind === 'cloud') && (
        <g className="hidden dark:block" fill="#e0f2fe">
          {[[145, 33], [168, 56], [181, 17], [226, 12], [252, 48], [279, 56]].map(
            ([left, top], index) => (
              <circle
                key={left}
                cx={left}
                cy={top}
                r={index % 2 ? 1.2 : 0.7}
                className="weather-star"
                style={{ animationDelay: `${-index * 0.7}s` }}
              />
            ),
          )}
        </g>
      )}
      <g fill={`url(#${uid}-ridge)`} opacity={fog ? 0.65 : 1}>
        <path d="M0 91Q48 66 93 82T173 80Q205 60 227 71T282 65Q306 49 320 55V104H0Z" opacity=".28" />
        <path d="M0 93Q80 72 133 92T238 81Q270 68 291 74T320 69V104H0Z" opacity=".42" />
        <path d="M0 104Q84 84 151 98T259 94Q293 87 320 75V104Z" opacity=".65" />
      </g>
      {kind !== 'sun' && (
        <g fill="white" opacity={fog ? 0.44 : 0.23} className="weather-mist">
          <path d="M103 67Q142 60 175 64T260 65Q216 71 182 69Z" />
          <path d="M166 82Q218 75 244 78T350 81Q301 87 255 83Z" />
        </g>
      )}
      <g fill="currentColor" opacity=".48">
        <use href={`#${uid}-pine`} transform="translate(265 83) scale(.53)" />
        <use href={`#${uid}-pine`} transform="translate(273 77) scale(.75)" />
        <use href={`#${uid}-pine`} transform="translate(294 68) scale(.88)" />
        <use href={`#${uid}-pine`} transform="translate(306 54) scale(1.36)" />
        <use href={`#${uid}-pine`} transform="translate(317 61)" />
      </g>
      {(rain || snow) && (
        <g className="text-sky-700 dark:text-sky-100">
          {Array.from({ length: snow ? 14 : 19 }, (_, index) => {
            const left = 160 + (index * 67) % 173;
            const motion = {
              className: 'weather-fall',
              style: {
                animationDelay: `${-index * 1.37}s`,
                animationDuration: `${(snow ? 5 : 1.65) * (1 + (index % 4) * 0.13)}s`,
              },
            };
            return snow ? (
              <circle key={index} cx={left} cy="0" r={1 + (index % 3) * 0.35} fill="currentColor" {...motion} />
            ) : (
              <path key={index} d={`M${left} 0l${-0.6 - wind * 2.2} 5`} stroke="currentColor" strokeLinecap="round" {...motion} />
            );
          })}
        </g>
      )}
    </svg>
  );
}
