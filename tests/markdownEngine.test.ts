import { describe, expect, it } from 'vitest';
import { renderMarkdownToHtml, resolveSrcset } from '../src/content/parser/markdownEngine';

describe('markdownEngine', () => {
  it('resolves srcset candidates while preserving data: URIs and filenames with commas', () => {
    const base = 'file:///Users/dev/docs/README.md';

    expect(resolveSrcset('./a.png 1x, ./b@2x.png 2x', base)).toBe(
      'file:///Users/dev/docs/a.png 1x, file:///Users/dev/docs/b@2x.png 2x',
    );

    expect(resolveSrcset('//cdn.example.com/a.png 2x', base)).toBe(
      'https://cdn.example.com/a.png 2x',
    );

    expect(resolveSrcset('data:image/png;base64,iVBORw0KGgo= 1x, ./b.png 2x', base)).toBe(
      'data:image/png;base64,iVBORw0KGgo= 1x, file:///Users/dev/docs/b.png 2x',
    );

    expect(resolveSrcset('./photo,v2.png 1x, ./photo,v3.png 2x', base)).toBe(
      'file:///Users/dev/docs/photo,v2.png 1x, file:///Users/dev/docs/photo,v3.png 2x',
    );
  });

  it('resolves relative picture/source/video/audio attributes in rendered HTML', () => {
    const md = [
      '<picture>',
      '  <source media="(prefers-color-scheme: dark)" srcset="./dark.png 1x, ./dark@2x.png 2x">',
      '  <img src="./light.png" srcset="./light.png 1x, ./light@2x.png 2x" alt="Hero">',
      '</picture>',
      '',
      '<video src="./clip.mp4" poster="./poster.png"></video>',
      '<audio src="./sound.mp3"></audio>',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/dev/docs/spec.md');

    expect(html).toContain('file:///Users/dev/docs/dark.png 1x');
    expect(html).toContain('file:///Users/dev/docs/dark@2x.png 2x');
    expect(html).toContain('src="file:///Users/dev/docs/light.png"');
    expect(html).toContain('file:///Users/dev/docs/light@2x.png 2x');
    expect(html).toContain('src="file:///Users/dev/docs/clip.mp4"');
    expect(html).toContain('poster="file:///Users/dev/docs/poster.png"');
    expect(html).toContain('src="file:///Users/dev/docs/sound.mp3"');
  });

  it('strips XSS payloads and renders BOM, deduplicated slugs, external links, task lists, and alerts', () => {
    const md = [
      '\uFEFF# Same Title',
      '',
      '# Same Title',
      '',
      '<img src="x" onerror="alert(1)">',
      '<script>alert(1)</script>',
      '',
      '<a href="javascript:alert(1)">raw-xss</a>',
      '[bad](javascript:alert(1))',
      '[ext](https://example.com)',
      '',
      '- [x] Done task',
      '',
      '> [!NOTE]',
      '> Important detail',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/dev/docs/test.md');

    expect(html).toContain('id="same-title"');
    expect(html).toContain('id="same-title-1"');
    expect(html).not.toContain('onerror');
    expect(html).not.toContain('<script');
    expect(html).not.toContain('href="javascript:');
    expect(html).toContain('<a>raw-xss</a>');
    expect(html).toContain('target="_blank"');
    expect(html).toContain('rel="noopener noreferrer"');
    expect(html).toContain('task-list-item');
    expect(html).toContain('markdown-alert-note');
  });

  it('highlights metadata-annotated code fences such as ts{1-2} and typescript:app.ts cleanly', () => {
    const md = [
      '```ts{1-2}',
      'const count: number = 1;',
      '```',
      '',
      '```typescript:app.ts',
      'export function hi() { return true; }',
      '```',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/dev/docs/code.md');
    expect(html).toContain('class="hljs language-ts"');
    expect(html).toContain('class="hljs language-typescript"');
    expect(html).toContain('hljs-keyword');
    expect(html).toContain('ts{1-2}');
    expect(html).toContain('typescript:app.ts');
  });

  it('recognizes metadata-annotated mermaid and plantuml/puml fences', () => {
    const md = [
      '```mermaid:flow.mmd',
      'graph TD; A-->B',
      '```',
      '',
      '```plantuml{zoom}',
      '@startuml',
      'Alice -> Bob',
      '@enduml',
      '```',
      '',
      '```puml:seq.puml',
      'Bob --> Alice',
      '```',
    ].join('\n');

    const html = renderMarkdownToHtml(md, 'file:///Users/dev/docs/diagrams.md');
    expect(html).toContain('class="lms-mermaid-placeholder"');
    expect(html.match(/class="lms-plantuml-placeholder"/g)).toHaveLength(2);
  });

  it('keeps same-document https:// anchors in the same tab while hardening external _blank rel links', () => {
    const base = 'https://raw.githubusercontent.com/org/repo/main/README.md#old';
    const md = [
      '[Jump](README.md#intro)',
      '[External](https://example.com/docs)',
      '<a href="https://example.org" target="_blank" rel="nofollow">Raw Blank</a>',
    ].join('\n\n');

    const html = renderMarkdownToHtml(md, base);
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const links = Array.from(doc.querySelectorAll('a'));

    expect(links[0].getAttribute('href')).toBe(
      'https://raw.githubusercontent.com/org/repo/main/README.md#intro',
    );
    expect(links[0].getAttribute('target')).toBeNull();

    expect(links[1].getAttribute('href')).toBe('https://example.com/docs');
    expect(links[1].getAttribute('target')).toBe('_blank');
    expect(links[1].getAttribute('rel')).toBe('noopener noreferrer');

    expect(links[2].getAttribute('target')).toBe('_blank');
    const relTokens = (links[2].getAttribute('rel') || '').split(/\s+/);
    expect(relTokens).toEqual(expect.arrayContaining(['nofollow', 'noopener', 'noreferrer']));
  });
});
