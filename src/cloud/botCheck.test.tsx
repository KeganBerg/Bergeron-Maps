import { act, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

/** A fake Turnstile that hands out a numbered token each time it is rendered or reset. */
function fakeTurnstile() {
  let n = 0;
  let give: (t: string) => void = () => {};
  const api = {
    render: vi.fn((_el: HTMLElement, o: { callback: (t: string) => void }) => {
      give = o.callback;
      return 'w1';
    }),
    reset: vi.fn(),
    remove: vi.fn(),
    solve: () => give(`token-${++n}`),
  };
  window.turnstile = api;
  return api;
}

async function load(siteKey: string) {
  vi.resetModules();
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', siteKey);
  return import('./botCheck');
}

afterEach(() => {
  vi.unstubAllEnvs();
  delete window.turnstile;
});

describe('sign-in bot check', () => {
  it('is off without a site key: no widget, no token', async () => {
    const api = fakeTurnstile();
    const { useBotCheck } = await load('');
    let check!: ReturnType<typeof useBotCheck>;
    function Box() {
      check = useBotCheck(true);
      return <div ref={check.box} />;
    }
    render(<Box />);
    expect(api.render).not.toHaveBeenCalled();
    expect(await check.token()).toBeUndefined();
  });

  it('waits for the token, uses it once, then starts a fresh check', async () => {
    const api = fakeTurnstile();
    const { useBotCheck } = await load('0x4AAAAAAA-test');
    let check!: ReturnType<typeof useBotCheck>;
    function Box() {
      check = useBotCheck(true);
      return <div ref={check.box} />;
    }
    const view = render(<Box />);
    await act(async () => {});
    expect(api.render).toHaveBeenCalledWith(
      expect.any(HTMLElement),
      expect.objectContaining({ sitekey: '0x4AAAAAAA-test' }),
    );
    // Pressed before Turnstile decided: the press waits for it.
    const first = check.token();
    api.solve();
    expect(await first).toBe('token-1');
    expect(api.reset).toHaveBeenCalledWith('w1');
    api.solve();
    expect(await check.token()).toBe('token-2');
    view.unmount();
    expect(api.remove).toHaveBeenCalledWith('w1');
  });
});
