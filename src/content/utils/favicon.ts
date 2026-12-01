/**
 * Applies the extension icon as the document favicon, replacing any existing icon links.
 */
export function applyFavicon(doc: Document, href: string): void {
  if (!href) return;

  let head = doc.head;
  if (!head) {
    if (!doc.documentElement) return;
    head = doc.createElement('head');
    doc.documentElement.prepend(head);
  }

  const existing = head.querySelectorAll('link[rel~="icon"]');
  existing.forEach((node) => node.remove());

  const iconLink = doc.createElement('link');
  iconLink.rel = 'icon';
  iconLink.type = 'image/png';
  iconLink.setAttribute('sizes', '48x48');
  iconLink.href = href;
  head.appendChild(iconLink);

  const shortcutLink = doc.createElement('link');
  shortcutLink.rel = 'shortcut icon';
  shortcutLink.type = 'image/png';
  shortcutLink.href = href;
  head.appendChild(shortcutLink);
}
