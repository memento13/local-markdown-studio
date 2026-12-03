import type { DirectoryEntry } from '../shared/types';
import { fileUrlToOsPath } from '../content/utils/pathUtils';

const MARKDOWN_EXT_RE = /\.(md|markdown|mkd)$/i;

function normalizeDirUrl(baseDirUrl: string): string {
  return baseDirUrl.endsWith('/') ? baseDirUrl : `${baseDirUrl}/`;
}

/**
 * Parses JavaScript arguments inside Chromium's `addRow(name, url, isdir, size, size_string, date_modified_string)`
 * safely handling quotes, escaped characters, commas inside filenames, and Korean text.
 */
export function parseAddRowArgs(argString: string): Array<string | number> {
  const args: Array<string | number> = [];
  let i = 0;
  const len = argString.length;

  while (i < len) {
    while (i < len && /[\s,]/.test(argString[i])) i++;
    if (i >= len) break;

    const ch = argString[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      let value = '';
      while (i < len) {
        const cur = argString[i];
        if (cur === '\\' && i + 1 < len) {
          const next = argString[i + 1];
          if (next === 'n') value += '\n';
          else if (next === 'r') value += '\r';
          else if (next === 't') value += '\t';
          else if (next === 'u' && i + 5 < len) {
            const hex = argString.slice(i + 2, i + 6);
            if (/^[0-9a-fA-F]{4}$/.test(hex)) {
              value += String.fromCharCode(Number.parseInt(hex, 16));
              i += 6;
              continue;
            }
            value += next;
          } else if (next === 'x' && i + 3 < len) {
            const hex = argString.slice(i + 2, i + 4);
            if (/^[0-9a-fA-F]{2}$/.test(hex)) {
              value += String.fromCharCode(Number.parseInt(hex, 16));
              i += 4;
              continue;
            }
            value += next;
          } else {
            value += next;
          }
          i += 2;
          continue;
        }
        if (cur === quote) {
          i++;
          break;
        }
        value += cur;
        i++;
      }
      args.push(value);
    } else {
      let token = '';
      while (i < len && argString[i] !== ',') {
        token += argString[i];
        i++;
      }
      const trimmed = token.trim();
      const num = Number(trimmed);
      args.push(Number.isNaN(num) ? trimmed : num);
    }
  }

  return args;
}

function decodeHtmlEntities(text: string): string {
  return text
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const cp = Number.parseInt(dec, 10);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
      const cp = Number.parseInt(hex, 16);
      return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
    })
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function buildEntry(
  rawName: string,
  rawHref: string,
  isDir: boolean,
  size: number,
  normalizedBaseUrl: string,
): DirectoryEntry | null {
  const name = rawName.replace(/\/+$/, '').trim();
  if (!name || name === '.' || name === '..') return null;

  let resolvedUrl: string;
  try {
    resolvedUrl = new URL(rawHref, normalizedBaseUrl).toString();
  } catch {
    return null;
  }

  if (isDir && !resolvedUrl.endsWith('/')) {
    resolvedUrl += '/';
  }

  return {
    name,
    url: resolvedUrl,
    path: fileUrlToOsPath(resolvedUrl),
    isDir,
    size,
    isMarkdown: !isDir && MARKDOWN_EXT_RE.test(name),
  };
}

function extractAddRowCalls(html: string): string[] {
  const calls: string[] = [];
  const marker = 'addRow(';
  let pos = 0;

  while (pos < html.length) {
    const idx = html.indexOf(marker, pos);
    if (idx === -1) break;

    const before = html.slice(Math.max(0, idx - 20), idx);
    if (/\bfunction\s*$/.test(before) || /[a-zA-Z0-9_$]$/.test(before)) {
      pos = idx + marker.length;
      continue;
    }

    let i = idx + marker.length;
    let quote: string | null = null;
    let depth = 1;

    while (i < html.length && depth > 0) {
      const ch = html[i];
      if (quote) {
        if (ch === '\\' && i + 1 < html.length) {
          i += 2;
          continue;
        }
        if (ch === quote) {
          quote = null;
        }
      } else {
        if (ch === '"' || ch === "'") {
          quote = ch;
        } else if (ch === '(') {
          depth += 1;
        } else if (ch === ')') {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      i += 1;
    }

    if (depth === 0) {
      calls.push(html.slice(idx + marker.length, i));
      pos = i + 1;
    } else {
      pos = idx + marker.length;
    }
  }

  return calls;
}

/**
 * Parses Chromium's `file://` directory index HTML.
 * Primary: `addRow(...)` script calls.
 * Fallback: `<a href="...">` anchor links.
 */
export function parseChromeDirectoryHtml(html: string, baseDirUrl: string): DirectoryEntry[] {
  const normalizedBase = normalizeDirUrl(baseDirUrl);
  const entries: DirectoryEntry[] = [];
  const seenUrls = new Set<string>();

  for (const argText of extractAddRowCalls(html)) {
    const args = parseAddRowArgs(argText);
    if (args.length < 3) continue;
    const rawName = String(args[0]);
    const rawHref = String(args[1]);
    const isDir = args[2] === 'true' || Number(args[2]) === 1;
    const size = args.length >= 4 ? Number(args[3]) || 0 : 0;

    const entry = buildEntry(rawName, rawHref, isDir, size, normalizedBase);
    if (entry && !seenUrls.has(entry.url)) {
      seenUrls.add(entry.url);
      entries.push(entry);
    }
  }

  // Fallback parser: <a ... href="...">label</a>
  let match: RegExpExecArray | null;
  if (entries.length === 0) {
    const linkRegex = /<a\b([^>]*)href=["']([^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;
    while ((match = linkRegex.exec(html)) !== null) {
      const attrs = `${match[1]} ${match[3]}`;
      const rawHref = decodeHtmlEntities(match[2].trim());
      if (
        !rawHref ||
        rawHref === '.' ||
        rawHref === '..' ||
        rawHref === '../' ||
        rawHref.startsWith('#') ||
        rawHref.startsWith('?') ||
        rawHref.toLowerCase().startsWith('javascript:')
      ) {
        continue;
      }

      const rawLabel = decodeHtmlEntities(match[4].replace(/<[^>]+>/g, '').trim());
      const isDir =
        rawHref.endsWith('/') || /\bclass\s*=\s*["'][^"']*\bdir\b[^"']*["']/i.test(attrs);
      const rawSegment = rawHref.replace(/\/+$/, '').split('/').pop() || '';
      let decodedSegment = rawSegment;
      try {
        decodedSegment = decodeURIComponent(rawSegment);
      } catch {
        // Keep raw segment if percent-encoding is malformed
      }
      const fallbackName = rawLabel || decodedSegment;
      const entry = buildEntry(fallbackName, rawHref, isDir, 0, normalizedBase);
      if (entry && !seenUrls.has(entry.url)) {
        seenUrls.add(entry.url);
        entries.push(entry);
      }
    }
  }

  return entries.sort((a, b) => {
    if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
    return a.name.localeCompare(b.name, 'ko');
  });
}

function matchesPattern(name: string, pattern: string): boolean {
  const trimmed = pattern.trim();
  if (!trimmed) return false;
  if (!trimmed.includes('*')) {
    return name === trimmed;
  }

  let nIdx = 0;
  let pIdx = 0;
  let starIdx = -1;
  let matchIdx = 0;

  while (nIdx < name.length) {
    if (pIdx < trimmed.length && trimmed[pIdx] === name[nIdx]) {
      nIdx += 1;
      pIdx += 1;
    } else if (pIdx < trimmed.length && trimmed[pIdx] === '*') {
      starIdx = pIdx;
      matchIdx = nIdx;
      pIdx += 1;
    } else if (starIdx !== -1) {
      pIdx = starIdx + 1;
      matchIdx += 1;
      nIdx = matchIdx;
    } else {
      return false;
    }
  }

  while (pIdx < trimmed.length && trimmed[pIdx] === '*') {
    pIdx += 1;
  }
  return pIdx === trimmed.length;
}

export function filterDirectoryEntries(
  entries: DirectoryEntry[],
  excludePatterns: string[],
): DirectoryEntry[] {
  return entries.filter((entry) => {
    if (excludePatterns.some((pattern) => matchesPattern(entry.name, pattern))) {
      return false;
    }
    return entry.isDir || entry.isMarkdown;
  });
}
