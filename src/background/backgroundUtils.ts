export function sanitizeDownloadFilename(
  filename: unknown,
  fallback = 'diagram.png',
): string {
  const cleanSegments = (typeof filename === 'string' ? filename : '')
    .replace(/^\/+/, '')
    .split(/[\\/]/)
    .map((seg) => seg.replace(/[<>:"|?*\x00-\x1f]/g, '_').replace(/[. ]+$/, '').trim())
    .filter((seg) => seg && !/^\.+$/.test(seg));

  const joined = cleanSegments.join('_');
  if (!joined) return fallback;

  const MAX_LEN = 180;
  if (joined.length <= MAX_LEN) return joined;

  const extMatch = /(\.[a-z0-9]{1,10})$/i.exec(joined);
  const ext = extMatch ? extMatch[1] : '';
  const stemBudget = Math.max(1, MAX_LEN - ext.length);
  const truncatedStem = joined.slice(0, stemBudget).replace(/[. _-]+$/, '') || 'file';
  return `${truncatedStem}${ext}`;
}

export type NormalizeFileDirResult =
  | { ok: true; url: string }
  | { ok: false; error: 'INVALID_URL'; reason: 'parse' | 'scheme' };

export function normalizeFileDirUrl(dirUrl: string): NormalizeFileDirResult {
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(dirUrl);
  } catch {
    return { ok: false, error: 'INVALID_URL', reason: 'parse' };
  }

  if (parsedUrl.protocol !== 'file:') {
    return { ok: false, error: 'INVALID_URL', reason: 'scheme' };
  }

  parsedUrl.search = '';
  parsedUrl.hash = '';
  const serialized = parsedUrl.toString();
  return {
    ok: true,
    url: serialized.endsWith('/') ? serialized : `${serialized}/`,
  };
}

export function isUnsupportedImageContentType(headerType: string | null): string | null {
  const normalizedHeader = (headerType || '').split(';')[0].trim().toLowerCase();
  if (
    normalizedHeader &&
    !normalizedHeader.startsWith('image/') &&
    normalizedHeader !== 'application/octet-stream'
  ) {
    return normalizedHeader;
  }
  return null;
}

export function inferImageMimeType(urlString: string, headerType: string | null): string {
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

export function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}
