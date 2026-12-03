import { slugifyHeading } from '../utils/pathUtils';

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
  footer: ContentChunk[];
  flatHeadings: FlatHeading[];
  anchorAncestors: Record<string, string[]>;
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

function finalizeBlockCounts(
  node: SectionNode,
  directBlockCounts: WeakMap<SectionNode, number>,
): number {
  let total = directBlockCounts.get(node) ?? 0;
  for (const child of node.children) {
    total += 1 + finalizeBlockCounts(child, directBlockCounts);
  }
  node.totalBlockCount = total;
  return total;
}

function isTrailingFootnoteElement(el: Element, siblings: Element[], index: number): boolean {
  if (el.tagName === 'SECTION' && el.classList.contains('footnotes')) {
    return true;
  }
  if (el.tagName === 'HR' && el.classList.contains('footnotes-sep')) {
    const next = siblings[index + 1];
    return Boolean(next && next.tagName === 'SECTION' && next.classList.contains('footnotes'));
  }
  return false;
}

function registerElementAnchors(
  el: Element,
  ancestorIds: string[],
  anchorAncestors: Record<string, string[]>,
): void {
  const selfId = el.getAttribute('id');
  if (selfId && !(selfId in anchorAncestors)) {
    anchorAncestors[selfId] = ancestorIds;
  }
  if (el.tagName === 'A') {
    const selfName = el.getAttribute('name');
    if (selfName && !(selfName in anchorAncestors)) {
      anchorAncestors[selfName] = ancestorIds;
    }
  }
  el.querySelectorAll('[id]').forEach((desc) => {
    const descId = desc.getAttribute('id');
    if (descId && !(descId in anchorAncestors)) {
      anchorAncestors[descId] = ancestorIds;
    }
  });
  el.querySelectorAll('a[name]').forEach((named) => {
    const nameAttr = named.getAttribute('name');
    if (nameAttr && !(nameAttr in anchorAncestors)) {
      anchorAncestors[nameAttr] = ancestorIds;
    }
  });
}

/**
 * Groups flat rendered HTML into a hierarchical tree of heading sections (`H1`–`H6`)
 * while splitting out Mermaid/PlantUML placeholders and document footnotes.
 */
export function groupHtmlIntoSections(html: string): GroupedDocument {
  const doc = new DOMParser().parseFromString(`<div id="lms-parse-root">${html}</div>`, 'text/html');
  const container = doc.getElementById('lms-parse-root');
  if (!container) {
    return { preamble: [], sections: [], footer: [], flatHeadings: [], anchorAncestors: {} };
  }

  const preamble: ContentChunk[] = [];
  const rootSections: SectionNode[] = [];
  const footer: ContentChunk[] = [];
  const stack: SectionNode[] = [];
  const flatHeadings: FlatHeading[] = [];
  const anchorAncestors: Record<string, string[]> = {};
  const seenIds = new Set<string>();
  const directBlockCounts = new WeakMap<SectionNode, number>();
  const rawChildren = Array.from(container.childNodes);
  const children: Element[] = [];
  for (const node of rawChildren) {
    if (node.nodeType === 1) {
      children.push(node as Element);
    } else if (node.nodeType === 3 && node.textContent && node.textContent.trim().length > 0) {
      const p = doc.createElement('p');
      p.textContent = node.textContent.trim();
      children.push(p);
    }
  }

  for (let i = 0; i < children.length; i += 1) {
    const child = children[i];
    if (isTrailingFootnoteElement(child, children, i)) {
      appendElementToChunks(footer, child);
      continue;
    }

    const headingMatch = /^H([1-6])$/.exec(child.tagName);
    if (headingMatch) {
      const level = Number(headingMatch[1]);
      const rawText = (child.textContent || '').trim();
      const imgAltFallback = rawText
        ? ''
        : Array.from(child.querySelectorAll('img[alt]'))
            .map((img) => img.getAttribute('alt')?.trim() || '')
            .find(Boolean) || '';
      const text = rawText || imgAltFallback;
      const baseId =
        child.getAttribute('id') || (text ? slugifyHeading(text) : `section-${flatHeadings.length + 1}`);
      let id = baseId;
      let suffix = 1;
      while (seenIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix += 1;
      }
      seenIds.add(id);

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
      directBlockCounts.set(node, 0);

      if (stack.length === 0) {
        rootSections.push(node);
      } else {
        stack[stack.length - 1].children.push(node);
      }

      stack.push(node);
      flatHeadings.push({ id, level, text, ancestorIds });
      registerElementAnchors(child, ancestorIds, anchorAncestors);
      continue;
    }

    if (stack.length === 0) {
      appendElementToChunks(preamble, child);
    } else {
      const currentSection = stack[stack.length - 1];
      appendElementToChunks(currentSection.chunks, child);
      directBlockCounts.set(currentSection, (directBlockCounts.get(currentSection) ?? 0) + 1);
      registerElementAnchors(
        child,
        stack.map((s) => s.id),
        anchorAncestors,
      );
    }
  }

  for (const section of rootSections) {
    finalizeBlockCounts(section, directBlockCounts);
  }

  return { preamble, sections: rootSections, footer, flatHeadings, anchorAncestors };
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
