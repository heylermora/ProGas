import { useEffect, useLayoutEffect, useRef } from 'react';
import { swapMallItems } from 'services/MallOrderService';

type Drag = {
  id: string;
  pointer: number;
  x: number;
  y: number;
  card: HTMLButtonElement;
  target?: HTMLElement;
  touch: boolean;
  scrollHost: Element | null;
  scrollTop: number;
  frame?: number;
  point?: { x: number; y: number };
};

function scrollContainer(card: HTMLElement) {
  for (let node = card.parentElement; node; node = node.parentElement) {
    if (node.scrollHeight > node.clientHeight && /auto|scroll/.test(getComputedStyle(node).overflowY)) return node;
  }
  return document.scrollingElement;
}

function clearDrag(drag?: Drag) {
  if (!drag) return;
  if (drag.frame !== undefined) cancelAnimationFrame(drag.frame);
  drag.card.style.removeProperty('--mall-drag-offset');
  delete drag.card.dataset.mallDragging;
  if (drag.target) delete drag.target.dataset.mallDropTarget;
}

export default function useMallReorder(scope: string, items: string[], onChange?: (scope: string, order: string[]) => void) {
  const start = useRef<Drag>();
  const suppressClick = useRef<'pointer' | 'touch'>();
  const enabled = Boolean(onChange);
  const positions = useRef<Map<HTMLElement, DOMRect>>();
  const animations = useRef(new Map<HTMLElement, Animation>());

  useLayoutEffect(() => {
    const previous = positions.current;
    positions.current = undefined;
    if (!previous || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const running = animations.current;
    for (const [card, startRect] of previous) {
      running.get(card)?.cancel();
      const endRect = card.getBoundingClientRect();
      if (!endRect.width || !endRect.height || !card.animate) continue;
      const x = startRect.left - endRect.left;
      const y = startRect.top - endRect.top;
      if (Math.abs(x) < 1 && Math.abs(y) < 1) continue;
      const animation = card.animate([
        { translate: `${x}px ${y}px` },
        { translate: '0px 0px' },
      ], { duration: 170, easing: 'cubic-bezier(.2,.7,.3,1)' });
      running.set(card, animation);
      const forget = () => { if (running.get(card) === animation) running.delete(card); };
      animation.onfinish = forget;
      animation.oncancel = forget;
    }
  });

  useEffect(() => () => {
    clearDrag(start.current);
    start.current = undefined;
    positions.current = undefined;
    animations.current.forEach(animation => animation.cancel());
    animations.current.clear();
  }, [scope, enabled]);

  const commit = (id: string, target: string, source: HTMLButtonElement, releaseRect?: DOMRect) => {
    const next = swapMallItems(items, id, target);
    if (next === items || !onChange) return;
    const map = source.closest('[role="region"]') || source.parentElement;
    const snapshot = new Map<HTMLElement, DOMRect>();
    map?.querySelectorAll<HTMLElement>('button[data-mall-reorder-id][aria-keyshortcuts]').forEach(card => {
      if (card !== source && card.dataset.mallReorderId !== target) return;
      const rect = card === source && releaseRect ? releaseRect : card.getBoundingClientRect();
      if (rect.width && rect.height) snapshot.set(card, rect);
    });
    positions.current = snapshot;
    onChange(scope, next);
  };

  function updateDrag(drag: Drag, x: number, y: number) {
    drag.card.dataset.mallDragging = 'true';
    const scrollOffset = (drag.scrollHost?.scrollTop || 0) - drag.scrollTop;
    drag.card.style.setProperty('--mall-drag-offset', `${x - drag.x}px ${y - drag.y + scrollOffset}px`);
    const candidate = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-mall-reorder-id]');
    const target = candidate !== drag.card && items.includes(candidate?.dataset.mallReorderId) ? candidate : undefined;
    if (target === drag.target) return;
    if (drag.target) delete drag.target.dataset.mallDropTarget;
    if (target) target.dataset.mallDropTarget = 'true';
    drag.target = target;
  }

  function scrollDuringTouchDrag(drag: Drag) {
    if (!drag.touch || !drag.scrollHost || drag.frame !== undefined) return;
    const host = drag.scrollHost;
    const bounds = host === document.scrollingElement ? { top: 0, bottom: window.innerHeight } : host.getBoundingClientRect();
    const topEdge = Math.max(0, bounds.top) + 140;
    const bottomEdge = Math.min(window.innerHeight, bounds.bottom) - 64;
    const tick = () => {
      if (start.current !== drag || !drag.point) return;
      const { x, y } = drag.point;
      const speed = y < topEdge ? -Math.min(12, (topEdge - y) / 5)
        : y > bottomEdge ? Math.min(12, (y - bottomEdge) / 4) : 0;
      const before = host.scrollTop;
      if (speed) host.scrollTop += speed;
      if (host.scrollTop !== before) updateDrag(drag, x, y);
      drag.frame = requestAnimationFrame(tick);
    };
    drag.frame = requestAnimationFrame(tick);
  }

  function finish(pointer: number, release?: { x: number; y: number }) {
    const drag = start.current;
    if (!drag || drag.pointer !== pointer) return;
    const moved = drag.card.dataset.mallDragging === 'true';
    if (moved && release) updateDrag(drag, release.x, release.y);
    const target = drag.target?.dataset.mallReorderId;
    const releaseRect = target ? drag.card.getBoundingClientRect() : undefined;
    clearDrag(drag);
    start.current = undefined;
    if (moved && release) {
      suppressClick.current = drag.touch ? 'touch' : 'pointer';
      if (target) commit(drag.id, target, drag.card, releaseRect);
    }
  }

  return (id: string): React.ButtonHTMLAttributes<HTMLButtonElement> => onChange ? {
    'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
    ...{ 'data-mall-reorder-id': id },
    onPointerDown: event => {
      if (event.button !== 0 || !event.isPrimary || start.current) return;
      suppressClick.current = undefined;
      animations.current.get(event.currentTarget)?.cancel();
      const touch = event.pointerType === 'touch';
      const scrollHost = touch ? scrollContainer(event.currentTarget) : null;
      start.current = {
        id, pointer: event.pointerId, x: event.clientX, y: event.clientY, card: event.currentTarget,
        touch, scrollHost, scrollTop: scrollHost?.scrollTop || 0,
      };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: event => {
      const drag = start.current;
      if (!drag || drag.pointer !== event.pointerId) return;
      if (drag.card.dataset.mallDragging || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
        drag.point = { x: event.clientX, y: event.clientY };
        updateDrag(drag, event.clientX, event.clientY);
        scrollDuringTouchDrag(drag);
      }
    },
    onPointerUp: event => finish(event.pointerId, { x: event.clientX, y: event.clientY }),
    onPointerCancel: event => finish(event.pointerId),
    onLostPointerCapture: event => finish(event.pointerId),
    onClickCapture: event => {
      if (suppressClick.current === 'touch' || (suppressClick.current && event.detail > 0)) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = undefined;
      }
    },
    onKeyDown: event => {
      suppressClick.current = undefined;
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const target = items[items.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1)];
      if (target) commit(id, target, event.currentTarget);
    },
  } : {};
}
