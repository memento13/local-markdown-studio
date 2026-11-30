# Privacy Policy — Local Markdown Studio

**Last updated:** November 30, 2026

**Local Markdown Studio** is a 100% local, privacy-first Chrome extension for rendering Markdown documents, Mermaid diagrams, and PlantUML diagrams directly in your browser.

## 1. Data Collection & Transmission

**Local Markdown Studio does not collect, store on external servers, transmit, sell, or share any personal data, browsing history, usage analytics, telemetry, or document contents.**

- All Markdown parsing (`markdown-it`), syntax highlighting (`highlight.js`), HTML sanitization (`DOMPurify`), Mermaid diagram rendering (`mermaid`), and PlantUML rendering (`@plantuml/core` via TeaVM + Viz.js) execute **100% locally on your device**.
- No external network requests are made to any remote API, diagram server, analytics service, or third-party endpoint.

## 2. Local Settings Storage

User preferences (such as theme selection, UI language, sidebar width, drag-and-drop path templates, and folder explorer exclude patterns) are stored locally using the browser's built-in `chrome.storage` API (`chrome.storage.sync` with fallback to `chrome.storage.local`). These settings contain no personally identifiable information or file contents.

## 3. Permissions Usage

- **`storage`**: Persists your local extension preferences (theme, language, sidebar width, drag templates, and folder exclude patterns).
- **`offscreen`**: Used solely by the background service worker as a fallback to read Chrome's local `file://` directory listing HTML when populating the sidebar Folder Explorer.
- **`file:///*` (Host Permission)**: Used exclusively when you open local `.md`, `.markdown`, or `.mkd` files or browse sibling directories in the Folder Explorer. This permission remains inactive unless you explicitly enable **"Allow access to file URLs"** in `chrome://extensions/`.
- **Content Scripts (`*.md`, `*.markdown`, `*.mkd`)**: Injects the isolated Shadow DOM Markdown reader only on pages whose URL matches Markdown file extensions.

## 4. Third-Party Services

Local Markdown Studio does not integrate any third-party analytics, advertising, or tracking SDKs. Offline external PlantUML `!include <https://...>` URLs are intentionally blocked and never fetched over the network.

## 5. Contact & Support

If you have questions about this Privacy Policy or encounter an issue, please open an issue on the public GitHub repository:

- Support & Bug Reports: https://github.com/memento13/local-markdown-studio/issues
- Source Code: https://github.com/memento13/local-markdown-studio
