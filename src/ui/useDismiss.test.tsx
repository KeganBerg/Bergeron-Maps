import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { useDismiss } from './useDismiss';

function Menu() {
  const [open, setOpen] = useState(false);
  const wrap = useDismiss<HTMLDivElement>(open, () => setOpen(false));
  return (
    <div>
      <div ref={wrap}>
        <button onClick={() => setOpen((o) => !o)}>Toggle</button>
        {open && <div role="menu">Inside</div>}
      </div>
      <p>Elsewhere</p>
    </div>
  );
}

afterEach(cleanup);

describe('useDismiss', () => {
  it('closes on a press outside, and not on a press inside', () => {
    render(<Menu />);
    fireEvent.click(screen.getByText('Toggle'));
    act(() => void fireEvent.pointerDown(screen.getByRole('menu')));
    expect(screen.queryByRole('menu')).not.toBeNull();
    act(() => void fireEvent.pointerDown(screen.getByText('Elsewhere')));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on Escape', () => {
    render(<Menu />);
    fireEvent.click(screen.getByText('Toggle'));
    act(() => void fireEvent.keyDown(window, { key: 'Escape' }));
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('lets the button close it again instead of reopening it', () => {
    render(<Menu />);
    const toggle = screen.getByText('Toggle');
    fireEvent.click(toggle);
    fireEvent.pointerDown(toggle);
    fireEvent.click(toggle);
    expect(screen.queryByRole('menu')).toBeNull();
  });
});
