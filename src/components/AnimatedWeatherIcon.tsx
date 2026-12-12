import { useId } from 'react';
import { describeWeather } from '../lib/weather';

interface AnimatedWeatherIconProps {
  code: number;
  size?: number;
  className?: string;
}

export function AnimatedWeatherIcon({
  code,
  size = 20,
  className = '',
}: AnimatedWeatherIconProps) {
  const uid = useId();
  const { kind } = describeWeather(code);

  if (kind === 'sun') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={`shrink-0 overflow-visible dark:drop-shadow-[0_0_5px_rgba(251,191,36,0.4)] ${className}`}
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`${uid}-sun`} cx="35%" cy="35%" r="70%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="55%" stopColor="#FBBF24" />
            <stop offset="100%" stopColor="#F59E0B" />
          </radialGradient>
        </defs>
        <circle cx="16" cy="16" r="10.5" fill="#FBBF24" fillOpacity="0.2" className="weather-pulse" />
        <g
          className="weather-spin"
          stroke="var(--wx-sun-ray)"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <line x1="16" y1="3" x2="16" y2="5.8" />
          <line x1="16" y1="26.2" x2="16" y2="29" />
          <line x1="3" y1="16" x2="5.8" y2="16" />
          <line x1="26.2" y1="16" x2="29" y2="16" />
          <line x1="6.8" y1="6.8" x2="8.8" y2="8.8" />
          <line x1="23.2" y1="23.2" x2="25.2" y2="25.2" />
          <line x1="25.2" y1="6.8" x2="23.2" y2="8.8" />
          <line x1="8.8" y1="23.2" x2="6.8" y2="25.2" />
        </g>
        <circle cx="16" cy="16" r="6.6" fill={`url(#${uid}-sun)`} className="weather-pulse" />
      </svg>
    );
  }

  if (kind === 'rain') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={`shrink-0 overflow-visible dark:drop-shadow-[0_0_5px_rgba(56,189,248,0.45)] ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-cloud`} x1="8" y1="6" x2="24" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--wx-cloud-top)" />
            <stop offset="100%" stopColor="var(--wx-cloud-bot)" />
          </linearGradient>
          <linearGradient id={`${uid}-drop`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--wx-rain-top)" stopOpacity="0.65" />
            <stop offset="100%" stopColor="var(--wx-rain-bot)" />
          </linearGradient>
        </defs>
        <g className="weather-float">
          <path
            d="M9.4 18.8h13.3a4.6 4.6 0 0 0 .8-9.12A6.4 6.4 0 0 0 11 8a5.1 5.1 0 0 0-1.6 10.8z"
            fill={`url(#${uid}-cloud)`}
            stroke="var(--wx-cloud-stroke)"
            strokeOpacity="0.7"
            strokeWidth="1.25"
          />
        </g>
        <line
          x1="11"
          y1="20.6"
          x2="9.6"
          y2="25.8"
          stroke={`url(#${uid}-drop)`}
          strokeWidth="2.15"
          strokeLinecap="round"
          className="weather-drop-1"
        />
        <line
          x1="16.3"
          y1="20.6"
          x2="14.9"
          y2="25.8"
          stroke={`url(#${uid}-drop)`}
          strokeWidth="2.15"
          strokeLinecap="round"
          className="weather-drop-2"
        />
        <line
          x1="21.6"
          y1="20.6"
          x2="20.2"
          y2="25.8"
          stroke={`url(#${uid}-drop)`}
          strokeWidth="2.15"
          strokeLinecap="round"
          className="weather-drop-3"
        />
      </svg>
    );
  }

  if (kind === 'snow') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={`shrink-0 overflow-visible dark:drop-shadow-[0_0_5px_rgba(125,211,252,0.45)] ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-snowcloud`} x1="8" y1="6" x2="24" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="var(--wx-cloud-top)" />
            <stop offset="100%" stopColor="var(--wx-cloud-bot)" />
          </linearGradient>
        </defs>
        <g className="weather-float">
          <path
            d="M9.4 18.8h13.3a4.6 4.6 0 0 0 .8-9.12A6.4 6.4 0 0 0 11 8a5.1 5.1 0 0 0-1.6 10.8z"
            fill={`url(#${uid}-snowcloud)`}
            stroke="var(--wx-cloud-stroke)"
            strokeOpacity="0.7"
            strokeWidth="1.25"
          />
        </g>
        <circle cx="10.8" cy="23.2" r="1.65" fill="var(--wx-snow-main)" className="weather-snow-1" />
        <circle cx="16.2" cy="23.8" r="1.85" fill="var(--wx-snow-alt)" className="weather-snow-2" />
        <circle cx="21.5" cy="23.2" r="1.65" fill="var(--wx-snow-main)" className="weather-snow-3" />
      </svg>
    );
  }

  if (kind === 'storm') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={`shrink-0 overflow-visible dark:drop-shadow-[0_0_6px_rgba(167,139,250,0.5)] ${className}`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`${uid}-storm`} x1="8" y1="6" x2="24" y2="20" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#DDD6FE" />
            <stop offset="100%" stopColor="#818CF8" />
          </linearGradient>
        </defs>
        <g className="weather-float">
          <path
            d="M9.4 18.5h13.3a4.6 4.6 0 0 0 .8-9.12A6.4 6.4 0 0 0 11 7.7a5.1 5.1 0 0 0-1.6 10.8z"
            fill={`url(#${uid}-storm)`}
            stroke="#A5B4FC"
            strokeOpacity="0.75"
            strokeWidth="1.25"
          />
        </g>
        <path
          d="M17.2 18.3 13.6 23.8h3l-1.4 5 4.9-6.4h-3l1.2-4.1h-1.1z"
          fill="var(--wx-lightning)"
          className="weather-lightning"
        />
        <line
          x1="10.2"
          y1="20.8"
          x2="9"
          y2="25"
          stroke="var(--wx-rain-bot)"
          strokeWidth="2"
          strokeLinecap="round"
          className="weather-drop-1"
        />
        <line
          x1="22.2"
          y1="20.8"
          x2="21"
          y2="25"
          stroke="var(--wx-rain-bot)"
          strokeWidth="2"
          strokeLinecap="round"
          className="weather-drop-3"
        />
      </svg>
    );
  }

  if (kind === 'fog') {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        className={`shrink-0 overflow-visible ${className}`}
        aria-hidden="true"
      >
        <line x1="6" y1="11.5" x2="25" y2="11.5" stroke="var(--wx-fog)" strokeWidth="2.3" strokeLinecap="round" className="weather-fog-1" />
        <line x1="4.5" y1="16.5" x2="27.5" y2="16.5" stroke="var(--wx-fog)" strokeWidth="2.3" strokeLinecap="round" className="weather-fog-2" />
        <line x1="8" y1="21.5" x2="23.5" y2="21.5" stroke="var(--wx-fog)" strokeWidth="2.3" strokeLinecap="round" className="weather-fog-3" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={`shrink-0 overflow-visible dark:drop-shadow-[0_0_5px_rgba(226,232,240,0.28)] ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-softcloud`} x1="8" y1="10" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--wx-softcloud-top)" />
          <stop offset="100%" stopColor="var(--wx-softcloud-bot)" />
        </linearGradient>
      </defs>
      <circle cx="21.5" cy="11.2" r="4.6" fill="#FBBF24" opacity="0.95" className="weather-pulse" />
      <g className="weather-float">
        <path
          d="M8.8 23.2h13.6a4.6 4.6 0 0 0 .7-9.15 6.3 6.3 0 0 0-12.1-1.45 5 5 0 0 0-2.2 10.6z"
          fill={`url(#${uid}-softcloud)`}
          stroke="var(--wx-softcloud-stroke)"
          strokeOpacity="0.65"
          strokeWidth="1.25"
        />
      </g>
    </svg>
  );
}
