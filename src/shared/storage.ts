import type {
  ContentWidth,
  EscapeMode,
  ExtensionSettings,
  PresetId,
  ResolvedTheme,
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

const VALID_CONTENT_WIDTHS: readonly ContentWidth[] = ['standard', 'wide', 'full'];

function normalizeSettings(raw: Partial<ExtensionSettings> | undefined): ExtensionSettings {
  return {
    ...DEFAULT_SETTINGS,
    ...raw,
    language: raw?.language ?? DEFAULT_SETTINGS.language,
    excludePatterns: Array.isArray(raw?.excludePatterns)
      ? raw.excludePatterns
      : [...DEFAULT_SETTINGS.excludePatterns],
    sidebarWidth:
      typeof raw?.sidebarWidth === 'number'
        ? Math.min(500, Math.max(220, raw.sidebarWidth))
        : DEFAULT_SETTINGS.sidebarWidth,
    contentWidth:
      raw?.contentWidth && VALID_CONTENT_WIDTHS.includes(raw.contentWidth)
        ? raw.contentWidth
        : DEFAULT_SETTINGS.contentWidth,
  };
}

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

export async function saveSettings(
  partial: Partial<ExtensionSettings>,
): Promise<ExtensionSettings> {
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
