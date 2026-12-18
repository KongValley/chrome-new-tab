import { useEffect, useState } from 'react';
import { getGreeting, getTimePeriod } from '../lib/utils';

interface ClockGreetingProps {
  showClock: boolean;
  showGreeting: boolean;
  showSeconds: boolean;
  use24Hour: boolean;
  userName: string;
  onPhotoBg: boolean;
  darkWallpaper: boolean;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

interface DateGreetingProps {
  now: Date;
  userName: string;
  showClock?: boolean;
  showGreeting?: boolean;
}

export function DateGreeting({
  now,
  userName,
  showClock = true,
  showGreeting = true,
}: DateGreetingProps) {
  return (
    <div className="date-greeting mx-auto flex w-fit max-w-full flex-wrap gap-x-6 overflow-x-clip text-center font-medium tracking-tight [overflow-wrap:anywhere]">
      {showClock && (
        <span className="min-w-0 grow">
          {now.getMonth() + 1}月{now.getDate()}日 · {WEEKDAYS[now.getDay()]}
        </span>
      )}
      {showGreeting && (
        <span className="relative min-w-0 grow">
          {showClock && <span aria-hidden="true" className="absolute -left-6 w-6 opacity-35">·</span>}
          {getGreeting(now.getHours(), userName)}
        </span>
      )}
    </div>
  );
}

export function ClockGreeting({
  showClock,
  showGreeting,
  showSeconds,
  use24Hour,
  userName,
  onPhotoBg,
  darkWallpaper,
}: ClockGreetingProps) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  if (!showClock && !showGreeting) return null;

  const rawHours = now.getHours();
  const displayHours = use24Hour ? rawHours : rawHours % 12 || 12;
  const hh = String(displayHours).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  const timePeriod = !use24Hour ? getTimePeriod(rawHours) : '';

  const primaryTextClass = onPhotoBg
    ? 'text-white hero-on-photo'
    : darkWallpaper ? 'text-zinc-50' : 'text-zinc-900';
  const secondaryTextClass = onPhotoBg
    ? 'text-white/80 hero-on-photo'
    : darkWallpaper ? 'text-zinc-300' : 'text-zinc-600';

  return (
    <div className="flex max-w-[min(100%,720px)] flex-col items-center select-none text-center">
      {showClock && (
        <div className={`flex items-baseline gap-2.5 sm:gap-3 ${primaryTextClass}`}>
          {timePeriod && (
            <span className="text-lg sm:text-xl font-medium tracking-wide opacity-75 shrink-0">
              {timePeriod}
            </span>
          )}
          <time
            dateTime={now.toISOString()}
            className="font-clock tabular-nums text-[4.25rem] sm:text-[5.25rem] font-semibold leading-none tracking-[-0.04em]"
          >
            {hh}
            <span className="sr-only">:</span>
            <svg
              aria-hidden="true"
              viewBox="0 0 12 36"
              className="mx-[0.06em] inline-block h-[1cap] w-[0.34cap] align-baseline opacity-45"
            >
              <circle cx="6" cy="10.5" r="4" fill="currentColor" />
              <circle cx="6" cy="25.5" r="4" fill="currentColor" />
            </svg>
            {mm}
            {showSeconds && (
              <span className="text-[2rem] sm:text-[2.35rem] font-normal opacity-55 ml-1.5">
                {ss}
              </span>
            )}
          </time>
        </div>
      )}

      <div className={`mt-2.5 max-w-full ${secondaryTextClass}`}>
        <DateGreeting now={now} userName={userName} showClock={showClock} showGreeting={showGreeting} />
      </div>
    </div>
  );
}
