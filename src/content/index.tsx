import React from 'react';
import { createRoot } from 'react-dom/client';
import appCss from './styles/app.css?inline';
import githubMarkdownLightCss from 'github-markdown-css/github-markdown-light.css?inline';
import githubMarkdownDarkCss from 'github-markdown-css/github-markdown-dark.css?inline';
import hljsLightCss from 'highlight.js/styles/github.css?inline';
import hljsDarkCss from 'highlight.js/styles/github-dark.css?inline';
import type { ResolvedTheme } from '../shared/types';
import { DEFAULT_SETTINGS, resolveTheme } from '../shared/storage';
import { extractRawMarkdown, isRawMarkdownDocument } from './utils/documentDetector';
import { fileUrlToOsPath, getFileName } from './utils/pathUtils';
import { applyFavicon } from './utils/favicon';
import { App } from './components/App';

const HOST_ID = 'local-markdown-studio-host';

function mountMarkdownViewer(): void {
  if (document.getElementById(HOST_ID)) return;
  if (!isRawMarkdownDocument(document, window.location)) return;

  const rawMarkdown = extractRawMarkdown(document);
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

  if (!document.getElementById('lms-print-style')) {
    const printStyle = document.createElement('style');
    printStyle.id = 'lms-print-style';
    printStyle.textContent =
      '@media print { html, body { overflow: visible !important; height: auto !important; } }';
    (document.head ?? document.documentElement).appendChild(printStyle);
  }

  const host = document.createElement('div');
  host.id = HOST_ID;
  document.body.appendChild(host);

  const shadowRoot = host.attachShadow({ mode: 'open' });

  const baseStyle = document.createElement('style');
  baseStyle.textContent = appCss;
  shadowRoot.appendChild(baseStyle);

  const themeStyle = document.createElement('style');
  shadowRoot.appendChild(themeStyle);

  let currentResolvedTheme: ResolvedTheme = resolveTheme(DEFAULT_SETTINGS.theme);

  const applyThemeStyles = (resolved: ResolvedTheme) => {
    themeStyle.textContent =
      resolved === 'dark'
        ? `${githubMarkdownDarkCss}\n${hljsDarkCss}`
        : `${githubMarkdownLightCss}\n${hljsLightCss}`;
  };

  const handleThemeChange = (resolved: ResolvedTheme) => {
    currentResolvedTheme = resolved;
    applyThemeStyles(resolved);
  };

  applyThemeStyles(currentResolvedTheme);

  window.addEventListener('beforeprint', () => {
    applyThemeStyles('light');
  });
  window.addEventListener('afterprint', () => {
    applyThemeStyles(currentResolvedTheme);
  });

  const mountPoint = document.createElement('div');
  shadowRoot.appendChild(mountPoint);

  const root = createRoot(mountPoint);
  root.render(
    <React.StrictMode>
      <App
        rawMarkdown={rawMarkdown}
        documentUrl={window.location.href}
        shadowRoot={shadowRoot}
        onThemeChange={handleThemeChange}
      />
    </React.StrictMode>,
  );
}

mountMarkdownViewer();
