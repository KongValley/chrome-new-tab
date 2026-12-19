import type { TodoItem } from '../types';

interface FailedTodosProps {
  todos: TodoItem[];
  onRetry: (todo: TodoItem) => void;
  onDiscard: (id: string) => void;
}

export function FailedTodos({ todos, onRetry, onDiscard }: FailedTodosProps) {
  return (
    <div className="mt-2 max-h-36 overflow-y-auto thin-scroll rounded-xl bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-200">
      <p role="status">{todos.length} 条待办保存失败</p>
      <ul aria-label="保存失败的待办">
        {todos.map(todo => (
          <li key={todo.id} className="mt-1.5 flex items-start gap-2">
            <span className="min-w-0 flex-1 break-words select-text">{todo.text}</span>
            <button type="button" className="shrink-0 cursor-pointer font-medium hover:underline" onClick={() => onRetry(todo)}>
              重试
            </button>
            <button type="button" className="shrink-0 cursor-pointer hover:underline" onClick={() => onDiscard(todo.id)}>
              放弃
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
