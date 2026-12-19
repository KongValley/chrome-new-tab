import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Check,
  CheckSquare,
  ChevronRight,
  Plus,
  Trash2,
} from 'lucide-react';
import type { TodoItem } from '../types';
import type { TodoChange } from '../lib/storageTasks';
import { uid } from '../lib/utils';

interface PendingTodosCardProps {
  todos: TodoItem[];
  failedTodoList: ReactNode;
  onChangeTodos: (change: TodoChange) => void;
  onOpenDrawer: () => void;
}

const COMPLETE_LINGER_MS = 320;

export function PendingTodosCard({
  todos,
  failedTodoList,
  onChangeTodos,
  onOpenDrawer,
}: PendingTodosCardProps) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [completingIds, setCompletingIds] = useState<string[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  useEffect(() => {
    if (adding) {
      inputRef.current?.focus();
    }
  }, [adding]);

  const visibleTodos = todos.filter(
    (item) => !item.completed || completingIds.includes(item.id),
  );
  const pendingCount = todos.filter((item) => !item.completed).length;

  useEffect(() => {
    if (visibleTodos.length === 0 && adding && !failedTodoList && !draft) {
      setAdding(false);
    }
  }, [visibleTodos.length, adding, failedTodoList, draft]);

  if (visibleTodos.length === 0 && !failedTodoList && !draft) return null;

  const handleToggle = (item: TodoItem) => {
    const nextCompleted = !item.completed;
    const existingTimer = timersRef.current.get(item.id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(item.id);
    }

    if (nextCompleted) {
      setCompletingIds((prev) =>
        prev.includes(item.id) ? prev : [...prev, item.id],
      );
      const timerId = window.setTimeout(() => {
        timersRef.current.delete(item.id);
        setCompletingIds((prev) => prev.filter((id) => id !== item.id));
      }, COMPLETE_LINGER_MS);
      timersRef.current.set(item.id, timerId);
    } else {
      setCompletingIds((prev) => prev.filter((id) => id !== item.id));
    }

    onChangeTodos({ type: 'toggleTodo', id: item.id, completed: nextCompleted });
  };

  const handleDelete = (id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setCompletingIds((prev) => prev.filter((itemId) => itemId !== id));
    onChangeTodos({ type: 'deleteTodo', id });
  };

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    const todo = { id: uid('todo'), text, completed: false, createdAt: Date.now() };
    onChangeTodos({ type: 'addTodo', todo });
    setDraft('');
  };

  return (
    <section
      aria-label="待办事项"
      className="glass-surface animate-fade-scale w-full max-w-[600px] rounded-2xl px-4 py-3"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-900/6 dark:border-white/8">
        <div className="flex items-center gap-2 min-w-0">
          <CheckSquare className="h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
          <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            待办事项
          </span>
          <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500/12 dark:bg-indigo-400/15 px-1.5 text-[10px] font-semibold text-indigo-600 dark:text-indigo-300 tabular-nums">
            {pendingCount}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            title={adding ? '收起输入框' : '快速添加待办'}
            aria-label={adding ? '收起输入框' : '快速添加待办'}
            aria-expanded={adding}
            className={`flex h-6 w-6 items-center justify-center rounded-lg transition-colors cursor-pointer ${
              adding
                ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950'
                : 'text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/8 hover:text-zinc-800 dark:hover:text-zinc-100'
            }`}
          >
            <Plus
              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                adding ? 'rotate-45' : ''
              }`}
            />
          </button>

          <button
            type="button"
            onClick={onOpenDrawer}
            title="打开完整待办与便签 (T)"
            className="flex items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium text-zinc-500 dark:text-zinc-400 hover:bg-black/5 dark:hover:bg-white/8 hover:text-zinc-800 dark:hover:text-zinc-100 transition-colors cursor-pointer"
          >
            <span>管理</span>
            <ChevronRight className="h-3 w-3" />
          </button>
        </div>
      </div>

      {/* Inline Quick Add */}
      {adding && (
        <form onSubmit={handleAdd} className="mt-2.5 flex items-center gap-2">
          <input
            ref={inputRef}
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setAdding(false);
              }
            }}
            placeholder="添加新的待办事项，按回车保存..."
            className="flex-1 rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-1.5 text-xs text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
          />
          <button
            type="submit"
            disabled={!draft.trim()}
            className="rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3 py-1.5 text-xs font-medium hover:opacity-90 disabled:opacity-40 disabled:cursor-default transition-opacity cursor-pointer shrink-0"
          >
            添加
          </button>
        </form>
      )}

      {failedTodoList}

      {/* Pending List */}
      <ul className="mt-2 max-h-[208px] overflow-y-auto thin-scroll space-y-0.5 pr-0.5">
        {visibleTodos.map((item) => {
          const isCompleting = item.completed;
          return (
            <li
              key={item.id}
              className={`group flex items-start gap-2.5 rounded-xl px-2 py-1.5 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-all duration-200 ${
                isCompleting ? 'opacity-50' : 'opacity-100'
              }`}
            >
              <button
                type="button"
                role="checkbox"
                aria-checked={item.completed}
                aria-label={item.completed ? '取消完成' : '标记为已完成'}
                onClick={() => handleToggle(item)}
                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                  item.completed
                    ? 'border-indigo-500 bg-indigo-500 text-white'
                    : 'border-zinc-400/60 dark:border-zinc-500 hover:border-indigo-500'
                }`}
              >
                {item.completed && <Check className="h-3 w-3 stroke-[3]" />}
              </button>

              <span
                className={`min-w-0 flex-1 text-sm leading-snug break-words transition-colors ${
                  item.completed
                    ? 'line-through text-zinc-400 dark:text-zinc-500'
                    : 'text-zinc-800 dark:text-zinc-100'
                }`}
              >
                {item.text}
              </span>

              <button
                type="button"
                onClick={() => handleDelete(item.id)}
                title="删除"
                aria-label="删除待办"
                className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 rounded-md p-1 text-zinc-400 hover:text-rose-500 transition-opacity cursor-pointer shrink-0"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
