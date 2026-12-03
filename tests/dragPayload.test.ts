import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, TEMPLATE_PRESETS } from '../src/shared/storage';
import {
  applyDragTransfer,
  buildDirPayload,
  buildFilePayload,
  buildTocPayload,
} from '../src/content/utils/dragPayload';

describe('dragPayload', () => {
  const koreanPath = '/Users/test/내 문서/2026 프로젝트/스펙 (최종).md';

  it('formats TOC, File, and Dir payloads with Default Terminal/Ghostty preset', () => {
    const toc = buildTocPayload(
      {
        path: koreanPath,
        heading: '4.2 목차별\n접기 기능',
        slug: '42-목차별-접기-기능',
        level: 2,
      },
      DEFAULT_SETTINGS,
    );
    expect(toc).toBe("'/Users/test/내 문서/2026 프로젝트/스펙 (최종).md' # 4.2 목차별 접기 기능 ");
    expect(toc).not.toMatch(/[\r\n]/);

    const file = buildFilePayload(
      { path: koreanPath, baseDirPath: '/Users/test/내 문서' },
      DEFAULT_SETTINGS,
    );
    expect(file).toBe("'/Users/test/내 문서/2026 프로젝트/스펙 (최종).md' ");

    const dir = buildDirPayload(
      { path: '/Users/test/내 문서/2026 프로젝트' },
      DEFAULT_SETTINGS,
    );
    expect(dir).toBe("'/Users/test/내 문서/2026 프로젝트' ");
  });

  it('formats AI CLI preset (@path) cleanly', () => {
    const aiPreset = TEMPLATE_PRESETS.find((p) => p.id === 'ai-cli')!;
    const file = buildFilePayload(
      { path: '/Users/dev/docs/spec.md', baseDirPath: '/Users/dev/docs' },
      {
        escapeMode: aiPreset.escapeMode,
        fileTemplate: aiPreset.fileTemplate,
        appendTrailingSpace: false,
      },
    );
    expect(file).toBe('@/Users/dev/docs/spec.md');

    const spacedFile = buildFilePayload(
      { path: '/Users/dev/my docs/spec.md', baseDirPath: '/Users/dev' },
      {
        escapeMode: aiPreset.escapeMode,
        fileTemplate: aiPreset.fileTemplate,
        appendTrailingSpace: true,
      },
    );
    expect(spacedFile).toBe('@/Users/dev/my\\ docs/spec.md ');
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('sets only text/plain via applyDragTransfer, normalizes single-line ghost badges, and cleans up after rAF', () => {
    const clearData = vi.fn();
    const setData = vi.fn();
    const setDragImage = vi.fn();
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);

    const dataTransfer = {
      clearData,
      setData,
      setDragImage,
      effectAllowed: 'uninitialized',
    } as unknown as DataTransfer;

    applyDragTransfer(
      { dataTransfer } as DragEvent,
      "'/Users/dev/spec.md' ",
      `## Line1\nLine2 ${'x'.repeat(70)}`,
    );

    expect(clearData).toHaveBeenCalledTimes(1);
    expect(setData).toHaveBeenCalledTimes(1);
    expect(setData).toHaveBeenCalledWith('text/plain', "'/Users/dev/spec.md' ");
    expect(dataTransfer.effectAllowed).toBe('copy');
    expect(setDragImage).toHaveBeenCalledTimes(1);

    const ghost = document.body.lastElementChild as HTMLElement | null;
    expect(ghost).not.toBeNull();
    expect(ghost?.textContent).not.toMatch(/[\r\n]/);
    expect(ghost?.textContent?.endsWith('...')).toBe(true);
    expect((ghost?.textContent || '').length).toBe(59);

    const rafCallback = rafSpy.mock.calls[0]?.[0];
    expect(typeof rafCallback).toBe('function');
    rafCallback(0);
    expect(document.body.children.length).toBe(0);

    // Empty payload & empty badgeLabel skips creating an empty ghost badge
    applyDragTransfer({ dataTransfer } as DragEvent, '   ', '');
    expect(document.body.children.length).toBe(0);
  });
});
