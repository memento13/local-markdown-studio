import type {
  BackgroundMessage,
  DirectoryListResponse,
  DownloadDataUrlResponse,
  FetchImageDataUrlResponse,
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

function handleDownloadRequest(
  url: string,
  filename: string,
  saveAs: boolean | undefined,
  sendResponse: (res: DownloadDataUrlResponse) => void,
): boolean {
  const cleanSegments = (typeof filename === 'string' ? filename : '')
    .replace(/^\/+/, '')
    .split(/[\\/]/)
    .filter((seg) => seg && seg !== '.' && seg !== '..');
  const safeFilename = cleanSegments.join('_') || 'diagram.png';

  chrome.downloads.download(
    {
      url,
      filename: safeFilename,
      saveAs: saveAs !== false,
    },
    (downloadId) => {
      if (chrome.runtime.lastError) {
        const msg = chrome.runtime.lastError.message || 'Download failed';
        if (/cancel/i.test(msg)) {
          sendResponse({ ok: false, cancelled: true });
        } else {
          sendResponse({ ok: false, error: msg });
        }
        return;
      }
      sendResponse({ ok: typeof downloadId === 'number' });
    },
  );
  return true;
}

function inferImageMimeType(urlString: string, headerType: string | null): string {
  const normalizedHeader = (headerType || '').split(';')[0].trim().toLowerCase();
  if (normalizedHeader.startsWith('image/')) {
    return normalizedHeader;
  }

  const lowerPath = urlString.split(/[?#]/)[0].toLowerCase();
  if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerPath.endsWith('.gif')) return 'image/gif';
  if (lowerPath.endsWith('.webp')) return 'image/webp';
  if (lowerPath.endsWith('.svg')) return 'image/svg+xml';
  if (lowerPath.endsWith('.bmp')) return 'image/bmp';
  if (lowerPath.endsWith('.avif')) return 'image/avif';
  return 'image/png';
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

async function handleFetchImageDataUrl(urlString: string): Promise<FetchImageDataUrlResponse> {
  const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
  let parsed: URL;
  try {
    parsed = new URL(urlString);
  } catch {
    return { ok: false, error: 'Invalid URL' };
  }

  if (
    parsed.protocol !== 'file:' &&
    parsed.protocol !== 'http:' &&
    parsed.protocol !== 'https:'
  ) {
    return { ok: false, error: 'Unsupported URL scheme' };
  }

  try {
    const response = await fetch(parsed.toString());
    if (!response.ok && response.status !== 0) {
      return { ok: false, error: `Fetch failed with status ${response.status}` };
    }

    const buffer = await response.arrayBuffer();
    if (buffer.byteLength === 0) {
      return { ok: false, error: 'Empty image response' };
    }
    if (buffer.byteLength > MAX_IMAGE_BYTES) {
      return { ok: false, error: 'Image exceeds 25MB limit' };
    }

    const mime = inferImageMimeType(parsed.toString(), response.headers.get('content-type'));
    const base64 = bytesToBase64(new Uint8Array(buffer));
    return { ok: true, dataUrl: `data:${mime};base64,${base64}` };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to fetch image',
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
    return handleDownloadRequest(dataUrl, filename, saveAs, sendResponse);
  }

  if (message.type === 'DOWNLOAD_URL') {
    const { url, filename, saveAs } = message;
    if (typeof url !== 'string') {
      sendResponse({ ok: false, error: 'Invalid URL' } satisfies DownloadDataUrlResponse);
      return false;
    }
    const allowed =
      url.startsWith('data:') ||
      url.startsWith('file://') ||
      url.startsWith('http://') ||
      url.startsWith('https://');
    if (!allowed) {
      sendResponse({ ok: false, error: 'Unsupported URL scheme' } satisfies DownloadDataUrlResponse);
      return false;
    }
    return handleDownloadRequest(url, filename, saveAs, sendResponse);
  }

  if (message.type === 'FETCH_IMAGE_DATA_URL') {
    handleFetchImageDataUrl(message.url).then(sendResponse);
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
