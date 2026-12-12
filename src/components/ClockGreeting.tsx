import { useEffect, useState } from 'react';
import { getGreeting } from '../lib/utils';

interface ClockGreetingProps {
  showClock: boolean;
  showGreeting: boolean;
  showSeconds: boolean;
  use24Hour: boolean;
  userName: string;
  onPhotoBg: boolean;
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function ClockGreeting({
  showClock,
  showGreeting,
  showSeconds,
  use24Hour,
  userName,
  onPhotoBg,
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
  const meridiem = !use24Hour ? (rawHours >= 12 ? 'PM' : 'AM') : '';

  const month = now.getMonth() + 1;
  const day = now.getDate();
  const weekday = WEEKDAYS[now.getDay()];
  const greeting = getGreeting(rawHours, userName);

  const primaryTextClass = onPhotoBg
    ? 'text-white hero-on-photo'
    : 'text-zinc-900 dark:text-zinc-50';
  const secondaryTextClass = onPhotoBg
    ? 'text-white/80 hero-on-photo'
    : 'text-zinc-500 dark:text-zinc-400';

  return (
    <div className="flex flex-col items-center select-none text-center">
      {showClock && (
        <div className={`flex items-baseline gap-2 ${primaryTextClass}`}>
          <time
            dateTime={now.toISOString()}
            className="font-clock tabular-nums text-[4.25rem] sm:text-[5.25rem] font-semibold leading-none tracking-[-0.04em]"
          >
            {hh}
            <span className="opacity-45 mx-0.5">:</span>
            {mm}
            {showSeconds && (
              <span className="text-[2rem] sm:text-[2.35rem] font-normal opacity-55 ml-1.5">
                {ss}
              </span>
            )}
          </time>
          {meridiem && (
            <span className="text-sm font-medium tracking-widest opacity-60 uppercase">
              {meridiem}
            </span>
          )}
        </div>
      )}

      {(showClock || showGreeting) && (
        <div
          className={`mt-2.5 flex items-center gap-2.5 text-sm sm:text-[15px] font-medium tracking-tight ${secondaryTextClass}`}
        >
          {showClock && (
            <span>
              {month}月{day}日 · {weekday}
            </span>
          )}
          {showClock && showGreeting && <span className="opacity-35">·</span>}
          {showGreeting && <span>{greeting}</span>}
        </div>
      )}
    </div>
  );
}
