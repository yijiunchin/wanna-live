// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { radioKeys } from './a11y';

function Group({ disabled = '' }: { disabled?: string }) {
  const [v, setV] = useState('b');
  return (
    <div role="radiogroup" aria-label="g" onKeyDown={radioKeys}>
      {['a', 'b', 'c', 'd'].map((x) => (
        // biome-ignore lint/a11y/useSemanticElements: testing the styled ARIA radio group helper
        <button key={x} type="button" role="radio" aria-checked={v === x} disabled={x === disabled} onClick={() => setV(x)}>
          {x}
        </button>
      ))}
    </div>
  );
}

const checked = () => screen.getAllByRole('radio').find((r) => r.getAttribute('aria-checked') === 'true')!.textContent;
const press = (key: string) => fireEvent.keyDown(document.activeElement ?? screen.getByRole('radiogroup'), { key });

afterEach(cleanup);

describe('radioKeys', () => {
  it('方向鍵移動並選取，到頭繞回；Home、End 跳到兩端', () => {
    render(<Group />);
    screen.getByText('b').focus();
    press('ArrowRight');
    expect(checked()).toBe('c');
    expect(document.activeElement!.textContent).toBe('c');
    press('ArrowDown');
    press('ArrowDown');
    expect(checked()).toBe('a');
    press('ArrowLeft');
    expect(checked()).toBe('d');
    press('ArrowUp');
    expect(checked()).toBe('c');
    press('Home');
    expect(checked()).toBe('a');
    press('End');
    expect(checked()).toBe('d');
  });

  it('跳過停用的選項；其他按鍵不處理', () => {
    render(<Group disabled="c" />);
    screen.getByText('b').focus();
    press('ArrowRight');
    expect(checked()).toBe('d');
    const ev = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
    document.activeElement!.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(checked()).toBe('d');
  });

  it('焦點不在選項上時，往後選第一個、往前選最後一個；沒有選項就不動作', () => {
    render(<Group />);
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' });
    expect(checked()).toBe('a');
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowLeft' });
    expect(checked()).toBe('d');
    cleanup();
    render(
      <div role="radiogroup" aria-label="empty" onKeyDown={radioKeys} />,
    );
    expect(fireEvent.keyDown(screen.getByRole('radiogroup'), { key: 'ArrowRight' })).toBe(true);
  });
});
