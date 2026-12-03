import type {
  DownloadDataUrlResponse,
  FetchImageDataUrlResponse,
} from '../../shared/types';

function parseCssLengthToPx(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.endsWith('%')) return null;

  const match = /^([+-]?\d*\.?\d+)\s*(px|pt)?$/.exec(trimmed);
  if (!match) return null;

  const value = Number.parseFloat(match[1]);
  if (!Number.isFinite(value) || value <= 0) return null;

  return match[2] === 'pt' ? (value * 4) / 3 : value;
}

function parseStyleLengths(styleText: string | null | undefined): {
  width: number | null;
  height: number | null;
} {
  if (!styleText) return { width: null, height: null };
  let width: number | null = null;
  let height: number | null = null;

  for (const decl of styleText.split(';')) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();

    if (prop === 'max-width' || prop === 'width') {
      const px = parseCssLengthToPx(val);
      if (px !== null && (prop === 'width' || width === null)) {
        width = px;
      }
    } else if (prop === 'height') {
      const px = parseCssLengthToPx(val);
      if (px !== null) {
        height = px;
      }
    }
  }

  return { width, height };
}

function parseViewBoxDimensions(viewBox: string | null | undefined): {
  width: number;
  height: number;
} | null {
  if (!viewBox) return null;
  const parts = viewBox
    .trim()
    .split(/[\s,]+/)
    .map((n) => Number.parseFloat(n));
  if (parts.length !== 4) return null;
  const w = parts[2];
  const h = parts[3];
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return null;
  }
  return { width: w, height: h };
}

function readSvgOpenTagAttribute(svgMarkup: string, attrName: string): string | null {
  const tagMatch = /<svg\b([^>]*)>/i.exec(svgMarkup);
  if (!tagMatch) return null;
  const attrs = tagMatch[1];
  const attrRegex = new RegExp(`(?:^|\\s)${attrName}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i');
  const match = attrRegex.exec(attrs);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

/**
 * Extracts natural SVG pixel dimensions from `viewBox`, `width`/`height` attributes,
 * or inline style properties (falling back to 800x600).
 */
export function extractSvgDimensions(svgMarkup: string): { width: number; height: number } {
  const vb = parseViewBoxDimensions(readSvgOpenTagAttribute(svgMarkup, 'viewBox'));
  const attrW = parseCssLengthToPx(readSvgOpenTagAttribute(svgMarkup, 'width'));
  const attrH = parseCssLengthToPx(readSvgOpenTagAttribute(svgMarkup, 'height'));
  const styleLengths = parseStyleLengths(readSvgOpenTagAttribute(svgMarkup, 'style'));

  if (vb) {
    return {
      width: Math.max(1, Math.round(vb.width)),
      height: Math.max(1, Math.round(vb.height)),
    };
  }

  const w = attrW ?? styleLengths.width;
  const h = attrH ?? styleLengths.height;
  if (w !== null && h !== null) {
    return { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) };
  }

  if (w !== null) {
    return {
      width: Math.max(1, Math.round(w)),
      height: Math.max(1, Math.round((w * 3) / 4)),
    };
  }
  if (h !== null) {
    return {
      width: Math.max(1, Math.round((h * 4) / 3)),
      height: Math.max(1, Math.round(h)),
    };
  }

  return { width: 800, height: 600 };
}

/**
 * Computes an optimal zoom scale so the diagram fits comfortably in the lightbox viewport.
 */
export function computeFitScale(
  naturalWidth: number,
  naturalHeight: number,
  viewportWidth: number,
  viewportHeight: number,
): number {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    !Number.isFinite(viewportWidth) ||
    !Number.isFinite(viewportHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0 ||
    viewportWidth <= 0 ||
    viewportHeight <= 0
  ) {
    return 1;
  }

  const availW = Math.max(240, viewportWidth * 0.86 - 48);
  const availH = Math.max(200, viewportHeight * 0.84 - 48);
  const fit = Math.min(availW / naturalWidth, availH / naturalHeight);
  const clamped = Math.min(2.8, Math.max(0.25, fit));
  return +clamped.toFixed(2);
}

function normalizeSvgElement(
  svgEl: Element,
  naturalWidth: number,
  naturalHeight: number,
): void {
  svgEl.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  svgEl.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink');

  if (!svgEl.getAttribute('viewBox')) {
    svgEl.setAttribute('viewBox', `0 0 ${naturalWidth} ${naturalHeight}`);
  }

  svgEl.setAttribute('width', String(naturalWidth));
  svgEl.setAttribute('height', String(naturalHeight));

  const styleEl = svgEl as Partial<SVGSVGElement>;
  if (styleEl.style && typeof styleEl.style.removeProperty === 'function') {
    styleEl.style.removeProperty('max-width');
    styleEl.style.removeProperty('width');
    styleEl.style.removeProperty('height');
  } else {
    const rawStyle = svgEl.getAttribute('style');
    if (rawStyle) {
      const filtered = rawStyle
        .split(';')
        .map((s) => s.trim())
        .filter((decl) => {
          if (!decl) return false;
          const prop = decl.split(':')[0]?.trim().toLowerCase();
          return prop !== 'max-width' && prop !== 'width' && prop !== 'height';
        })
        .join('; ');
      if (filtered) {
        svgEl.setAttribute('style', filtered);
      } else {
        svgEl.removeAttribute('style');
      }
    }
  }
}

/**
 * Produces a standalone, XML-serialized SVG string with explicit dimensions and namespaces.
 */
export function buildStandaloneSvgMarkup(svgSource: SVGSVGElement | string): {
  markup: string;
  width: number;
  height: number;
} {
  if (typeof svgSource !== 'string') {
    const clone = svgSource.cloneNode(true) as SVGSVGElement;
    const vb = svgSource.viewBox?.baseVal;
    let width = 0;
    let height = 0;

    if (vb && vb.width > 0 && vb.height > 0) {
      width = Math.max(1, Math.round(vb.width));
      height = Math.max(1, Math.round(vb.height));
    } else {
      const parsed = extractSvgDimensions(svgSource.outerHTML);
      width = parsed.width;
      height = parsed.height;
    }

    if ((width <= 0 || height <= 0) && typeof svgSource.getBoundingClientRect === 'function') {
      const rect = svgSource.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        width = Math.round(rect.width);
        height = Math.round(rect.height);
      }
    }

    if (width <= 0 || height <= 0) {
      width = 800;
      height = 600;
    }

    normalizeSvgElement(clone, width, height);
    const markup = new XMLSerializer().serializeToString(clone);
    return { markup, width, height };
  }

  const dims = extractSvgDimensions(svgSource);

  if (typeof DOMParser !== 'undefined' && typeof XMLSerializer !== 'undefined') {
    try {
      const parsed = new DOMParser().parseFromString(svgSource, 'image/svg+xml');
      const hasParserError = Boolean(parsed.querySelector('parsererror'));
      const rootSvg = parsed.documentElement;
      if (!hasParserError && rootSvg && rootSvg.tagName.toLowerCase() === 'svg') {
        normalizeSvgElement(rootSvg, dims.width, dims.height);
        return {
          markup: new XMLSerializer().serializeToString(rootSvg),
          width: dims.width,
          height: dims.height,
        };
      }
    } catch {
      // Fallback to raw markup below
    }
  }

  return {
    markup: svgSource,
    width: dims.width,
    height: dims.height,
  };
}

/**
 * Encodes a UTF-8 string into base64 safely (supports Korean and Unicode characters).
 */
export function utf8ToBase64(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function loadImageWithTimeout(
  src: string,
  errorMessage: string,
  timeoutMs = 10000,
): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    let settled = false;
    const cleanup = () => {
      image.onload = null;
      image.onerror = null;
      clearTimeout(timer);
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(`${errorMessage} (timeout)`));
    }, timeoutMs);

    image.onload = () => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(image);
    };
    image.onerror = () => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(new Error(errorMessage));
    };
    image.src = src;
  });
}

/**
 * Renders an SVG element or markup into a crisp high-DPI PNG Blob using a base64 SVG data URL
 * (avoiding Chromium canvas tainting with Mermaid `<foreignObject>` nodes).
 */
export async function renderSvgToPngBlob(
  svgSource: SVGSVGElement | string,
  options: { isDark: boolean; pixelRatio?: number; padding?: number },
): Promise<Blob> {
  const { markup, width, height } = buildStandaloneSvgMarkup(svgSource);
  const padding = options.padding ?? 24;
  const requestedRatio = options.pixelRatio ?? 2;

  const totalW = width + padding * 2;
  const totalH = height + padding * 2;
  const maxRatio = Math.min(8192 / Math.max(1, totalW), 8192 / Math.max(1, totalH));
  const pixelRatio = Math.max(0.25, Math.min(requestedRatio, maxRatio));

  const svgDataUrl = `data:image/svg+xml;base64,${utf8ToBase64(markup)}`;

  const img = await loadImageWithTimeout(svgDataUrl, 'Failed to load SVG into image');

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(totalW * pixelRatio));
  canvas.height = Math.max(1, Math.round(totalH * pixelRatio));

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable');
  }

  ctx.scale(pixelRatio, pixelRatio);
  ctx.fillStyle = options.isDark ? '#0f172a' : '#ffffff';
  ctx.fillRect(0, 0, totalW, totalH);
  ctx.drawImage(img, padding, padding, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode PNG blob'));
      }
    }, 'image/png');
  });
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to convert blob to data URL'));
      }
    };
    reader.onerror = () => reject(reader.error ?? new Error('FileReader failed'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Saves a Blob with a Save As dialog via Chrome downloads API, File System Access API,
 * or anchor download fallback.
 */
export async function saveBlobAsFile(
  blob: Blob,
  filename: string,
  mimeType: string,
  extension: string,
): Promise<'saved' | 'cancelled' | 'error'> {
  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage) {
    try {
      const dataUrl = await blobToDataUrl(blob);
      const res = await new Promise<DownloadDataUrlResponse | undefined>((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'DOWNLOAD_DATA_URL', dataUrl, filename, saveAs: true },
          (response: DownloadDataUrlResponse | undefined) => {
            if (chrome.runtime.lastError) {
              resolve(undefined);
              return;
            }
            resolve(response);
          },
        );
      });
      if (res?.cancelled) return 'cancelled';
      if (res?.ok) return 'saved';
    } catch {
      // Fall through to File System Access API / anchor fallback
    }
  }

  const pickerWin = window as unknown as {
    showSaveFilePicker?: (opts: {
      suggestedName: string;
      types: Array<{ accept: Record<string, string[]> }>;
    }) => Promise<{
      createWritable: () => Promise<{
        write: (data: Blob) => Promise<void>;
        close: () => Promise<void>;
      }>;
    }>;
  };

  if (typeof pickerWin.showSaveFilePicker === 'function') {
    try {
      const handle = await pickerWin.showSaveFilePicker({
        suggestedName: filename,
        types: [{ accept: { [mimeType]: [`.${extension}`] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(blob);
      await writable.close();
      return 'saved';
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
    }
  }

  try {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    return 'saved';
  } catch {
    return 'error';
  }
}

function copyImgSrcViaExecCommand(src: string): boolean {
  const container = document.createElement('div');
  container.contentEditable = 'true';
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.opacity = '0';

  let selection: Selection | null = null;
  try {
    const img = document.createElement('img');
    img.src = src;
    container.appendChild(img);
    document.body.appendChild(container);

    selection = window.getSelection();
    if (!selection) {
      return false;
    }

    const range = document.createRange();
    range.selectNodeContents(container);
    selection.removeAllRanges();
    selection.addRange(range);

    return document.execCommand('copy');
  } catch {
    return false;
  } finally {
    selection?.removeAllRanges();
    container.remove();
  }
}

/**
 * Copies a PNG diagram to the clipboard, constructing ClipboardItem synchronously to preserve
 * user activation and falling back to DOM selection + execCommand('copy') if needed.
 */
export async function copyDiagramPngToClipboard(pngBlobPromise: Promise<Blob>): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.write &&
    typeof ClipboardItem !== 'undefined'
  ) {
    try {
      const item = new ClipboardItem({ 'image/png': pngBlobPromise });
      await navigator.clipboard.write([item]);
      return true;
    } catch {
      // Fall through to DOM execCommand fallback
    }
  }

  try {
    const blob = await pngBlobPromise;
    const dataUrl = await blobToDataUrl(blob);
    return copyImgSrcViaExecCommand(dataUrl);
  } catch {
    return false;
  }
}

/**
 * Sanitizes a diagram base filename and appends the requested extension.
 */
export function buildDiagramFilename(baseName: string, extension: 'png' | 'svg'): string {
  const cleaned = baseName
    .trim()
    .replace(/\.(png|svg)$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  return `${cleaned || 'diagram'}.${extension}`;
}

/**
 * Extracts a sanitized image filename from a URL or `data:image/...` URI.
 */
export function extractImageFileName(src: string): string {
  const trimmed = src.trim();
  if (!trimmed) return 'image.png';

  const dataMatch = /^data:image\/([a-z0-9+.-]+);/i.exec(trimmed);
  if (dataMatch) {
    const rawExt = dataMatch[1].toLowerCase();
    const ext = rawExt === 'jpeg' ? 'jpg' : rawExt === 'svg+xml' ? 'svg' : rawExt;
    return `image.${ext}`;
  }

  let pathPart = trimmed.split(/[?#]/)[0];
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
    try {
      pathPart = new URL(trimmed).pathname;
    } catch {
      // fall back to stripped pathPart
    }
  }

  let decoded = pathPart;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    // keep raw segment
  }

  const normalized = decoded.replace(/\/+$/, '');
  const lastSlash = normalized.lastIndexOf('/');
  const baseName = lastSlash >= 0 ? normalized.slice(lastSlash + 1) : normalized;
  const sanitized = baseName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').trim();
  if (!sanitized || /^\.+$/.test(sanitized)) {
    return 'image.png';
  }
  return sanitized;
}

/**
 * Saves an image URL or data URI via Chrome downloads Save As dialog (with anchor fallback).
 */
export async function saveImageUrlAsFile(
  src: string,
  filename?: string,
): Promise<'saved' | 'cancelled' | 'error'> {
  const targetName = filename || extractImageFileName(src);

  if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage) {
    try {
      const res = await new Promise<DownloadDataUrlResponse | undefined>((resolve) => {
        chrome.runtime.sendMessage(
          { type: 'DOWNLOAD_URL', url: src, filename: targetName, saveAs: true },
          (response: DownloadDataUrlResponse | undefined) => {
            if (chrome.runtime.lastError) {
              resolve(undefined);
              return;
            }
            resolve(response);
          },
        );
      });
      if (res?.cancelled) return 'cancelled';
      if (res?.ok) return 'saved';
    } catch {
      // Fall through to anchor download fallback
    }
  }

  try {
    const link = document.createElement('a');
    link.href = src;
    link.download = targetName;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    return 'saved';
  } catch {
    return 'error';
  }
}

/**
 * Draws a loaded HTMLImageElement onto an offscreen canvas and encodes it as a PNG Blob.
 */
export async function renderImageElementToPngBlob(imgEl: HTMLImageElement): Promise<Blob> {
  const natW = imgEl.naturalWidth || imgEl.width;
  const natH = imgEl.naturalHeight || imgEl.height;
  if (!natW || !natH) {
    throw new Error('Image has zero dimensions');
  }

  const maxSide = 8192;
  const scale = Math.min(1, maxSide / Math.max(natW, natH));
  const targetW = Math.max(1, Math.round(natW * scale));
  const targetH = Math.max(1, Math.round(natH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('2D canvas context is unavailable');
  }

  ctx.drawImage(imgEl, 0, 0, targetW, targetH);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Failed to encode image as PNG blob'));
      }
    }, 'image/png');
  });
}

/**
 * Fetches an image via the extension background worker as a base64 data URL (avoids canvas tainting).
 */
export async function fetchImageDataUrlViaBackground(url: string): Promise<string | null> {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id || !chrome.runtime?.sendMessage) {
    return null;
  }

  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(
        { type: 'FETCH_IMAGE_DATA_URL', url },
        (res: FetchImageDataUrlResponse | undefined) => {
          if (chrome.runtime.lastError || !res?.ok || !res.dataUrl) {
            resolve(null);
            return;
          }
          resolve(res.dataUrl);
        },
      );
    } catch {
      resolve(null);
    }
  });
}

/**
 * Produces an untainted PNG Blob from an image URL or loaded element (falling back to background fetch).
 */
export async function renderImageSrcToPngBlob(
  src: string,
  imgEl?: HTMLImageElement | null,
): Promise<Blob> {
  if (imgEl && imgEl.complete && imgEl.naturalWidth > 0) {
    try {
      return await renderImageElementToPngBlob(imgEl);
    } catch {
      // Canvas may be tainted for file:// or cross-origin images; fall back below
    }
  }

  const dataUrl = src.startsWith('data:') ? src : await fetchImageDataUrlViaBackground(src);
  if (!dataUrl) {
    throw new Error('Could not load image data for PNG conversion');
  }

  const loadedImg = await loadImageWithTimeout(
    dataUrl,
    'Failed to decode fetched image data URL',
  );

  return renderImageElementToPngBlob(loadedImg);
}

/**
 * Copies an image URL to the clipboard as PNG (preserving user activation, with DOM copy fallback).
 */
export async function copyImageUrlToClipboard(
  src: string,
  imgEl?: HTMLImageElement | null,
): Promise<boolean> {
  const pngPromise = renderImageSrcToPngBlob(src, imgEl);
  const ok = await copyDiagramPngToClipboard(pngPromise);
  if (ok) return true;

  return copyImgSrcViaExecCommand(src);
}
