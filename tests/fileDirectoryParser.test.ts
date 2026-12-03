import { describe, expect, it } from 'vitest';
import {
  filterDirectoryEntries,
  parseAddRowArgs,
  parseChromeDirectoryHtml,
} from '../src/background/fileDirectoryParser';

describe('fileDirectoryParser', () => {
  it('parses addRow arguments with commas, quotes, parentheses, and Korean names', () => {
    const args = parseAddRowArgs(
      '"스펙, (최종).md","%EC%8A%A4%ED%8E%99%2C%20(%EC%B5%9C%EC%A2%85).md",0,2048,"2.0 kB","2026-11-30"',
    );
    expect(args[0]).toBe('스펙, (최종).md');
    expect(args[1]).toBe('%EC%8A%A4%ED%8E%99%2C%20(%EC%B5%9C%EC%A2%85).md');
    expect(args[2]).toBe(0);
    expect(args[3]).toBe(2048);
  });

  it('parses Chromium directory HTML and sorts directories before markdown files', () => {
    const html = `
      <script>
        addRow("..","..",1,0,"0 B","");
        addRow("node_modules","node_modules/",1,0,"0 B","");
        addRow("sub","sub/",1,0,"0 B","");
        addRow("notes.txt","notes.txt",0,120,"120 B","");
        addRow("스펙 (최종).md","%EC%8A%A4%ED%8E%99%20(%EC%B5%9C%EC%A2%85).md",0,1024,"1.0 kB","");
      </script>
    `;
    const entries = parseChromeDirectoryHtml(html, 'file:///Users/test/docs/');
    expect(entries.map((e) => e.name)).toEqual([
      'node_modules',
      'sub',
      '스펙 (최종).md',
      'notes.txt',
    ]);
    expect(entries[1].isDir).toBe(true);
    expect(entries[2].isMarkdown).toBe(true);
    expect(entries[2].path).toBe('/Users/test/docs/스펙 (최종).md');

    const filtered = filterDirectoryEntries(entries, ['node_modules', '.git']);
    expect(filtered.map((e) => e.name)).toEqual(['sub', '스펙 (최종).md']);
  });

  it('falls back to <a href> parsing when addRow is absent', () => {
    const html = `
      <html><body>
        <a href="../">Parent Directory</a>
        <a class="icon dir" href="guides/">guides/</a>
        <a class="icon file" href="README.md">README.md</a>
        <a class="icon file" href="image.png">image.png</a>
      </body></html>
    `;
    const entries = parseChromeDirectoryHtml(html, 'file:///Users/test/docs/');
    expect(entries.map((e) => e.name)).toEqual(['guides', 'image.png', 'README.md']);
    expect(entries[0].isDir).toBe(true);
    expect(entries[2].isMarkdown).toBe(true);
  });

  it('handles directories with more than 500 entries cleanly', () => {
    const rows = Array.from({ length: 505 }, (_, i) =>
      `addRow("doc-${i}.md","doc-${i}.md",0,100,"100 B","");`,
    ).join('\n');
    const entries = parseChromeDirectoryHtml(`<script>${rows}</script>`, 'file:///tmp/big/');
    expect(entries).toHaveLength(505);
  });

  it('ignores Chromium function addRow(...) definition and decodes \\uXXXX + semicolons', () => {
    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <script>
          function addRow(name, url, isdir, size, size_string, date_modified_string) {
            if (name == "." || name == "..") return;
          }
        </script>
      </head>
      <body>
        <script>addRow("..\\u002f", "..", 1, 0, "0 B", "");</script>
        <script>addRow("\\uC2A4\\uD399; (\\uCD5C\\uC885).md", "%EC%8A%A4%ED%8E%99%3B%20(%EC%B5%9C%EC%A2%85).md", 0, 512, "512 B", "2026-11-30");</script>
        <script>addRow("sub", "sub", 1, 0, "0 B", "2026-11-30");</script>
      </body>
      </html>
    `;
    const entries = parseChromeDirectoryHtml(html, 'file:///Users/test/docs/');
    expect(entries.map((e) => e.name)).toEqual(['sub', '스펙; (최종).md']);
    expect(entries[0].isDir).toBe(true);
    expect(entries[1].isMarkdown).toBe(true);
    expect(entries[1].path).toBe('/Users/test/docs/스펙; (최종).md');
  });

  it('supports boolean string isdir in addRow and malformed percent-encoding in anchor fallback', () => {
    const addRowHtml = `
      <script>
        addRow("folder","folder/","true",0,"0 B","");
        addRow("readme.md","readme.md","false",10,"10 B","");
      </script>
    `;
    const addRowEntries = parseChromeDirectoryHtml(addRowHtml, 'file:///Users/test/docs/');
    expect(addRowEntries[0].isDir).toBe(true);
    expect(addRowEntries[1].isDir).toBe(false);
    expect(addRowEntries[1].isMarkdown).toBe(true);

    const anchorHtml = `<html><body><a href="100%bad.md"></a></body></html>`;
    const anchorEntries = parseChromeDirectoryHtml(anchorHtml, 'file:///Users/test/docs/');
    expect(anchorEntries).toHaveLength(1);
    expect(anchorEntries[0].name).toBe('100%bad.md');
  });

  it('rejects malformed hex escapes, decodes numeric entities, and handles pathological wildcards quickly', () => {
    const malformedArgs = parseAddRowArgs('"a\\u004Gb\\x2Zc","c.md",0,10,"10 B",""');
    expect(malformedArgs[0]).toBe('au004Gbx2Zc');

    const numericEntityHtml =
      '<html><body><a href="doc.md">Spec&#x27;s &#40;v1&#41; &#99999999;</a></body></html>';
    const numericEntries = parseChromeDirectoryHtml(numericEntityHtml, 'file:///Users/test/docs/');
    expect(numericEntries[0].name).toBe("Spec's (v1)");

    const longName = `${'a'.repeat(5000)}c`;
    const filtered = filterDirectoryEntries(
      [
        {
          name: longName,
          url: `file:///tmp/${longName}`,
          path: `/tmp/${longName}`,
          isDir: true,
          size: 0,
          isMarkdown: false,
        },
        {
          name: 'keep-me.md',
          url: 'file:///tmp/keep-me.md',
          path: '/tmp/keep-me.md',
          isDir: false,
          size: 10,
          isMarkdown: true,
        },
      ],
      ['*a*a*a*a*a*a*a*c', '***dist***'],
    );
    expect(filtered.map((e) => e.name)).toEqual(['keep-me.md']);
  });

  it('does not misclassify <a dir="ltr"> links as directories while detecting class="icon dir"', () => {
    const html = `
      <html><body>
        <a href="notes.md" dir="ltr">notes.md</a>
        <a class="icon dir" href="docs">docs</a>
      </body></html>
    `;
    const entries = parseChromeDirectoryHtml(html, 'file:///Users/dev/');
    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({
      name: 'docs',
      url: 'file:///Users/dev/docs/',
      isDir: true,
      isMarkdown: false,
    });
    expect(entries[1]).toMatchObject({
      name: 'notes.md',
      url: 'file:///Users/dev/notes.md',
      isDir: false,
      isMarkdown: true,
    });
  });
});
