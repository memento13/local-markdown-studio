import { describe, expect, it } from 'vitest';
import { renderMarkdownToHtml } from '../src/content/parser/markdownEngine';
import {
  collectAllSectionIds,
  collectSectionIdsFromLevel,
  groupHtmlIntoSections,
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
});
