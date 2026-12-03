import { describe, expect, it } from 'vitest';
import {
  bytesToBase64,
  inferImageMimeType,
  isUnsupportedImageContentType,
  normalizeFileDirUrl,
  sanitizeDownloadFilename,
} from '../src/background/backgroundUtils';

describe('backgroundUtils', () => {
  it('sanitizes download filenames against path traversal and forbidden characters', () => {
    expect(sanitizeDownloadFilename('../../etc/passwd')).toBe('etc_passwd');
    expect(sanitizeDownloadFilename('my<diagram>:v1|test?.png')).toBe('my_diagram__v1_test_.png');
    expect(sanitizeDownloadFilename('///...///', 'fallback.png')).toBe('fallback.png');
    expect(sanitizeDownloadFilename('report. . ')).toBe('report');
    expect(sanitizeDownloadFilename(`${'a'.repeat(210)}.png`)).toMatch(/^a+\.png$/);
    expect(sanitizeDownloadFilename(`${'a'.repeat(210)}.png`).length).toBeLessThanOrEqual(180);
    expect(sanitizeDownloadFilename(null)).toBe('diagram.png');
  });

  it('normalizes file:// directory URLs and rejects invalid or non-file URLs', () => {
    expect(normalizeFileDirUrl('file:///Users/dev/docs?foo=1#bar')).toEqual({
      ok: true,
      url: 'file:///Users/dev/docs/',
    });
    expect(normalizeFileDirUrl('https://example.com/docs/')).toEqual({
      ok: false,
      error: 'INVALID_URL',
      reason: 'scheme',
    });
    expect(normalizeFileDirUrl('not a url')).toEqual({
      ok: false,
      error: 'INVALID_URL',
      reason: 'parse',
    });
  });

  it('validates image content-types, infers MIME types, and encodes bytes to base64', () => {
    expect(isUnsupportedImageContentType('text/html; charset=utf-8')).toBe('text/html');
    expect(isUnsupportedImageContentType('application/json')).toBe('application/json');
    expect(isUnsupportedImageContentType('image/webp; charset=binary')).toBeNull();
    expect(isUnsupportedImageContentType('application/octet-stream')).toBeNull();
    expect(isUnsupportedImageContentType(null)).toBeNull();

    expect(inferImageMimeType('file:///a/b/photo.jpg?v=1', null)).toBe('image/jpeg');
    expect(inferImageMimeType('file:///a/b/icon.svg', 'text/plain')).toBe('image/svg+xml');
    expect(inferImageMimeType('https://x.test/img', 'image/avif; charset=utf-8')).toBe('image/avif');

    const bytes = new TextEncoder().encode('안녕');
    expect(bytesToBase64(bytes)).toBe('7JWI64WV');
  });
});
