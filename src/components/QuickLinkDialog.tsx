import { useLayoutEffect, useRef, type DragEvent, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface QuickLinkDialogProps {
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeDisabled?: boolean;
  notice?: string;
  onRename?: () => void;
  collapsed?: boolean;
  closing?: boolean;
  onDragOutside?: () => void;
  origin?: HTMLElement | null;
}

const OPEN_MS = 270;
const CLOSE_MS = 185;
const REST = 'translate3d(0, 0, 0) scale(1)';

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function originTransform(origin: HTMLElement | null, panel: HTMLElement) {
  const panelRect = panel.getBoundingClientRect();
  const originRect = origin?.isConnected ? origin.getBoundingClientRect() : null;
  if (!panelRect.width || !panelRect.height || !originRect?.width || !originRect.height) {
    return 'translateY(8px) scale(0.94)';
  }
  const dx = originRect.left + originRect.width / 2 - (panelRect.left + panelRect.width / 2);
  const dy = originRect.top + originRect.height / 2 - (panelRect.top + panelRect.height / 2);
  const ratio = Math.min(originRect.width / panelRect.width, originRect.height / panelRect.height);
  const scale = Math.min(0.88, Math.max(0.3, ratio));
  return `translate3d(${dx}px, ${dy}px, 0) scale(${scale})`;
}

export function QuickLinkDialog({
  title, children, onClose, closeDisabled = false, notice, onRename, collapsed, closing, onDragOutside, origin = null,
}: QuickLinkDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropClick = useRef(false);
  const closingRef = useRef(false);
  const animationsRef = useRef<Animation[]>([]);
  const folderStyle = Boolean(onRename);

  const cancelAnimations = () => {
    for (const animation of animationsRef.current) {
      animation.onfinish = null;
      animation.cancel();
    }
    animationsRef.current = [];
  };

  const resetDialog = () => {
    cancelAnimations();
    closingRef.current = false;
    if (panelRef.current) panelRef.current.inert = false;
    ref.current?.close();
  };

  const close = () => {
    const dialog = ref.current;
    const panel = panelRef.current;
    if (!dialog?.open || closingRef.current) return;
    closingRef.current = true;
    if (panel) panel.inert = true;

    const finish = () => {
      if (!closingRef.current) return;
      resetDialog();
      onClose();
    };
    if (!panel || reducedMotion()) return finish();

    const [opening] = animationsRef.current;
    if (opening?.playState === 'running') {
      animationsRef.current.forEach((animation) => animation.reverse());
      opening.onfinish = finish;
      return;
    }

    cancelAnimations();
    const panelAnimation = panel.animate([
      { opacity: 1, transform: REST },
      { opacity: 0, transform: originTransform(origin, panel) },
    ], { duration: CLOSE_MS, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'both' });
    const backdropAnimation = dialog.animate([
      { opacity: 1 }, { opacity: 0 },
    ], { duration: CLOSE_MS, easing: 'ease-out', fill: 'both', pseudoElement: '::backdrop' });
    panelAnimation.onfinish = finish;
    animationsRef.current = [panelAnimation, backdropAnimation];
  };

  useLayoutEffect(() => {
    const dialog = ref.current;
    const panel = panelRef.current;
    if (!dialog) return;
    let pulse: Animation | undefined;

    if (!folderStyle) {
      if (!dialog.open) dialog.showModal();
      dialog.querySelector('input')?.focus();
    } else if (!collapsed) {
      resetDialog();
      dialog.showModal();
      if (panel && !reducedMotion()) {
        const panelAnimation = panel.animate([
          { opacity: 0, transform: originTransform(origin, panel) },
          { opacity: 1, transform: REST },
        ], { duration: OPEN_MS, easing: 'cubic-bezier(0.2, 0.82, 0.28, 1)', fill: 'both' });
        const backdropAnimation = dialog.animate([
          { opacity: 0 }, { opacity: 1 },
        ], { duration: OPEN_MS, easing: 'ease-out', fill: 'both', pseudoElement: '::backdrop' });
        animationsRef.current = [panelAnimation, backdropAnimation];
      }
    } else {
      // Close the top-layer modal now; children stay mounted for the browser's dragend.
      resetDialog();
      if (origin?.isConnected && !reducedMotion()) {
        pulse = origin.animate([
          { scale: '1' }, { scale: '1.035', offset: 0.4 }, { scale: '1' },
        ], { duration: 220, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' });
      }
    }

    return () => {
      pulse?.cancel();
      resetDialog();
    };
  }, [collapsed, folderStyle, origin]);

  useLayoutEffect(() => {
    if (closing) close();
  }, [closing]);

  const requestClose = () => {
    if (closeDisabled) return;
    if (folderStyle) close();
    else onClose();
  };

  const handleBackdropDrag = (event: DragEvent<HTMLDialogElement>) => {
    if (closeDisabled || !onDragOutside || event.target !== event.currentTarget) return;
    event.preventDefault();
    resetDialog();
    onDragOutside();
  };

  return (
    <dialog
      ref={ref}
      aria-label={title}
      aria-busy={closeDisabled || undefined}
      closedby={closeDisabled ? 'none' : undefined}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
      // A drag between the panel and backdrop can also target the dialog on click.
      onPointerDownCapture={(event) => {
        backdropClick.current = event.target === event.currentTarget;
      }}
      onPointerUpCapture={(event) => {
        if (event.target !== event.currentTarget) backdropClick.current = false;
      }}
      onClick={(event) => {
        if (backdropClick.current && event.target === event.currentTarget) requestClose();
        backdropClick.current = false;
      }}
      onKeyDown={(event) => event.stopPropagation()}
      onDragEnter={handleBackdropDrag}
      onDragOver={handleBackdropDrag}
      className={folderStyle
        ? 'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-[22rem] overflow-visible rounded-[2rem] bg-transparent p-0 backdrop:bg-black/30 backdrop:backdrop-blur-md'
        : 'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-sm overflow-visible rounded-2xl bg-transparent backdrop:bg-black/30 backdrop:backdrop-blur-sm'}
    >
      {folderStyle ? (
        <div ref={panelRef} className="relative flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-[2rem] border border-white/60 bg-white/75 text-zinc-900 shadow-2xl shadow-zinc-950/25 backdrop-blur-2xl backdrop-saturate-150 dark:border-white/10 dark:bg-zinc-900/65 dark:text-zinc-100 dark:shadow-black/60">
          <div className="relative flex shrink-0 items-center justify-center px-12 pt-4 pb-1.5">
            <button type="button" onClick={onRename} disabled={closeDisabled} aria-label="重命名文件夹" title="重命名文件夹"
              className="min-w-0 max-w-full cursor-pointer truncate rounded-full px-2.5 py-1 text-base font-semibold tracking-tight transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/50 disabled:cursor-not-allowed disabled:opacity-50 dark:hover:bg-white/10">
              {title}</button>
            <button type="button" onClick={requestClose} disabled={closeDisabled} aria-label="关闭"
              className="absolute top-3 right-3 flex size-7 cursor-pointer items-center justify-center rounded-full bg-black/[0.06] text-zinc-500 transition-colors hover:bg-black/10 hover:text-zinc-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-white/10 dark:text-zinc-300 dark:hover:bg-white/15 dark:hover:text-zinc-100">
              <X className="size-3.5" /></button>
          </div>
          {children}
        </div>
      ) : (
        <div className="glass-panel animate-fade-scale flex max-h-[calc(100dvh-2rem)] flex-col overflow-hidden rounded-2xl text-zinc-900 dark:text-zinc-100">
          <div className="flex shrink-0 items-center gap-2 px-5 pt-5 pb-4">
            <h3 className="min-w-0 flex-1 truncate text-sm font-semibold" title={title}>{title}</h3>
            <button type="button" onClick={requestClose} disabled={closeDisabled} aria-label="关闭"
              className="disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-black/5 hover:text-zinc-700 dark:hover:bg-white/10 dark:hover:text-zinc-200">
              <X className="size-4" /></button>
          </div>
          {children}
        </div>
      )}
      {notice && (
        <div
          role="alert"
          aria-atomic="true"
          className="pointer-events-none fixed bottom-6 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-rose-600 px-4 py-2 text-xs font-medium text-white shadow-lg"
        >
          {notice}
        </div>
      )}
    </dialog>
  );
}
