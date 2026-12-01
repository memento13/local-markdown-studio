export const en = {
  // App toolbar & banners
  sidebarToggleTitle: 'Toggle sidebar (Cmd+B)',
  copyPathTitle: 'Copy path: {path}',
  copied: 'Copied',
  copy: 'Copy',
  expandAllTitle: 'Expand all sections',
  expandAll: 'Expand all',
  collapseH2Title: 'Collapse H2 and deeper sections',
  collapseH2: 'Fold H2+',
  collapseAllTitle: 'Collapse all sections',
  collapseAll: 'Collapse all',
  showRenderedTitle: 'Switch to rendered view',
  showRawTitle: 'Switch to raw markdown',
  renderedLabel: 'Rendered',
  rawLabel: 'Raw',
  themeToggleTitle: 'Switch theme (current: {theme})',
  openSettingsTitle: 'Open settings',
  fileAccessBannerBefore: 'To use the local folder explorer, enable ',
  fileAccessPermissionName: '"Allow access to file URLs"',
  fileAccessBannerAfter: ' in Chrome extension settings.',
  openExtensionSettings: 'Open Extension Settings',
  close: 'Close',

  // Sidebar & TOC
  tabToc: 'TOC',
  tabExplorer: 'Explorer',
  dragToTerminalHint: 'Drag to Terminal / Ghostty to insert path',
  resizeSidebarTitle: 'Drag to resize sidebar (220px - 500px)',
  tocNoHeadings: 'This document has no headings (H1–H6).',
  tocItemTitle: 'Click to jump / Drag to terminal (# {heading})',
  tocExpandSubTitle: 'Expand subheadings',
  tocCollapseSubTitle: 'Collapse subheadings',
  tocUntitled: '(Untitled)',
  copyTerminalFormatTitle: 'Copy in terminal format',

  // Markdown sections
  expandSectionTitle: 'Expand section',
  collapseSectionTitle: 'Collapse section',

  // Explorer
  explorerLocalOnly:
    'The folder explorer is available when viewing a local file:// markdown file.',
  explorerSearchPlaceholder: 'Quick filter by filename...',
  explorerHideEmptyTitle: 'Hide explored empty subfolders',
  explorerHideEmpty: 'Hide empty',
  explorerRefreshTitle: 'Refresh folder',
  explorerRefresh: 'Refresh',
  explorerCurrentDirTitle: 'Current folder: {path}\n(Drag to terminal)',
  explorerTruncatedWarning:
    'A folder contains over 500 items. Use the search box above to filter filenames.',
  explorerLoadErrorTitle: 'Unable to load explorer',
  explorerLoading: 'Loading...',
  explorerEmpty: 'No items to display',
  explorerDragHintTitle: '{path}\n(Drag to terminal)',
  explorerBgNoResponse: 'Did not receive a response from the background worker.',
  explorerRequestFailed: 'Directory request failed',
  explorerLoadFailed: 'Could not load folder.',
  explorerContextInvalidated:
    'The extension was updated or reloaded. Refresh this page to reconnect the folder explorer.',
  reloadPage: 'Refresh Page',

  // Background errors
  bgFileAccessDenied:
    'Please enable "Allow access to file URLs" in Chrome extension settings.',
  bgInvalidDirUrl: 'Invalid directory URL.',
  bgFileSchemeOnly: 'Directory browsing is only supported for local file:// URLs.',
  bgFetchError: 'An error occurred while reading the directory.',

  // Diagrams & Lightbox
  mermaidRendering: 'Rendering Mermaid diagram...',
  mermaidErrorTitle: 'Mermaid render error (source fallback)',
  mermaidEmptyError: 'Mermaid code block is empty.',
  mermaidNoRootError: 'Document root element not found.',
  mermaidParseError: 'Mermaid syntax parsing failed.',
  mermaidModalTitle: 'Mermaid Diagram',
  plantumlRendering:
    'Rendering PlantUML diagram... (First load may take a moment to initialize)',
  plantumlErrorTitle: 'PlantUML render error (source fallback)',
  plantumlEmptyError: 'PlantUML code block is empty.',
  plantumlTimeoutError: 'PlantUML rendering timed out.',
  plantumlSyntaxError: 'PlantUML syntax error occurred.',
  plantumlEmptySvgError: 'PlantUML returned an empty SVG.',
  plantumlRenderError: 'An error occurred while rendering PlantUML.',
  plantumlOfflineStdlibError:
    'Cannot load external library ({url}) in offline mode.',
  plantumlModalTitle: 'PlantUML Diagram',
  zoomAction: 'Zoom',
  zoomActionTitle: 'Zoom & pan view',
  lightboxSubtitle: '{title} ({percent}%) — Drag to pan, wheel to zoom',
  zoomOutTitle: 'Zoom out',
  zoomInTitle: 'Zoom in',
  zoomResetTitle: 'Reset (100%)',
  lightboxCloseTitle: 'Close (Esc)',

  // Options page
  optionsPageTitle: 'Local Markdown Studio — Settings',
  optionsHeading: 'Local Markdown Studio Settings',
  optionsSubtitle:
    '100% local GFM, Mermaid & PlantUML rendering with macOS Terminal / Ghostty drag & drop',
  savedBadge: 'Saved',
  fileAccessDisabledTitle: 'Local file URL access is disabled',
  fileAccessStatusPrefix: 'File URL access status:',
  fileAccessEnabled: 'Enabled',
  fileAccessChecking: 'Checking...',
  fileAccessOptionsDescBefore: 'To open local ',
  fileAccessOptionsDescMid:
    ' files and use the folder explorer, turn on ',
  fileAccessOptionsDescAfter: ' on the extension details page.',
  recheck: 'Recheck',
  themeSectionTitle: 'Theme (Document · Sidebar · Mermaid · PlantUML)',
  themeSystemLabel: 'System (OS Sync)',
  themeLightLabel: 'Light',
  themeDarkLabel: 'Dark',
  languageSectionTitle: 'Language',
  languageAutoLabel: 'Auto (Chrome language: {lang})',
  languageHint:
    'Follows your Chrome UI language automatically when set to Auto, or uses your selected language.',
  dndSectionTitle: 'macOS Terminal / Ghostty Drag & Drop Format',
  presetSelectLabel: 'Preset',
  presetDefaultLabel: 'Default (Terminal / Ghostty)',
  presetDefaultDesc:
    "Shell-safe quoted path + heading comment ('/Users/dev/docs/spec.md' # Heading)",
  presetAiCliLabel: 'AI CLI (Claude Code / Gemini CLI)',
  presetAiCliDesc:
    'Mention path (@/Users/dev/docs/spec.md) — spaces escaped with backslash',
  shellEscapingLabel: 'Shell path escaping ({escapedPath})',
  escapeQuote: "Auto quotes ('...')",
  escapeBackslash: 'Backslash (\\ )',
  escapeRaw: 'Raw (no escaping)',
  appendTrailingSpaceLabel:
    'Append a trailing space after dropped text (ready to type more arguments)',
  tocTemplateLabel: 'TOC item template',
  fileTemplateLabel: 'Explorer file template',
  dirTemplateLabel: 'Explorer folder template',
  livePreviewTitle: 'Live Preview (Sample path: {path})',
  previewTocLabel: 'TOC drop: ',
  previewFileLabel: 'File drop: ',
  previewDirLabel: 'Folder drop: ',
  sampleFilePath: '/Users/dev/My Docs/2026 Project/Spec (Final).md',
  sampleBaseDir: '/Users/dev/My Docs',
  sampleDirPath: '/Users/dev/My Docs/2026 Project',
  sampleHeading: '4.2 Section Folding',
  sampleSlug: '42-section-folding',
  excludeSectionTitle: 'Explorer Exclude Patterns',
  resetDefaults: 'Reset defaults',
  excludeSectionHelp:
    'Specify folder names or patterns to hide in the explorer, separated by newlines or commas (supports * wildcards).',
  hideEmptyDirsDefaultLabel: 'Hide explored empty subfolders by default',

  // Popup page
  popupSubtitle: '100% Local GFM · Mermaid · PlantUML',
  popupFileAccessOff: 'File URL access disabled',
  popupFileAccessOn: 'File URL access enabled',
  popupFileAccessChecking: 'Checking file URL access',
  popupEnableFileAccess: 'Enable File URL Access',
  popupThemeLabel: 'Theme',
  popupOpenOptions: 'Open Drag Format & Settings',

  // Fullscreen presentation & code review mode
  fullscreenEnterTitle: 'Fullscreen presentation & code review mode (F)',
  fullscreenLabel: 'Fullscreen',
  fullscreenExitTitle: 'Exit fullscreen (Esc / F)',
  fullscreenExitLabel: 'Exit',
  fullscreenTocTitle: 'Table of contents',
  fullscreenPrevSectionTitle: 'Previous section (← / ↑ / [)',
  fullscreenNextSectionTitle: 'Next section (→ / ↓ / ])',
  fullscreenFontDecreaseTitle: 'Decrease font size (-)',
  fullscreenFontIncreaseTitle: 'Increase font size (+)',
  fullscreenFontResetTitle: 'Reset font size (0)',
  fullscreenWidthFullTitle: 'Switch to full width',
  fullscreenWidthCenteredTitle: 'Switch to centered wide width',

  // Document width settings
  contentWidthSectionTitle: 'Document Width',
  contentWidthStandardLabel: 'Standard (960px)',
  contentWidthWideLabel: 'Wide (1280px)',
  contentWidthFullLabel: 'Full Width',
  contentWidthHint:
    'Always centered horizontally; Wide is optimized for 27-inch and larger monitors.',

  // Diagram lightbox & context menu
  diagramFitTitle: 'Fit to screen',
  diagramFitLabel: 'Fit',
  diagramContextSavePng: 'Save image as... (PNG)',
  diagramContextCopyImage: 'Copy image',
  diagramContextSaveSvg: 'Save as SVG...',
  diagramContextCopySvg: 'Copy SVG code',
  diagramImageCopied: 'Image copied to clipboard',
  diagramSvgCopied: 'SVG code copied to clipboard',
  diagramImageSaved: 'Image saved',
  diagramActionFailed: 'Could not process diagram image',
  imageModalTitle: 'Image',
  imageContextSave: 'Save image as...',
  diagramShowSourceTitle: 'View original source',
  diagramShowDiagramTitle: 'View rendered diagram',
} as const;

export type TranslationKey = keyof typeof en;
export type TranslationMessages = Record<TranslationKey, string>;
