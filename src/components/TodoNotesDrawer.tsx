import { useState } from 'react';
import {
  Check,
  CheckSquare,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteItem, TodoItem } from '../types';
import { usePanelTransition } from '../lib/usePanelTransition';
import { formatShortTime, uid } from '../lib/utils';

interface TodoNotesDrawerProps {
  open: boolean;
  onClose: () => void;
  todos: TodoItem[];
  notes: NoteItem[];
  use24Hour: boolean;
  onChangeTodos: (todos: TodoItem[]) => void;
  onChangeNotes: (notes: NoteItem[]) => void;
}

export function TodoNotesDrawer({
  open,
  onClose,
  todos,
  notes,
  use24Hour,
  onChangeTodos,
  onChangeNotes,
}: TodoNotesDrawerProps) {
  const [tab, setTab] = useState<'todo' | 'notes'>('todo');
  const [newTodo, setNewTodo] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [activeNoteId, setActiveNoteId] = useState<string>(
    notes[0]?.id ?? '',
  );

  const { mounted, panelProps } = usePanelTransition(open);
  if (!mounted) return null;

  const currentNote =
    notes.find((n) => n.id === activeNoteId) ?? notes[0] ?? null;

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTodo.trim();
    if (!text) return;
    onChangeTodos([
      { id: uid('todo'), text, completed: false, createdAt: Date.now() },
      ...todos,
    ]);
    setNewTodo('');
  };

  const toggleTodo = (id: string) => {
    onChangeTodos(
      todos.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
    );
  };

  const deleteTodo = (id: string) => {
    onChangeTodos(todos.filter((t) => t.id !== id));
  };

  const clearCompleted = () => {
    onChangeTodos(todos.filter((t) => !t.completed));
  };

  const filteredTodos = todos.filter((t) => {
    if (filter === 'active') return !t.completed;
    if (filter === 'done') return t.completed;
    return true;
  });

  const completedCount = todos.filter((t) => t.completed).length;

  const createNote = () => {
    const fresh: NoteItem = {
      id: uid('note'),
      title: '未命名便签',
      content: '',
      updatedAt: Date.now(),
    };
    onChangeNotes([fresh, ...notes]);
    setActiveNoteId(fresh.id);
  };

  const updateNote = (id: string, patch: Partial<NoteItem>) => {
    onChangeNotes(
      notes.map((n) =>
        n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n,
      ),
    );
  };

  const deleteNote = (id: string) => {
    const rest = notes.filter((n) => n.id !== id);
    onChangeNotes(rest);
    if (activeNoteId === id) {
      setActiveNoteId(rest[0]?.id ?? '');
    }
  };

  return (
    <div
      {...panelProps}
      className="panel-overlay fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <aside className="glass-panel todo-drawer m-3 flex h-[calc(100%-24px)] w-full max-w-[380px] flex-col rounded-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-zinc-900/8 dark:border-white/8 px-4 py-3">
          <div className="flex items-center gap-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06] p-1">
            <button
              type="button"
              onClick={() => setTab('todo')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                tab === 'todo'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              待办 ({todos.filter((t) => !t.completed).length})
            </button>
            <button
              type="button"
              onClick={() => setTab('notes')}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-all cursor-pointer ${
                tab === 'notes'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-white shadow-xs'
                  : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              便签 ({notes.length})
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-black/5 dark:hover:bg-white/10 hover:text-zinc-700 dark:hover:text-zinc-200 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Todo Tab */}
        {tab === 'todo' && (
          <div className="flex flex-1 flex-col overflow-hidden p-4">
            <form onSubmit={handleAddTodo} className="flex items-center gap-2">
              <input
                type="text"
                value={newTodo}
                onChange={(e) => setNewTodo(e.target.value)}
                placeholder="添加新的待办事项..."
                className="flex-1 rounded-xl border border-zinc-900/10 dark:border-white/10 bg-black/[0.03] dark:bg-white/[0.05] px-3 py-2 text-sm text-zinc-900 dark:text-zinc-100 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/35"
              />
              <button
                type="submit"
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 hover:opacity-90 cursor-pointer shrink-0"
              >
                <Plus className="h-4 w-4" />
              </button>
            </form>

            {/* Filters */}
            <div className="mt-3 flex items-center justify-between text-xs">
              <div className="flex items-center gap-1">
                {(
                  [
                    ['all', '全部'],
                    ['active', '未完成'],
                    ['done', '已完成'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`rounded-lg px-2 py-1 transition-colors cursor-pointer ${
                      filter === key
                        ? 'bg-zinc-900/8 dark:bg-white/12 text-zinc-900 dark:text-white font-medium'
                        : 'text-zinc-500 dark:text-zinc-400 hover:text-zinc-800 dark:hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {completedCount > 0 && (
                <button
                  type="button"
                  onClick={clearCompleted}
                  className="text-zinc-400 hover:text-rose-500 transition-colors cursor-pointer"
                >
                  清除已完成
                </button>
              )}
            </div>

            {/* List */}
            <div className="mt-3 flex-1 overflow-y-auto thin-scroll space-y-1.5 pr-1">
              {filteredTodos.length === 0 ? (
                <div className="flex h-40 items-center justify-center text-xs text-zinc-400 dark:text-zinc-500">
                  暂无待办事项
                </div>
              ) : (
                filteredTodos.map((item) => (
                  <div
                    key={item.id}
                    className="group flex items-start gap-2.5 rounded-xl px-2.5 py-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => toggleTodo(item.id)}
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-md border transition-colors cursor-pointer ${
                        item.completed
                          ? 'border-indigo-500 bg-indigo-500 text-white'
                          : 'border-zinc-400/60 dark:border-zinc-600 hover:border-indigo-500'
                      }`}
                    >
                      {item.completed && <Check className="h-3 w-3 stroke-[3]" />}
                    </button>
                    <span
                      className={`flex-1 text-sm leading-snug break-words ${
                        item.completed
                          ? 'line-through text-zinc-400 dark:text-zinc-500'
                          : 'text-zinc-800 dark:text-zinc-100'
                      }`}
                    >
                      {item.text}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteTodo(item.id)}
                      className="opacity-0 group-hover:opacity-100 rounded-md p-1 text-zinc-400 hover:text-rose-500 transition-opacity cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Notes Tab */}
        {tab === 'notes' && (
          <div className="flex flex-1 flex-col overflow-hidden p-4">
            {/* Note Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-2">
              <button
                type="button"
                onClick={createNote}
                className="flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-zinc-400/40 px-2.5 py-1 text-xs text-zinc-500 hover:border-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200 cursor-pointer"
              >
                <Plus className="h-3 w-3" /> 新建
              </button>
              {notes.map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => setActiveNoteId(n.id)}
                  className={`shrink-0 max-w-[120px] truncate rounded-lg px-2.5 py-1 text-xs transition-colors cursor-pointer ${
                    currentNote?.id === n.id
                      ? 'bg-zinc-900 text-white dark:bg-white dark:text-zinc-950 font-medium'
                      : 'bg-black/[0.04] dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300 hover:bg-black/[0.08] dark:hover:bg-white/[0.1]'
                  }`}
                >
                  {n.title || '无标题'}
                </button>
              ))}
            </div>

            {currentNote ? (
              <div className="mt-2 flex flex-1 flex-col overflow-hidden rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-900/8 dark:border-white/8 pb-2">
                  <input
                    type="text"
                    value={currentNote.title}
                    onChange={(e) =>
                      updateNote(currentNote.id, { title: e.target.value })
                    }
                    placeholder="便签标题..."
                    className="flex-1 bg-transparent text-sm font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => deleteNote(currentNote.id)}
                    title="删除便签"
                    className="rounded-md p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <textarea
                  value={currentNote.content}
                  onChange={(e) =>
                    updateNote(currentNote.id, { content: e.target.value })
                  }
                  placeholder="写下你的想法..."
                  className="mt-2.5 flex-1 resize-none bg-transparent text-sm leading-relaxed text-zinc-700 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none thin-scroll"
                />

                <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                  <span>{currentNote.content.length} 字</span>
                  <span>
                    已保存 · {formatShortTime(currentNote.updatedAt, use24Hour)}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                <span>还没有便签</span>
                <button
                  type="button"
                  onClick={createNote}
                  className="rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-3 py-1.5 font-medium cursor-pointer"
                >
                  新建第一条便签
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  );
}
