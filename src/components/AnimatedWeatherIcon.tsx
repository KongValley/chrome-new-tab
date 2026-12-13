import { useId } from 'react';
import { describeWeather } from '../lib/weather';

interface AnimatedWeatherIconProps {
  code: number;
  size?: number;
  className?: string;
  animated?: boolean;
}

export function AnimatedWeatherIcon({
  code,
  size = 20,
  className = '',
  animated = false,
}: AnimatedWeatherIconProps) {
  const uid = useId();
  const { kind } = describeWeather(code);
  const storm = kind === 'storm';
  const cloudy = kind === 'cloud';
  const fog = kind === 'fog';
  const clear = kind === 'sun';
  const cloudPalette = cloudy ? 'softcloud' : 'cloud';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`weather-icon shrink-0 overflow-visible ${animated ? '' : 'weather-static'} ${className}`}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id={`${uid}-sun`} cx="35%" cy="25%" r="78%">
          <stop stopColor="#fff6b0" />
          <stop offset=".6" stopColor="#ffc643" />
          <stop offset="1" stopColor="#ff941f" />
        </radialGradient>
        <linearGradient id={`${uid}-moon`} x2="0" y2="1">
          <stop stopColor={cloudy ? '#fff4b8' : '#fff'} />
          <stop offset="1" stopColor={cloudy ? '#ffb432' : '#96d5ff'} />
        </linearGradient>
        <linearGradient id={`${uid}-cloud`} x1=".3" x2=".5" y2="1">
          <stop stopColor={storm ? '#e5deff' : `var(--wx-${cloudPalette}-top)`} />
          <stop offset="1" stopColor={storm ? '#8889ef' : `var(--wx-${cloudPalette}-bot)`} />
        </linearGradient>
        <linearGradient id={`${uid}-rain`} x2="0" y2="1">
          <stop stopColor="var(--wx-rain-top)" />
          <stop offset="1" stopColor="var(--wx-rain-bot)" />
        </linearGradient>
      </defs>

      {(clear || cloudy || fog) && (
        <g transform={cloudy ? 'translate(10 -1) scale(.72)' : fog ? 'translate(4 -1) scale(.75)' : undefined}>
          <g className="dark:hidden">
            <circle cx="16" cy="16" r="10.5" fill="#ffbf24" opacity=".18" />
            <path
              className="weather-spin"
              d="M16 2v3m0 22v3M2 16h3m22 0h3M6 6l2.2 2.2m15.6 15.6L26 26M6 26l2.2-2.2M23.8 8.2 26 6"
              stroke="var(--wx-sun-ray)"
              strokeWidth="2.4"
            />
            <circle cx="16" cy="16" r="7.7" fill={`url(#${uid}-sun)`} className="weather-pulse" />
          </g>
          <g className="hidden dark:block">
            <path
              className="weather-float"
              d="M13 3.6A12.5 12.5 0 1 0 28.5 18 11.5 11.5 0 0 1 13 3.6Z"
              fill={`url(#${uid}-moon)`}
            />
            <path
              className="weather-pulse"
              d="m22 2 1.35 4.65L28 8l-4.65 1.35L22 14l-1.35-4.65L16 8l4.65-1.35Z"
              fill="#fff1b3"
            />
          </g>
        </g>
      )}

      {fog && (
        <g stroke="var(--wx-fog)" strokeWidth="2.6">
          <path d="M6 16H25" className="weather-fog-1" />
          <path d="M4 21H28" className="weather-fog-2" />
          <path d="M9 26H23" className="weather-fog-3" />
        </g>
      )}

      {(kind === 'rain' || storm) && [10, 16, 22].map((left, index) =>
        storm && index === 1 ? null : (
          <path
            key={left}
            className={`weather-drop-${index + 1}`}
            d={`M${left + 1} 20l-2 6`}
            stroke={`url(#${uid}-rain)`}
            strokeWidth="2.6"
          />
        ),
      )}

      {kind === 'snow' && [8, 16, 24].map((left, index) => (
        <g key={left} transform={`translate(${left} ${index === 1 ? 25 : 23})`}>
          <path
            className={`weather-snow-${index + 1}`}
            d="M0-3v6M-2.6-1.5l5.2 3m-5.2 0 5.2-3"
            stroke={index === 1 ? 'var(--wx-snow-alt)' : 'var(--wx-snow-main)'}
            strokeWidth="1.7"
          />
        </g>
      ))}

      {!clear && !fog && (
        <g transform={cloudy ? 'translate(0 11) scale(.91)' : undefined}>
          <g className="weather-float">
            <path
              d="M8 18.5a5.5 5.5 0 0 1 .3-11 7.35 7.35 0 0 1 14 1.2 5 5 0 1 1 1.2 9.8Z"
              fill={`url(#${uid}-cloud)`}
              stroke={storm ? '#9895ef' : `var(--wx-${cloudPalette}-stroke)`}
              strokeOpacity={cloudy ? 1 : 0.75}
              strokeWidth={cloudy ? 1.5 : 1.25}
            />
            <path d="M10 9a5.6 5.6 0 0 1 8.3-3.5" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" />
          </g>
        </g>
      )}

      {storm && (
        <path
          className="weather-lightning"
          d="M16 15h5l-4.1 6h3.4l-7.7 9 2.2-7H11Z"
          fill="var(--wx-lightning)"
          stroke="var(--wx-lightning)"
        />
      )}
    </svg>
  );
}
