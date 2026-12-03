import MarkdownIt, { type Token } from 'markdown-it';
import markdownItFootnote from 'markdown-it-footnote';
import markdownItGitHubAlerts from 'markdown-it-github-alerts';
import markdownItTaskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js';
import DOMPurify from 'dompurify';
import { slugifyHeading } from '../utils/pathUtils';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function resolveRelativeUrl(rawUrl: string, baseUrl: string): string {
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('//')) {
    return baseUrl.startsWith('file:') ? `https:${trimmed}` : trimmed;
  }
  if (
    !trimmed ||
    trimmed.startsWith('#') ||
    /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
  ) {
    return trimmed;
  }
  try {
    return new URL(trimmed, baseUrl).toString();
  } catch {
    return trimmed;
  }
}

function isSameDocumentAnchor(resolved: string, baseUrl: string): boolean {
  const hashIdx = resolved.indexOf('#');
  if (hashIdx < 0) return false;
  return resolved.slice(0, hashIdx) === baseUrl.split('#')[0];
}

function ensureNoopenerRel(existingRel: string | null): string {
  const tokens = new Set(
    (existingRel || '')
      .split(/\s+/)
      .map((token) => token.trim().toLowerCase())
      .filter(Boolean),
  );
  tokens.add('noopener');
  tokens.add('noreferrer');
  return Array.from(tokens).join(' ');
}

/**
 * Resolves relative URLs inside an HTML `srcset` attribute while preserving
 * `data:` URI commas and embedded commas inside filenames.
 */
export function resolveSrcset(srcset: string, baseUrl: string): string {
  const candidates: string[] = [];
  const len = srcset.length;
  let i = 0;

  while (i < len) {
    while (i < len && (srcset[i] === ',' || /\s/.test(srcset[i]))) {
      i += 1;
    }
    if (i >= len) break;

    const urlStart = i;
    while (i < len && !/\s/.test(srcset[i])) {
      i += 1;
    }
    let rawUrl = srcset.slice(urlStart, i);
    let endedWithComma = false;

    if (rawUrl.endsWith(',')) {
      rawUrl = rawUrl.slice(0, -1);
      endedWithComma = true;
    }

    while (i < len && /\s/.test(srcset[i])) {
      i += 1;
    }

    let descriptor = '';
    if (!endedWithComma && i < len) {
      if (srcset[i] === ',') {
        i += 1;
      } else {
        const descStart = i;
        while (i < len && srcset[i] !== ',') {
          i += 1;
        }
        descriptor = srcset.slice(descStart, i).trim();
        if (i < len && srcset[i] === ',') {
          i += 1;
        }
      }
    }

    if (rawUrl) {
      const resolvedUrl = resolveRelativeUrl(rawUrl, baseUrl);
      candidates.push(descriptor ? `${resolvedUrl} ${descriptor}` : resolvedUrl);
    }
  }

  return candidates.join(', ');
}

function collectHeadingText(tokens: Token[], openIndex: number): string {
  const inlineToken = tokens[openIndex + 1];
  if (!inlineToken || inlineToken.type !== 'inline') return '';
  if (inlineToken.children && inlineToken.children.length > 0) {
    return inlineToken.children
      .map((child) => {
        if (child.type === 'text' || child.type === 'code_inline') return child.content;
        if (child.type === 'softbreak') return ' ';
        if (child.type === 'image') {
          if (child.content) return child.content;
          if (child.children && child.children.length > 0) {
            return child.children
              .filter((nested) => nested.type === 'text' || nested.type === 'code_inline')
              .map((nested) => nested.content)
              .join('');
          }
        }
        return '';
      })
      .join('');
  }
  return inlineToken.content;
}

export interface RenderMarkdownOptions {
  copyLabel?: string;
}

export function renderMarkdownToHtml(
  markdown: string,
  baseUrl: string,
  options: RenderMarkdownOptions = {},
): string {
  const copyLabel = options.copyLabel ?? 'Copy';
  const seenSlugs = new Map<string, number>();
  let mermaidCounter = 0;
  let plantumlCounter = 0;

  const md = new MarkdownIt({
    html: true,
    linkify: true,
    typographer: false,
  });

  md.use(markdownItTaskLists, { enabled: false, label: true });
  md.use(markdownItFootnote);
  md.use(markdownItGitHubAlerts);

  const defaultHeadingOpen =
    md.renderer.rules.heading_open ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.heading_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const level = Number(token.tag.slice(1)) || 1;
    const text = collectHeadingText(tokens, idx);
    const slug = slugifyHeading(text, seenSlugs);
    token.attrSet('id', slug);
    token.attrSet('data-heading-level', String(level));
    return defaultHeadingOpen(tokens, idx, options, env, self);
  };

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = token.info ? md.utils.unescapeAll(token.info).trim() : '';
    const lang = info.split(/\s+/g)[0]?.toLowerCase() || '';
    const baseLang = lang.replace(/[:{].*$/, '');
    const rawCode = token.content;

    if (baseLang === 'mermaid') {
      mermaidCounter += 1;
      const mermaidId = `mermaid-${mermaidCounter}`;
      return `<div class="lms-mermaid-placeholder" data-mermaid-id="${mermaidId}" data-mermaid-code="${escapeHtmlAttr(
        encodeURIComponent(rawCode),
      )}"></div>\n`;
    }

    if (baseLang === 'plantuml' || baseLang === 'puml') {
      plantumlCounter += 1;
      const plantumlId = `plantuml-${plantumlCounter}`;
      return `<div class="lms-plantuml-placeholder" data-plantuml-id="${plantumlId}" data-plantuml-code="${escapeHtmlAttr(
        encodeURIComponent(rawCode),
      )}"></div>\n`;
    }

    let highlighted: string;
    const displayLang = lang || 'text';
    const highlightLang =
      lang && hljs.getLanguage(lang)
        ? lang
        : baseLang && hljs.getLanguage(baseLang)
          ? baseLang
          : '';
    if (highlightLang) {
      try {
        highlighted = hljs.highlight(rawCode, {
          language: highlightLang,
          ignoreIllegals: true,
        }).value;
      } catch {
        highlighted = escapeHtmlText(rawCode);
      }
    } else {
      highlighted = escapeHtmlText(rawCode);
    }

    const langClass =
      (highlightLang || baseLang || 'text').replace(/[^a-z0-9_-]/g, '') || 'text';
    const encodedCode = escapeHtmlAttr(encodeURIComponent(rawCode));
    return (
      `<div class="lms-code-block">` +
      `<div class="lms-code-header">` +
      `<span class="lms-code-lang">${escapeHtmlText(displayLang)}</span>` +
      `<button type="button" class="lms-copy-code-btn" data-code="${encodedCode}">${escapeHtmlText(copyLabel)}</button>` +
      `</div>` +
      `<pre><code class="hljs language-${escapeHtmlAttr(langClass)}">${highlighted}</code></pre>` +
      `</div>\n`
    );
  };

  const defaultLinkOpen =
    md.renderer.rules.link_open ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const href = token.attrGet('href');
    if (href !== null) {
      const resolved = resolveRelativeUrl(String(href), baseUrl);
      token.attrSet('href', resolved);
      if (/^https?:\/\//i.test(resolved) && !isSameDocumentAnchor(resolved, baseUrl)) {
        token.attrSet('target', '_blank');
        token.attrSet('rel', 'noopener noreferrer');
      }
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  const defaultImage =
    md.renderer.rules.image ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const src = token.attrGet('src');
    if (src !== null) {
      token.attrSet('src', resolveRelativeUrl(String(src), baseUrl));
    }
    return defaultImage(tokens, idx, options, env, self);
  };

  const cleanMarkdown = markdown.replace(/^\uFEFF/, '');
  const rawHtml = md.render(cleanMarkdown);
  const sanitized = DOMPurify.sanitize(rawHtml, {
    ALLOWED_URI_REGEXP:
      /^(?:(?:https?|file|mailto|tel):|data:image\/|[^a-z]|[a-z+.-]+(?:[^a-z+.\-:]|$))/i,
    ADD_TAGS: ['input'],
    ADD_ATTR: [
      'data-mermaid-id',
      'data-mermaid-code',
      'data-plantuml-id',
      'data-plantuml-code',
      'data-code',
      'data-heading-level',
      'target',
      'rel',
      'type',
      'checked',
      'disabled',
      'dir',
    ],
  });

  if (typeof DOMParser === 'undefined') {
    return sanitized;
  }

  const doc = new DOMParser().parseFromString(`<div>${sanitized}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return sanitized;

  root.querySelectorAll<HTMLImageElement>('img[src]').forEach((img) => {
    const src = img.getAttribute('src');
    if (src) img.setAttribute('src', resolveRelativeUrl(src, baseUrl));
  });

  root.querySelectorAll<HTMLElement>('img[srcset], source[srcset]').forEach((el) => {
    const srcset = el.getAttribute('srcset');
    if (srcset) el.setAttribute('srcset', resolveSrcset(srcset, baseUrl));
  });

  root.querySelectorAll<HTMLElement>('source[src], video[src], audio[src]').forEach((el) => {
    const src = el.getAttribute('src');
    if (src) el.setAttribute('src', resolveRelativeUrl(src, baseUrl));
  });

  root.querySelectorAll<HTMLVideoElement>('video[poster]').forEach((video) => {
    const poster = video.getAttribute('poster');
    if (poster) video.setAttribute('poster', resolveRelativeUrl(poster, baseUrl));
  });

  root.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((anchor) => {
    const href = anchor.getAttribute('href');
    if (href) {
      const resolved = resolveRelativeUrl(href, baseUrl);
      anchor.setAttribute('href', resolved);
      if (
        /^https?:\/\//i.test(resolved) &&
        !isSameDocumentAnchor(resolved, baseUrl) &&
        !anchor.getAttribute('target')
      ) {
        anchor.setAttribute('target', '_blank');
      }
      if (anchor.getAttribute('target')?.toLowerCase() === '_blank') {
        anchor.setAttribute('rel', ensureNoopenerRel(anchor.getAttribute('rel')));
      }
    }
  });

  return root.innerHTML;
}
