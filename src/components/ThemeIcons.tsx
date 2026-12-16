import { useId } from 'react';

export function SunIcon({ className }: { className: string }) {
  const gradient = useId();
  return (
    <svg className={`theme-icon theme-sun ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <radialGradient id={gradient} cx="32%" cy="24%" r="80%">
          <stop stopColor="#fff8ba" />
          <stop offset=".48" stopColor="#ffce35" />
          <stop offset="1" stopColor="#ff7a1a" />
        </radialGradient>
      </defs>
      <path
        d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8M4.6 19.4l1.8-1.8M17.6 6.4l1.8-1.8"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="5.8" fill={`url(#${gradient})`} />
    </svg>
  );
}

export function MoonIcon({ className }: { className: string }) {
  const gradient = useId();
  return (
    <svg className={`theme-icon theme-moon ${className}`} viewBox="0 0 24 24" aria-hidden="true">
      <defs>
        <linearGradient id={gradient} x1=".15" y1="0" x2=".7" y2="1">
          <stop stopColor="#75dcff" />
          <stop offset=".52" stopColor="#6885ff" />
          <stop offset="1" stopColor="#7c3aed" />
        </linearGradient>
      </defs>
      <path
        d="M10.1 1.9a.7.7 0 0 1 .77.97 9 9 0 0 0 10.26 12.3.7.7 0 0 1 .8.96A10.4 10.4 0 1 1 10.1 1.9Z"
        fill={`url(#${gradient})`}
      />
      <path d="M4.1 11.9a8.1 8.1 0 0 0 4.4 7.2" fill="none" stroke="white" strokeOpacity=".45" strokeLinecap="round" />
      <path
        className="moon-star"
        d="M17.4 1c.7 3.2 1.5 4.1 4.6 4.9-3.1.7-3.9 1.6-4.6 4.8-.7-3.2-1.5-4.1-4.6-4.8 3.1-.8 3.9-1.7 4.6-4.9Z"
        fill="currentColor"
      />
      <circle cx="21.3" cy="11.8" r="1.3" fill="#38bdf8" />
    </svg>
  );
}
