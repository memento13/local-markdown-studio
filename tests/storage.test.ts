import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_EXCLUDE_PATTERNS,
  DEFAULT_SETTINGS,
  detectPreset,
  loadSettings,
  normalizeSettings,
  saveSettings,
  subscribeSettings,
  TEMPLATE_PRESETS,
} from '../src/shared/storage';
import type { ExtensionSettings } from '../src/shared/types';

describe('storage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sanitizes NaN, invalid enums, and non-string patterns in normalizeSettings', () => {
    const normalized = normalizeSettings({
      theme: 'neon' as ExtensionSettings['theme'],
      language: 'fr-FR' as ExtensionSettings['language'],
      escapeMode: 'fish' as ExtensionSettings['escapeMode'],
      activeTab: 'invalid' as ExtensionSettings['activeTab'],
      contentWidth: 'ultra' as ExtensionSettings['contentWidth'],
      sidebarWidth: Number.NaN,
      appendTrailingSpace: 'yes' as unknown as boolean,
      hideEmptyDirs: 1 as unknown as boolean,
      sidebarOpen: null as unknown as boolean,
      tocTemplate: 123 as unknown as string,
      excludePatterns: ['node_modules', 42 as unknown as string, '.git'],
    });

    expect(normalized.theme).toBe(DEFAULT_SETTINGS.theme);
    expect(normalized.language).toBe(DEFAULT_SETTINGS.language);
    expect(normalized.escapeMode).toBe(DEFAULT_SETTINGS.escapeMode);
    expect(normalized.activeTab).toBe(DEFAULT_SETTINGS.activeTab);
    expect(normalized.contentWidth).toBe(DEFAULT_SETTINGS.contentWidth);
    expect(normalized.sidebarWidth).toBe(DEFAULT_SETTINGS.sidebarWidth);
    expect(normalized.appendTrailingSpace).toBe(DEFAULT_SETTINGS.appendTrailingSpace);
    expect(normalized.hideEmptyDirs).toBe(DEFAULT_SETTINGS.hideEmptyDirs);
    expect(normalized.sidebarOpen).toBe(DEFAULT_SETTINGS.sidebarOpen);
    expect(normalized.tocTemplate).toBe(DEFAULT_SETTINGS.tocTemplate);
    expect(normalized.excludePatterns).toEqual(['node_modules', '.git']);

    expect(normalizeSettings({ sidebarWidth: 999 }).sidebarWidth).toBe(500);
    expect(normalizeSettings({ sidebarWidth: 100 }).sidebarWidth).toBe(220);
    expect(normalizeSettings(undefined).excludePatterns).toEqual(DEFAULT_EXCLUDE_PATTERNS);
  });

  it('serializes concurrent saveSettings calls without losing updates', async () => {
    let store: Record<string, unknown> = {};

    const syncArea = {
      get: vi.fn(async (key: string) => {
        await new Promise((r) => setTimeout(r, 10));
        return { [key]: store[key] };
      }),
      set: vi.fn(async (items: Record<string, unknown>) => {
        await new Promise((r) => setTimeout(r, 10));
        store = { ...store, ...items };
      }),
    };

    vi.stubGlobal('chrome', {
      storage: {
        sync: syncArea,
        local: syncArea,
      },
    });

    await Promise.all([
      saveSettings({ theme: 'dark' }),
      saveSettings({ sidebarWidth: 340 }),
      saveSettings({ language: 'ko' }),
    ]);

    const loaded = await loadSettings();
    expect(loaded.theme).toBe('dark');
    expect(loaded.sidebarWidth).toBe(340);
    expect(loaded.language).toBe('ko');
  });

  it('detects template presets accurately and filters subscribeSettings events', () => {
    expect(detectPreset(DEFAULT_SETTINGS)).toBe('default');

    const aiPreset = TEMPLATE_PRESETS.find((p) => p.id === 'ai-cli')!;
    expect(
      detectPreset({
        escapeMode: aiPreset.escapeMode,
        tocTemplate: aiPreset.tocTemplate,
        fileTemplate: aiPreset.fileTemplate,
        dirTemplate: aiPreset.dirTemplate,
      }),
    ).toBe('ai-cli');

    expect(
      detectPreset({
        ...DEFAULT_SETTINGS,
        tocTemplate: '{path} :: {heading}',
      }),
    ).toBe('custom');

    const addListener = vi.fn();
    const removeListener = vi.fn();
    vi.stubGlobal('chrome', {
      storage: {
        onChanged: {
          addListener,
          removeListener,
        },
      },
    });

    const received: Array<{ theme: string; sidebarWidth: number }> = [];
    const unsubscribe = subscribeSettings((next) => {
      received.push({ theme: next.theme, sidebarWidth: next.sidebarWidth });
    });
    expect(addListener).toHaveBeenCalledTimes(1);
    const registeredListener = addListener.mock.calls[0][0] as (
      changes: Record<string, chrome.storage.StorageChange>,
      areaName: string,
    ) => void;

    // Irrelevant area or key is ignored
    registeredListener({ lms_settings_v1: { newValue: { theme: 'dark' } } }, 'session');
    registeredListener({ other_key: { newValue: { theme: 'dark' } } }, 'sync');
    expect(received).toHaveLength(0);

    // Valid sync/local updates deliver normalized values
    registeredListener(
      { lms_settings_v1: { newValue: { theme: 'dark', sidebarWidth: 999 } } },
      'sync',
    );
    expect(received).toEqual([{ theme: 'dark', sidebarWidth: 500 }]);

    unsubscribe();
    expect(removeListener).toHaveBeenCalledWith(registeredListener);
  });
});
