export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type EscapeMode = 'quote' | 'backslash' | 'raw';
export type PresetId = 'default' | 'ai-cli' | 'custom';
export type SidebarTab = 'toc' | 'explorer';
export type ContentWidth = 'standard' | 'wide' | 'full';

export type SupportedLocale =
  | 'en'
  | 'ko'
  | 'de'
  | 'ro'
  | 'es'
  | 'hy'
  | 'hi'
  | 'ja'
  | 'fi';

export type LanguageSetting = 'auto' | SupportedLocale;

export interface ExtensionSettings {
  theme: ThemeMode;
  language: LanguageSetting;
  escapeMode: EscapeMode;
  appendTrailingSpace: boolean;
  tocTemplate: string;
  fileTemplate: string;
  dirTemplate: string;
  excludePatterns: string[];
  hideEmptyDirs: boolean;
  sidebarWidth: number;
  sidebarOpen: boolean;
  activeTab: SidebarTab;
  contentWidth: ContentWidth;
}

export interface DirectoryEntry {
  name: string;
  url: string;
  path: string;
  isDir: boolean;
  size: number;
  isMarkdown: boolean;
}

export type DirectoryErrorCode =
  | 'FILE_ACCESS_DENIED'
  | 'FETCH_FAILED'
  | 'INVALID_URL'
  | 'CONTEXT_INVALIDATED'
  | 'UNKNOWN_ERROR';

export interface DirectoryListResponse {
  ok: boolean;
  entries: DirectoryEntry[];
  totalCount: number;
  truncatedWarning?: boolean;
  error?: DirectoryErrorCode | string;
  message?: string;
}

export interface FileAccessResponse {
  allowed: boolean;
  extensionId: string;
}

export interface DownloadDataUrlResponse {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
}

export interface FetchImageDataUrlResponse {
  ok: boolean;
  dataUrl?: string;
  error?: string;
}

export type BackgroundMessage =
  | { type: 'LIST_DIRECTORY'; dirUrl: string }
  | { type: 'CHECK_FILE_ACCESS' }
  | { type: 'OPEN_EXTENSION_SETTINGS' }
  | { type: 'OPEN_OPTIONS_PAGE' }
  | { type: 'OPEN_IN_NEW_TAB'; url: string; active?: boolean }
  | { type: 'DOWNLOAD_DATA_URL'; dataUrl: string; filename: string; saveAs?: boolean }
  | { type: 'DOWNLOAD_URL'; url: string; filename: string; saveAs?: boolean }
  | { type: 'FETCH_IMAGE_DATA_URL'; url: string };
