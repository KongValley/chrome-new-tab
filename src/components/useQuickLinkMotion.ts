import { useLayoutEffect, useRef } from 'react';
import { dropOnHome, isFolder, reorder } from '../lib/quickLinks';
import type { QuickLinkItem } from '../types';

export interface DropTarget {
  id: string;
  position: 'before' | 'center' | 'after';
}

function previewOrder(items: QuickLinkItem[], sourceId?: string, drop?: DropTarget) {
  if (!sourceId || !drop || sourceId === drop.id) return items;
  if (drop.position !== 'center') return dropOnHome(items, sourceId, drop.id, drop.position);
  const source = items.find((item) => item.id === sourceId);
  return source && isFolder(source) ? reorder(items, sourceId, drop.id) : items;
}

interface Slot {
  x: number;
  y: number;
  dx: number;
  dy: number;
  count: number;
  motion?: Animation;
}

function currentOffset(face: HTMLElement, last?: Slot) {
  if (last?.motion?.playState === 'running') {
    const transform = getComputedStyle(face).transform;
    const matrix = new DOMMatrix(transform === 'none' ? undefined : transform);
    return { dx: matrix.m41, dy: matrix.m42 };
  }
  return { dx: last?.dx ?? 0, dy: last?.dy ?? 0 };
}

// Keep drag hit areas stationary. Only move the visible cards, including across rows.
export function useQuickLinkMotion(
  items: QuickLinkItem[] | undefined,
  sourceId: string | undefined,
  drop: DropTarget | undefined,
  insideFolder = false,
) {
  const ref = useRef<HTMLDivElement>(null);
  const previous = useRef(new Map<string, Slot>());
  const previousSize = useRef({ grid: 0, card: 0 });
  const folderVisible = insideFolder && !!items;

  // CSS animations on individual slots restart when React reorders their DOM nodes.
  useLayoutEffect(() => {
    const grid = ref.current;
    if (!folderVisible || !grid || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const animations = Array.from(grid.children, (slot, index) => slot.animate([
      { opacity: 0, transform: 'translateY(8px) scale(0.88)' },
      { opacity: 1, transform: 'none' },
    ], {
      duration: 220, delay: 45 + Math.min(2, Math.floor(index / 3)) * 30,
      easing: 'cubic-bezier(.2, .85, .3, 1)', fill: 'backwards',
    }));
    return () => animations.forEach(animation => animation.cancel());
  }, [folderVisible]);

  useLayoutEffect(() => {
    const grid = ref.current;
    if (!grid || !items) {
      previous.current.clear();
      return;
    }

    const order = insideFolder && sourceId && drop
      ? reorder(items, sourceId, drop.id)
      : previewOrder(items, sourceId, drop);
    const indices = new Map(order.map((item, index) => [item.id, index]));
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const next = new Map<string, Slot>();
    // Batch layout reads before applying transforms. Keep fractional widths on wrapped rows.
    const gridRect = grid.getBoundingClientRect();
    // Resizing or changing the column count can reflow cards between drags.
    const cardWidth = grid.firstElementChild?.clientWidth ?? 0;
    if (previousSize.current.grid !== grid.clientWidth || previousSize.current.card !== cardWidth) {
      previous.current.forEach((slot) => slot.motion?.cancel());
      previous.current.clear();
      previousSize.current = { grid: grid.clientWidth, card: cardWidth };
    }
    const cards = items.map((item, index) => {
      const slot = grid.children[index] as HTMLElement;
      const face = slot.firstElementChild as HTMLElement;
      const last = previous.current.get(item.id);
      const offset = currentOffset(face, last);
      const rect = slot.getBoundingClientRect();
      const x = insideFolder ? slot.offsetLeft : rect.x - gridRect.x;
      const y = insideFolder ? slot.offsetTop : rect.y - gridRect.y;
      return { face, item, last, offset, x, y };
    });

    cards.forEach(({ face, item, last, offset, x, y }) => {
      const destination = cards[indices.get(item.id)!];
      const count = isFolder(item) ? item.children.length : -1;
      const dx = destination.x - x;
      const dy = destination.y - y;
      const current: Slot = { x, y, dx, dy, count };
      next.set(item.id, current);
      if (last && last.x === x && last.y === y && last.dx === dx && last.dy === dy && last.count === count) {
        current.motion = last.motion;
        return;
      }
      last?.motion?.cancel();
      const end = dx || dy ? `translate(${dx}px, ${dy}px)` : '';
      face.style.transform = end;
      if (reduced || !previous.current.size) return;
      const fromX = last ? last.x + offset.dx - x : dx;
      const fromY = last ? last.y + offset.dy - y : dy;
      const pop = !last || last.count !== count;
      if (!pop && fromX === dx && fromY === dy) return;
      current.motion = face.animate([
        { transform: `translate(${fromX}px, ${fromY}px) scale(${pop ? 0.88 : 1})` },
        { transform: end || 'none' },
      ], { duration: pop ? 290 : 215, easing: pop ? 'cubic-bezier(.2,1.5,.4,1)' : 'cubic-bezier(.2,.8,.25,1)' });
    });
    previous.current = next;
  }, [items, sourceId, drop, insideFolder]);

  return ref;
}
