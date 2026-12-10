import { useEffect, useRef } from 'react';
import { moveMallItem } from 'services/MallOrderService';

type Drag = {
  id: string;
  pointer: number;
  x: number;
  y: number;
  card: HTMLButtonElement;
  target?: HTMLElement;
};

function clearDrag(drag?: Drag) {
  if (!drag) return;
  drag.card.style.removeProperty('--mall-drag-offset');
  delete drag.card.dataset.mallDragging;
  if (drag.target) delete drag.target.dataset.mallDropTarget;
}

export default function useMallReorder(scope: string, items: string[], onChange?: (scope: string, order: string[]) => void) {
  const start = useRef<Drag>();
  const suppressClick = useRef(false);
  const enabled = Boolean(onChange);

  useEffect(() => () => {
    clearDrag(start.current);
    start.current = undefined;
  }, [scope, enabled]);

  const commit = (id: string, target: string) => {
    const next = moveMallItem(items, id, target);
    if (next !== items) onChange?.(scope, next);
  };

  function updateDrag(drag: Drag, x: number, y: number) {
    drag.card.dataset.mallDragging = 'true';
    drag.card.style.setProperty('--mall-drag-offset', `${x - drag.x}px ${y - drag.y}px`);
    const candidate = document.elementFromPoint?.(x, y)?.closest<HTMLElement>('[data-mall-reorder-id]');
    const target = candidate !== drag.card && items.includes(candidate?.dataset.mallReorderId) ? candidate : undefined;
    if (target === drag.target) return;
    if (drag.target) delete drag.target.dataset.mallDropTarget;
    if (target) target.dataset.mallDropTarget = 'true';
    drag.target = target;
  }

  function finish(pointer: number, release?: { x: number; y: number }) {
    const drag = start.current;
    if (!drag || drag.pointer !== pointer) return;
    const moved = drag.card.dataset.mallDragging === 'true';
    if (moved && release) updateDrag(drag, release.x, release.y);
    const target = drag.target?.dataset.mallReorderId;
    clearDrag(drag);
    start.current = undefined;
    if (moved && release) {
      suppressClick.current = true;
      if (target) commit(drag.id, target);
    }
  }

  return (id: string): React.ButtonHTMLAttributes<HTMLButtonElement> => onChange ? {
    'aria-keyshortcuts': 'Alt+ArrowUp Alt+ArrowDown',
    ...{ 'data-mall-reorder-id': id },
    onPointerDown: event => {
      if (event.button !== 0 || !event.isPrimary || start.current) return;
      suppressClick.current = false;
      start.current = { id, pointer: event.pointerId, x: event.clientX, y: event.clientY, card: event.currentTarget };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: event => {
      const drag = start.current;
      if (!drag || drag.pointer !== event.pointerId) return;
      if (drag.card.dataset.mallDragging || Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 8) {
        updateDrag(drag, event.clientX, event.clientY);
      }
    },
    onPointerUp: event => finish(event.pointerId, { x: event.clientX, y: event.clientY }),
    onPointerCancel: event => finish(event.pointerId),
    onLostPointerCapture: event => finish(event.pointerId),
    onClickCapture: event => {
      if (suppressClick.current && event.detail > 0) {
        event.preventDefault();
        event.stopPropagation();
        suppressClick.current = false;
      }
    },
    onKeyDown: event => {
      suppressClick.current = false;
      if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      const target = items[items.indexOf(id) + (event.key === 'ArrowUp' ? -1 : 1)];
      if (target) commit(id, target);
    },
  } : {};
}
