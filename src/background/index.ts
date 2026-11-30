import type {
  BackgroundMessage,
  DirectoryListResponse,
  FileAccessResponse,
} from '../shared/types';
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
  const allowed = await isFileAccessAllowed();
  if (!allowed) {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'FILE_ACCESS_DENIED',
      message: '크롬 확장기능 설정에서 "파일 URL에 대한 액세스 허용"을 켜주세요.',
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
      message: '유효하지 않은 디렉터리 URL입니다.',
    };
  }

  if (parsedUrl.protocol !== 'file:') {
    return {
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'INVALID_URL',
      message: '로컬 file:// 경로만 디렉터리 탐색이 가능합니다.',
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
      message: err instanceof Error ? err.message : '디렉터리 조회 중 오류가 발생했습니다.',
    };
  }
}

chrome.runtime.onMessage.addListener((message: BackgroundMessage & { target?: string }, _sender, sendResponse) => {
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

  if (message.type === 'LIST_DIRECTORY') {
    handleListDirectory(message.dirUrl).then(sendResponse);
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
