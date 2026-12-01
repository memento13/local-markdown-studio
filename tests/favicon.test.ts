import { describe, expect, it } from 'vitest';
import { applyFavicon } from '../src/content/utils/favicon';

describe('applyFavicon', () => {
  const sampleDataUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

  it('replaces existing icon links and appends png icon and shortcut icon links', () => {
    const doc = document.implementation.createHTMLDocument('Test');
    const oldIcon = doc.createElement('link');
    oldIcon.rel = 'icon';
    oldIcon.href = 'https://example.com/old.ico';
    doc.head.appendChild(oldIcon);

    const oldShortcut = doc.createElement('link');
    oldShortcut.rel = 'shortcut icon';
    oldShortcut.href = 'https://example.com/old-shortcut.ico';
    doc.head.appendChild(oldShortcut);

    const unrelated = doc.createElement('link');
    unrelated.rel = 'stylesheet';
    unrelated.href = 'https://example.com/style.css';
    doc.head.appendChild(unrelated);

    applyFavicon(doc, sampleDataUrl);

    const iconLinks = Array.from(doc.head.querySelectorAll('link[rel~="icon"]'));
    expect(iconLinks).toHaveLength(2);
    expect(iconLinks.map((el) => el.getAttribute('rel'))).toEqual(['icon', 'shortcut icon']);
    expect(iconLinks[0].getAttribute('type')).toBe('image/png');
    expect(iconLinks[0].getAttribute('sizes')).toBe('48x48');
    expect(iconLinks[0].getAttribute('href')).toBe(sampleDataUrl);
    expect(iconLinks[1].getAttribute('type')).toBe('image/png');
    expect(iconLinks[1].getAttribute('href')).toBe(sampleDataUrl);

    // Unrelated links remain untouched
    expect(doc.head.querySelector('link[rel="stylesheet"]')?.getAttribute('href')).toBe(
      'https://example.com/style.css',
    );
  });

  it('creates a head element when missing and ignores empty href', () => {
    const doc = document.implementation.createHTMLDocument('NoHead');
    doc.head.remove();
    expect(doc.head).toBeNull();

    applyFavicon(doc, '');
    expect(doc.head).toBeNull();

    applyFavicon(doc, sampleDataUrl);
    expect(doc.head).not.toBeNull();
    const icons = doc.head.querySelectorAll('link[rel~="icon"]');
    expect(icons).toHaveLength(2);
    expect(icons[0].getAttribute('href')).toBe(sampleDataUrl);
  });
});
