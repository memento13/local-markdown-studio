import type {
  ContentWidth,
  EscapeMode,
  ExtensionSettings,
  LanguageSetting,
  PresetId,
  ResolvedTheme,
  SidebarTab,
  SupportedLocale,
  ThemeMode,
} from './types';
import type { TranslationKey } from './i18n';

export const DEFAULT_EXCLUDE_PATTERNS: string[] = [
  '.git',
  'node_modules',
  'dist',
  'build',
  '.venv',
  '.next',
  '.cache',
  '__pycache__',
];

export const DEFAULT_SETTINGS: ExtensionSettings = {
  theme: 'system',
  language: 'auto',
  escapeMode: 'quote',
  appendTrailingSpace: true,
  tocTemplate: '{escapedPath} # {heading}',
  fileTemplate: '{escapedPath}',
  dirTemplate: '{escapedPath}',
  excludePatterns: [...DEFAULT_EXCLUDE_PATTERNS],
  hideEmptyDirs: false,
  sidebarWidth: 280,
  sidebarOpen: true,
  activeTab: 'toc',
  contentWidth: 'wide',
};

export interface TemplatePreset {
  id: Exclude<PresetId, 'custom'>;
  labelKey: TranslationKey;
  descriptionKey: TranslationKey;
  escapeMode: EscapeMode;
  tocTemplate: string;
  fileTemplate: string;
  dirTemplate: string;
}

export const TEMPLATE_PRESETS: TemplatePreset[] = [
  {
    id: 'default',
    labelKey: 'presetDefaultLabel',
    descriptionKey: 'presetDefaultDesc',
    escapeMode: 'quote',
    tocTemplate: '{escapedPath} # {heading}',
    fileTemplate: '{escapedPath}',
    dirTemplate: '{escapedPath}',
  },
  {
    id: 'ai-cli',
    labelKey: 'presetAiCliLabel',
    descriptionKey: 'presetAiCliDesc',
    escapeMode: 'backslash',
    tocTemplate: '@{escapedPath} #{slug}',
    fileTemplate: '@{escapedPath}',
    dirTemplate: '@{escapedPath}',
  },
];

export function detectPreset(settings: Pick<
  ExtensionSettings,
  'escapeMode' | 'tocTemplate' | 'fileTemplate' | 'dirTemplate'
>): PresetId {
  for (const preset of TEMPLATE_PRESETS) {
    if (
      settings.escapeMode === preset.escapeMode &&
      settings.tocTemplate === preset.tocTemplate &&
      settings.fileTemplate === preset.fileTemplate &&
      settings.dirTemplate === preset.dirTemplate
    ) {
      return preset.id;
    }
  }
  return 'custom';
}

const STORAGE_KEY = 'lms_settings_v1';

function getStorageArea(): chrome.storage.StorageArea | null {
  if (typeof chrome === 'undefined' || !chrome.storage) return null;
  return chrome.storage.sync ?? chrome.storage.local ?? null;
}

const VALID_THEMES: readonly ThemeMode[] = ['system', 'light', 'dark'];
const VALID_ESCAPE_MODES: readonly EscapeMode[] = ['quote', 'backslash', 'raw'];
const VALID_SIDEBAR_TABS: readonly SidebarTab[] = ['toc', 'explorer'];
const VALID_CONTENT_WIDTHS: readonly ContentWidth[] = ['standard', 'wide', 'full'];
const VALID_LOCALES: readonly SupportedLocale[] = [
  'en',
  'ko',
  'de',
  'ro',
  'es',
  'hy',
  'hi',
  'ja',
  'fi',
];

function isValidLanguageSetting(value: unknown): value is LanguageSetting {
  return (
    value === 'auto' ||
    (typeof value === 'string' && (VALID_LOCALES as readonly string[]).includes(value))
  );
}

export function normalizeSettings(raw: Partial<ExtensionSettings> | undefined): ExtensionSettings {
  return {
    theme:
      raw?.theme && VALID_THEMES.includes(raw.theme)
        ? raw.theme
        : DEFAULT_SETTINGS.theme,
    language: isValidLanguageSetting(raw?.language)
      ? raw.language
      : DEFAULT_SETTINGS.language,
    escapeMode:
      raw?.escapeMode && VALID_ESCAPE_MODES.includes(raw.escapeMode)
        ? raw.escapeMode
        : DEFAULT_SETTINGS.escapeMode,
    appendTrailingSpace:
      typeof raw?.appendTrailingSpace === 'boolean'
        ? raw.appendTrailingSpace
        : DEFAULT_SETTINGS.appendTrailingSpace,
    tocTemplate:
      typeof raw?.tocTemplate === 'string' ? raw.tocTemplate : DEFAULT_SETTINGS.tocTemplate,
    fileTemplate:
      typeof raw?.fileTemplate === 'string' ? raw.fileTemplate : DEFAULT_SETTINGS.fileTemplate,
    dirTemplate:
      typeof raw?.dirTemplate === 'string' ? raw.dirTemplate : DEFAULT_SETTINGS.dirTemplate,
    excludePatterns: Array.isArray(raw?.excludePatterns)
      ? raw.excludePatterns.filter((p): p is string => typeof p === 'string')
      : [...DEFAULT_SETTINGS.excludePatterns],
    hideEmptyDirs:
      typeof raw?.hideEmptyDirs === 'boolean'
        ? raw.hideEmptyDirs
        : DEFAULT_SETTINGS.hideEmptyDirs,
    sidebarWidth:
      typeof raw?.sidebarWidth === 'number' && Number.isFinite(raw.sidebarWidth)
        ? Math.min(500, Math.max(220, Math.round(raw.sidebarWidth)))
        : DEFAULT_SETTINGS.sidebarWidth,
    sidebarOpen:
      typeof raw?.sidebarOpen === 'boolean' ? raw.sidebarOpen : DEFAULT_SETTINGS.sidebarOpen,
    activeTab:
      raw?.activeTab && VALID_SIDEBAR_TABS.includes(raw.activeTab)
        ? raw.activeTab
        : DEFAULT_SETTINGS.activeTab,
    contentWidth:
      raw?.contentWidth && VALID_CONTENT_WIDTHS.includes(raw.contentWidth)
        ? raw.contentWidth
        : DEFAULT_SETTINGS.contentWidth,
  };
}

let saveQueue: Promise<unknown> = Promise.resolve();

export async function loadSettings(): Promise<ExtensionSettings> {
  const area = getStorageArea();
  if (!area) return { ...DEFAULT_SETTINGS };

  try {
    const data = await area.get(STORAGE_KEY);
    return normalizeSettings(data?.[STORAGE_KEY] as Partial<ExtensionSettings> | undefined);
  } catch {
    try {
      const localData = await chrome.storage.local.get(STORAGE_KEY);
      return normalizeSettings(localData?.[STORAGE_KEY] as Partial<ExtensionSettings> | undefined);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
}

export function saveSettings(
  partial: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
  const task = saveQueue.then(async (): Promise<ExtensionSettings> => {
    const current = await loadSettings();
    const next = normalizeSettings({ ...current, ...partial });
    const area = getStorageArea();
    if (!area) return next;

    try {
      await area.set({ [STORAGE_KEY]: next });
    } catch {
      try {
        await chrome.storage.local.set({ [STORAGE_KEY]: next });
      } catch {
        // Ignore storage write errors in restricted contexts.
      }
    }
    return next;
  });

  saveQueue = task.catch(() => {});
  return task;
}

export function subscribeSettings(
  callback: (settings: ExtensionSettings) => void,
): () => void {
  if (typeof chrome === 'undefined' || !chrome.storage?.onChanged) {
    return () => {};
  }

  const listener = (
    changes: Record<string, chrome.storage.StorageChange>,
    areaName: string,
  ) => {
    if ((areaName === 'sync' || areaName === 'local') && changes[STORAGE_KEY]) {
      callback(
        normalizeSettings(changes[STORAGE_KEY].newValue as Partial<ExtensionSettings> | undefined),
      );
    }
  };

  chrome.storage.onChanged.addListener(listener);
  return () => {
    chrome.storage.onChanged.removeListener(listener);
  };
}

export function resolveTheme(theme: ThemeMode): ResolvedTheme {
  if (theme === 'light' || theme === 'dark') return theme;
  if (typeof window !== 'undefined' && window.matchMedia) {
    return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  return 'light';
}
