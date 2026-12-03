/**
 * Determines whether the current browser document is a raw Markdown file
 * rather than a full HTML web application (such as a GitHub repository page).
 */
export function isRawMarkdownDocument(doc: Document, loc: Location): boolean {
  const path = loc.pathname.toLowerCase();
  const hasMdExtension = /\.(md|markdown|mkd)$/.test(path);
  const contentType = (doc.contentType || '').toLowerCase();
  const isMarkdownMime =
    contentType === 'text/markdown' || contentType === 'text/x-markdown';

  if (!hasMdExtension && !isMarkdownMime) {
    return false;
  }

  // Do not hijack full HTML web apps or styled HTML error pages
  if (contentType === 'text/html') {
    const body = doc.body;
    if (!body) return false;
    const hasRichHtmlLayout = Boolean(
      body.querySelector(
        'nav, header, main, article, script[src], .repository-content, h1, h2, form, table, ul, ol',
      ),
    );
    if (hasRichHtmlLayout) {
      return false;
    }
    // Only treat as raw markdown if Chromium wrapped plain text in a single <pre>
    const pre = body.querySelector('pre');
    return Boolean(pre && body.children.length <= 2);
  }

  return true;
}

/**
 * Extracts raw Markdown text from Chromium's plain-text wrapper `<pre>` or body text.
 */
export function extractRawMarkdown(doc: Document): string {
  const pre = doc.body?.querySelector('pre');
  if (pre && pre.textContent !== null) {
    return pre.textContent;
  }
  return doc.body?.textContent ?? '';
}
