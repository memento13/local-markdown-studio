interface OffscreenFetchRequest {
  target: 'offscreen';
  type: 'OFFSCREEN_FETCH_DIR';
  dirUrl: string;
}

interface OffscreenFetchResponse {
  ok: boolean;
  html?: string;
  error?: string;
}

function fetchWithXhr(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'text';
    xhr.timeout = 10000;
    xhr.onload = () => {
      const okStatus = xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300);
      if (okStatus && typeof xhr.responseText === 'string' && xhr.responseText.length > 0) {
        resolve(xhr.responseText);
      } else {
        reject(new Error(`XHR failed (status=${xhr.status}, length=${xhr.responseText?.length ?? 0})`));
      }
    };
    xhr.onerror = () => {
      reject(new Error(`XHR network error (status=${xhr.status})`));
    };
    xhr.ontimeout = () => {
      reject(new Error('XHR timeout after 10s'));
    };
    xhr.send();
  });
}

async function fetchDirectoryHtmlInOffscreen(dirUrl: string): Promise<string> {
  try {
    return await fetchWithXhr(dirUrl);
  } catch (xhrErr) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(dirUrl, { signal: controller.signal });
      if (!response.ok && response.status !== 0) {
        throw new Error(
          `Offscreen fetch failed (HTTP ${response.status}); ${
            xhrErr instanceof Error ? xhrErr.message : String(xhrErr)
          }`,
        );
      }
      const text = await response.text();
      if (!text) {
        throw new Error('Offscreen fetch returned empty directory HTML');
      }
      return text;
    } finally {
      clearTimeout(timer);
    }
  }
}

chrome.runtime.onMessage.addListener(
  (message: OffscreenFetchRequest, _sender, sendResponse: (res: OffscreenFetchResponse) => void) => {
    if (!message || message.target !== 'offscreen' || message.type !== 'OFFSCREEN_FETCH_DIR') {
      return false;
    }

    fetchDirectoryHtmlInOffscreen(message.dirUrl)
      .then((html) => sendResponse({ ok: true, html }))
      .catch((err) =>
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Offscreen directory fetch failed',
        }),
      );

    return true;
  },
);
