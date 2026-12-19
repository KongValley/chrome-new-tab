import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import {
  Check,
  CheckSquare,
  FileText,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { NoteItem, TodoItem } from '../types';
import { sendStorageTask, type NoteChange, type NoteWrite, type SaveResult, type TodoChange } from '../lib/storageTasks';
import { loadRecoveryDrafts, watchRecoveryDrafts, type RecoveryDraft } from '../lib/noteRecovery';
import { usePanelTransition } from '../lib/usePanelTransition';
import { formatShortTime, uid } from '../lib/utils';

interface TodoNotesDrawerProps {
  open: boolean;
  onClose: () => void;
  todos: TodoItem[];
  failedTodoList: ReactNode;
  notes: NoteItem[];
  generation?: string;
  use24Hour: boolean;
  onChangeTodos: (change: TodoChange) => void;
  onChangeNotes: (change: NoteChange) => Promise<SaveResult>;
}

type DraftField = 'title' | 'content' | 'create';
interface NoteDraft extends RecoveryDraft {
  generation?: string;
  fields: Partial<Record<DraftField, { request?: NoteWrite; base?: string; failed: boolean }>>;
  conflict?: 'changed' | 'missing';
}

export function TodoNotesDrawer({
  open,
  onClose,
  todos,
  failedTodoList,
  notes: storedNotes,
  generation,
  use24Hour,
  onChangeTodos,
  onChangeNotes,
}: TodoNotesDrawerProps) {
  const [tab, setTab] = useState<'todo' | 'notes'>('todo');
  const [newTodo, setNewTodo] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');
  const [drafts, setDrafts] = useState<Map<string, NoteDraft>>(() => new Map());
  const [recoveries, setRecoveries] = useState<RecoveryDraft[]>([]);
  const [recoveryError, setRecoveryError] = useState('');
  const [resolvingId, setResolvingId] = useState<string>();
  const [deletingId, setDeletingId] = useState<string>();
  const [copyFeedback, setCopyFeedback] = useState<{
    noteId: string;
    message: string;
    failed: boolean;
  } | null>(null);
  const [activeNoteId, setActiveNoteId] = useState<string>(
    storedNotes[0]?.id ?? '',
  );

  const { mounted, panelProps } = usePanelTransition(open);

  useEffect(() => {
    if (!open) return;
    let revision = 0;
    const refresh = async () => {
      const request = ++revision;
      try {
        const items = await loadRecoveryDrafts();
        if (request === revision) setRecoveries(items);
      } catch {
        if (request === revision) setRecoveryError('无法读取本地草稿，请重新打开便签');
      }
    };
    const unsubscribe = watchRecoveryDrafts(refresh);
    void refresh();
    return () => {
      revision++;
      unsubscribe();
    };
  }, [open]);

  const keepDraft = async (snapshot: RecoveryDraft) => {
    try {
      const result = await sendStorageTask({ task: { type: 'keepDraft', draft: snapshot } });
      if (result !== 'saved') throw new Error('Draft write failed');
      setRecoveryError('');
    } catch {
      setRecoveryError('本地草稿保存失败，请复制内容后再关闭页面');
    }
  };

  // A failed edit can become a conflict later, e.g. after importing a backup
  // in another tab. The worker never received a conflicting write in that case.
  useEffect(() => {
    for (const draft of drafts.values()) {
      if (draft.generation !== generation && !draft.conflict) {
        void keepDraft({ id: draft.id, note: draft.note });
        setDrafts(previous => {
          if (previous.get(draft.note.id) !== draft) return previous;
          return new Map(previous).set(draft.note.id, { ...draft, conflict: 'missing' });
        });
      }
    }
  }, [drafts, generation]);

  // Keep unsaved and failed edits available even after a storage refresh.
  const notes = storedNotes.map(note => {
    const draft = drafts.get(note.id);
    if (!draft) return note;
    // A backup may reuse a note ID. Never mix fields from different snapshots.
    if (draft.generation !== generation || draft.conflict === 'missing') return draft.note;
    return {
      ...note,
      title: draft.fields.title ? draft.note.title : note.title,
      content: draft.fields.content ? draft.note.content : note.content,
    };
  });
  for (const { note } of drafts.values()) {
    if (!notes.some(entry => entry.id === note.id)) notes.unshift(note);
  }
  const currentNote = notes.find(note => note.id === activeNoteId) ?? notes[0];
  // Pin the fallback after hydration or deletion before another tab can prepend a note.
  const selectedId = currentNote?.id ?? '';
  useLayoutEffect(() => {
    if (selectedId !== activeNoteId) setActiveNoteId(selectedId);
  }, [selectedId, activeNoteId]);
  if (!mounted) return null;

  const draft = currentNote && drafts.get(currentNote.id);
  const recovered = recoveries.filter(item => drafts.get(item.note.id)?.id !== item.id);
  const resolving = !!resolvingId && resolvingId === draft?.id;
  const deleting = !!currentNote && deletingId === currentNote.id;
  const conflict = draft && (draft.conflict !== undefined || draft.generation !== generation);
  const overwriteTarget = draft?.conflict === 'changed' && draft.generation === generation
    ? storedNotes.find(note => note.id === selectedId) : undefined;
  const draftHasFailure = draft && Object.values(draft.fields).every(field => field.failed);

  const handleAddTodo = (e: React.FormEvent) => {
    e.preventDefault();
    const text = newTodo.trim();
    if (!text) return;
    const todo = { id: uid('todo'), text, completed: false, createdAt: Date.now() };
    onChangeTodos({ type: 'addTodo', todo });
    setNewTodo('');
  };

  const toggleTodo = (item: TodoItem) => {
    onChangeTodos({ type: 'toggleTodo', id: item.id, completed: !item.completed });
  };

  const deleteTodo = (id: string) => {
    onChangeTodos({ type: 'deleteTodo', id });
  };

  const clearCompleted = () => {
    const ids = todos.filter(todo => todo.completed).map(todo => todo.id);
    onChangeTodos({ type: 'clearCompleted', ids });
  };

  const filteredTodos = todos.filter((t) => {
    if (filter === 'active') return !t.completed;
    if (filter === 'done') return t.completed;
    return true;
  });

  const completedCount = todos.filter((t) => t.completed).length;

  // Send every edit immediately. Only the worker can batch writes safely after
  // the tab closes. A response acknowledges just the fields it submitted.
  const saveNote = async (note: NoteItem, patch: NoteWrite['patch'], create = false) => {
    const { id } = note;
    const expected: NoteWrite['expected'] = {};
    const predecessor: NoteWrite['predecessor'] = {};
    for (const field of ['title', 'content'] as const) {
      if (patch[field] === undefined || create) continue;
      const prior = drafts.get(id)?.fields[field];
      // All keystrokes in an unsaved batch share the last acknowledged base.
      expected[field] = prior?.base ?? note[field];
      if (prior && !prior.failed) predecessor[field] = note[field];
    }
    const updatedAt = Date.now();
    const snapshot = { id: drafts.get(id)?.id ?? uid('draft'), note: { ...note, ...patch, updatedAt } };
    const request: NoteWrite = { type: 'saveNote', id, draft: snapshot, expected, predecessor, patch, create, updatedAt };
    const keys = Object.keys(patch) as DraftField[];
    if (create) keys.push('create');
    setDrafts(previous => {
      const fields = { ...previous.get(id)?.fields };
      for (const key of keys) {
        fields[key] = { request, failed: false, base: key === 'create' ? undefined : expected[key] };
      }
      return new Map(previous).set(id, { ...snapshot, generation, fields });
    });
    const result = await onChangeNotes(request);
    setDrafts(previous => {
      const current = previous.get(id);
      if (!current || current.id !== snapshot.id) return previous;
      const fields = { ...current.fields };
      const next = new Map(previous);
      let conflict = current.conflict;
      for (const key of keys) {
        const field = fields[key];
        if (!field) continue;
        if (field.request !== request) {
          if (result === 'saved' && key !== 'create' && field.request && !field.failed) {
            fields[key] = { ...field, base: patch[key] };
          }
          continue;
        }
        if (result === 'stale' || (result === 'missing' && !fields.create)) conflict = 'missing';
        if (result === 'conflict' && !conflict) conflict = 'changed';
        if (result === 'saved') delete fields[key];
        else fields[key] = { ...field, failed: true };
      }
      if (Object.keys(fields).length) next.set(id, { ...current, fields, conflict });
      else next.delete(id);
      return next;
    });
  };

  const createNote = () => {
    const fresh: NoteItem = {
      id: uid('note'), title: '未命名便签', content: '', updatedAt: Date.now(),
    };
    setActiveNoteId(fresh.id);
    void saveNote(fresh, { title: fresh.title, content: fresh.content }, true);
  };

  const updateNote = (note: NoteItem, field: 'title' | 'content', value: string) => {
    if (draft && conflict) {
      setCopyFeedback(null);
      const updated = { ...note, [field]: value, updatedAt: Date.now() };
      setDrafts(previous => new Map(previous).set(note.id, {
        ...draft, note: updated, fields: { ...draft.fields, [field]: { failed: true } },
      }));
      void keepDraft({ id: draft.id, note: updated });
      return;
    }
    void saveNote(note, { [field]: value });
  };

  const retryNote = (note: NoteItem) => {
    if (!draft || conflict) return;
    const patch: NoteWrite['patch'] = {};
    if (draft.fields.create?.failed || draft.fields.title?.failed) patch.title = note.title;
    if (draft.fields.create?.failed || draft.fields.content?.failed) patch.content = note.content;
    void saveNote(note, patch, draft.fields.create?.failed);
  };

  const copyCurrentNote = async (note: NoteItem) => {
    const text = [note.title, note.content]
      .filter((part) => part.length > 0)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopyFeedback({ noteId: note.id, message: '已复制到剪贴板', failed: false });
    } catch {
      setCopyFeedback({ noteId: note.id, message: '复制失败，请手动复制', failed: true });
    }
  };

  const discardLocalChanges = (id: string) => {
    setDrafts(previous => {
      const next = new Map(previous);
      next.delete(id);
      return next;
    });
    setCopyFeedback(null);
  };

  const resolveDraft = async (item: RecoveryDraft, action: 'new' | 'discard' | 'overwrite') => {
    if (resolvingId) return;
    const local = drafts.get(item.note.id);
    const ownDraft = local?.id === item.id;
    const source = ownDraft && currentNote?.id === item.note.id ? currentNote : item.note;
    const snapshot = { id: item.id, note: item.note };
    setResolvingId(item.id);
    setRecoveryError('');
    try {
      let result: SaveResult;
      const newId = 'note-' + item.id;
      if (action === 'discard') {
        result = await sendStorageTask({ task: { type: 'discardDraft', draft: snapshot } });
      } else {
        const create = action === 'new';
        const patch: NoteWrite['patch'] = {};
        for (const field of ['title', 'content'] as const) {
          if (create || local?.fields[field]?.failed) patch[field] = source[field];
        }
        result = await onChangeNotes({
          type: 'saveNote', id: create ? newId : source.id, create, patch, updatedAt: Date.now(),
          expected: create ? {} : overwriteTarget ?? {}, predecessor: {}, draft: snapshot, resolve: true,
        });
      }
      if (result === 'saved') {
        if (ownDraft) discardLocalChanges(source.id);
        if (action === 'new') setActiveNoteId(newId);
        setRecoveries(previous => previous.filter(entry => entry.id !== item.id));
      } else if (result === 'missing') {
        setRecoveryError('草稿或原便签已更新，请重新确认');
      } else if (result === 'conflict') {
        setRecoveryError('便签再次发生变化，请确认后重试');
      } else {
        setRecoveryError('处理失败，草稿仍保留，请重试');
      }
    } catch {
      setRecoveryError('处理失败，草稿仍保留，请重试');
    } finally {
      setResolvingId(undefined);
    }
  };

  const deleteNote = async (note: NoteItem) => {
    if (deletingId || conflict) return;
    const { id } = note;
    setDeletingId(id);
    // Failed fields conceal remote changes. Compare their last acknowledged
    // values rather than the newer snapshot hidden behind the draft.
    const expected = { ...note };
    for (const key of ['title', 'content'] as const) {
      const field = draft?.fields[key];
      if (field?.failed && field.base !== undefined) expected[key] = field.base;
    }
    const result = await onChangeNotes({ type: 'deleteNote', id, expected });
    if (result === 'saved') discardLocalChanges(id);
    setDeletingId(undefined);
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
              {recovered.length > 0 && <span className="text-amber-500">有草稿</span>}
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
            {failedTodoList}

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
                      onClick={() => toggleTodo(item)}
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
            {recoveryError && <p role="alert" className="mb-2 text-xs text-rose-500">{recoveryError}</p>}
            {recovered.length > 0 && (
              <section aria-label="待恢复的便签草稿" className="mb-3 max-h-44 shrink-0 overflow-y-auto rounded-xl bg-amber-500/10 p-2.5 text-xs thin-scroll">
                <p className="font-medium text-amber-700 dark:text-amber-300">本地有 {recovered.length} 条冲突草稿</p>
                {recovered.map(item => (
                  <details key={item.id} className="mt-2">
                    <summary className="cursor-pointer break-words">{item.note.title || '无标题'}</summary>
                    <p className="my-2 select-text whitespace-pre-wrap break-words">{item.note.content || '（空白便签）'}</p>
                    <div className="flex gap-3">
                      <button type="button" disabled={!!resolvingId} onClick={() => void resolveDraft(item, 'new')}
                        className="cursor-pointer font-medium hover:underline">另存为新便签</button>
                      <button type="button" disabled={!!resolvingId} onClick={() => void resolveDraft(item, 'discard')}
                        className="cursor-pointer text-rose-500 hover:underline">放弃草稿</button>
                    </div>
                  </details>
                ))}
              </section>
            )}
            {/* Note Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto thin-scroll pb-2">
              <button
                type="button"
                onClick={() => createNote()}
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
              <div key={JSON.stringify([generation, currentNote.id])} className="mt-2 flex flex-1 flex-col overflow-hidden rounded-xl border border-zinc-900/8 dark:border-white/8 bg-black/[0.02] dark:bg-white/[0.03] p-3">
                <div className="flex items-center justify-between gap-2 border-b border-zinc-900/8 dark:border-white/8 pb-2">
                  <input
                    type="text"
                    value={currentNote.title}
                    readOnly={deleting || resolving}
                    onChange={(e) =>
                      updateNote(currentNote, 'title', e.target.value)
                    }
                    placeholder="便签标题..."
                    className="flex-1 bg-transparent text-sm font-semibold text-zinc-900 dark:text-zinc-100 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void deleteNote(currentNote)}
                    disabled={!!deletingId}
                    hidden={conflict}
                    title="删除便签"
                    className="rounded-md p-1 text-zinc-400 hover:text-rose-500 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <textarea
                  value={currentNote.content}
                  readOnly={deleting || resolving}
                  onChange={(e) =>
                    updateNote(currentNote, 'content', e.target.value)
                  }
                  placeholder="写下你的想法..."
                  className="mt-2.5 flex-1 resize-none bg-transparent text-sm leading-relaxed text-zinc-700 dark:text-zinc-200 placeholder:text-zinc-400 focus:outline-none thin-scroll"
                />

                {draft && conflict && (
                  <div className="mt-2 rounded-xl border border-amber-500/25 bg-amber-500/10 p-2.5 text-[11px]">
                    <p className="leading-relaxed text-amber-700 dark:text-amber-300">
                      {overwriteTarget ? '其他页面已修改同一内容，当前页仍保留你的草稿。' : '原便签已删除或配置已替换，当前页仍保留你的修改。'}
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={!!resolvingId}
                        onClick={() => void resolveDraft(draft, 'new')}
                        className="rounded-lg bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 px-2 py-1 text-[11px] font-medium hover:opacity-90 cursor-pointer"
                      >
                        另存为新便签
                      </button>
                      {overwriteTarget && (
                        <button
                          type="button"
                          disabled={!!resolvingId}
                          onClick={() => void resolveDraft(draft, 'overwrite')}
                          className="rounded-lg border border-amber-500/30 px-2 py-1 text-[11px] hover:bg-amber-500/10 cursor-pointer"
                        >
                          覆盖冲突内容
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => void copyCurrentNote(currentNote)}
                        className="rounded-lg border border-zinc-900/10 dark:border-white/15 text-zinc-700 dark:text-zinc-200 px-2 py-1 text-[11px] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                      >
                        复制当前内容
                      </button>
                      <button
                        type="button"
                        disabled={!!resolvingId}
                        onClick={() => void resolveDraft(draft, 'discard')}
                        className="rounded-lg text-rose-500 px-2 py-1 text-[11px] hover:bg-rose-500/10 cursor-pointer"
                      >
                        放弃本地修改
                      </button>
                    </div>
                    {copyFeedback?.noteId === currentNote.id && (
                      <p
                        role="status"
                        className={`mt-2 ${
                          copyFeedback.failed
                            ? 'text-rose-500'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {copyFeedback.message}
                      </p>
                    )}
                  </div>
                )}

                <div className="mt-2 flex items-center justify-between text-[11px] text-zinc-400 dark:text-zinc-500">
                  <span>{currentNote.content.length} 字</span>
                  <span role="status">
                    {deleting ? '删除中…' : conflict ? (
                      <span className="text-amber-600 dark:text-amber-400">存在冲突</span>
                    ) : draftHasFailure ? (
                      <button
                        type="button"
                        className="cursor-pointer text-rose-500"
                        onClick={() => retryNote(currentNote)}
                      >
                        保存失败，点击重试
                      </button>
                    ) : draft ? '保存中…' : `已保存 · ${formatShortTime(currentNote.updatedAt, use24Hour)}`}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-zinc-400">
                <span>还没有便签</span>
                <button
                  type="button"
                  onClick={() => createNote()}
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
