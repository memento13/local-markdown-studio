import { describe, expect, it } from 'vitest';
import {
  DICTIONARIES,
  SUPPORTED_LOCALES,
  createTranslator,
  resolveLocale,
} from '../src/shared/i18n';
import { en, type TranslationKey } from '../src/shared/locales/en';

function extractPlaceholders(value: string): string[] {
  return Array.from(value.matchAll(/\{([a-zA-Z0-9_]+)\}/g), (m) => m[1]).sort();
}

describe('i18n', () => {
  it('maps Chrome UI languages for all CSV countries and defaults unsupported languages to en', () => {
    expect(resolveLocale('auto', 'ko-KR')).toBe('ko');
    expect(resolveLocale('auto', 'de-DE')).toBe('de');
    expect(resolveLocale('auto', 'ro-RO')).toBe('ro');
    expect(resolveLocale('auto', 'es-ES')).toBe('es');
    expect(resolveLocale('auto', 'es-419')).toBe('es');
    expect(resolveLocale('auto', 'hy-AM')).toBe('hy');
    expect(resolveLocale('auto', 'hi-IN')).toBe('hi');
    expect(resolveLocale('auto', 'ja-JP')).toBe('ja');
    expect(resolveLocale('auto', 'fi-FI')).toBe('fi');

    // US, UK, Australia -> en
    expect(resolveLocale('auto', 'en-US')).toBe('en');
    expect(resolveLocale('auto', 'en-GB')).toBe('en');
    expect(resolveLocale('auto', 'en-AU')).toBe('en');

    // Unsupported -> fallback to en
    expect(resolveLocale('auto', 'fr-FR')).toBe('en');
    expect(resolveLocale('auto', 'zh-CN')).toBe('en');
    expect(resolveLocale('auto', '')).toBe('en');
  });

  it('respects explicit language override', () => {
    expect(resolveLocale('ja', 'ko-KR')).toBe('ja');
    expect(resolveLocale('hy', 'en-US')).toBe('hy');
    expect(resolveLocale('en', 'de-DE')).toBe('en');
  });

  it('has complete translations and matching placeholders across all 9 locales', () => {
    const keys = Object.keys(en) as TranslationKey[];

    for (const locale of SUPPORTED_LOCALES) {
      const dict = DICTIONARIES[locale];
      expect(Object.keys(dict).sort()).toEqual([...keys].sort());

      for (const key of keys) {
        expect(dict[key].trim().length, `${locale}.${key} should be non-empty`).toBeGreaterThan(0);
        expect(
          extractPlaceholders(dict[key]),
          `${locale}.${key} placeholders must match en`,
        ).toEqual(extractPlaceholders(en[key]));
      }
    }
  });

  it('interpolates parameters cleanly', () => {
    const t = createTranslator('en');
    expect(t('copyPathTitle', { path: '/tmp/a.md' })).toBe('Copy path: /tmp/a.md');

    const tKo = createTranslator('ko');
    expect(tKo('copyPathTitle', { path: '/tmp/a.md' })).toBe('경로 복사: /tmp/a.md');
  });
});
