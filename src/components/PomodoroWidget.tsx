import { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Timer, Volume2, VolumeX } from 'lucide-react';
import type { PomodoroSettings } from '../types';
import { usePanelTransition } from '../lib/usePanelTransition';
import { playSoftChime } from '../lib/utils';

type Mode = 'focus' | 'short' | 'long';

interface PomodoroWidgetProps {
  settings: PomodoroSettings;
  onChangeSettings: (next: PomodoroSettings) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const MODE_LABELS: Record<Mode, string> = {
  focus: '专注',
  short: '短休',
  long: '长休',
};

export function PomodoroWidget({
  settings,
  onChangeSettings,
  open,
  onOpenChange,
}: PomodoroWidgetProps) {
  const [mode, setMode] = useState<Mode>('focus');
  const [running, setRunning] = useState(false);
  const [completedCount, setCompletedCount] = useState(0);

  const getDurationSeconds = (m: Mode) => {
    if (m === 'focus') return Math.max(1, settings.focusMinutes) * 60;
    if (m === 'short') return Math.max(1, settings.shortBreakMinutes) * 60;
    return Math.max(1, settings.longBreakMinutes) * 60;
  };

  const [secondsLeft, setSecondsLeft] = useState(() => getDurationSeconds('focus'));
  const containerRef = useRef<HTMLDivElement>(null);
  const { mounted, panelProps } = usePanelTransition(open);

  // Sync duration when user changes minutes in settings while paused
  useEffect(() => {
    if (!running) {
      setSecondsLeft(getDurationSeconds(mode));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.focusMinutes, settings.shortBreakMinutes, settings.longBreakMinutes]);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (settings.soundEnabled) {
            playSoftChime();
          }
          if (mode === 'focus') {
            setCompletedCount((c) => c + 1);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, settings.soundEnabled]);

  // Update tab title while running
  useEffect(() => {
    if (running) {
      const m = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
      const s = String(secondsLeft % 60).padStart(2, '0');
      document.title = `${m}:${s} · ${MODE_LABELS[mode]}`;
    } else {
      document.title = 'New Tab';
    }
    return () => {
      document.title = 'New Tab';
    };
  }, [running, secondsLeft, mode]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onOpenChange(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, onOpenChange]);

  const switchMode = (nextMode: Mode) => {
    setMode(nextMode);
    setRunning(false);
    setSecondsLeft(getDurationSeconds(nextMode));
  };

  const reset = () => {
    setRunning(false);
    setSecondsLeft(getDurationSeconds(mode));
  };

  const total = getDurationSeconds(mode);
  const progress = total > 0 ? (total - secondsLeft) / total : 0;
  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => onOpenChange(!open)}
        className={`glass-pill flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all hover:scale-[1.02] cursor-pointer ${
          running
            ? 'text-indigo-600 dark:text-indigo-300 ring-1 ring-indigo-500/35'
            : 'text-zinc-700 dark:text-zinc-200'
        }`}
        title="番茄钟 (P)"
      >
        <Timer className={`h-3.5 w-3.5 ${running ? 'animate-pulse' : ''}`} />
        <span className="tabular-nums">
          {running || secondsLeft !== total ? `${mins}:${secs}` : '番茄钟'}
        </span>
      </button>

      {mounted && (
        <div
          {...panelProps}
          className="glass-panel widget-popover origin-top-right absolute right-0 top-[calc(100%+10px)] z-40 w-72 rounded-2xl p-4"
        >
          {/* Mode Tabs */}
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-1">
            {(['focus', 'short', 'long'] as Mode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`rounded-lg py-1.5 text-xs font-medium transition-all cursor-pointer ${
                  mode === m
                    ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                    : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                }`}
              >
                {MODE_LABELS[m]}
              </button>
            ))}
          </div>

          {/* Ring Timer */}
          <div className="relative my-5 flex items-center justify-center">
            <svg className="h-36 w-36 -rotate-90" viewBox="0 0 140 140">
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                strokeWidth="6"
                className="stroke-zinc-900/8 dark:stroke-white/10"
              />
              <circle
                cx="70"
                cy="70"
                r={radius}
                fill="none"
                strokeWidth="6"
                strokeLinecap="round"
                strokeDasharray={circumference}
                strokeDashoffset={dashOffset}
                className={`transition-all duration-500 ${
                  mode === 'focus'
                    ? 'stroke-indigo-500 dark:stroke-indigo-400'
                    : 'stroke-emerald-500 dark:stroke-emerald-400'
                }`}
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="tabular-nums text-3xl font-semibold tracking-tight text-zinc-900 dark:text-white">
                {mins}:{secs}
              </span>
              <span className="mt-0.5 text-[11px] text-zinc-400 dark:text-zinc-500">
                已完成 {completedCount} 轮
              </span>
            </div>
          </div>

          {/* Controls */}
          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={reset}
              title="重置"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (secondsLeft === 0) {
                  setSecondsLeft(getDurationSeconds(mode));
                }
                setRunning((v) => !v);
              }}
              className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 text-xs font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              {running ? (
                <>
                  <Pause className="h-3.5 w-3.5" /> 暂停
                </>
              ) : (
                <>
                  <Play className="h-3.5 w-3.5" /> 开始
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                onChangeSettings({
                  ...settings,
                  soundEnabled: !settings.soundEnabled,
                })
              }
              title={settings.soundEnabled ? '提示音已开启' : '提示音已静音'}
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-zinc-900/10 dark:border-white/10 text-zinc-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              {settings.soundEnabled ? (
                <Volume2 className="h-4 w-4" />
              ) : (
                <VolumeX className="h-4 w-4 opacity-50" />
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
