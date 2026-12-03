import { describe, expect, it } from 'vitest';
import {
  extractRawMarkdown,
  isRawMarkdownDocument,
} from '../src/content/utils/documentDetector';

function makeDoc(contentType: string, bodyHtml: string): Document {
  const doc = new DOMParser().parseFromString(`<html><body>${bodyHtml}</body></html>`, 'text/html');
  Object.defineProperty(doc, 'contentType', { value: contentType, configurable: true });
  return doc;
}

describe('documentDetector', () => {
  it('accepts local file:// .md wrapped in <pre> and text/markdown MIME types', () => {
    const fileDoc = makeDoc('text/html', '<pre># Hello\n\nWorld</pre>');
    expect(
      isRawMarkdownDocument(fileDoc, { pathname: '/Users/dev/README.md' } as Location),
    ).toBe(true);
    expect(extractRawMarkdown(fileDoc)).toBe('# Hello\n\nWorld');

    const mimeDoc = makeDoc('text/markdown', '<pre># Raw</pre>');
    expect(
      isRawMarkdownDocument(mimeDoc, { pathname: '/raw-endpoint' } as Location),
    ).toBe(true);

    const plainDoc = makeDoc('text/plain', 'plain markdown');
    expect(
      isRawMarkdownDocument(plainDoc, { pathname: '/notes.markdown' } as Location),
    ).toBe(true);
  });

  it('rejects GitHub pages, styled HTML error pages, and non-markdown URLs', () => {
    const githubDoc = makeDoc(
      'text/html',
      '<div class="repository-content"><article><h1>Repo</h1></article></div>',
    );
    expect(
      isRawMarkdownDocument(githubDoc, { pathname: '/org/repo/blob/main/README.md' } as Location),
    ).toBe(false);

    const errorPageDoc = makeDoc('text/html', '<h1>404 Not Found</h1><pre>Missing</pre>');
    expect(
      isRawMarkdownDocument(errorPageDoc, { pathname: '/docs/missing.md' } as Location),
    ).toBe(false);

    const htmlPageDoc = makeDoc('text/html', '<pre>not markdown</pre>');
    expect(
      isRawMarkdownDocument(htmlPageDoc, { pathname: '/index.html' } as Location),
    ).toBe(false);

    const upperDoc = makeDoc('text/html', '<pre># Uppercase</pre>');
    expect(
      isRawMarkdownDocument(upperDoc, { pathname: '/docs/README.MD' } as Location),
    ).toBe(true);

    const plainBodyDoc = makeDoc('text/plain', 'Bare body text');
    expect(extractRawMarkdown(plainBodyDoc)).toBe('Bare body text');
  });
});
