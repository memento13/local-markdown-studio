import { describe, expect, it } from 'vitest';
import { renderMarkdownToHtml } from '../src/content/parser/markdownEngine';
import {
  collectSectionIdsFromLevel,
  groupHtmlIntoSections,
  type SectionNode,
} from '../src/content/parser/sectionGrouper';
import { fileUrlToOsPath } from '../src/content/utils/pathUtils';

// @ts-expect-error -- @types/node is not in tsconfig types; Vitest runs in Node where node:fs/path/url are available
import fs from 'node:fs';
// @ts-expect-error -- @types/node is not in tsconfig types
import path from 'node:path';
// @ts-expect-error -- @types/node is not in tsconfig types
import { pathToFileURL } from 'node:url';

// @ts-expect-error -- process global is available in Vitest Node runner
const ROOT_DIR = path.resolve(process.cwd());
const QA_DIR = path.join(ROOT_DIR, 'qa-samples');

function collectAllChunks(nodes: SectionNode[]) {
  const mermaidIds: string[] = [];
  const plantumlIds: string[] = [];
  const visit = (list: SectionNode[]) => {
    for (const node of list) {
      for (const chunk of node.chunks) {
        if (chunk.type === 'mermaid') mermaidIds.push(chunk.id);
        if (chunk.type === 'plantuml') plantumlIds.push(chunk.id);
      }
      visit(node.children);
    }
  };
  visit(nodes);
  return { mermaidIds, plantumlIds };
}

describe('qa-samples integration', () => {
  it('renders 스펙 (최종).md with GFM, 6 Mermaid + 3 PlantUML blocks, unique IDs, and footer footnotes', () => {
    const filePath = path.join(QA_DIR, '스펙 (최종).md');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const fileUrl = pathToFileURL(filePath).toString();

    const html = renderMarkdownToHtml(raw, fileUrl);
    expect(html).toContain('<table>');
    expect(html).toContain('task-list-item-checkbox');
    expect(html).toContain('markdown-alert-note');
    expect(html).toContain('markdown-alert-warning');
    expect(html).toContain('language-typescript');

    const expectedSubApiUrl = pathToFileURL(path.join(QA_DIR, 'sub', 'api.md')).toString();
    expect(html).toContain(`href="${expectedSubApiUrl}"`);

    const grouped = groupHtmlIntoSections(html);
    expect(grouped.footer.length).toBeGreaterThan(0);

    const { mermaidIds, plantumlIds } = collectAllChunks(grouped.sections);
    expect(mermaidIds).toEqual([
      'mermaid-1',
      'mermaid-2',
      'mermaid-3',
      'mermaid-4',
      'mermaid-5',
      'mermaid-6',
    ]);
    expect(plantumlIds).toEqual(['plantuml-1', 'plantuml-2', 'plantuml-3']);

    const headingIds = grouped.flatHeadings.map((h) => h.id);
    expect(new Set(headingIds).size).toBe(headingIds.length);

    // Verify nested H1 -> H2 -> H3 hierarchy and H2+ fold collection
    const rootH1 = grouped.sections[0];
    expect(rootH1.level).toBe(1);
    const sec2 = rootH1.children.find((s) => s.text.startsWith('2. 중첩 섹션 접기 테스트'));
    expect(sec2).toBeDefined();
    expect(sec2?.children.map((c) => c.level)).toEqual([3, 3]);

    const h2AndDeeper = collectSectionIdsFromLevel(grouped.sections, 2);
    expect(h2AndDeeper).not.toContain(rootH1.id);
    expect(h2AndDeeper).toContain(sec2!.id);
  });

  it('resolves all relative images in image-qa.md to existing files on disk', () => {
    const filePath = path.join(QA_DIR, 'image-qa.md');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const fileUrl = pathToFileURL(filePath).toString();

    const html = renderMarkdownToHtml(raw, fileUrl);
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const imgs = Array.from(doc.querySelectorAll('img[src]'));

    expect(imgs.length).toBeGreaterThanOrEqual(6);
    for (const img of imgs) {
      const src = img.getAttribute('src') || '';
      expect(src.startsWith('file://')).toBe(true);
      const osPath = fileUrlToOsPath(src);
      expect(fs.existsSync(osPath), `Resolved image should exist: ${osPath}`).toBe(true);
    }
  });

  it('resolves parent relative link in sub/api.md back to 스펙 (최종).md', () => {
    const filePath = path.join(QA_DIR, 'sub', 'api.md');
    const raw = fs.readFileSync(filePath, 'utf-8');
    const fileUrl = pathToFileURL(filePath).toString();

    const html = renderMarkdownToHtml(raw, fileUrl);
    const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
    const anchor = doc.querySelector('a[href]') as HTMLAnchorElement | null;
    expect(anchor).not.toBeNull();

    const href = anchor?.getAttribute('href') || '';
    const resolvedOsPath = fileUrlToOsPath(href);
    expect(fs.existsSync(resolvedOsPath)).toBe(true);
    expect(path.basename(resolvedOsPath)).toBe('스펙 (최종).md');
  });
});
