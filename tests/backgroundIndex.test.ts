import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type MessageListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | void;

type InstalledListener = (details: { reason: string }) => Promise<void> | void;

async function setupBackgroundWorker(opts: {
  fileAccessAllowed?: boolean;
  lastError?: string;
} = {}) {
  vi.resetModules();

  let messageListener: MessageListener | null = null;
  let installedListener: InstalledListener | null = null;

  const tabsCreateMock = vi.fn(
    (_props: chrome.tabs.CreateProperties, cb?: () => void) => cb?.(),
  );
  const downloadsDownloadMock = vi.fn(
    (_opts: chrome.downloads.DownloadOptions, cb?: (id?: number) => void) => cb?.(42),
  );
  const openOptionsPageMock = vi.fn((cb?: () => void) => cb?.());
  const isAllowedFileSchemeAccessMock = vi.fn((cb: (allowed: boolean) => void) => {
    if (opts.lastError) {
      chromeMock.runtime.lastError = { message: opts.lastError };
    }
    cb(opts.fileAccessAllowed ?? true);
  });

  const chromeMock = {
    extension: {
      isAllowedFileSchemeAccess: isAllowedFileSchemeAccessMock,
    },
    runtime: {
      id: 'ext-test-id',
      lastError: undefined as { message: string } | undefined,
      getURL: vi.fn((path: string) => `chrome-extension://ext-test-id/${path}`),
      openOptionsPage: openOptionsPageMock,
      onMessage: {
        addListener: vi.fn((fn: MessageListener) => {
          messageListener = fn;
        }),
      },
      onInstalled: {
        addListener: vi.fn((fn: InstalledListener) => {
          installedListener = fn;
        }),
      },
    },
    tabs: {
      create: tabsCreateMock,
    },
    downloads: {
      download: downloadsDownloadMock,
    },
    storage: {
      sync: { get: vi.fn(async () => ({})) },
      local: { get: vi.fn(async () => ({})) },
    },
  };

  vi.stubGlobal('chrome', chromeMock);
  await import('../src/background/index');

  const dispatchMessage = (
    msg: unknown,
    sender: Partial<chrome.runtime.MessageSender> = {},
  ): Promise<unknown> =>
    new Promise((resolve) => {
      if (!messageListener) throw new Error('messageListener not registered');
      let settled = false;
      const done = (res?: unknown) => {
        if (!settled) {
          settled = true;
          resolve(res);
        }
      };
      const asyncFlag = messageListener(msg, sender as chrome.runtime.MessageSender, done);
      if (!asyncFlag && !settled) {
        done(undefined);
      }
    });

  return {
    chromeMock,
    dispatchMessage,
    installedListener: () => installedListener,
    tabsCreateMock,
    downloadsDownloadMock,
    openOptionsPageMock,
  };
}

describe('background service worker router', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('handles CHECK_FILE_ACCESS, OPEN_IN_NEW_TAB scheme guard, and onInstalled onboarding tab', async () => {
    const { dispatchMessage, installedListener, tabsCreateMock, chromeMock } =
      await setupBackgroundWorker({ fileAccessAllowed: false, lastError: 'ignored' });

    const accessRes = await dispatchMessage({ type: 'CHECK_FILE_ACCESS' });
    expect(accessRes).toEqual({ allowed: false, extensionId: 'ext-test-id' });
    expect(chromeMock.runtime.lastError?.message).toBe('ignored');
    chromeMock.runtime.lastError = undefined;

    const badSchemeRes = await dispatchMessage({
      type: 'OPEN_IN_NEW_TAB',
      url: 'javascript:alert(1)',
      active: true,
    });
    expect(badSchemeRes).toEqual({ ok: false, error: 'Unsupported URL scheme' });
    expect(tabsCreateMock).not.toHaveBeenCalled();

    const goodTabRes = await dispatchMessage(
      { type: 'OPEN_IN_NEW_TAB', url: 'https://example.com/docs', active: false },
      { tab: { id: 7, index: 3 } as chrome.tabs.Tab },
    );
    expect(goodTabRes).toEqual({ ok: true });
    expect(tabsCreateMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/docs',
        active: false,
        index: 4,
        openerTabId: 7,
      }),
      expect.any(Function),
    );

    await installedListener()?.({ reason: 'install' });
    expect(tabsCreateMock).toHaveBeenLastCalledWith({
      url: 'chrome-extension://ext-test-id/src/options/index.html?onboarding=1',
    });
  });

  it('rejects denied LIST_DIRECTORY requests, validates DOWNLOAD_DATA_URL/URL, and filters FETCH_IMAGE_DATA_URL payloads', async () => {
    const denied = await setupBackgroundWorker({ fileAccessAllowed: false });
    await expect(
      denied.dispatchMessage({ type: 'LIST_DIRECTORY', dirUrl: 'file:///tmp/docs' }),
    ).resolves.toMatchObject({ ok: false, error: 'FILE_ACCESS_DENIED' });

    const allowed = await setupBackgroundWorker({ fileAccessAllowed: true });
    await expect(
      allowed.dispatchMessage({ type: 'DOWNLOAD_DATA_URL', dataUrl: 'https://bad', filename: 'x.png' }),
    ).resolves.toEqual({ ok: false, error: 'Invalid data URL' });

    await expect(
      allowed.dispatchMessage({ type: 'DOWNLOAD_URL', url: 'ftp://example.com/a.png', filename: 'a.png' }),
    ).resolves.toEqual({ ok: false, error: 'Unsupported URL scheme' });

    const dlRes = await allowed.dispatchMessage({
      type: 'DOWNLOAD_URL',
      url: 'https://example.com/a.png',
      filename: '../bad:name?.png',
    });
    expect(dlRes).toEqual({ ok: true });
    expect(allowed.downloadsDownloadMock).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://example.com/a.png',
        filename: 'bad_name_.png',
        saveAs: true,
      }),
      expect.any(Function),
    );

    const cancelMock = vi.fn((_opts: chrome.downloads.DownloadOptions, cb?: (id?: number) => void) => {
      allowed.chromeMock.runtime.lastError = { message: 'User canceled download' };
      cb?.(undefined);
    });
    allowed.chromeMock.downloads.download = cancelMock;
    const cancelRes = await allowed.dispatchMessage({
      type: 'DOWNLOAD_DATA_URL',
      dataUrl: 'data:image/png;base64,AA==',
      filename: 'diagram.png',
    });
    expect(cancelRes).toEqual({ ok: false, cancelled: true });

    // FETCH_IMAGE_DATA_URL rejects HTML error response before reading body & converts valid image bytes
    const cancelBodyMock = vi.fn(async () => {});
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        if (url.endsWith('/html')) {
          return {
            ok: true,
            status: 200,
            headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
            body: { cancel: cancelBodyMock },
          };
        }
        return {
          ok: true,
          status: 200,
          headers: new Headers({ 'content-type': 'image/png', 'content-length': '2' }),
          arrayBuffer: async () => new Uint8Array([1, 2]).buffer,
        };
      }),
    );

    await expect(
      allowed.dispatchMessage({ type: 'FETCH_IMAGE_DATA_URL', url: 'https://example.com/html' }),
    ).resolves.toEqual({ ok: false, error: 'Unsupported image content-type: text/html' });
    expect(cancelBodyMock).toHaveBeenCalledTimes(1);

    await expect(
      allowed.dispatchMessage({ type: 'FETCH_IMAGE_DATA_URL', url: 'https://example.com/img.png' }),
    ).resolves.toEqual({ ok: true, dataUrl: 'data:image/png;base64,AQI=' });
  });
});
