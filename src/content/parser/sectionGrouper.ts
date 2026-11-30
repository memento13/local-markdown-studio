export type ContentChunk =
  | { type: 'html'; html: string }
  | { type: 'mermaid'; id: string; code: string }
  | { type: 'plantuml'; id: string; code: string };

export interface SectionNode {
  id: string;
  level: number;
  text: string;
  headingHtml: string;
  chunks: ContentChunk[];
  children: SectionNode[];
  totalBlockCount: number;
}

export interface FlatHeading {
  id: string;
  level: number;
  text: string;
  ancestorIds: string[];
}

export interface GroupedDocument {
  preamble: ContentChunk[];
  sections: SectionNode[];
  flatHeadings: FlatHeading[];
}

function decodePlaceholderCode(el: Element, attr: string): string {
  const encoded = el.getAttribute(attr) || '';
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

function appendElementToChunks(chunks: ContentChunk[], el: Element): void {
  if (el.classList.contains('lms-mermaid-placeholder')) {
    const id = el.getAttribute('data-mermaid-id') || `mermaid-${chunks.length + 1}`;
    const code = decodePlaceholderCode(el, 'data-mermaid-code');
    chunks.push({ type: 'mermaid', id, code });
    return;
  }

  if (el.classList.contains('lms-plantuml-placeholder')) {
    const id = el.getAttribute('data-plantuml-id') || `plantuml-${chunks.length + 1}`;
    const code = decodePlaceholderCode(el, 'data-plantuml-code');
    chunks.push({ type: 'plantuml', id, code });
    return;
  }

  const html = el.outerHTML;
  const last = chunks[chunks.length - 1];
  if (last && last.type === 'html') {
    last.html += html;
  } else {
    chunks.push({ type: 'html', html });
  }
}

function countDirectBlocks(chunks: ContentChunk[]): number {
  let count = 0;
  for (const chunk of chunks) {
    if (chunk.type === 'mermaid' || chunk.type === 'plantuml') {
      count += 1;
    } else if (typeof DOMParser !== 'undefined') {
      const doc = new DOMParser().parseFromString(`<div>${chunk.html}</div>`, 'text/html');
      count += doc.body.firstElementChild?.children.length ?? 1;
    } else {
      count += 1;
    }
  }
  return count;
}

function finalizeBlockCounts(node: SectionNode): number {
  let total = countDirectBlocks(node.chunks);
  for (const child of node.children) {
    total += 1 + finalizeBlockCounts(child);
  }
  node.totalBlockCount = total;
  return total;
}

/**
 * Groups flat rendered HTML into a hierarchical tree of heading sections (`H1`–`H6`)
 * while splitting out Mermaid placeholders for isolated component rendering.
 */
export function groupHtmlIntoSections(html: string): GroupedDocument {
  const doc = new DOMParser().parseFromString(`<div id="lms-parse-root">${html}</div>`, 'text/html');
  const container = doc.getElementById('lms-parse-root');
  if (!container) {
    return { preamble: [], sections: [], flatHeadings: [] };
  }

  const preamble: ContentChunk[] = [];
  const rootSections: SectionNode[] = [];
  const stack: SectionNode[] = [];
  const flatHeadings: FlatHeading[] = [];

  for (const child of Array.from(container.children)) {
    const headingMatch = /^H([1-6])$/.exec(child.tagName);
    if (headingMatch) {
      const level = Number(headingMatch[1]);
      const id = child.getAttribute('id') || `section-${flatHeadings.length + 1}`;
      const text = (child.textContent || '').trim();

      while (stack.length > 0 && stack[stack.length - 1].level >= level) {
        stack.pop();
      }

      const ancestorIds = stack.map((item) => item.id);
      const node: SectionNode = {
        id,
        level,
        text,
        headingHtml: child.innerHTML,
        chunks: [],
        children: [],
        totalBlockCount: 0,
      };

      if (stack.length === 0) {
        rootSections.push(node);
      } else {
        stack[stack.length - 1].children.push(node);
      }

      stack.push(node);
      flatHeadings.push({ id, level, text, ancestorIds });
      continue;
    }

    if (stack.length === 0) {
      appendElementToChunks(preamble, child);
    } else {
      appendElementToChunks(stack[stack.length - 1].chunks, child);
    }
  }

  for (const section of rootSections) {
    finalizeBlockCounts(section);
  }

  return { preamble, sections: rootSections, flatHeadings };
}

export function collectAllSectionIds(sections: SectionNode[]): string[] {
  const ids: string[] = [];
  const visit = (nodes: SectionNode[]) => {
    for (const node of nodes) {
      ids.push(node.id);
      visit(node.children);
    }
  };
  visit(sections);
  return ids;
}

export function collectSectionIdsFromLevel(
  sections: SectionNode[],
  minLevel: number,
): string[] {
  const ids: string[] = [];
  const visit = (nodes: SectionNode[]) => {
    for (const node of nodes) {
      if (node.level >= minLevel) {
        ids.push(node.id);
      }
      visit(node.children);
    }
  };
  visit(sections);
  return ids;
}
