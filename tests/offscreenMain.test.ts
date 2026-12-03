import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type OffscreenListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | void;

async function setupOffscreenListener() {
  vi.resetModules();
  let listener: OffscreenListener | null = null;

  vi.stubGlobal('chrome', {
    runtime: {
      onMessage: {
        addListener: vi.fn((fn: OffscreenListener) => {
          listener = fn;
        }),
      },
    },
  });

  await import('../src/offscreen/main');

  return {
    getListener: () => listener,
    dispatch: (msg: unknown) =>
      new Promise<{ asyncReturned: boolean | void; response?: unknown }>((resolve) => {
        if (!listener) throw new Error('Offscreen listener not registered');
        let resolved = false;
        const asyncReturned = listener(
          msg,
          {} as chrome.runtime.MessageSender,
          (res) => {
            if (!resolved) {
              resolved = true;
              resolve({ asyncReturned: true, response: res });
            }
          },
        );
        if (!asyncReturned && !resolved) {
          resolve({ asyncReturned });
        }
      }),
  };
}

describe('offscreen/main', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('ignores non-offscreen messages and returns XHR HTML on primary path', async () => {
    class MockXhrSuccess {
      responseType = '';
      timeout = 0;
      status = 0;
      responseText = '<script>addRow("a.md","a.md",0,10,"10 B","");</script>';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      open() {}
      send() {
        this.onload?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXhrSuccess);

    const { dispatch } = await setupOffscreenListener();

    const ignored = await dispatch({ type: 'LIST_DIRECTORY', dirUrl: 'file:///docs/' });
    expect(ignored.asyncReturned).toBe(false);

    const res = await dispatch({
      target: 'offscreen',
      type: 'OFFSCREEN_FETCH_DIR',
      dirUrl: 'file:///docs/',
    });
    expect(res.response).toEqual({
      ok: true,
      html: '<script>addRow("a.md","a.md",0,10,"10 B","");</script>',
    });
  });

  it('falls back to fetch when XHR fails and reports combined error if both fail', async () => {
    class MockXhrFail {
      responseType = '';
      timeout = 0;
      status = 0;
      responseText = '';
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      ontimeout: (() => void) | null = null;
      open() {}
      send() {
        this.onerror?.();
      }
    }
    vi.stubGlobal('XMLHttpRequest', MockXhrFail);
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: true,
        status: 0,
        text: async () => '<html><body><a href="sub/">sub</a></body></html>',
      })),
    );

    const { dispatch } = await setupOffscreenListener();

    const recovered = await dispatch({
      target: 'offscreen',
      type: 'OFFSCREEN_FETCH_DIR',
      dirUrl: 'file:///docs/',
    });
    expect(recovered.response).toEqual({
      ok: true,
      html: '<html><body><a href="sub/">sub</a></body></html>',
    });

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({
        ok: false,
        status: 404,
        text: async () => '',
      })),
    );
    const failed = await dispatch({
      target: 'offscreen',
      type: 'OFFSCREEN_FETCH_DIR',
      dirUrl: 'file:///missing/',
    });
    expect(failed.response).toMatchObject({ ok: false });
    expect((failed.response as { error?: string }).error).toContain('HTTP 404');
    expect((failed.response as { error?: string }).error).toContain('XHR network error');
  });
});
