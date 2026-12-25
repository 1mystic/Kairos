import { beforeEach, describe, expect, it, vi } from 'vitest';

const init = vi.fn();
vi.mock('firebase/app-check', () => ({
  initializeAppCheck: (...a: unknown[]) => init(...a),
  ReCaptchaV3Provider: class { constructor(public key: string) {} },
}));

const app = {} as never;
const load = async () => (await import('./appCheck')).initAppCheck;

describe('initAppCheck', () => {
  beforeEach(() => { init.mockReset(); vi.resetModules(); });

  it('stays off without a site key', async () => {
    expect((await load())(app, undefined, false)).toBe(false);
    expect((await load())(app, '', false)).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });
  it('stays off with emulators', async () => {
    expect((await load())(app, 'key', true)).toBe(false);
    expect(init).not.toHaveBeenCalled();
  });
  it('initialises once with auto refresh', async () => {
    const f = await load();
    expect(f(app, 'key', false)).toBe(true);
    expect(f(app, 'key', false)).toBe(true);
    expect(init).toHaveBeenCalledTimes(1);
    expect(init.mock.calls[0]![1]).toMatchObject({ isTokenAutoRefreshEnabled: true });
  });
  it('swallows a throw', async () => {
    init.mockImplementation(() => { throw new Error('boom'); });
    expect((await load())(app, 'key', false)).toBe(false);
  });
});
