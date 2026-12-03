import type { DragEvent as ReactDragEvent } from 'react';
import type { ExtensionSettings } from '../../shared/types';
import {
  escapeShellPath,
  getDirName,
  getFileName,
  getRelativePath,
  sanitizeSingleLine,
} from './pathUtils';

type PayloadSettings = Pick<
  ExtensionSettings,
  'escapeMode' | 'appendTrailingSpace' | 'tocTemplate' | 'fileTemplate' | 'dirTemplate'
>;

function renderTemplate(
  template: string,
  variables: Record<string, string>,
  appendTrailingSpace: boolean,
): string {
  const rendered = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, key: string) =>
    key in variables ? variables[key] : match,
  );
  const singleLine = sanitizeSingleLine(rendered);
  return appendTrailingSpace && singleLine.length > 0 ? `${singleLine} ` : singleLine;
}

export function buildTocPayload(
  ctx: { path: string; heading: string; slug: string; level: number },
  settings: Pick<PayloadSettings, 'escapeMode' | 'tocTemplate' | 'appendTrailingSpace'>,
): string {
  const cleanPath = sanitizeSingleLine(ctx.path);
  return renderTemplate(
    settings.tocTemplate,
    {
      path: cleanPath,
      escapedPath: escapeShellPath(cleanPath, settings.escapeMode),
      fileName: getFileName(cleanPath),
      heading: sanitizeSingleLine(ctx.heading),
      slug: sanitizeSingleLine(ctx.slug),
      level: String(ctx.level),
    },
    settings.appendTrailingSpace,
  );
}

export function buildFilePayload(
  ctx: { path: string; baseDirPath: string },
  settings: Pick<PayloadSettings, 'escapeMode' | 'fileTemplate' | 'appendTrailingSpace'>,
): string {
  const cleanPath = sanitizeSingleLine(ctx.path);
  return renderTemplate(
    settings.fileTemplate,
    {
      path: cleanPath,
      escapedPath: escapeShellPath(cleanPath, settings.escapeMode),
      fileName: getFileName(cleanPath),
      relativePath: getRelativePath(ctx.baseDirPath, cleanPath),
    },
    settings.appendTrailingSpace,
  );
}

export function buildDirPayload(
  ctx: { path: string },
  settings: Pick<PayloadSettings, 'escapeMode' | 'dirTemplate' | 'appendTrailingSpace'>,
): string {
  const cleanPath = sanitizeSingleLine(ctx.path);
  return renderTemplate(
    settings.dirTemplate,
    {
      path: cleanPath,
      escapedPath: escapeShellPath(cleanPath, settings.escapeMode),
      dirName: getDirName(cleanPath),
    },
    settings.appendTrailingSpace,
  );
}

/**
 * Sets ONLY `text/plain` on DataTransfer so macOS Terminal.app and Ghostty
 * insert our formatted payload instead of prioritizing `text/uri-list`.
 * Also attaches a temporary drag ghost badge outside Shadow DOM.
 */
export function applyDragTransfer(
  e: DragEvent | ReactDragEvent,
  payload: string,
  badgeLabel?: string,
): void {
  const dt = e.dataTransfer;
  if (!dt) return;

  dt.clearData();
  dt.setData('text/plain', payload);
  dt.effectAllowed = 'copy';

  if (typeof document === 'undefined' || !document.body) return;

  const rawLabel = sanitizeSingleLine(badgeLabel ?? payload);
  if (!rawLabel) return;

  const ghost = document.createElement('div');
  const truncated = rawLabel.length > 56 ? `${rawLabel.slice(0, 56)}...` : rawLabel;
  ghost.textContent = truncated;
  Object.assign(ghost.style, {
    position: 'fixed',
    top: '-9999px',
    left: '-9999px',
    zIndex: '2147483647',
    padding: '6px 10px',
    borderRadius: '8px',
    background: '#0f172a',
    color: '#f8fafc',
    border: '1px solid #38bdf8',
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    fontSize: '12px',
    fontWeight: '500',
    boxShadow: '0 8px 20px rgba(0,0,0,0.35)',
    pointerEvents: 'none',
    whiteSpace: 'nowrap',
  });

  document.body.appendChild(ghost);
  try {
    dt.setDragImage(ghost, 12, 12);
  } catch {
    // Ignore if browser blocks custom drag image
  }
  requestAnimationFrame(() => {
    ghost.remove();
  });
}
