import type { EscapeMode } from '../../shared/types';

/**
 * Replaces CR/LF newlines with spaces to prevent accidental Enter execution
 * when dragging text into Terminal.app or Ghostty.
 */
export function sanitizeSingleLine(text: string): string {
  return text.replace(/[\r\n]+/g, ' ').trim();
}

/**
 * Converts a `file://` URL to a decoded OS filesystem path.
 * Preserves Korean characters, spaces, and parentheses cleanly.
 */
export function fileUrlToOsPath(urlString: string): string {
  try {
    const parsed = new URL(urlString);
    let decoded: string;
    try {
      decoded = decodeURIComponent(parsed.pathname);
    } catch {
      decoded = parsed.pathname;
    }

    if (parsed.protocol !== 'file:') {
      return decoded;
    }

    if (parsed.hostname && parsed.hostname.toLowerCase() !== 'localhost') {
      const normalizedDecoded = decoded.startsWith('/') ? decoded : `/${decoded}`;
      const uncPath = `//${parsed.hostname}${normalizedDecoded}`;
      return uncPath.length > 2 && uncPath.endsWith('/') ? uncPath.slice(0, -1) : uncPath;
    }

    if (/^\/[A-Za-z]:\//.test(decoded)) {
      decoded = decoded.slice(1);
    }
    if (decoded.length > 1 && decoded.endsWith('/')) {
      decoded = decoded.slice(0, -1);
    }
    return decoded || '/';
  } catch {
    const stripped = urlString.replace(/^file:\/\//i, '').split(/[?#]/)[0];
    try {
      let decoded = decodeURIComponent(stripped);
      if (/^\/[A-Za-z]:\//.test(decoded)) {
        decoded = decoded.slice(1);
      }
      return decoded.length > 1 && decoded.endsWith('/') ? decoded.slice(0, -1) : decoded;
    } catch {
      return stripped;
    }
  }
}

/**
 * Returns the parent directory `file://.../` URL for a file or directory URL.
 */
export function getParentDirUrl(fileUrl: string): string {
  try {
    const parsed = new URL(fileUrl);
    const pathname = parsed.pathname;
    if (pathname.endsWith('/')) {
      parsed.search = '';
      parsed.hash = '';
      return parsed.toString();
    }
    const lastSlash = pathname.lastIndexOf('/');
    parsed.pathname = lastSlash >= 0 ? pathname.slice(0, lastSlash + 1) : '/';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    const idx = fileUrl.lastIndexOf('/');
    return idx >= 0 ? fileUrl.slice(0, idx + 1) : fileUrl;
  }
}

export function getFileName(osPath: string): string {
  const normalized = osPath.replace(/\/+$/, '');
  const idx = normalized.lastIndexOf('/');
  return idx >= 0 ? normalized.slice(idx + 1) : normalized;
}

export function getDirName(osPath: string): string {
  return getFileName(osPath) || '/';
}

export function getRelativePath(baseDirPath: string, targetPath: string): string {
  const base = baseDirPath.replace(/\/+$/, '');
  const target = targetPath.replace(/\/+$/, '');
  if (!base || base === '/') {
    return target.replace(/^\/+/, '');
  }
  const prefix = `${base}/`;
  if (target.startsWith(prefix)) {
    return target.slice(prefix.length);
  }
  return getFileName(target);
}

/**
 * Formats an OS path safely for POSIX shells (zsh/bash in Terminal.app / Ghostty).
 */
export function escapeShellPath(osPath: string, mode: EscapeMode): string {
  const clean = sanitizeSingleLine(osPath);
  if (mode === 'raw') {
    return clean;
  }
  if (mode === 'quote') {
    return `'${clean.replace(/'/g, "'\\''")}'`;
  }
  // backslash mode: only escape shell-special characters
  return clean.replace(/([\s'"\\()[\]{}$`!&;|<>?*~#])/g, '\\$1');
}

/**
 * Generates GitHub-compatible heading slugs supporting Unicode/Korean text
 * and deterministic deduplication (`heading`, `heading-1`, `heading-2`).
 */
export function slugifyHeading(text: string, seen?: Map<string, number>): string {
  const base = text
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'section';

  if (!seen) return base;

  const count = seen.get(base) ?? 0;
  seen.set(base, count + 1);
  return count === 0 ? base : `${base}-${count}`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for restricted file:// contexts
    }
  }
  if (typeof document === 'undefined' || !document.body) return false;

  let prevActive = document.activeElement as HTMLElement | null;
  while (prevActive?.shadowRoot?.activeElement instanceof HTMLElement) {
    prevActive = prevActive.shadowRoot.activeElement;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  textarea.style.top = '-9999px';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.focus({ preventScroll: true });
  textarea.select();
  try {
    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    textarea.remove();
    if (prevActive && prevActive.isConnected && typeof prevActive.focus === 'function') {
      prevActive.focus({ preventScroll: true });
    }
  }
}

/**
 * Builds a URL pointing to a specific heading ID in the current document, stripping any old hash.
 */
export function buildHeadingTabUrl(documentUrl: string, headingId: string): string {
  const hashIdx = documentUrl.indexOf('#');
  const base = hashIdx >= 0 ? documentUrl.slice(0, hashIdx) : documentUrl;
  return `${base}#${encodeURIComponent(headingId)}`;
}

/**
 * Extracts and safely decodes a heading ID from `window.location.hash`.
 */
export function extractHeadingIdFromHash(hash: string): string | null {
  if (!hash || hash === '#') return null;
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return null;
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

/**
 * Opens a URL in a new background tab via the extension background worker, falling back to `window.open`.
 */
export function openUrlInNewTab(url: string): void {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage) {
    try {
      chrome.runtime.sendMessage(
        { type: 'OPEN_IN_NEW_TAB', url, active: false },
        (res: { ok?: boolean } | undefined) => {
          if (chrome.runtime.lastError || !res?.ok) {
            window.open(url, '_blank', 'noopener,noreferrer');
          }
        },
      );
      return;
    } catch {
      // Fall back to window.open below
    }
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}
