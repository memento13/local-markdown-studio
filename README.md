<div align="center">

<img src="public/icons/icon128.png" alt="Local Markdown Studio Icon" width="96" />

# Local Markdown Studio

**100% local Chrome extension for GFM, Mermaid & PlantUML Markdown rendering — with a local folder explorer and macOS Terminal / Ghostty drag & drop.**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/dplkokenikjgfdlngpmmkdeikjmdbdph)
[![Version](https://img.shields.io/badge/version-1.2.1-0ea5e9?style=flat-square)](https://github.com/memento13/local-markdown-studio/releases/tag/v1.2.1)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](./LICENSE.md)
[![Chrome Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](./manifest.json)
[![100% Offline](https://img.shields.io/badge/rendering-100%25%20offline-6366f1?style=flat-square)](#key-features)
[![Languages: 9](https://img.shields.io/badge/i18n-9%20languages-f59e0b?style=flat-square)](#themes--9-language-i18n)

**English** | [한국어](./README.ko.md)

</div>

---

## Overview

**Local Markdown Studio** transforms raw `.md`, `.markdown`, and `.mkd` files (both local `file://` URLs and web URLs) into a clean, isolated Shadow DOM reader right inside Chrome.

Everything runs **100% locally in your browser** — including **Mermaid** and **PlantUML** diagrams (`@plantuml/core` compiled via TeaVM + Viz.js, requiring no JVM or external PlantUML server). Built for developers and technical writers, it pairs structured document navigation with a **Terminal / Ghostty / AI CLI drag-and-drop workflow** so you can drop exact file paths and heading references directly into your terminal prompt.

---

## Key Features

### 1. GitHub Flavored Markdown (GFM) & Isolation
- Powered by `markdown-it` with `github-markdown-css` styling, rendered inside a **Shadow DOM** root so host page styles never interfere.
- Supports **task lists** (`markdown-it-task-lists`), **footnotes** (`markdown-it-footnote`), **GitHub Alerts** (`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), tables, and code blocks.
- Syntax highlighting via `highlight.js` with one-click **Copy** buttons on every code block.
- Sanitizes HTML output with `DOMPurify` and resolves relative local links and images seamlessly.
- Switch between **Rendered** and **Raw** source views anytime from the top toolbar.

### 2. 100% Offline Mermaid & PlantUML Diagrams
- **Mermaid v12**: Renders flowcharts, sequence diagrams, Gantt charts, ER diagrams, class diagrams, mindmaps, timelines, and more offline.
- **PlantUML (`plantuml` / `puml`)**: Powered by `@plantuml/core` (TeaVM + Viz.js) directly in JavaScript — **no JVM, Graphviz binary, or remote server needed**.
- **Interactive Zoom & Pan Lightbox**: Click **Zoom** on any rendered diagram to open a modal viewer supporting mouse-wheel zooming, drag-to-pan, zoom controls, reset (`100%`), and `Esc` to close.
- **Graceful Source Fallback**: Syntax errors or unsupported offline external stdlib URLs display a clear error notice alongside the original diagram source block.

### 3. Hierarchical Section Folding
- Collapse and expand any section (`H1`–`H6`) directly from heading toggles.
- Toolbar bulk actions: **Expand all**, **Fold H2+**, and **Collapse all**.
- Jumping to a heading from the TOC automatically expands any collapsed ancestor sections and scrolls smoothly into view.

### 4. Resizable 2-Tab Sidebar (`Cmd+B` / `Ctrl+B`)
- Smoothly resizable sidebar width (`220px` – `500px`, persisted across sessions).
- **TOC Tab**: Hierarchical heading outline with active scroll-spy indicator, collapsible subheadings, click-to-jump navigation, terminal-format copy button, and drag-to-terminal support.
- **Explorer Tab**: Lazy-loaded local `file://` directory tree with instant filename filtering, refresh, configurable exclude patterns (default: `.git`, `node_modules`, `dist`, `build`, `.venv`, `.next`, `.cache`, `__pycache__`), and optional hiding of empty explored subfolders.

### 5. macOS Terminal / Ghostty & AI CLI Drag & Drop
- Populates **only `text/plain`** on `DataTransfer` so macOS `Terminal.app`, `Ghostty`, and similar terminals insert your exact formatted path cleanly instead of raw `file://` URI lists, complete with a floating drag badge.
- Built-in format presets:
  - **Default (Terminal / Ghostty)**: `'/Users/dev/docs/spec.md' # Heading`
  - **AI CLI (Claude Code / Gemini CLI)**: `@/Users/dev/docs/spec.md #slug` (spaces escaped with `\ `)
  - **Custom**: Configure shell escaping (`Auto quotes`, `Backslash`, `Raw`), trailing space toggle, and separate templates for TOC items, files, and folders with a live preview in Settings.

### 6. Themes & 9-Language i18n
- **Theme Sync**: `System (OS Sync)`, `Light`, and `Dark` modes synchronized across the document, sidebar, code blocks, Mermaid, and PlantUML diagrams.
- **Automatic Language Detection**: Automatically follows Chrome's UI language (`chrome.i18n.getUILanguage()`) with English (`en`) as fallback, or override manually in Settings:
  - `en` (English) · `ko` (한국어) · `de` (Deutsch) · `ro` (Română) · `es` (Español) · `hy` (Հայերեն) · `hi` (हिन्दी) · `ja` (日本語) · `fi` (Suomi)

---

## Installation

### Option 1: Install from Chrome Web Store (Recommended)
Install directly with one click from the [Chrome Web Store](https://chromewebstore.google.com/detail/dplkokenikjgfdlngpmmkdeikjmdbdph).

### Option 2: Install from GitHub Releases
1. Download `local-markdown-studio-v1.2.1.zip` from the [Latest Release](https://github.com/memento13/local-markdown-studio/releases/latest).
2. Unzip the archive to a permanent folder (e.g. `~/Extensions/local-markdown-studio`).
3. Open `chrome://extensions/` in Chrome and turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder.

### Option 3: Build from Source
```bash
git clone https://github.com/memento13/local-markdown-studio.git
cd local-markdown-studio
npm install
npm run build
```
Then open `chrome://extensions/`, enable **Developer mode**, click **Load unpacked**, and select the generated `dist/` directory.

### Required Step for Local `file://` Markdown & Explorer
To view local Markdown files and use the **Explorer** tab:
1. Open `chrome://extensions/`.
2. Click **Details** on **Local Markdown Studio**.
3. Enable **"Allow access to file URLs"**.

---

## Shortcuts & Drag Templates

### Keyboard & UI Controls

| Action | Shortcut / Interaction |
| --- | --- |
| Toggle sidebar | `Cmd + B` (macOS) / `Ctrl + B` (Windows/Linux) |
| Resize sidebar | Drag the right edge of the sidebar (`220px` – `500px`) |
| Zoom diagram in Lightbox | Mouse wheel or `+` / `-` buttons |
| Pan diagram in Lightbox | Click and drag inside the Lightbox |
| Close diagram Lightbox | `Esc` or backdrop click |
| Insert path into Terminal / Ghostty | Drag any TOC item, Explorer file, or Explorer folder |

### Drag & Drop Template Variables

Configure templates in the extension **Options** page (`src/options/index.html` via toolbar gear icon or popup):

| Variable | Description | Available In |
| --- | --- | --- |
| `{path}` | Unescaped OS path | TOC, File, Folder |
| `{escapedPath}` | Shell-escaped path (quotes / backslash / raw) | TOC, File, Folder |
| `{fileName}` | Current file name | TOC, File |
| `{relativePath}` | Path relative to current document's directory | File |
| `{dirName}` | Folder name | Folder |
| `{heading}` | Heading text | TOC |
| `{slug}` | Heading anchor slug | TOC |
| `{level}` | Heading level (`1`–`6`) | TOC |

---

## Architecture & Tech Stack

```mermaid
flowchart LR
    Page["Browser Tab (.md / .markdown / .mkd)"] --> CS["Content Script (Shadow DOM)"]
    CS --> MD["markdown-it + highlight.js + DOMPurify"]
    CS --> MER["Mermaid v12 (Offline SVG)"]
    CS --> PUML["@plantuml/core TeaVM + Viz.js (Offline SVG)"]
    CS --> UI["React 19 UI (Toolbar · TOC · Explorer · Lightbox)"]
    UI -- "CHECK_FILE_ACCESS / LIST_DIR" --> SW["Background Service Worker"]
    SW -- "Layer 1: fetch(file://)" --> FS["Local Directory HTML"]
    SW -- "Layer 2: Fallback" --> OFF["Offscreen Document (XHR/fetch)"]
    OFF --> FS
    SW -- "parseChromeDirectoryHtml" --> UI
```

| Layer | Technology |
| --- | --- |
| Extension Platform | Chrome Manifest V3 (`@crxjs/vite-plugin`, Vite 8, TypeScript 5.8) |
| UI & Styling | React 19, Tailwind CSS 3, Lucide React, Shadow DOM |
| Markdown Pipeline | `markdown-it`, `markdown-it-task-lists`, `markdown-it-footnote`, `markdown-it-github-alerts`, `highlight.js`, `DOMPurify`, `github-markdown-css` |
| Diagram Engines | `mermaid` v12, `@plantuml/core` (TeaVM + Viz.js) |
| Testing | Vitest 5, jsdom |

---

## Development & Testing

```bash
# Install dependencies
npm install

# Run unit tests (Vitest)
npm test

# Type-check & build production extension to dist/
npm run build

# Start Vite dev server
npm run dev
```

<details>
<summary>Project Structure</summary>

```text
.
├── manifest.json                 # Chrome MV3 manifest (v1.2.1)
├── public/
│   ├── _locales/                 # Extension manifest i18n strings
│   └── icons/                    # Extension icons (16, 48, 128)
├── src/
│   ├── background/               # Service worker & Chrome file:// directory HTML parser
│   ├── content/
│   │   ├── components/           # App, MarkdownView, Sidebar, TocTab, ExplorerTab, MermaidBlock, PlantUmlBlock, DiagramLightbox
│   │   ├── parser/               # markdownEngine, sectionGrouper, mermaidRunner, plantumlRunner
│   │   └── utils/                # dragPayload, pathUtils
│   ├── offscreen/                # Offscreen document fallback for file:// directory reads
│   ├── options/                  # Extension settings page
│   ├── popup/                    # Toolbar popup UI
│   └── shared/                   # Storage sync, types, and 9-locale i18n dictionaries
└── tests/                        # Vitest unit tests
```

</details>

---

## Privacy & Permissions

Local Markdown Studio collects **zero telemetry** and makes **no external network requests** to render Markdown, Mermaid, or PlantUML.

| Permission | Why It Is Needed |
| --- | --- |
| `storage` | Persists theme, language, sidebar width, drag templates, and folder exclude patterns (`chrome.storage.sync` / `local`). |
| `offscreen` | Provides a DOM/XHR fallback when reading `file://` directory listings from the MV3 service worker. |
| `file:///*` | Enables rendering local Markdown files and browsing local directories in the Explorer tab (only active when you enable *"Allow access to file URLs"*). |

---

## License

This project is licensed under the [MIT License](./LICENSE.md).

Bundled third-party open-source packages, copyright statements, and upstream references are documented in [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md).
