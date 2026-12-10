import { fireEvent, render, screen } from '@testing-library/react';
import useMallReorder from './useMallReorder';

it('moves the card with the pointer, marks the destination and drops without opening the card', () => {
  const change = jest.fn();
  const open = jest.fn();
  function Cards() {
    const reorder = useMallReorder('generals', ['one', 'middle', 'two'], change);
    return <><button {...reorder('one')} onClick={open}>Uno</button><button {...reorder('middle')}>En medio</button><button {...reorder('two')}>Dos</button></>;
  }

  render(<Cards />);
  const card = screen.getByRole('button', { name: 'Uno' });
  const target = screen.getByRole('button', { name: 'Dos' });
  const originalHitTest = document.elementFromPoint;
  document.elementFromPoint = () => target;
  const pointer = (type: string, x: number, y: number) => {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
    Object.defineProperties(event, { isPrimary: { value: true }, pointerId: { value: 1 } });
    fireEvent(card, event);
  };

  try {
    pointer('pointerdown', 10, 20);
    pointer('pointermove', 45, 65);
    expect(card.style.getPropertyValue('--mall-drag-offset')).toBe('35px 45px');
    expect(target.getAttribute('data-mall-drop-target')).toBe('true');
    pointer('pointerup', 45, 65);
    fireEvent.click(card, { detail: 1 });
    expect(change).toHaveBeenCalledWith('generals', ['two', 'middle', 'one']);
    expect(open).not.toHaveBeenCalled();
    expect(card.style.getPropertyValue('--mall-drag-offset')).toBe('');
    expect(target.hasAttribute('data-mall-drop-target')).toBe(false);
    pointer('pointerdown', 10, 20);
    pointer('pointerup', 10, 20);
    fireEvent.click(card, { detail: 1 });
    expect(open).toHaveBeenCalledTimes(1);
  } finally {
    document.elementFromPoint = originalHitTest;
  }
});
