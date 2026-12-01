import type {
  BackgroundMessage,
  DirectoryListResponse,
  DownloadDataUrlResponse,
  FileAccessResponse,
} from '../shared/types';
import { createTranslator, resolveLocale } from '../shared/i18n';
import { loadSettings } from '../shared/storage';
import { parseChromeDirectoryHtml } from './fileDirectoryParser';

const TRUNCATION_THRESHOLD = 500;
const OFFSCREEN_DOCUMENT_PATH = 'src/offscreen/index.html';

let creatingOffscreen: Promise<void> | null = null;

async function isFileAccessAllowed(): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      chrome.extension.isAllowedFileSchemeAccess((allowed) => {
        resolve(Boolean(allowed));
      });
    } catch {
      resolve(false);
    }
  });
}

async function ensureOffscreenDocument(): Promise<void> {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_DOCUMENT_PATH);

  if (typeof chrome.runtime.getContexts === 'function') {
    const existingContexts = await chrome.runtime.getContexts({
      contextTypes: ['OFFSCREEN_DOCUMENT'],
      documentUrls: [offscreenUrl],
    });
    if (existingContexts.length > 0) return;
  }

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = (async () => {
    try {
      await chrome.offscreen.createDocument({
        url: OFFSCREEN_DOCUMENT_PATH,
        reasons: ['DOM_PARSER'],
        justification: 'Read local file:// directory listing HTML for markdown explorer',
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (!msg.toLowerCase().includes('single offscreen')) {
        throw err;
      }
    } finally {
      creatingOffscreen = null;
    }
  })();

  await creatingOffscreen;
}

async function fetchViaOffscreen(dirUrl: string): Promise<string> {
  await ensureOffscreenDocument();
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage(
      { target: 'offscreen', type: 'OFFSCREEN_FETCH_DIR', dirUrl },
      (response: { ok: boolean; html?: string; error?: string } | undefined) => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
          return;
        }
        if (response?.ok && typeof response.html === 'string') {
          resolve(response.html);
          return;
        }
        reject(new Error(response?.error || 'Offscreen document failed to load directory'));
      },
    );
  });
}

async function fetchDirectoryHtml(dirUrl: string): Promise<string> {
  let swError: unknown = null;

  // Layer 1: Service Worker fetch (accept status 0 for local file:// responses)
  try {
    const response = await fetch(dirUrl);
    if (response.ok || response.status === 0) {
      const html = await response.text();
      if (html) return html;
    }
    swError = new Error(`Service Worker fetch status=${response.status}`);
  } catch (err) {
    swError = err;
  }

  // Layer 2: Offscreen Document XHR / fetch fallback
  try {
    return await fetchViaOffscreen(dirUrl);
  } catch (offscreenErr) {
    const swMsg = swError instanceof Error ? swError.message : String(swError);
    const offMsg = offscreenErr instanceof Error ? offscreenErr.message : String(offscreenErr);
    throw new Error(`SW(${swMsg}) / Offscreen(${offMsg})`);
  }
}

async function handleListDirectory(dirUrl: string): Promise<DirectoryListResponse> {
  const settings = await loadSettings();
  const t = createTranslator(resolveLocale(settings.language));

  const allowed = await isFileAccessAllowed();
  if (!allowed) {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'FILE_ACCESS_DENIED',
      message: t('bgFileAccessDenied'),
    };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(dirUrl);
  } catch {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'INVALID_URL',
      message: t('bgInvalidDirUrl'),
    };
  }

  if (parsedUrl.protocol !== 'file:') {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'INVALID_URL',
      message: t('bgFileSchemeOnly'),
    };
  }

  const normalizedDirUrl = parsedUrl.toString().endsWith('/')
    ? parsedUrl.toString()
    : `${parsedUrl.toString()}/`;

  try {
    const html = await fetchDirectoryHtml(normalizedDirUrl);
    const entries = parseChromeDirectoryHtml(html, normalizedDirUrl);
    return {
      ok: true,
      entries,
      totalCount: entries.length,
      truncatedWarning: entries.length > TRUNCATION_THRESHOLD,
    };
  } catch (err) {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'FETCH_FAILED',
      message: err instanceof Error ? err.message : t('bgFetchError'),
    };
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage & { target?: string }, sender, sendResponse) => {
  if (!message || typeof message.type !== 'string') return false;
  if (message.target === 'offscreen') return false;

  if (message.type === 'CHECK_FILE_ACCESS') {
    isFileAccessAllowed().then((allowed) => {
      const payload: FileAccessResponse = {
        allowed,
        extensionId: chrome.runtime.id,
      };
      sendResponse(payload);
    });
    return true;
  }

  if (message.type === 'OPEN_EXTENSION_SETTINGS') {
    chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` });
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'OPEN_OPTIONS_PAGE') {
    chrome.runtime.openOptionsPage();
    sendResponse({ ok: true });
    return false;
  }

  if (message.type === 'OPEN_IN_NEW_TAB') {
    try {
      const parsed = new URL(message.url);
      if (
        parsed.protocol !== 'file:' &&
        parsed.protocol !== 'http:' &&
        parsed.protocol !== 'https:'
      ) {
        sendResponse({ ok: false, error: 'Unsupported URL scheme' });
        return false;
      }

      const createProps: chrome.tabs.CreateProperties = {
        url: parsed.toString(),
        active: Boolean(message.active),
        ...(typeof sender.tab?.index === 'number' ? { index: sender.tab.index + 1 } : {}),
        ...(typeof sender.tab?.id === 'number' ? { openerTabId: sender.tab.id } : {}),
      };

      chrome.tabs.create(createProps, () => {
        if (chrome.runtime.lastError) {
          sendResponse({ ok: false, error: chrome.runtime.lastError.message });
          return;
        }
        sendResponse({ ok: true });
      });
      return true;
    } catch {
      sendResponse({ ok: false, error: 'Invalid URL' });
      return false;
    }
  }

  if (message.type === 'LIST_DIRECTORY') {
    handleListDirectory(message.dirUrl).then(sendResponse);
    return true;
  }

  if (message.type === 'DOWNLOAD_DATA_URL') {
    const { dataUrl, filename, saveAs } = message;
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:')) {
      sendResponse({ ok: false, error: 'Invalid data URL' } satisfies DownloadDataUrlResponse);
      return false;
    }

    const cleanSegments = (typeof filename === 'string' ? filename : '')
      .replace(/^\/+/, '')
      .split(/[\\/]/)
      .filter((seg) => seg && seg !== '.' && seg !== '..');
    const safeFilename = cleanSegments.join('_') || 'diagram.png';

    chrome.downloads.download(
      {
        url: dataUrl,
        filename: safeFilename,
        saveAs: saveAs !== false,
      },
      (downloadId) => {
        if (chrome.runtime.lastError) {
          const msg = chrome.runtime.lastError.message || 'Download failed';
          if (/cancel/i.test(msg)) {
            sendResponse({ ok: false, cancelled: true } satisfies DownloadDataUrlResponse);
          } else {
            sendResponse({ ok: false, error: msg } satisfies DownloadDataUrlResponse);
          }
          return;
        }
        sendResponse({ ok: typeof downloadId === 'number' } satisfies DownloadDataUrlResponse);
      },
    );
    return true;
  }

  return false;
});

chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    const allowed = await isFileAccessAllowed();
    if (!allowed) {
      chrome.tabs.create({
        url: chrome.runtime.getURL('src/options/index.html?onboarding=1'),
      });
    }
  }
});
