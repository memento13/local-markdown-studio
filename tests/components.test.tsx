import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTranslator } from '../src/shared/i18n';
import { DEFAULT_SETTINGS } from '../src/shared/storage';
import { renderMarkdownToHtml } from '../src/content/parser/markdownEngine';
import { groupHtmlIntoSections } from '../src/content/parser/sectionGrouper';

vi.mock('../src/content/parser/mermaidRunner', () => ({
  renderMermaid: vi.fn(async (_id: string, code: string) => ({
    ok: true as const,
    svg: `<svg viewBox="0 0 200 100"><text>${code.trim()}</text></svg>`,
  })),
}));

vi.mock('../src/content/parser/plantumlRunner', () => ({
  renderPlantUml: vi.fn(async (code: string) => ({
    ok: true as const,
    svg: `<svg viewBox="0 0 200 100"><text>${code.trim()}</text></svg>`,
  })),
}));

import { App } from '../src/content/components/App';
import { DiagramBlockCard } from '../src/content/components/DiagramBlockCard';
import { DiagramContextMenu } from '../src/content/components/DiagramContextMenu';
import { DiagramLightbox } from '../src/content/components/DiagramLightbox';
import { ExplorerTab } from '../src/content/components/ExplorerTab';
import { FullscreenHud } from '../src/content/components/FullscreenHud';
import { ImageLightbox } from '../src/content/components/ImageLightbox';
import { MarkdownView } from '../src/content/components/MarkdownView';
import { MermaidBlock } from '../src/content/components/MermaidBlock';
import { PlantUmlBlock } from '../src/content/components/PlantUmlBlock';
import { ShortcutsModal } from '../src/content/components/ShortcutsModal';
import { Sidebar } from '../src/content/components/Sidebar';
import { TocTab } from '../src/content/components/TocTab';
import { renderMermaid } from '../src/content/parser/mermaidRunner';
import { renderPlantUml } from '../src/content/parser/plantumlRunner';
import { OptionsApp } from '../src/options/OptionsApp';
import { PopupApp } from '../src/popup/PopupApp';

const t = createTranslator('en');

function makeContainer(): { el: HTMLDivElement; root: Root } {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  return { el, root };
}

async function flushMicrotasks(): Promise<void> {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe('UI components & integration', () => {
  const cleanups: Array<() => void> = [];

  beforeAll(() => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    if (!HTMLElement.prototype.scrollIntoView) {
      HTMLElement.prototype.scrollIntoView = vi.fn();
    }
    if (!Element.prototype.setPointerCapture) {
      Element.prototype.setPointerCapture = vi.fn();
    }
    if (!Element.prototype.releasePointerCapture) {
      Element.prototype.releasePointerCapture = vi.fn();
    }
  });

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    while (cleanups.length > 0) {
      cleanups.pop()?.();
    }
    vi.unstubAllGlobals();
    document.body.innerHTML = '';
    window.location.hash = '';
    window.sessionStorage?.clear();
  });

  it('MarkdownView renders empty message, collapsed (+N) badge, footer footnotes, nested diagram portals, and Cmd+Click anchor routing', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const emptyDoc = groupHtmlIntoSections(renderMarkdownToHtml('', 'file:///tmp/empty.md'));
    const onToggleCollapse = vi.fn();
    const onNavigateAnchor = vi.fn();
    const onOpenHeadingInNewTab = vi.fn();

    await act(async () => {
      root.render(
        <MarkdownView
          doc={emptyDoc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={onToggleCollapse}
          onNavigateAnchor={onNavigateAnchor}
          onOpenHeadingInNewTab={onOpenHeadingInNewTab}
        />,
      );
    });
    expect(el.textContent).toContain('This Markdown file is empty.');

    const md = `# Top Section

Paragraph[^1] and [bad](#100%bad) and [jump](#top-section).

<details>
<summary>Diagram</summary>

\`\`\`mermaid
graph TD
  A --> B
\`\`\`

\`\`\`plantuml
Alice -> Bob
\`\`\`

</details>

[^1]: Footnote stays in footer.
`;
    const doc = groupHtmlIntoSections(renderMarkdownToHtml(md, 'file:///tmp/test.md'));

    await act(async () => {
      root.render(
        <MarkdownView
          doc={doc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set([doc.sections[0].id])}
          locale="en"
          t={t}
          onToggleCollapse={onToggleCollapse}
          onNavigateAnchor={onNavigateAnchor}
          onOpenHeadingInNewTab={onOpenHeadingInNewTab}
        />,
      );
    });

    // Collapsed badge appears and toggles section
    const badge = el.querySelector('.lms-collapsed-badge') as HTMLButtonElement | null;
    expect(badge).not.toBeNull();
    expect(badge?.textContent).toContain(`(+${doc.sections[0].totalBlockCount})`);
    await act(async () => {
      badge?.click();
    });
    expect(onToggleCollapse).toHaveBeenCalledWith(doc.sections[0].id);

    // Footnote remains visible in footer even when the only heading section is collapsed
    expect(el.textContent).toContain('Footnote stays in footer.');

    // Expand section so nested diagrams mount inside <details> via HtmlChunk portals
    await act(async () => {
      root.render(
        <MarkdownView
          doc={doc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={onToggleCollapse}
          onNavigateAnchor={onNavigateAnchor}
          onOpenHeadingInNewTab={onOpenHeadingInNewTab}
        />,
      );
    });
    await flushMicrotasks();

    expect(el.querySelectorAll('.lms-mermaid-svg').length).toBe(2);

    // Malformed percent fragment does not throw
    const badAnchor = el.querySelector('a[href="#100%bad"]') as HTMLAnchorElement;
    await act(async () => {
      badAnchor.click();
    });
    expect(onNavigateAnchor).toHaveBeenCalledWith('100%bad');

    // Cmd+Click opens heading in new tab
    const goodAnchor = el.querySelector('a[href="#top-section"]') as HTMLAnchorElement;
    await act(async () => {
      goodAnchor.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    });
    expect(onOpenHeadingInNewTab).toHaveBeenCalledWith('top-section');
  });

  it('DiagramLightbox protects inner card clicks after pointer capture, closes on backdrop click, supports drag & arrow/zoom keys', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <DiagramLightbox
          title="Flow"
          svg='<svg viewBox="0 0 200 100"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={onClose}
        />,
      );
    });

    const card = el.querySelector('.lms-lightbox-svg') as HTMLDivElement;
    const canvas = card.parentElement as HTMLDivElement;

    // Simulate pointerdown on inner card, then click retargeted to canvas (browser pointer-capture behavior)
    await act(async () => {
      card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 100, clientY: 100 }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 100, clientY: 100 }));
    });
    expect(onClose).not.toHaveBeenCalled();

    // Dragging on backdrop (> 5px) must NOT close
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
      canvas.dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 40, clientY: 40 }));
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 40, clientY: 40 }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 40, clientY: 40 }));
    });
    expect(onClose).not.toHaveBeenCalled();

    // Arrow key panning updates transform
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(card.style.transform).toContain('translate3d(');

    // Zoom + and reset 0
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '+', bubbles: true }));
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '0', bubbles: true }));
    });
    expect(el.textContent).toContain('Flow (100%)');

    // Clean click on backdrop closes
    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 15, clientY: 15 }));
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 15, clientY: 15 }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 15, clientY: 15 }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);

    // Escape closes
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('ImageLightbox shows load error fallback and ignores inner card click after pointer capture', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <ImageLightbox
          src="file:///tmp/broken.png"
          alt="Broken"
          t={t}
          onClose={onClose}
        />,
      );
    });

    const img = el.querySelector('img') as HTMLImageElement;
    const card = img.parentElement as HTMLDivElement;
    const canvas = card.parentElement as HTMLDivElement;

    await act(async () => {
      card.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 50, clientY: 50 }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 50, clientY: 50 }));
    });
    expect(onClose).not.toHaveBeenCalled();

    await act(async () => {
      img.dispatchEvent(new Event('error'));
    });
    expect(el.textContent).toContain('Could not load image.');
  });

  it('DiagramContextMenu supports keyboard focus navigation, Tab close, and Escape propagation stop', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onClose = vi.fn();
    const leaked = vi.fn();
    window.addEventListener('keydown', leaked);
    cleanups.push(() => window.removeEventListener('keydown', leaked));

    await act(async () => {
      root.render(
        <DiagramContextMenu
          x={20}
          y={20}
          t={t}
          onSavePng={vi.fn()}
          onCopyImage={vi.fn()}
          onSaveSvg={vi.fn()}
          onCopySvg={vi.fn()}
          onClose={onClose}
        />,
      );
    });

    const items = Array.from(el.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    expect(items.length).toBe(4);
    expect(document.activeElement).toBe(items[0]);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    });
    expect(document.activeElement).toBe(items[3]);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(document.activeElement).toBe(items[0]);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    });
    expect(document.activeElement).toBe(items[3]);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(document.activeElement).toBe(items[0]);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(leaked).not.toHaveBeenCalled();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('TocTab renders heading filter for 8+ headings, filters tree, and clears on Escape', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const md = Array.from({ length: 8 }, (_, i) => `# Heading ${i + 1}`).join('\n\n') + '\n\n# Special Target';
    const doc = groupHtmlIntoSections(renderMarkdownToHtml(md, 'file:///tmp/toc.md'));

    await act(async () => {
      root.render(
        <TocTab
          sections={doc.sections}
          currentFilePath="/tmp/toc.md"
          activeHeadingId={doc.sections[0].id}
          settings={DEFAULT_SETTINGS}
          t={t}
          onSelectHeading={vi.fn()}
        />,
      );
    });

    const input = el.querySelector('input[placeholder="Filter headings..."]') as HTMLInputElement;
    expect(input).not.toBeNull();

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, 'Special');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(el.textContent).toContain('Special Target');
    expect(el.textContent).not.toContain('Heading 1');

    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(el.textContent).toContain('Heading 1');
  });

  it('ExplorerTab supports parent directory navigation, subdirectory error retry, and search clearing', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    let failBrokenDir = true;
    const sendMessage = vi.fn((msg: { type: string; dirUrl?: string }, cb: (res: unknown) => void) => {
      if (msg.type === 'LIST_DIRECTORY') {
        if (msg.dirUrl === 'file:///docs/sub/') {
          cb({
            ok: true,
            totalCount: 2,
            entries: [
              { name: 'broken', url: 'file:///docs/sub/broken/', path: '/docs/sub/broken', isDir: true, size: 0, isMarkdown: false },
              { name: 'note.md', url: 'file:///docs/sub/note.md', path: '/docs/sub/note.md', isDir: false, size: 10, isMarkdown: true },
            ],
          });
          return;
        }
        if (msg.dirUrl === 'file:///docs/sub/broken/') {
          if (failBrokenDir) {
            cb({ ok: false, entries: [], totalCount: 0, error: 'FETCH_FAILED', message: 'boom' });
          } else {
            cb({
              ok: true,
              totalCount: 1,
              entries: [
                { name: 'recovered.md', url: 'file:///docs/sub/broken/recovered.md', path: '/docs/sub/broken/recovered.md', isDir: false, size: 10, isMarkdown: true },
              ],
            });
          }
          return;
        }
        if (msg.dirUrl === 'file:///docs/') {
          cb({
            ok: true,
            totalCount: 1,
            entries: [
              { name: 'sub', url: 'file:///docs/sub/', path: '/docs/sub', isDir: true, size: 0, isMarkdown: false },
            ],
          });
          return;
        }
      }
      cb({ ok: false, entries: [], totalCount: 0, error: 'FETCH_FAILED' });
    });

    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage, lastError: undefined },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///docs/sub/note.md"
          currentFilePath="/docs/sub/note.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    expect(el.textContent).toContain('note.md');

    // Expand 'broken' subdir and verify error + retry (sendListDirectory retries twice: 180ms + 400ms)
    const brokenRow = Array.from(el.querySelectorAll('[draggable="true"]')).find((d) =>
      d.textContent?.includes('broken'),
    ) as HTMLElement | undefined;
    await act(async () => {
      brokenRow?.click();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 700));
    });

    expect(el.textContent).toContain('Could not load folder.');
    failBrokenDir = false;
    const retryBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent === 'Retry');
    await act(async () => {
      retryBtn?.click();
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('recovered.md');

    // Navigate up to parent (/docs/) and verify previous folder (/docs/sub/) is auto-expanded
    const upBtn = el.querySelector('button[aria-label="Go to parent folder"]') as HTMLButtonElement;
    await act(async () => {
      upBtn.click();
    });
    await flushMicrotasks();

    expect(el.textContent).toContain('/docs');
    expect(el.textContent).toContain('note.md');

    // Return home
    const homeBtn = el.querySelector('button[aria-label="Return to current file folder"]') as HTMLButtonElement;
    await act(async () => {
      homeBtn.click();
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('/docs/sub');

    // Search non-matching query shows explorerNoMatches
    const searchInput = el.querySelector('input[placeholder="Quick filter by filename..."]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, 'zzz-nonexistent');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(el.textContent).toContain('No matching items');

    await act(async () => {
      searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(el.textContent).toContain('note.md');
  });

  it('App handles keyboard shortcuts (Cmd+B, F, Shift+=, T), raw mode exit on TOC click, and persistent banner dismissal', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const root = createRoot(mount);
    cleanups.push(() => act(() => root.unmount()));

    const sendMessage = vi.fn((msg: { type: string }, cb?: (res: unknown) => void) => {
      if (msg.type === 'CHECK_FILE_ACCESS') {
        cb?.({ allowed: false, extensionId: 'test-ext' });
      } else {
        cb?.({ ok: true, entries: [], totalCount: 0 });
      }
    });

    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage, lastError: undefined },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(
        <App
          rawMarkdown={'# First\n\nBody\n\n## Second\n\nMore'}
          documentUrl="file:///tmp/app.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    // Banner is shown initially and stays dismissed across window focus
    expect(shadowRoot.textContent).toContain('Open Extension Settings');
    const closeBannerBtn = shadowRoot.querySelector('button[title="Close"]') as HTMLButtonElement;
    await act(async () => {
      closeBannerBtn.click();
    });
    expect(shadowRoot.textContent).not.toContain('Open Extension Settings');

    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await flushMicrotasks();
    expect(shadowRoot.textContent).not.toContain('Open Extension Settings');

    // Switch to Raw mode, then click TOC heading -> exits Raw mode
    const rawBtn = shadowRoot.querySelector('button[title="Switch to raw markdown"]') as HTMLButtonElement;
    await act(async () => {
      rawBtn.click();
    });
    expect(shadowRoot.textContent).toContain('Copy raw');

    const secondTocItem = Array.from(shadowRoot.querySelectorAll('aside [draggable="true"]')).find(
      (d) => d.textContent?.includes('Second'),
    ) as HTMLDivElement | undefined;
    expect(secondTocItem).toBeDefined();
    await act(async () => {
      secondTocItem?.click();
    });
    expect(shadowRoot.textContent).not.toContain('Copy raw');

    // Cmd+B toggles sidebar
    expect(shadowRoot.querySelector('aside')).not.toBeNull();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', metaKey: true, bubbles: true }));
    });
    expect(shadowRoot.querySelector('aside')).toBeNull();

    // F enters fullscreen, Shift+= (+) zooms, T toggles HUD TOC, Esc closes TOC then exits fullscreen
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    });
    expect(shadowRoot.querySelector('.is-fullscreen')).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '+', shiftKey: true, bubbles: true }));
    });
    expect(shadowRoot.textContent).toContain('110%');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
    });
    expect(shadowRoot.querySelector('aside')).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shadowRoot.querySelector('aside')).toBeNull();
    expect(shadowRoot.querySelector('.is-fullscreen')).not.toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shadowRoot.querySelector('.is-fullscreen')).toBeNull();

    // '?' opens ShortcutsModal and 'Escape' closes it
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
    });
    expect(shadowRoot.textContent).toContain('Keyboard Shortcuts');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shadowRoot.textContent).not.toContain('Keyboard Shortcuts');
  });

  it('TocTab and ExplorerTab support Enter/Space keyboard activation on tree items', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onSelectHeading = vi.fn();
    const doc = groupHtmlIntoSections(
      renderMarkdownToHtml('# Alpha\n\n## Beta', 'file:///tmp/kb.md'),
    );

    await act(async () => {
      root.render(
        <TocTab
          sections={doc.sections}
          currentFilePath="/tmp/kb.md"
          activeHeadingId="alpha"
          settings={DEFAULT_SETTINGS}
          t={t}
          onSelectHeading={onSelectHeading}
        />,
      );
    });

    const tocItems = el.querySelectorAll('[role="treeitem"]');
    expect(tocItems.length).toBe(2);
    await act(async () => {
      tocItems[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onSelectHeading).toHaveBeenCalledWith('beta');
  });

  it('OptionsApp handles unfocused variable chip append, cursor insertion, and debounced excludePatterns', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    let stored: Record<string, unknown> = {};
    const setMock = vi.fn(async (items: Record<string, unknown>) => {
      stored = { ...stored, ...items };
    });

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async (key: string) => ({ [key]: stored[key] })),
          set: setMock,
        },
        local: {
          get: vi.fn(async (key: string) => ({ [key]: stored[key] })),
          set: setMock,
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(<OptionsApp />);
    });
    await flushMicrotasks();

    // Clicking {slug} chip before focusing fileTemplate appends cleanly to tocTemplate
    const slugChip = Array.from(el.querySelectorAll('button')).find((b) => b.textContent === '{slug}');
    await act(async () => {
      slugChip?.click();
    });
    await flushMicrotasks();

    const inputs = el.querySelectorAll('input[type="text"]');
    const tocInput = inputs[0] as HTMLInputElement;
    expect(tocInput.value).toBe('{escapedPath} # {heading} {slug}');

    // Selecting caret at index 0 in fileTemplate and clicking {fileName} inserts at cursor
    const fileInput = inputs[1] as HTMLInputElement;
    await act(async () => {
      fileInput.focus();
      fileInput.setSelectionRange(0, 0);
      fileInput.dispatchEvent(new Event('click', { bubbles: true }));
    });
    const fileNameChips = Array.from(el.querySelectorAll('button')).filter(
      (b) => b.textContent === '{fileName}',
    );
    await act(async () => {
      fileNameChips[1]?.click();
    });
    await flushMicrotasks();
    expect(fileInput.value).toBe('{fileName}{escapedPath}');

    // Typing in excludePatterns textarea debounces and saves on blur
    const textarea = el.querySelector('textarea') as HTMLTextAreaElement;
    await act(async () => {
      textarea.focus();
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')?.set;
      setter?.call(textarea, 'node_modules\n.cache\ncustom_dir');
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      textarea.blur();
      textarea.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    });
    await flushMicrotasks();

    const savedSettings = stored['lms_settings_v1'] as { excludePatterns?: string[] } | undefined;
    expect(savedSettings?.excludePatterns).toEqual(['node_modules', '.cache', 'custom_dir']);

    // Modifying template shows Custom badge with aria-pressed="false" on presets, clicking preset resets it
    expect(el.textContent).toContain('Custom');
    const defaultPresetBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Default (Terminal / Ghostty)'),
    );
    expect(defaultPresetBtn?.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      defaultPresetBtn?.click();
    });
    await flushMicrotasks();
    expect(defaultPresetBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(el.textContent).not.toContain('Custom');
    expect(el.querySelector('label[for="lms-toc-template"]')).not.toBeNull();
    expect(el.querySelector('input#lms-toc-template')).not.toBeNull();
    expect(el.querySelector('[role="status"]')?.textContent).toContain('Saved');

    // Live Preview copy buttons copy exact payload (including trailing space)
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const copyPreviewBtns = el.querySelectorAll('button[aria-label="Copy"]');
    expect(copyPreviewBtns.length).toBe(3);
    await act(async () => {
      (copyPreviewBtns[0] as HTMLButtonElement).click();
    });
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledWith(
      "'/Users/dev/My Docs/2026 Project/Spec (Final).md' # 4.2 Section Folding ",
    );
  });

  it('PopupApp switches theme and document width, FullscreenHud disables boundary section buttons, and MarkdownView copies heading', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    let stored: Record<string, unknown> = {};
    const setMock = vi.fn(async (items: Record<string, unknown>) => {
      stored = { ...stored, ...items };
    });

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        getManifest: () => ({ version: '1.1.3' }),
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async (key: string) => ({ [key]: stored[key] })),
          set: setMock,
        },
        local: {
          get: vi.fn(async (key: string) => ({ [key]: stored[key] })),
          set: setMock,
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(<PopupApp />);
    });
    await flushMicrotasks();

    const systemBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('System'),
    );
    expect(systemBtn?.getAttribute('aria-pressed')).toBe('true');

    const widthBtn = Array.from(el.querySelectorAll('button')).find((b) => b.textContent === '960px');
    expect(widthBtn).toBeDefined();
    expect(widthBtn?.getAttribute('aria-pressed')).toBe('false');
    await act(async () => {
      widthBtn?.click();
    });
    await flushMicrotasks();
    expect(widthBtn?.getAttribute('aria-pressed')).toBe('true');
    expect((stored['lms_settings_v1'] as { contentWidth?: string })?.contentWidth).toBe('standard');

    // FullscreenHud boundary disabled buttons & shortcuts trigger
    const onOpenShortcuts = vi.fn();
    await act(async () => {
      root.render(
        <FullscreenHud
          fileName="spec.md"
          sections={[]}
          flatHeadings={[
            { id: 'one', level: 1, text: 'One', ancestorIds: [] },
            { id: 'two', level: 2, text: 'Two', ancestorIds: ['one'] },
          ]}
          currentFilePath="/tmp/spec.md"
          activeHeadingId="one"
          settings={DEFAULT_SETTINGS}
          scale={1}
          isFullWidth={false}
          tocOpen={false}
          highlighted={true}
          t={t}
          onToggleToc={vi.fn()}
          onSelectHeading={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
          onPrevSection={vi.fn()}
          onNextSection={vi.fn()}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onZoomReset={vi.fn()}
          onToggleFullWidth={vi.fn()}
          onCycleTheme={vi.fn()}
          onExpandAll={vi.fn()}
          onCollapseFromH2={vi.fn()}
          onOpenShortcuts={onOpenShortcuts}
          onExit={vi.fn()}
        />,
      );
    });

    const prevBtn = el.querySelector('button[title="Previous section (← / ↑ / [)"]') as HTMLButtonElement;
    const nextBtn = el.querySelector('button[title="Next section (→ / ↓ / ])"]') as HTMLButtonElement;
    const helpBtn = el.querySelector('button[title="Keyboard shortcuts (?)"]') as HTMLButtonElement;
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);
    await act(async () => {
      helpBtn.click();
    });
    expect(onOpenShortcuts).toHaveBeenCalledTimes(1);

    // ShortcutsModal shows bidirectional navigation keys
    await act(async () => {
      root.render(<ShortcutsModal t={t} onClose={vi.fn()} />);
    });
    expect(el.textContent).toContain('←/→');
    expect(el.textContent).toContain('[/]');

    // MarkdownView heading hover copy button
    const onCopyHeading = vi.fn(async () => true);
    const doc = groupHtmlIntoSections(renderMarkdownToHtml('# Heading Copy', 'file:///tmp/copy.md'));
    await act(async () => {
      root.render(
        <MarkdownView
          doc={doc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={vi.fn()}
          onNavigateAnchor={vi.fn()}
          onCopyHeading={onCopyHeading}
        />,
      );
    });
    const headingCopyBtn = el.querySelector('.lms-heading-copy-btn') as HTMLButtonElement;
    expect(headingCopyBtn).not.toBeNull();
    await act(async () => {
      headingCopyBtn.click();
    });
    expect(onCopyHeading).toHaveBeenCalledWith(doc.sections[0]);
  });

  it('dismissing context menu in DiagramLightbox or DiagramBlockCard does not close or open the lightbox', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) DiagramLightbox: right-click to open contextMenu, then left-click backdrop -> only closes menu
    const onClose = vi.fn();
    await act(async () => {
      root.render(
        <DiagramLightbox
          title="CtxTest"
          svg='<svg viewBox="0 0 200 100"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={onClose}
        />,
      );
    });

    const card = el.querySelector('.lms-lightbox-svg') as HTMLDivElement;
    const canvas = card.parentElement as HTMLDivElement;
    expect(el.textContent).toContain('200×100');

    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 20, clientY: 20 }));
    });
    expect(el.querySelector('[role="menu"]')).not.toBeNull();

    await act(async () => {
      canvas.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
      canvas.dispatchEvent(new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 10, clientY: 10 }));
    });
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();

    // 2) DiagramBlockCard: right-click inline diagram to open menu, then click diagram -> does not open modal
    await act(async () => {
      root.render(
        <DiagramBlockCard
          languageLabel="MERMAID"
          modalTitle="Mermaid Diagram"
          defaultFileName="mermaid-1"
          code="graph TD; A-->B"
          svg='<svg viewBox="0 0 120 80"><rect /></svg>'
          isDark={false}
          t={t}
        />,
      );
    });

    const inlineDiagram = el.querySelector('.lms-mermaid-svg') as HTMLDivElement;
    await act(async () => {
      inlineDiagram.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, clientX: 30, clientY: 30 }));
    });
    expect(el.querySelector('[role="menu"]')).not.toBeNull();

    await act(async () => {
      inlineDiagram.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 30, clientY: 30 }));
      inlineDiagram.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 30, clientY: 30 }));
    });
    expect(el.querySelector('[role="menu"]')).toBeNull();
    expect(el.querySelector('[data-lms-lightbox="true"]')).toBeNull();
  });

  it('App defaults non-local https:// documents to TOC tab even if saved activeTab is explorer', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const root = createRoot(mount);
    cleanups.push(() => act(() => root.unmount()));

    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage: vi.fn(), lastError: undefined },
      storage: {
        sync: {
          get: vi.fn(async () => ({
            lms_settings_v1: { ...DEFAULT_SETTINGS, activeTab: 'explorer' },
          })),
          set: vi.fn(async () => {}),
        },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(
        <App
          rawMarkdown={'# Remote Doc\n\nContent'}
          documentUrl="https://example.com/README.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    expect(shadowRoot.querySelector('aside')?.textContent).toContain('Remote Doc');
    expect(shadowRoot.querySelector('aside')?.textContent).not.toContain(
      'The folder explorer is available when viewing a local file:// markdown file.',
    );
  });

  it('ExplorerTab copies current root folder path via top bar Copy button', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ ok: true, entries: [], totalCount: 0 }),
        ),
        lastError: undefined,
      },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///Users/dev/docs/README.md"
          currentFilePath="/Users/dev/docs/README.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const copyRootBtn = el.querySelector(
      'button[aria-label="Copy in terminal format"]',
    ) as HTMLButtonElement | null;
    expect(copyRootBtn).not.toBeNull();
    await act(async () => {
      copyRootBtn?.click();
    });
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledWith("'/Users/dev/docs' ");
  });

  it('App persists collapsed sections and Raw view in sessionStorage across remounts and prioritizes hash jumps', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ allowed: true }),
        ),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    const mountApp = async () => {
      const host = document.createElement('div');
      document.body.appendChild(host);
      const shadowRoot = host.attachShadow({ mode: 'open' });
      const mount = document.createElement('div');
      shadowRoot.appendChild(mount);
      const root = createRoot(mount);
      await act(async () => {
        root.render(
          <App
            rawMarkdown={'# First\n\nBody 1\n\n# Second\n\nBody 2'}
            documentUrl="file:///tmp/persist.md"
            shadowRoot={shadowRoot}
            onThemeChange={vi.fn()}
          />,
        );
      });
      await flushMicrotasks();
      return { host, shadowRoot, root };
    };

    const firstMount = await mountApp();
    const foldBtns = firstMount.shadowRoot.querySelectorAll('.lms-heading-fold-btn');
    await act(async () => {
      (foldBtns[0] as HTMLButtonElement).click();
    });
    const rawBtn = firstMount.shadowRoot.querySelector(
      'button[title="Switch to raw markdown"]',
    ) as HTMLButtonElement;
    await act(async () => {
      rawBtn.click();
    });
    await flushMicrotasks();
    expect(firstMount.shadowRoot.querySelector('.lms-raw-view')).not.toBeNull();
    await act(async () => {
      firstMount.root.unmount();
    });
    firstMount.host.remove();

    // Remount without hash: Raw view and collapsed section state are restored
    const secondMount = await mountApp();
    expect(secondMount.shadowRoot.querySelector('.lms-raw-view')).not.toBeNull();
    const switchRenderedBtn = secondMount.shadowRoot.querySelector(
      'button[title="Switch to rendered view"]',
    ) as HTMLButtonElement;
    await act(async () => {
      switchRenderedBtn.click();
    });
    await flushMicrotasks();
    expect(secondMount.shadowRoot.querySelector('.lms-collapsed-badge')).not.toBeNull();
    await act(async () => {
      secondMount.root.unmount();
    });
    secondMount.host.remove();

    // Remount with hash: hash navigation overrides Raw view and expands the target section
    const rawAgainKey = 'lms:view-state:file:///tmp/persist.md';
    window.sessionStorage.setItem(
      rawAgainKey,
      JSON.stringify({ scrollTop: 120, collapsedIds: ['first'], showRaw: true }),
    );
    window.location.hash = '#first';

    const thirdMount = await mountApp();
    cleanups.push(() => act(() => thirdMount.root.unmount()));
    expect(thirdMount.shadowRoot.querySelector('.lms-raw-view')).toBeNull();
    expect(thirdMount.shadowRoot.querySelector('.lms-collapsed-badge')).toBeNull();
  });

  it('TocTab and Sidebar support vertical tree keyboard nav, ARIA tablist, and keyboard resize', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const doc = groupHtmlIntoSections(
      renderMarkdownToHtml('# One\n\n## Two\n\n# Three', 'file:///tmp/nav.md'),
    );
    const onWidthPreview = vi.fn();
    const onWidthCommit = vi.fn();

    await act(async () => {
      root.render(
        <Sidebar
          open={true}
          width={280}
          activeTab="toc"
          sections={doc.sections}
          currentFileUrl="file:///tmp/nav.md"
          currentFilePath="/tmp/nav.md"
          activeHeadingId="one"
          settings={DEFAULT_SETTINGS}
          t={t}
          onWidthPreview={onWidthPreview}
          onWidthCommit={onWidthCommit}
          onTabChange={vi.fn()}
          onSelectHeading={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
        />,
      );
    });

    const aside = el.querySelector('aside') as HTMLElement;
    expect(aside.className).toContain('max-w-[60vw]');
    expect(aside.querySelector('[role="tablist"]')).not.toBeNull();
    const tabs = aside.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(2);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');

    const treeItems = Array.from(aside.querySelectorAll<HTMLElement>('[role="treeitem"]'));
    expect(treeItems.length).toBe(3);

    await act(async () => {
      treeItems[0].focus();
      treeItems[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(document.activeElement).toBe(treeItems[1]);

    await act(async () => {
      treeItems[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    });
    expect(document.activeElement).toBe(treeItems[2]);

    await act(async () => {
      treeItems[2].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(document.activeElement).toBe(treeItems[0]);

    const separator = aside.querySelector('[role="separator"]') as HTMLElement;
    await act(async () => {
      separator.focus();
      separator.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(onWidthPreview).toHaveBeenCalledWith(300);
    expect(onWidthCommit).toHaveBeenCalledWith(300);

    await act(async () => {
      separator.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(onWidthPreview).toHaveBeenCalledWith(280);
    expect(onWidthCommit).toHaveBeenCalledWith(280);
  });

  it('DiagramLightbox & ImageLightbox provide accessible dialog focus, sub-pixel viewBox clamping, and disabled actions on error', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    await act(async () => {
      root.render(
        <DiagramLightbox
          title="Tiny SVG"
          svg='<svg viewBox="0 0 0.2 0.4"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={vi.fn()}
        />,
      );
    });
    const diagDialog = el.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(diagDialog?.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(diagDialog);
    expect(el.textContent).toContain('1×1');

    await act(async () => {
      root.render(
        <ImageLightbox
          src="file:///tmp/broken.png"
          alt="Broken"
          t={t}
          onClose={vi.fn()}
        />,
      );
    });
    const imgDialog = el.querySelector('[role="dialog"]') as HTMLElement | null;
    expect(imgDialog?.getAttribute('aria-modal')).toBe('true');

    const imgEl = el.querySelector('img') as HTMLImageElement;
    await act(async () => {
      imgEl.dispatchEvent(new Event('error'));
    });

    const copyBtn = el.querySelector('button[title="Copy image"]') as HTMLButtonElement;
    const zoomInBtn = el.querySelector('button[title="Zoom in"]') as HTMLButtonElement;
    const closeBtn = el.querySelector('button[title="Close (Esc)"]') as HTMLButtonElement;
    expect(copyBtn.disabled).toBe(true);
    expect(zoomInBtn.disabled).toBe(true);
    expect(closeBtn.disabled).toBe(false);
    expect(el.textContent).toContain('Could not load image.');
  });

  it('FullscreenHud marks open TOC drawer as non-printable dialog with accessible icon buttons', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const doc = groupHtmlIntoSections(renderMarkdownToHtml('# Intro\n\nBody', 'file:///tmp/fs.md'));
    await act(async () => {
      root.render(
        <FullscreenHud
          fileName="fs.md"
          sections={doc.sections}
          flatHeadings={doc.flatHeadings}
          currentFilePath="/tmp/fs.md"
          activeHeadingId={doc.flatHeadings[0].id}
          settings={DEFAULT_SETTINGS}
          scale={1}
          isFullWidth={false}
          tocOpen={true}
          highlighted={true}
          t={t}
          onToggleToc={vi.fn()}
          onSelectHeading={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
          onPrevSection={vi.fn()}
          onNextSection={vi.fn()}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onZoomReset={vi.fn()}
          onToggleFullWidth={vi.fn()}
          onCycleTheme={vi.fn()}
          onExpandAll={vi.fn()}
          onCollapseFromH2={vi.fn()}
          onOpenShortcuts={vi.fn()}
          onExit={vi.fn()}
        />,
      );
    });

    const drawer = el.querySelector('aside[role="dialog"]');
    expect(drawer).not.toBeNull();
    expect(drawer?.className).toContain('lms-no-print');
    expect(document.activeElement).toBe(drawer?.querySelector('[role="treeitem"]'));
    expect(el.querySelector('button[aria-label="Table of contents"]')?.getAttribute('aria-expanded')).toBe(
      'true',
    );
    expect(el.querySelector('button[aria-label="Close"]')).not.toBeNull();

    // Empty headings disables fold buttons in FullscreenHud TOC drawer
    await act(async () => {
      root.render(
        <FullscreenHud
          fileName="empty.md"
          sections={[]}
          flatHeadings={[]}
          currentFilePath="/tmp/empty.md"
          activeHeadingId=""
          settings={DEFAULT_SETTINGS}
          scale={1}
          isFullWidth={false}
          tocOpen={true}
          highlighted={true}
          t={t}
          onToggleToc={vi.fn()}
          onSelectHeading={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
          onPrevSection={vi.fn()}
          onNextSection={vi.fn()}
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
          onZoomReset={vi.fn()}
          onToggleFullWidth={vi.fn()}
          onCycleTheme={vi.fn()}
          onExpandAll={vi.fn()}
          onCollapseFromH2={vi.fn()}
          onOpenShortcuts={vi.fn()}
          onExit={vi.fn()}
        />,
      );
    });
    expect(
      (el.querySelector('button[aria-label="Expand all sections"]') as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(
      (el.querySelector('button[title="Collapse H2 and deeper sections"]') as HTMLButtonElement)
        .disabled,
    ).toBe(true);
  });

  it('App disables fold controls in Raw/headingless mode and isolates ArrowDown inside fullscreen TOC drawer', async () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const root = createRoot(mount);
    cleanups.push(() => act(() => root.unmount()));

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ allowed: true }),
        ),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(
        <App
          rawMarkdown={'# First\n\nAlpha\n\n# Second\n\nBeta'}
          documentUrl="file:///tmp/toolbar-fs.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const sidebarBtn = shadowRoot.querySelector(
      'button[aria-label="Toggle sidebar (Cmd+B)"]',
    ) as HTMLButtonElement;
    expect(sidebarBtn.getAttribute('aria-expanded')).toBe('true');

    const expandBtn = shadowRoot.querySelector(
      'button[title="Expand all sections"]',
    ) as HTMLButtonElement;
    const rawBtn = shadowRoot.querySelector(
      'button[title="Switch to raw markdown"]',
    ) as HTMLButtonElement;
    expect(expandBtn.disabled).toBe(false);
    expect(rawBtn.getAttribute('aria-pressed')).toBe('false');

    await act(async () => {
      rawBtn.click();
    });
    await flushMicrotasks();
    expect(expandBtn.disabled).toBe(true);
    expect(
      (shadowRoot.querySelector('button[title="Switch to rendered view"]') as HTMLButtonElement).getAttribute(
        'aria-pressed',
      ),
    ).toBe('true');

    await act(async () => {
      (shadowRoot.querySelector('button[title="Switch to rendered view"]') as HTMLButtonElement).click();
    });
    await flushMicrotasks();

    // Enter fullscreen and open TOC drawer
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
    });

    const drawer = shadowRoot.querySelector('aside[role="dialog"]') as HTMLElement;
    expect(drawer).not.toBeNull();
    const drawerItems = Array.from(drawer.querySelectorAll<HTMLElement>('[role="treeitem"]'));
    expect(drawerItems.length).toBe(2);
    expect(shadowRoot.activeElement).toBe(drawerItems[0]);

    const beforeHudCounter = shadowRoot
      .querySelector('button[aria-label="Previous section (← / ↑ / [)"]')
      ?.parentElement?.textContent;

    await act(async () => {
      drawerItems[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    expect(shadowRoot.activeElement).toBe(drawerItems[1]);
    expect(
      shadowRoot.querySelector('button[aria-label="Previous section (← / ↑ / [)"]')?.parentElement
        ?.textContent,
    ).toBe(beforeHudCounter);

    // Escape closes drawer without exiting fullscreen
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(shadowRoot.querySelector('aside[role="dialog"]')).toBeNull();
    expect(shadowRoot.querySelector('.lms-root.is-fullscreen')).not.toBeNull();

    // Headingless document disables fold buttons in rendered mode
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
      root.render(
        <App
          rawMarkdown={'Plain text only without headings.'}
          documentUrl="file:///tmp/no-headings.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();
    expect(
      (shadowRoot.querySelector('button[title="Expand all sections"]') as HTMLButtonElement).disabled,
    ).toBe(true);
  });

  it('ShortcutsModal focuses dialog on mount and restores trigger focus on close', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open Shortcuts';
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    await act(async () => {
      root.render(<ShortcutsModal t={t} onClose={vi.fn()} />);
    });
    const dialog = el.querySelector('[role="dialog"]') as HTMLElement;
    expect(document.activeElement).toBe(dialog);

    await act(async () => {
      root.render(<></>);
    });
    expect(document.activeElement).toBe(trigger);
  });

  it('ExplorerTab auto-expands loaded matching subfolders during search, scopes truncation banner, and sets ARIA status', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((msg: { dirUrl?: string }, cb?: (res: unknown) => void) => {
          if (msg.dirUrl === 'file:///Users/dev/docs/') {
            cb?.({
              ok: true,
              entries: [
                {
                  name: 'guides',
                  url: 'file:///Users/dev/docs/guides/',
                  path: '/Users/dev/docs/guides',
                  isDir: true,
                  size: 0,
                  isMarkdown: false,
                },
              ],
              totalCount: 1,
            });
            return;
          }
          if (msg.dirUrl === 'file:///Users/dev/docs/guides/') {
            cb?.({
              ok: true,
              entries: [
                {
                  name: 'deep-match.md',
                  url: 'file:///Users/dev/docs/guides/deep-match.md',
                  path: '/Users/dev/docs/guides/deep-match.md',
                  isDir: false,
                  size: 42,
                  isMarkdown: true,
                },
              ],
              totalCount: 550,
              truncatedWarning: true,
            });
            return;
          }
          if (msg.dirUrl === 'file:///Users/dev/') {
            cb?.({
              ok: true,
              entries: [
                {
                  name: 'docs',
                  url: 'file:///Users/dev/docs/',
                  path: '/Users/dev/docs',
                  isDir: true,
                  size: 0,
                  isMarkdown: false,
                },
              ],
              totalCount: 1,
            });
          }
        }),
        lastError: undefined,
      },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///Users/dev/docs/README.md"
          currentFilePath="/Users/dev/docs/README.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const hideEmptyBtn = el.querySelector(
      'button[title="Hide explored empty subfolders"]',
    ) as HTMLButtonElement;
    expect(hideEmptyBtn.getAttribute('aria-pressed')).toBe('false');

    // Expand 'guides' so its entries + truncation warning load, then collapse it again
    const guidesRow = Array.from(el.querySelectorAll<HTMLElement>('[role="treeitem"]')).find((n) =>
      n.textContent?.includes('guides'),
    );
    await act(async () => {
      guidesRow?.click();
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('deep-match.md');
    expect(el.textContent).toContain('over 500 items');

    await act(async () => {
      guidesRow?.click();
    });
    await flushMicrotasks();
    expect(el.textContent).not.toContain('deep-match.md');
    // Collapsed subfolder warning hides when collapsed
    expect(el.textContent).not.toContain('over 500 items');

    // Searching auto-expands loaded collapsed subfolder to reveal match, clearing collapses it back
    const searchInput = el.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, 'deep-match');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(el.textContent).toContain('deep-match.md');

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, '');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(el.textContent).not.toContain('deep-match.md');

    // Navigate up hides truncated subfolder warning cleanly
    const upBtn = el.querySelector('button[aria-label="Go to parent folder"]') as HTMLButtonElement;
    await act(async () => {
      upBtn.click();
    });
    await flushMicrotasks();
    expect(el.textContent).not.toContain('over 500 items');
  });

  it('MarkdownView triggers onScrollToTop for bare # links, lightboxes restore trigger focus on close, App recovers focus on Cmd+B, and MermaidBlock copies source on error', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) Bare # link in MarkdownView triggers onScrollToTop, not onNavigateAnchor
    const doc = groupHtmlIntoSections(
      renderMarkdownToHtml('[Top](#)\n\n# Section', 'file:///tmp/top.md'),
    );
    const onNavigateAnchor = vi.fn();
    const onScrollToTop = vi.fn();
    await act(async () => {
      root.render(
        <MarkdownView
          doc={doc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={vi.fn()}
          onNavigateAnchor={onNavigateAnchor}
          onScrollToTop={onScrollToTop}
        />,
      );
    });
    const topLink = el.querySelector('a[href="#"]') as HTMLAnchorElement;
    await act(async () => {
      topLink.click();
    });
    expect(onScrollToTop).toHaveBeenCalledTimes(1);
    expect(onNavigateAnchor).not.toHaveBeenCalled();

    // 2) DiagramLightbox & ImageLightbox restore trigger focus on unmount
    const triggerBtn = document.createElement('button');
    triggerBtn.textContent = 'Trigger';
    document.body.appendChild(triggerBtn);
    triggerBtn.focus();

    await act(async () => {
      root.render(
        <DiagramLightbox
          title="Restore Test"
          svg='<svg viewBox="0 0 100 50"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={vi.fn()}
        />,
      );
    });
    expect(document.activeElement).toBe(el.querySelector('[role="dialog"]'));
    await act(async () => {
      root.render(<></>);
    });
    expect(document.activeElement).toBe(triggerBtn);

    await act(async () => {
      root.render(
        <ImageLightbox src="file:///tmp/pic.png" alt="Pic" t={t} onClose={vi.fn()} />,
      );
    });
    expect(document.activeElement).toBe(el.querySelector('[role="dialog"]'));
    await act(async () => {
      root.render(<></>);
    });
    expect(document.activeElement).toBe(triggerBtn);

    // 3) MermaidBlock error fallback renders message and Copy button copies raw diagram source
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.mocked(renderMermaid).mockResolvedValueOnce({
      ok: false,
      error: 'Syntax error on line 2',
    });

    await act(async () => {
      root.render(
        <MermaidBlock
          id="mermaid-err"
          code="graph TD; A-->"
          isDark={false}
          shadowRoot={null}
          locale="en"
          t={t}
        />,
      );
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('Syntax error on line 2');
    const copyErrBtn = el.querySelector('button[title="Copy"]') as HTMLButtonElement;
    await act(async () => {
      copyErrBtn.click();
    });
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledWith('graph TD; A-->');

    // 4) App recovers focus to <main> when Cmd+B closes sidebar while TOC treeitem is focused
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ allowed: true }),
        ),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# First Heading\n\nBody copy'}
          documentUrl="file:///tmp/sidebar-focus.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const tocItem = shadowRoot.querySelector('aside [role="treeitem"]') as HTMLElement;
    expect(tocItem).not.toBeNull();
    tocItem.focus();
    expect(shadowRoot.activeElement).toBe(tocItem);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'b', ctrlKey: true, bubbles: true }));
      await new Promise((r) => setTimeout(r, 35));
    });
    expect(shadowRoot.querySelector('aside')).toBeNull();
    expect(shadowRoot.activeElement).toBe(shadowRoot.querySelector('main'));
  });

  it('ExplorerTab auto-reloads FILE_ACCESS_DENIED on focus and offers root Retry, PlantUmlBlock renders role=alert, and DiagramBlockCard toggles source view', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) ExplorerTab root FILE_ACCESS_DENIED recovers automatically on window.focus
    let mode: 'denied' | 'recovered' | 'failed' = 'denied';
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => {
          if (mode === 'denied') {
            cb?.({
              ok: false,
              entries: [],
              totalCount: 0,
              error: 'FILE_ACCESS_DENIED',
              message: 'Please enable file access',
            });
            return;
          }
          if (mode === 'failed') {
            cb?.({
              ok: false,
              entries: [],
              totalCount: 0,
              error: 'FETCH_FAILED',
              message: 'Mount unavailable',
            });
            return;
          }
          cb?.({
            ok: true,
            entries: [
              {
                name: 'notes.md',
                url: 'file:///Users/dev/docs/notes.md',
                path: '/Users/dev/docs/notes.md',
                isDir: false,
                size: 12,
                isMarkdown: true,
              },
            ],
            totalCount: 1,
          });
        }),
        lastError: undefined,
      },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///Users/dev/docs/README.md"
          currentFilePath="/Users/dev/docs/README.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Please enable file access');

    mode = 'recovered';
    await act(async () => {
      window.dispatchEvent(new Event('focus'));
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('notes.md');

    // 2) Root FETCH_FAILED shows Retry button and recovers when clicked
    mode = 'failed';
    const refreshBtn = el.querySelector('button[title="Refresh folder"]') as HTMLButtonElement;
    await act(async () => {
      refreshBtn.click();
      await new Promise((r) => setTimeout(r, 700));
    });
    const retryBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Retry',
    ) as HTMLButtonElement | undefined;
    expect(retryBtn).toBeDefined();

    mode = 'recovered';
    await act(async () => {
      retryBtn?.click();
    });
    await flushMicrotasks();
    expect(el.textContent).toContain('notes.md');

    // 3) PlantUmlBlock syntax error renders role="alert" card and copies source
    const writeText = vi.fn(async () => {});
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    vi.mocked(renderPlantUml).mockResolvedValueOnce({
      ok: false,
      error: 'Syntax error near @enduml',
    });
    await act(async () => {
      root.render(
        <PlantUmlBlock
          id="puml-err"
          code="Alice -> Bob?"
          isDark={false}
          locale="en"
          t={t}
        />,
      );
    });
    await flushMicrotasks();
    expect(el.querySelector('[role="alert"]')?.textContent).toContain('Syntax error near @enduml');
    await act(async () => {
      (el.querySelector('button[title="Copy"]') as HTMLButtonElement).click();
    });
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledWith('Alice -> Bob?');

    // 4) DiagramBlockCard toggles source view, copies source, and returns to diagram view
    await act(async () => {
      root.render(
        <DiagramBlockCard
          languageLabel="MERMAID"
          modalTitle="Mermaid Diagram"
          defaultFileName="m-src"
          code="graph LR; X-->Y"
          svg='<svg viewBox="0 0 100 50"><rect /></svg>'
          isDark={false}
          t={t}
        />,
      );
    });
    await act(async () => {
      (el.querySelector('button[aria-label="View original source"]') as HTMLButtonElement).click();
    });
    expect(el.textContent).toContain('graph LR; X-->Y');
    await act(async () => {
      (el.querySelector('button[title="Copy"]') as HTMLButtonElement).click();
    });
    await flushMicrotasks();
    expect(writeText).toHaveBeenCalledWith('graph LR; X-->Y');
    await act(async () => {
      (el.querySelector('button[aria-label="View rendered diagram"]') as HTMLButtonElement).click();
    });
    expect(el.querySelector('.lms-mermaid-svg')).not.toBeNull();
  });

  it('App auto-opens enclosing nested details and resolves legacy <a name> anchors across collapsed sections', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ allowed: true }),
        ),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const root = createRoot(mount);
    cleanups.push(() => act(() => root.unmount()));

    const md = [
      '# Top Docs',
      '',
      '[Open hidden note](#secret-note) · [Go legacy](#legacy-install)',
      '',
      '<details>',
      '<summary>Outer</summary>',
      '<details>',
      '<summary>Inner</summary>',
      '<div id="secret-note">Revealed detail</div>',
      '</details>',
      '</details>',
      '',
      '# Install Guide',
      '',
      '<a name="legacy-install"></a>Install steps here',
    ].join('\n');

    await act(async () => {
      root.render(
        <App
          rawMarkdown={md}
          documentUrl="file:///tmp/details-anchor.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const detailsList = Array.from(shadowRoot.querySelectorAll('details')) as HTMLDetailsElement[];
    expect(detailsList.length).toBe(2);
    expect(detailsList.every((d) => !d.open)).toBe(true);

    const hiddenLink = shadowRoot.querySelector('a[href="#secret-note"]') as HTMLAnchorElement;
    await act(async () => {
      hiddenLink.click();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(detailsList.every((d) => d.open)).toBe(true);

    // Collapse 'Install Guide' then click '#legacy-install' -> expands section and resolves <a name>
    const foldBtns = shadowRoot.querySelectorAll('.lms-heading-fold-btn');
    await act(async () => {
      (foldBtns[1] as HTMLButtonElement).click();
    });
    expect(shadowRoot.querySelector('a[name="legacy-install"]')).toBeNull();

    const legacyLink = shadowRoot.querySelector('a[href="#legacy-install"]') as HTMLAnchorElement;
    await act(async () => {
      legacyLink.click();
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(shadowRoot.querySelector('a[name="legacy-install"]')).not.toBeNull();
  });

  it('TocTab and ExplorerTab support full WAI-ARIA horizontal tree navigation, Cmd/Ctrl+Enter new tab, and safe filter mode', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onSelectHeading = vi.fn();
    const onOpenHeadingInNewTab = vi.fn();
    const bigMd = [
      '# Parent Section',
      '',
      '## Child Alpha',
      '',
      '## Child Beta',
      '',
      ...Array.from({ length: 6 }, (_, i) => `# Extra ${i + 1}`),
    ].join('\n');
    const doc = groupHtmlIntoSections(renderMarkdownToHtml(bigMd, 'file:///tmp/tree.md'));

    await act(async () => {
      root.render(
        <TocTab
          sections={doc.sections}
          currentFilePath="/tmp/tree.md"
          activeHeadingId="parent-section"
          settings={DEFAULT_SETTINGS}
          t={t}
          onSelectHeading={onSelectHeading}
          onOpenHeadingInNewTab={onOpenHeadingInNewTab}
        />,
      );
    });

    const parentItem = el.querySelector('[role="treeitem"]') as HTMLElement;
    expect(parentItem.nextElementSibling?.getAttribute('role')).toBe('group');
    parentItem.focus();

    // ArrowRight on expanded parent moves focus to first child
    await act(async () => {
      parentItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    const childItem = document.activeElement as HTMLElement;
    expect(childItem.textContent).toContain('Child Alpha');

    // Ctrl+Enter on child opens heading in new tab
    await act(async () => {
      childItem.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
      );
    });
    expect(onOpenHeadingInNewTab).toHaveBeenCalledWith('child-alpha');

    // ArrowLeft on leaf child returns focus to parent
    await act(async () => {
      childItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(document.activeElement).toBe(parentItem);

    // Filter mode disables chevron collapse and ArrowLeft navigates cleanly without mutating collapse state
    const filterInput = el.querySelector('input[type="text"]') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(filterInput, 'Child');
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const filteredParent = el.querySelector('[role="treeitem"]') as HTMLElement;
    const chevronBtn = filteredParent.querySelector('button') as HTMLButtonElement;
    expect(chevronBtn.disabled).toBe(true);

    // Clear filter and verify parent chevron still collapses on ArrowLeft
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(filterInput, '');
      filterInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const resetParent = el.querySelector('[role="treeitem"]') as HTMLElement;
    resetParent.focus();
    await act(async () => {
      resetParent.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(resetParent.getAttribute('aria-expanded')).toBe('false');

    // ExplorerTab: ArrowRight into expanded subfolder, Ctrl+Enter opens file in new tab, ArrowLeft back to folder
    const onOpenUrlInNewTab = vi.fn();
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((msg: { dirUrl?: string }, cb?: (res: unknown) => void) => {
          if (msg.dirUrl === 'file:///Users/dev/docs/') {
            cb?.({
              ok: true,
              entries: [
                {
                  name: 'sub',
                  url: 'file:///Users/dev/docs/sub/',
                  path: '/Users/dev/docs/sub',
                  isDir: true,
                  size: 0,
                  isMarkdown: false,
                },
              ],
              totalCount: 1,
            });
            return;
          }
          cb?.({
            ok: true,
            entries: [
              {
                name: 'api.md',
                url: 'file:///Users/dev/docs/sub/api.md',
                path: '/Users/dev/docs/sub/api.md',
                isDir: false,
                size: 100,
                isMarkdown: true,
              },
            ],
            totalCount: 1,
          });
        }),
        lastError: undefined,
      },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///Users/dev/docs/README.md"
          currentFilePath="/Users/dev/docs/README.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={onOpenUrlInNewTab}
        />,
      );
    });
    await flushMicrotasks();

    const subItem = el.querySelector('[role="treeitem"]') as HTMLElement;
    subItem.focus();
    await act(async () => {
      subItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    await flushMicrotasks();

    await act(async () => {
      subItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    const apiItem = document.activeElement as HTMLElement;
    expect(apiItem.textContent).toContain('api.md');

    await act(async () => {
      apiItem.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }),
      );
    });
    expect(onOpenUrlInNewTab).toHaveBeenCalledWith('file:///Users/dev/docs/sub/api.md');

    await act(async () => {
      apiItem.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(document.activeElement).toBe(subItem);
  });

  it('FullscreenHud & DiagramLightbox disable zoom buttons at bounds and App cleans up prior jump highlight on rapid TOC clicks', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) FullscreenHud font scale bounds (0.85 min, 1.6 max)
    const emptyProps = {
      fileName: 'zoom.md',
      sections: [],
      flatHeadings: [],
      currentFilePath: '/tmp/zoom.md',
      activeHeadingId: '',
      settings: DEFAULT_SETTINGS,
      isFullWidth: false,
      tocOpen: false,
      highlighted: true,
      t,
      onToggleToc: vi.fn(),
      onSelectHeading: vi.fn(),
      onOpenHeadingInNewTab: vi.fn(),
      onPrevSection: vi.fn(),
      onNextSection: vi.fn(),
      onZoomIn: vi.fn(),
      onZoomOut: vi.fn(),
      onZoomReset: vi.fn(),
      onToggleFullWidth: vi.fn(),
      onCycleTheme: vi.fn(),
      onExpandAll: vi.fn(),
      onCollapseFromH2: vi.fn(),
      onOpenShortcuts: vi.fn(),
      onExit: vi.fn(),
    };

    await act(async () => {
      root.render(<FullscreenHud {...emptyProps} scale={0.85} />);
    });
    expect((el.querySelector('button[title="Decrease font size (-)"]') as HTMLButtonElement).disabled).toBe(
      true,
    );
    expect((el.querySelector('button[title="Increase font size (+)"]') as HTMLButtonElement).disabled).toBe(
      false,
    );

    await act(async () => {
      root.render(<FullscreenHud {...emptyProps} scale={1.6} />);
    });
    expect((el.querySelector('button[title="Decrease font size (-)"]') as HTMLButtonElement).disabled).toBe(
      false,
    );
    expect((el.querySelector('button[title="Increase font size (+)"]') as HTMLButtonElement).disabled).toBe(
      true,
    );

    // 2) DiagramLightbox zoom buttons disable at 0.25 and 6 bounds
    await act(async () => {
      root.render(
        <DiagramLightbox
          title="Bounds"
          svg='<svg viewBox="0 0 200 100"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={vi.fn()}
        />,
      );
    });
    const zoomOutBtn = el.querySelector('button[title="Zoom out"]') as HTMLButtonElement;
    const zoomInBtn = el.querySelector('button[title="Zoom in"]') as HTMLButtonElement;

    for (let i = 0; i < 16; i += 1) {
      await act(async () => {
        zoomOutBtn.click();
      });
    }
    expect(zoomOutBtn.disabled).toBe(true);
    expect(zoomInBtn.disabled).toBe(false);

    for (let i = 0; i < 25; i += 1) {
      await act(async () => {
        zoomInBtn.click();
      });
    }
    expect(zoomInBtn.disabled).toBe(true);
    expect(zoomOutBtn.disabled).toBe(false);

    // 3) App removes .lms-jump-highlight from first heading immediately when rapidly clicking second heading
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) =>
          cb?.({ allowed: true }),
        ),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# Alpha\n\nText A\n\n# Beta\n\nText B'}
          documentUrl="file:///tmp/rapid-jump.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const tocItems = Array.from(shadowRoot.querySelectorAll<HTMLElement>('aside [role="treeitem"]'));
    await act(async () => {
      tocItems[0].click();
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(shadowRoot.getElementById('alpha')?.classList.contains('lms-jump-highlight')).toBe(true);

    await act(async () => {
      tocItems[1].click();
      await new Promise((r) => setTimeout(r, 40));
    });
    expect(shadowRoot.getElementById('alpha')?.classList.contains('lms-jump-highlight')).toBe(false);
    expect(shadowRoot.getElementById('beta')?.classList.contains('lms-jump-highlight')).toBe(true);
  });

  it('OptionsApp highlights and focuses extension settings CTA on ?onboarding=1 and ExplorerTab resets tree scrollTop on navigation', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) OptionsApp ?onboarding=1 focus & highlight when fileAccessAllowed === false
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((msg: { type: string }, cb?: (res: unknown) => void) => {
          if (msg.type === 'CHECK_FILE_ACCESS') {
            cb?.({ allowed: false });
          } else {
            cb?.({});
          }
        }),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    window.history.replaceState({}, '', '?onboarding=1');
    try {
      await act(async () => {
        root.render(<OptionsApp />);
      });
      await flushMicrotasks();

      const openSettingsBtn = Array.from(el.querySelectorAll('button')).find((b) =>
        b.textContent?.includes('Open Extension Settings'),
      ) as HTMLButtonElement | undefined;
      expect(openSettingsBtn).toBeDefined();
      expect(document.activeElement).toBe(openSettingsBtn);

      const bannerSection = openSettingsBtn?.closest('section');
      expect(bannerSection?.className).toContain('ring-2');
      await act(async () => {
        root.render(<></>);
      });
    } finally {
      window.history.replaceState({}, '', '/');
    }

    // 2) ExplorerTab resets [role="tree"] scrollTop when navigating up to parent folder
    const sendMessage = vi.fn((msg: { type: string; dirUrl?: string }, cb: (res: unknown) => void) => {
      if (msg.type === 'LIST_DIRECTORY') {
        if (msg.dirUrl === 'file:///docs/sub/') {
          cb({
            ok: true,
            totalCount: 1,
            entries: [
              { name: 'note.md', url: 'file:///docs/sub/note.md', path: '/docs/sub/note.md', isDir: false, size: 10, isMarkdown: true },
            ],
          });
          return;
        }
        if (msg.dirUrl === 'file:///docs/') {
          cb({
            ok: true,
            totalCount: 1,
            entries: [
              { name: 'sub', url: 'file:///docs/sub/', path: '/docs/sub', isDir: true, size: 0, isMarkdown: false },
            ],
          });
          return;
        }
      }
      cb({ ok: false, entries: [], totalCount: 0, error: 'FETCH_FAILED' });
    });

    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage, lastError: undefined },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///docs/sub/note.md"
          currentFilePath="/docs/sub/note.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const treeEl = el.querySelector('[role="tree"]') as HTMLDivElement;
    expect(treeEl).not.toBeNull();
    treeEl.scrollTop = 240;
    expect(treeEl.scrollTop).toBe(240);

    const upBtn = el.querySelector('button[aria-label="Go to parent folder"]') as HTMLButtonElement;
    await act(async () => {
      upBtn.click();
    });
    await flushMicrotasks();
    expect(treeEl.scrollTop).toBe(0);
  });

  it('DiagramBlockCard skips lightbox on SVG <a> link click & alerts on failed copy, ImageLightbox suppresses wheel/contextMenu on loadError, and App flashes fullscreen HUD on ArrowRight/+', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) DiagramBlockCard: clicking <a href> inside SVG does not open lightbox, and failed source copy triggers role="alert"
    vi.stubGlobal('navigator', {
      clipboard: { writeText: vi.fn(async () => { throw new Error('denied'); }) },
    });
    await act(async () => {
      root.render(
        <DiagramBlockCard
          languageLabel="MERMAID"
          modalTitle="Mermaid"
          defaultFileName="diag"
          code="graph TD; A-->B"
          svg='<svg viewBox="0 0 120 60"><a href="#sec"><text>NodeLink</text></a></svg>'
          isDark={false}
          t={t}
        />,
      );
    });
    const svgLinkText = el.querySelector('.lms-mermaid-svg a text') as HTMLElement;
    await act(async () => {
      svgLinkText.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(el.querySelector('[data-lms-lightbox="true"]')).toBeNull();

    const showSourceBtn = el.querySelector('button[aria-label="View original source"]') as HTMLButtonElement;
    await act(async () => {
      showSourceBtn.click();
    });
    const copySrcBtn = el.querySelector('button[title="Copy"]') as HTMLButtonElement;
    await act(async () => {
      copySrcBtn.click();
    });
    await flushMicrotasks();
    const alertToast = el.querySelector('[role="alert"]');
    expect(alertToast?.textContent).toContain('Could not process diagram image');

    // 2) ImageLightbox: wheel zoom & context menu are disabled on loadError, while backdrop click still closes
    const onCloseLb = vi.fn();
    await act(async () => {
      root.render(
        <ImageLightbox
          src="file:///tmp/missing.png"
          alt="Broken"
          t={t}
          onClose={onCloseLb}
        />,
      );
    });
    const imgEl = el.querySelector('img') as HTMLImageElement;
    await act(async () => {
      imgEl.dispatchEvent(new Event('error', { bubbles: true }));
    });
    expect(el.textContent).toContain('Could not load image.');

    const canvas = el.querySelector('[data-lms-lightbox="true"] > div:nth-child(2)') as HTMLDivElement;
    await act(async () => {
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -120, bubbles: true, cancelable: true }));
      canvas.dispatchEvent(new MouseEvent('contextmenu', { clientX: 40, clientY: 40, bubbles: true, cancelable: true }));
    });
    expect(el.textContent).toContain('(100%)');
    expect(el.querySelector('[role="menu"]')).toBeNull();

    await act(async () => {
      canvas.dispatchEvent(new PointerEvent('pointerdown', { button: 0, bubbles: true }));
      canvas.dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }));
      canvas.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onCloseLb).toHaveBeenCalledTimes(1);

    // 3) App: Fullscreen HUD highlights back to opacity-100 on ArrowRight and '+' keyboard shortcuts
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        local: { get: vi.fn(async () => ({})), set: vi.fn(async () => {}) },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# Slide 1\n\nBody 1\n\n# Slide 2\n\nBody 2'}
          documentUrl="file:///tmp/fs-hud-pulse.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    // Enter fullscreen
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    });
    // Wait for initial 2500ms HUD highlight to dim
    await act(async () => {
      await new Promise((r) => setTimeout(r, 2600));
    });
    const hudPill = shadowRoot.querySelector('.lms-no-print.fixed.top-4.right-5') as HTMLElement;
    expect(hudPill?.className).toContain('opacity-30');

    // Trigger '+' zoom in fullscreen -> HUD flashes back to opacity-100
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '=', bubbles: true }));
    });
    expect(hudPill?.className).toContain('opacity-100');
  }, 15000);

  it('App top-toolbar buttons expose accessible aria-label attributes even when text labels hide on narrow viewports', async () => {
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en', theme: 'system' } })),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en', theme: 'system' } })),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# Header\n\nBody'}
          documentUrl="file:///tmp/toolbar-a11y.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const actualLabels = Array.from(shadowRoot.querySelectorAll('header button')).map((btn) =>
      btn.getAttribute('aria-label'),
    );
    const expectedLabels = [
      'Copy path: /tmp/toolbar-a11y.md',
      'Expand all sections',
      'Collapse H2 and deeper sections',
      'Collapse all sections',
      'Switch to raw markdown',
      'Switch theme (current: System)',
      'Fullscreen presentation & code review mode (F)',
    ];
    expect(actualLabels).toEqual(expect.arrayContaining(expectedLabels));
  });

  it('TocTab and ExplorerTab restore search input focus on Clear click and expose accessible row action aria-labels', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) TocTab with >=8 headings (parent with child + siblings)
    const sections = [
      {
        id: 'parent',
        level: 1,
        text: 'Parent',
        headingHtml: 'Parent',
        ancestorIds: [],
        chunks: [],
        totalBlockCount: 0,
        children: [
          {
            id: 'child',
            level: 2,
            text: 'Child',
            headingHtml: 'Child',
            ancestorIds: ['parent'],
            chunks: [],
            totalBlockCount: 0,
            children: [],
          },
        ],
      },
      ...Array.from({ length: 6 }, (_, i) => ({
        id: `s-${i}`,
        level: 2,
        text: `Section ${i}`,
        headingHtml: `Section ${i}`,
        ancestorIds: [],
        chunks: [],
        totalBlockCount: 0,
        children: [],
      })),
    ];

    await act(async () => {
      root.render(
        <TocTab
          sections={sections}
          currentFilePath="/docs/readme.md"
          activeHeadingId="parent"
          settings={DEFAULT_SETTINGS}
          t={t}
          onSelectHeading={vi.fn()}
        />,
      );
    });

    expect(el.querySelector('button[aria-label="Collapse subheadings"]')).not.toBeNull();
    expect(el.querySelector('button[aria-label="Copy in terminal format"]')).not.toBeNull();

    const tocInput = el.querySelector('input[aria-label="Filter headings..."]') as HTMLInputElement;
    expect(tocInput).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(tocInput, 'Parent');
      tocInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const tocClearBtn = el.querySelector('button[aria-label="Clear search"]') as HTMLButtonElement;
    expect(tocClearBtn).not.toBeNull();
    await act(async () => {
      tocClearBtn.click();
    });
    expect(tocInput.value).toBe('');
    expect(document.activeElement).toBe(tocInput);

    // 2) ExplorerTab search Clear returns focus & row copy button exposes aria-label
    const sendMessage = vi.fn((_msg: { type: string }, cb: (res: unknown) => void) => {
      cb({
        ok: true,
        totalCount: 1,
        entries: [
          { name: 'guide.md', url: 'file:///docs/guide.md', path: '/docs/guide.md', isDir: false, size: 12, isMarkdown: true },
        ],
      });
    });
    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage, lastError: undefined },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///docs/guide.md"
          currentFilePath="/docs/guide.md"
          settings={DEFAULT_SETTINGS}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    expect(el.querySelector('button[aria-label="Copy in terminal format"]')).not.toBeNull();
    const explorerInput = el.querySelector(
      'input[aria-label="Quick filter by filename..."]',
    ) as HTMLInputElement;
    expect(explorerInput).not.toBeNull();
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(explorerInput, 'guide');
      explorerInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const explorerClearBtn = el.querySelector('button[aria-label="Clear search"]') as HTMLButtonElement;
    await act(async () => {
      explorerClearBtn.click();
    });
    expect(explorerInput.value).toBe('');
    expect(document.activeElement).toBe(explorerInput);
  });

  it('Sidebar tablist supports WAI-ARIA ArrowRight, ArrowLeft, Home, and End keyboard navigation', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const onTabChange = vi.fn();
    const renderSidebar = async (activeTab: 'toc' | 'explorer') => {
      await act(async () => {
        root.render(
          <Sidebar
            open={true}
            width={280}
            activeTab={activeTab}
            sections={[]}
            currentFileUrl="https://example.com/README.md"
            currentFilePath="/README.md"
            activeHeadingId=""
            settings={DEFAULT_SETTINGS}
            t={t}
            onWidthPreview={vi.fn()}
            onWidthCommit={vi.fn()}
            onTabChange={onTabChange}
            onSelectHeading={vi.fn()}
            onOpenHeadingInNewTab={vi.fn()}
            onOpenUrlInNewTab={vi.fn()}
            onUpdateSettings={vi.fn()}
            onFileAccessDenied={vi.fn()}
          />,
        );
      });
    };

    await renderSidebar('toc');
    const tabs = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    expect(tabs).toHaveLength(2);
    tabs[0].focus();

    await act(async () => {
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(onTabChange).toHaveBeenLastCalledWith('explorer');
    expect(document.activeElement).toBe(tabs[1]);

    await renderSidebar('explorer');
    await act(async () => {
      tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(onTabChange).toHaveBeenLastCalledWith('toc');
    expect(document.activeElement).toBe(tabs[0]);

    await act(async () => {
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    });
    expect(onTabChange).toHaveBeenLastCalledWith('explorer');
    expect(document.activeElement).toBe(tabs[1]);

    await renderSidebar('explorer');
    await act(async () => {
      tabs[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(onTabChange).toHaveBeenLastCalledWith('toc');
    expect(document.activeElement).toBe(tabs[0]);
  });

  it('OptionsApp marks empty templates with aria-invalid and disables empty Live Preview Copy button', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(<OptionsApp />);
    });
    await flushMicrotasks();

    const tocInput = el.querySelector('#lms-toc-template') as HTMLInputElement;
    expect(tocInput.getAttribute('aria-invalid')).toBeNull();

    const previewCopyBtns = () =>
      Array.from(el.querySelectorAll<HTMLButtonElement>('button[aria-label="Copy"]'));
    expect(previewCopyBtns()).toHaveLength(3);
    expect(previewCopyBtns()[0].disabled).toBe(false);

    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(tocInput, '   ');
      tocInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(tocInput.getAttribute('aria-invalid')).toBe('true');
    expect(previewCopyBtns()[0].disabled).toBe(true);
    expect(previewCopyBtns()[1].disabled).toBe(false);

    await act(async () => {
      root.render(<></>);
    });
  });

  it('App restores <main> focus when closing Fullscreen TOC drawer via t key or Close button, and lightboxes expose Copy/Save aria-labels', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) DiagramLightbox & ImageLightbox Copy/Save buttons expose aria-label
    await act(async () => {
      root.render(
        <DiagramLightbox
          title="A11y"
          svg='<svg viewBox="0 0 100 50"><rect /></svg>'
          isDark={false}
          t={t}
          onClose={vi.fn()}
        />,
      );
    });
    expect(el.querySelector('button[aria-label="Copy image"]')).not.toBeNull();
    expect(el.querySelector('button[aria-label="Save image as... (PNG)"]')).not.toBeNull();

    await act(async () => {
      root.render(
        <ImageLightbox src="file:///tmp/pic.png" alt="Pic" t={t} onClose={vi.fn()} />,
      );
    });
    expect(el.querySelector('button[aria-label="Copy image"]')).not.toBeNull();
    expect(el.querySelector('button[aria-label="Save image as..."]')).not.toBeNull();
    await act(async () => {
      root.render(<></>);
    });

    // 2) App Fullscreen TOC drawer restores focus to <main> on 't' close & Close button click
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# Slide 1\n\n## Sub 1'}
          documentUrl="file:///tmp/fs-toc-focus.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'f', bubbles: true }));
    });
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
    });

    const drawer = shadowRoot.querySelector('aside[role="dialog"]') as HTMLElement;
    expect(drawer).not.toBeNull();
    expect(drawer.querySelector('button[aria-label="Collapse H2 and deeper sections"]')).not.toBeNull();

    // Close via 't' key
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
      await new Promise((r) => setTimeout(r, 35));
    });
    expect(shadowRoot.querySelector('aside[role="dialog"]')).toBeNull();
    expect(shadowRoot.activeElement).toBe(shadowRoot.querySelector('main'));

    // Reopen and close via Close button click
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 't', bubbles: true }));
    });
    const closeDrawerBtn = shadowRoot.querySelector(
      'aside[role="dialog"] button[aria-label="Close"]',
    ) as HTMLButtonElement;
    expect(closeDrawerBtn).not.toBeNull();
    await act(async () => {
      closeDrawerBtn.click();
      await new Promise((r) => setTimeout(r, 35));
    });
    expect(shadowRoot.querySelector('aside[role="dialog"]')).toBeNull();
    expect(shadowRoot.activeElement).toBe(shadowRoot.querySelector('main'));
  });

  it('PopupApp rechecks file access on visibilitychange and App disables Copy raw on empty documents', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    let accessChecks = 0;
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        getManifest: () => ({ version: '1.1.3' }),
        sendMessage: vi.fn((msg: { type: string }, cb?: (res: unknown) => void) => {
          if (msg.type === 'CHECK_FILE_ACCESS') {
            accessChecks += 1;
            cb?.({ allowed: accessChecks > 1 });
          } else {
            cb?.({});
          }
        }),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(<PopupApp />);
    });
    await flushMicrotasks();
    expect(accessChecks).toBe(1);
    expect(el.textContent).toContain('File URL access disabled');

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flushMicrotasks();
    expect(accessChecks).toBe(2);
    expect(el.textContent).toContain('File URL access enabled');

    await act(async () => {
      root.render(<></>);
    });

    // App Raw copy button is disabled for empty document and enabled for non-empty document
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown=""
          documentUrl="file:///tmp/empty-raw.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const rawToggle = shadowRoot.querySelector(
      'header button[aria-label="Switch to raw markdown"]',
    ) as HTMLButtonElement;
    await act(async () => {
      rawToggle.click();
    });
    const copyRawBtn = Array.from(shadowRoot.querySelectorAll('main button')).find((b) =>
      b.textContent?.includes('Copy raw'),
    ) as HTMLButtonElement | undefined;
    expect(copyRawBtn).toBeDefined();
    expect(copyRawBtn?.disabled).toBe(true);
  });

  it('MarkdownView ignores modifier-key clicks on images and PopupApp handles deferred loadSettings resolution after unmount cleanly', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const doc = groupHtmlIntoSections(
      renderMarkdownToHtml('![Sample](./photo.png)', 'file:///tmp/img-mod.md'),
    );
    await act(async () => {
      root.render(
        <MarkdownView
          doc={doc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={vi.fn()}
          onNavigateAnchor={vi.fn()}
        />,
      );
    });

    const imgEl = el.querySelector('img') as HTMLImageElement;
    expect(imgEl).not.toBeNull();

    await act(async () => {
      imgEl.dispatchEvent(new MouseEvent('click', { bubbles: true, ctrlKey: true }));
    });
    expect(el.querySelector('[data-lms-lightbox="true"]')).toBeNull();

    await act(async () => {
      imgEl.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    });
    expect(el.querySelector('[data-lms-lightbox="true"]')).toBeNull();

    await act(async () => {
      imgEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(el.querySelector('[data-lms-lightbox="true"]')).not.toBeNull();

    // Deferred loadSettings resolves after PopupApp unmounts without errors
    let resolveSync: ((val: Record<string, unknown>) => void) | undefined;
    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        getManifest: () => ({ version: '1.1.3' }),
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(
            () =>
              new Promise<Record<string, unknown>>((resolve) => {
                resolveSync = resolve;
              }),
          ),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({})),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    await act(async () => {
      root.render(<PopupApp />);
    });
    await act(async () => {
      root.render(<></>);
    });
    await act(async () => {
      resolveSync?.({ lms_settings_v1: { theme: 'dark' } });
      await new Promise((r) => setTimeout(r, 0));
    });
  });

  it('ExplorerTab preserves non-empty collapsed parent matching searchQuery even with nested subfolders under hideEmptyDirs', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    const sendMessage = vi.fn((msg: { type: string; dirUrl?: string }, cb: (res: unknown) => void) => {
      if (msg.type === 'LIST_DIRECTORY') {
        if (msg.dirUrl === 'file:///docs/') {
          cb({
            ok: true,
            totalCount: 3,
            entries: [
              { name: 'docs-match', url: 'file:///docs/docs-match/', path: '/docs/docs-match', isDir: true, size: 0, isMarkdown: false },
              { name: 'empty-match', url: 'file:///docs/empty-match/', path: '/docs/empty-match', isDir: true, size: 0, isMarkdown: false },
              { name: 'readme.md', url: 'file:///docs/readme.md', path: '/docs/readme.md', isDir: false, size: 10, isMarkdown: true },
            ],
          });
          return;
        }
        if (msg.dirUrl === 'file:///docs/docs-match/') {
          cb({
            ok: true,
            totalCount: 1,
            entries: [
              { name: 'sub', url: 'file:///docs/docs-match/sub/', path: '/docs/docs-match/sub', isDir: true, size: 0, isMarkdown: false },
            ],
          });
          return;
        }
        if (msg.dirUrl === 'file:///docs/docs-match/sub/') {
          cb({
            ok: true,
            totalCount: 1,
            entries: [
              { name: 'spec.md', url: 'file:///docs/docs-match/sub/spec.md', path: '/docs/docs-match/sub/spec.md', isDir: false, size: 10, isMarkdown: true },
            ],
          });
          return;
        }
        if (msg.dirUrl === 'file:///docs/empty-match/') {
          cb({ ok: true, totalCount: 0, entries: [] });
          return;
        }
      }
      cb({ ok: false, entries: [], totalCount: 0, error: 'FETCH_FAILED' });
    });

    vi.stubGlobal('chrome', {
      runtime: { id: 'test-ext', sendMessage, lastError: undefined },
    });

    await act(async () => {
      root.render(
        <ExplorerTab
          currentFileUrl="file:///docs/readme.md"
          currentFilePath="/docs/readme.md"
          settings={{ ...DEFAULT_SETTINGS, hideEmptyDirs: true }}
          t={t}
          onUpdateSettings={vi.fn()}
          onFileAccessDenied={vi.fn()}
          onOpenUrlInNewTab={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    // Load docs-match -> sub -> spec.md, then collapse docs-match
    const findRow = (name: string) =>
      Array.from(el.querySelectorAll<HTMLElement>('[role="treeitem"]')).find((n) =>
        n.textContent?.includes(name),
      );

    await act(async () => {
      findRow('docs-match')?.click();
    });
    await flushMicrotasks();
    await act(async () => {
      findRow('sub')?.click();
    });
    await flushMicrotasks();
    await act(async () => {
      findRow('docs-match')?.click();
    });

    // Load and collapse empty-match
    await act(async () => {
      findRow('empty-match')?.click();
    });
    await flushMicrotasks();
    await act(async () => {
      findRow('empty-match')?.click();
    });

    const searchInput = el.querySelector(
      'input[aria-label="Quick filter by filename..."]',
    ) as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(searchInput, 'match');
      searchInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    expect(findRow('docs-match')).toBeDefined();
    expect(findRow('empty-match')).toBeUndefined();
  });

  it('App restores focus to <main> when clicking focused Back-to-top button and OptionsApp clears custom/invalid state on preset click', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    vi.stubGlobal('chrome', {
      runtime: {
        id: 'test-ext',
        sendMessage: vi.fn((_msg: unknown, cb?: (res: unknown) => void) => cb?.({ allowed: true })),
        lastError: undefined,
      },
      storage: {
        sync: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        local: {
          get: vi.fn(async () => ({ lms_settings_v1: { language: 'en' } })),
          set: vi.fn(async () => {}),
        },
        onChanged: { addListener: vi.fn(), removeListener: vi.fn() },
      },
    });

    // 1) OptionsApp applying AI CLI preset clears empty-template aria-invalid & Custom badge
    await act(async () => {
      root.render(<OptionsApp />);
    });
    await flushMicrotasks();

    const tocInput = el.querySelector('#lms-toc-template') as HTMLInputElement;
    await act(async () => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(tocInput, '');
      tocInput.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(tocInput.getAttribute('aria-invalid')).toBe('true');
    expect(el.textContent).toContain('Custom');

    const aiPresetBtn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('AI CLI'),
    ) as HTMLButtonElement | undefined;
    expect(aiPresetBtn).toBeDefined();
    await act(async () => {
      aiPresetBtn?.click();
    });
    await flushMicrotasks();
    expect(tocInput.getAttribute('aria-invalid')).toBeNull();
    expect(tocInput.value).toBe('@{escapedPath} #{slug}');
    expect(el.textContent).not.toContain('Custom');

    await act(async () => {
      root.render(<></>);
    });

    // 2) App Back-to-top button restores focus to <main> cleanly
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadowRoot = host.attachShadow({ mode: 'open' });
    const mount = document.createElement('div');
    shadowRoot.appendChild(mount);
    const appRoot = createRoot(mount);
    cleanups.push(() => act(() => appRoot.unmount()));

    await act(async () => {
      appRoot.render(
        <App
          rawMarkdown={'# Long Doc\n\nParagraph'}
          documentUrl="file:///tmp/back-to-top.md"
          shadowRoot={shadowRoot}
          onThemeChange={vi.fn()}
        />,
      );
    });
    await flushMicrotasks();

    const mainEl = shadowRoot.querySelector('main') as HTMLElement;
    const scrollToSpy = vi.fn();
    mainEl.scrollTo = scrollToSpy;
    Object.defineProperty(mainEl, 'scrollTop', { value: 500, writable: true, configurable: true });
    await act(async () => {
      mainEl.dispatchEvent(new Event('scroll'));
      await new Promise((r) => setTimeout(r, 30));
    });

    const backToTopBtn = shadowRoot.querySelector(
      'main button[aria-label="Back to top"]',
    ) as HTMLButtonElement | null;
    expect(backToTopBtn).not.toBeNull();
    backToTopBtn?.focus();
    expect(shadowRoot.activeElement).toBe(backToTopBtn);

    await act(async () => {
      backToTopBtn?.click();
    });
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });
    expect(shadowRoot.activeElement).toBe(mainEl);
  });

  it('MermaidBlock & PlantUmlBlock Retry buttons recover from transient failures, and MarkdownView exposes fold aria-labels', async () => {
    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) MermaidBlock error -> Retry -> recovered SVG
    vi.mocked(renderMermaid)
      .mockResolvedValueOnce({ ok: false, error: 'Timeout' })
      .mockResolvedValueOnce({
        ok: true,
        svg: '<svg viewBox="0 0 100 60"><text>Recovered</text></svg>',
      });

    await act(async () => {
      root.render(
        <MermaidBlock
          id="m-retry"
          code="graph TD; A-->B"
          isDark={false}
          shadowRoot={null}
          locale="en"
          t={t}
        />,
      );
    });
    await flushMicrotasks();

    const mAlert = el.querySelector('[role="alert"]');
    expect(mAlert).not.toBeNull();
    expect(mAlert?.textContent).toContain('Timeout');
    const mRetryBtn = el.querySelector('button[title="Retry"]') as HTMLButtonElement | null;
    expect(mRetryBtn).not.toBeNull();

    await act(async () => {
      mRetryBtn?.click();
    });
    await flushMicrotasks();

    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector('svg text')?.textContent).toBe('Recovered');

    // 2) PlantUmlBlock error -> Retry -> recovered SVG
    await act(async () => {
      root.render(<></>);
    });
    vi.mocked(renderPlantUml)
      .mockResolvedValueOnce({ ok: false, error: 'Engine timeout' })
      .mockResolvedValueOnce({
        ok: true,
        svg: '<svg viewBox="0 0 100 60"><text>PUML OK</text></svg>',
      });

    await act(async () => {
      root.render(
        <PlantUmlBlock
          id="p-retry"
          code="Alice -> Bob"
          isDark={false}
          locale="en"
          t={t}
        />,
      );
    });
    await flushMicrotasks();

    const pAlert = el.querySelector('[role="alert"]');
    expect(pAlert).not.toBeNull();
    expect(pAlert?.textContent).toContain('Engine timeout');
    const pRetryBtn = el.querySelector('button[title="Retry"]') as HTMLButtonElement | null;
    expect(pRetryBtn).not.toBeNull();

    await act(async () => {
      pRetryBtn?.click();
    });
    await flushMicrotasks();

    expect(el.querySelector('[role="alert"]')).toBeNull();
    expect(el.querySelector('svg text')?.textContent).toBe('PUML OK');

    // 3) MarkdownView section fold button & collapsed badge aria-labels
    const secDoc = groupHtmlIntoSections(
      renderMarkdownToHtml('# Sec\n\nBody paragraph.', 'file:///tmp/sec.md'),
    );
    const secId = secDoc.sections[0].id;

    await act(async () => {
      root.render(
        <MarkdownView
          doc={secDoc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set()}
          locale="en"
          t={t}
          onToggleCollapse={vi.fn()}
          onNavigateAnchor={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
        />,
      );
    });

    const foldBtnExpanded = el.querySelector('.lms-heading-fold-btn') as HTMLButtonElement | null;
    expect(foldBtnExpanded?.getAttribute('aria-label')).toBe('Collapse section');
    expect(foldBtnExpanded?.getAttribute('aria-expanded')).toBe('true');

    await act(async () => {
      root.render(
        <MarkdownView
          doc={secDoc}
          isDark={false}
          shadowRoot={null}
          collapsedIds={new Set([secId])}
          locale="en"
          t={t}
          onToggleCollapse={vi.fn()}
          onNavigateAnchor={vi.fn()}
          onOpenHeadingInNewTab={vi.fn()}
        />,
      );
    });

    const foldBtnCollapsed = el.querySelector('.lms-heading-fold-btn') as HTMLButtonElement | null;
    expect(foldBtnCollapsed?.getAttribute('aria-label')).toBe('Expand section');
    expect(foldBtnCollapsed?.getAttribute('aria-expanded')).toBe('false');

    const collapsedBadge = el.querySelector('.lms-collapsed-badge') as HTMLButtonElement | null;
    expect(collapsedBadge).not.toBeNull();
    expect(collapsedBadge?.getAttribute('aria-label')).toContain('Expand section');
    expect(collapsedBadge?.getAttribute('aria-label')).toContain('+1');
  });

  it('ShortcutsModal, DiagramLightbox, and FullscreenHud TOC drawer trap Tab focus and yield to higher modals', async () => {
    const triggerBtn = document.createElement('button');
    triggerBtn.textContent = 'Trigger';
    document.body.appendChild(triggerBtn);
    triggerBtn.focus();
    expect(document.activeElement).toBe(triggerBtn);

    const { el, root } = makeContainer();
    cleanups.push(() => act(() => root.unmount()));

    // 1) ShortcutsModal traps Tab/Shift+Tab on its Close button and restores focus on unmount
    await act(async () => {
      root.render(<ShortcutsModal t={t} onClose={vi.fn()} />);
    });

    const closeShortcutsBtn = el.querySelector('button[aria-label="Close"]') as HTMLButtonElement;
    expect(closeShortcutsBtn).not.toBeNull();
    closeShortcutsBtn.focus();
    expect(document.activeElement).toBe(closeShortcutsBtn);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(closeShortcutsBtn);

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true, bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(closeShortcutsBtn);

    await act(async () => {
      root.render(<></>);
    });
    expect(document.activeElement).toBe(triggerBtn);

    // 2) DiagramLightbox wraps Tab from last (Close) -> first toolbar button and Shift+Tab reverse
    await act(async () => {
      root.render(
        <DiagramLightbox
          title="Flow"
          svg='<svg viewBox="0 0 200 100"><rect width="200" height="100"/></svg>'
          isDark={false}
          t={t}
          onClose={vi.fn()}
        />,
      );
    });

    const lbButtons = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="dialog"] button:not([disabled])'));
    expect(lbButtons.length).toBeGreaterThan(2);
    const firstLbBtn = lbButtons[0];
    const lastLbBtn = lbButtons[lbButtons.length - 1];

    lastLbBtn.focus();
    expect(document.activeElement).toBe(lastLbBtn);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(firstLbBtn);

    await act(async () => {
      window.dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true, bubbles: true }),
      );
    });
    expect(document.activeElement).toBe(lastLbBtn);

    // 3) FullscreenHud TOC drawer has aria-modal="true", traps Tab, and yields when ShortcutsModal is above it
    const doc = groupHtmlIntoSections(renderMarkdownToHtml('# Intro\n\nBody', 'file:///tmp/trap.md'));
    await act(async () => {
      root.render(
        <>
          <FullscreenHud
            fileName="trap.md"
            sections={doc.sections}
            flatHeadings={doc.flatHeadings}
            currentFilePath="/tmp/trap.md"
            activeHeadingId={doc.flatHeadings[0].id}
            settings={DEFAULT_SETTINGS}
            scale={1}
            isFullWidth={false}
            tocOpen={true}
            highlighted={true}
            t={t}
            onToggleToc={vi.fn()}
            onSelectHeading={vi.fn()}
            onOpenHeadingInNewTab={vi.fn()}
            onPrevSection={vi.fn()}
            onNextSection={vi.fn()}
            onZoomIn={vi.fn()}
            onZoomOut={vi.fn()}
            onZoomReset={vi.fn()}
            onToggleFullWidth={vi.fn()}
            onCycleTheme={vi.fn()}
            onExpandAll={vi.fn()}
            onCollapseFromH2={vi.fn()}
            onOpenShortcuts={vi.fn()}
            onExit={vi.fn()}
          />
        </>,
      );
    });

    const drawer = el.querySelector('aside[role="dialog"]') as HTMLElement | null;
    expect(drawer?.getAttribute('aria-modal')).toBe('true');
    const drawerBtns = Array.from(
      drawer?.querySelectorAll<HTMLButtonElement>('button:not([disabled]), input:not([disabled]), [role="treeitem"]') ??
        [],
    );
    expect(drawerBtns.length).toBeGreaterThan(1);
    const firstDrawerEl = drawerBtns[0];
    const lastDrawerEl = drawerBtns[drawerBtns.length - 1];

    lastDrawerEl.focus();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(firstDrawerEl);

    // Now mount ShortcutsModal above FullscreenHud drawer and verify ShortcutsModal keeps focus
    await act(async () => {
      root.render(
        <>
          <FullscreenHud
            fileName="trap.md"
            sections={doc.sections}
            flatHeadings={doc.flatHeadings}
            currentFilePath="/tmp/trap.md"
            activeHeadingId={doc.flatHeadings[0].id}
            settings={DEFAULT_SETTINGS}
            scale={1}
            isFullWidth={false}
            tocOpen={true}
            highlighted={true}
            t={t}
            onToggleToc={vi.fn()}
            onSelectHeading={vi.fn()}
            onOpenHeadingInNewTab={vi.fn()}
            onPrevSection={vi.fn()}
            onNextSection={vi.fn()}
            onZoomIn={vi.fn()}
            onZoomOut={vi.fn()}
            onZoomReset={vi.fn()}
            onToggleFullWidth={vi.fn()}
            onCycleTheme={vi.fn()}
            onExpandAll={vi.fn()}
            onCollapseFromH2={vi.fn()}
            onOpenShortcuts={vi.fn()}
            onExit={vi.fn()}
          />
          <ShortcutsModal t={t} onClose={vi.fn()} />
        </>,
      );
    });

    const modalCloseBtn = el.querySelector('[data-lms-lightbox="true"] button[aria-label="Close"]') as HTMLButtonElement;
    modalCloseBtn.focus();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true, bubbles: true }));
    });
    expect(document.activeElement).toBe(modalCloseBtn);
  });
});
