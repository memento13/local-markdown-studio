import mermaid from 'mermaid';
import { describe, expect, it } from 'vitest';
import { renderMarkdownToHtml } from '../src/content/parser/markdownEngine';
import {
  collectAllSectionIds,
  collectSectionIdsFromLevel,
  groupHtmlIntoSections,
  type SectionNode,
} from '../src/content/parser/sectionGrouper';

describe('markdownEngine & sectionGrouper', () => {
  it('renders GFM features (tables, task lists, footnotes, alerts) and isolates Mermaid placeholders', () => {
    const md = `
Intro paragraph.

# 1. 개요

| 항목 | 상태 |
| --- | --- |
| GFM | 지원 |

- [x] 완료
- [ ] 대기

> [!NOTE]
> 참고 사항입니다.

각주 테스트[^1]

[^1]: 각주 내용입니다.

\`\`\`mermaid
graph TD
  A --> B
\`\`\`

## 1.1 하위 섹션

\`\`\`ts
const x: number = 1;
\`\`\`

### 1.1.1 세부 항목

세부 본문입니다.
`;

    const html = renderMarkdownToHtml(md, 'file:///Users/test/docs/spec.md');
    expect(html).toContain('<table>');
    expect(html).toContain('task-list-item-checkbox');
    expect(html).toContain('markdown-alert-note');
    expect(html).toContain('footnotes');
    expect(html).toContain('lms-copy-code-btn');
    expect(html).toContain('lms-mermaid-placeholder');

    const grouped = groupHtmlIntoSections(html);
    expect(grouped.preamble).toHaveLength(1);
    expect(grouped.sections).toHaveLength(1);

    const h1 = grouped.sections[0];
    expect(h1.level).toBe(1);
    expect(h1.chunks.some((c) => c.type === 'mermaid')).toBe(true);
    expect(h1.children).toHaveLength(1);

    const h2 = h1.children[0];
    expect(h2.level).toBe(2);
    expect(h2.children).toHaveLength(1);

    const h3 = h2.children[0];
    expect(h3.level).toBe(3);

    expect(collectAllSectionIds(grouped.sections)).toEqual([h1.id, h2.id, h3.id]);
    expect(collectSectionIdsFromLevel(grouped.sections, 2)).toEqual([h2.id, h3.id]);
  });

  it('resolves relative links and images against document baseUrl', () => {
    const md = `![diagram](./assets/arch.png)\n\n[API 문서](./sub/api.md)`;
    const html = renderMarkdownToHtml(md, 'file:///Users/test/docs/spec.md');
    expect(html).toContain('src="file:///Users/test/docs/assets/arch.png"');
    expect(html).toContain('href="file:///Users/test/docs/sub/api.md"');
  });

  it('extracts all 6 QA Mermaid blocks cleanly with 5 valid and 1 invalid syntax', async () => {
    const md = [
      '## 3. Mermaid',
      '```mermaid',
      'flowchart LR',
      '  User[Chrome File Tab] --> Content[Shadow DOM Viewer]',
      '  Content --> TOC[TOC / Explorer]',
      '  TOC -->|text/plain DnD| Terminal[Terminal / Ghostty]',
      '```',
      '```mermaid',
      'sequenceDiagram',
      '  participant C as Content Script',
      '  participant B as Service Worker',
      '  C->>B: LIST_DIRECTORY(file:///docs/)',
      '  B-->>C: DirectoryEntry[]',
      '```',
      '```mermaid',
      'stateDiagram-v2',
      '  [*] --> Expanded',
      '  Expanded --> Collapsed: Click Fold',
      '  Collapsed --> Expanded: Click TOC or Fold',
      '```',
      '```mermaid',
      'classDiagram',
      '  class SectionNode {',
      '    +string id',
      '    +number level',
      '    +SectionNode[] children',
      '  }',
      '```',
      '```mermaid',
      'pie title Local Rendering',
      '  "Markdown-it" : 45',
      '  "Mermaid" : 35',
      '  "Explorer" : 20',
      '```',
      '```mermaid',
      'graph TD',
      '  A --> --> BrokenSyntax(((',
      '```',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/test/qa-samples/%EC%8A%A4%ED%8E%99%20(%EC%B5%9C%EC%A2%85).md');
    const grouped = groupHtmlIntoSections(html);

    const mermaidCodes: string[] = [];
    const visit = (nodes: SectionNode[]) => {
      for (const node of nodes) {
        for (const chunk of node.chunks) {
          if (chunk.type === 'mermaid') mermaidCodes.push(chunk.code);
        }
        visit(node.children);
      }
    };
    visit(grouped.sections);

    expect(mermaidCodes).toHaveLength(6);

    mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', suppressErrorRendering: true });
    for (let i = 0; i < 5; i++) {
      await expect(mermaid.parse(mermaidCodes[i].trim())).resolves.toBeTruthy();
    }
    await expect(mermaid.parse(mermaidCodes[5].trim())).rejects.toThrow();
  });

  it('extracts both plantuml and puml fenced blocks into plantuml chunks', () => {
    const md = [
      '# UML',
      '```plantuml',
      '@startuml',
      'A -> B : call',
      '@enduml',
      '```',
      '```puml',
      'class Foo',
      '```',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/test/docs/uml.md');
    const grouped = groupHtmlIntoSections(html);
    expect(grouped.sections).toHaveLength(1);
    const pumlChunks = grouped.sections[0].chunks.filter((c) => c.type === 'plantuml');
    expect(pumlChunks).toHaveLength(2);
    expect(pumlChunks[0].code).toContain('A -> B : call');
    expect(pumlChunks[1].code).toContain('class Foo');
    expect(grouped.sections[0].totalBlockCount).toBe(2);
  });
});
