import React from 'react';
import { createRoot } from 'react-dom/client';
import appCss from './styles/app.css?inline';
import githubMarkdownLightCss from 'github-markdown-css/github-markdown-light.css?inline';
import githubMarkdownDarkCss from 'github-markdown-css/github-markdown-dark.css?inline';
import hljsLightCss from 'highlight.js/styles/github.css?inline';
import hljsDarkCss from 'highlight.js/styles/github-dark.css?inline';
import type { ResolvedTheme } from '../shared/types';
import { fileUrlToOsPath, getFileName } from './utils/pathUtils';
import { applyFavicon } from './utils/favicon';
import { App } from './components/App';

const HOST_ID = 'local-markdown-studio-host';

function isRawMarkdownDocument(): boolean {
  const path = window.location.pathname.toLowerCase();
  const hasMdExtension = /\.(md|markdown|mkd)$/.test(path);
  const contentType = (document.contentType || '').toLowerCase();
  const isMarkdownMime =
    contentType === 'text/markdown' || contentType === 'text/x-markdown';

  if (!hasMdExtension && !isMarkdownMime) {
    return false;
  }

  // Do not hijack full HTML web apps like GitHub repository pages
  if (contentType === 'text/html') {
    const body = document.body;
    if (!body) return false;
    const hasRichHtmlLayout = Boolean(
      body.querySelector('nav, header, main, article, script[src], .repository-content'),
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

function extractRawMarkdown(): string {
  const pre = document.body?.querySelector('pre');
  if (pre && pre.textContent !== null) {
    return pre.textContent;
  }
  return document.body?.textContent ?? '';
}

function mountMarkdownViewer(): void {
  if (document.getElementById(HOST_ID)) return;
  if (!isRawMarkdownDocument()) return;

  const rawMarkdown = extractRawMarkdown();
  const decodedFileName = getFileName(fileUrlToOsPath(window.location.href));
  if (decodedFileName) {
    document.title = decodedFileName;
  }
  applyFavicon(document, typeof __FAVICON_DATA_URL__ !== 'undefined' ? __FAVICON_DATA_URL__ : '');

  // Hide original raw <pre> elements cleanly while keeping DOM intact
  Array.from(document.body.children).forEach((child) => {
    if (child instanceof HTMLElement) {
      child.style.display = 'none';
    }
  });
  document.documentElement.style.overflow = 'hidden';
  document.body.style.margin = '0';

  const host = document.createElement('div');
  host.id = HOST_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const baseStyle = document.createElement('style');
  baseStyle.textContent = appCss;
  shadowRoot.appendChild(baseStyle);

  const themeStyle = document.createElement('style');
  shadowRoot.appendChild(themeStyle);

  const applyThemeStyles = (resolved: ResolvedTheme) => {
    themeStyle.textContent =
      resolved === 'dark'
        ? `${githubMarkdownDarkCss}\n${hljsDarkCss}`
        : `${githubMarkdownLightCss}\n${hljsLightCss}`;
  };

  applyThemeStyles('light');

  const mountPoint = document.createElement('div');
  shadowRoot.appendChild(mountPoint);

  const root = createRoot(mountPoint);
  root.render(
    <React.StrictMode>
      <App
        rawMarkdown={rawMarkdown}
        documentUrl={window.location.href}
        shadowRoot={shadowRoot}
        onThemeChange={applyThemeStyles}
      />
    </React.StrictMode>,
  );
}

mountMarkdownViewer();
