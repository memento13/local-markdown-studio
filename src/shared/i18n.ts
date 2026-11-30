import type { LanguageSetting, SupportedLocale } from './types';
import { de } from './locales/de';
import { en, type TranslationKey, type TranslationMessages } from './locales/en';
import { es } from './locales/es';
import { fi } from './locales/fi';
import { hi } from './locales/hi';
import { hy } from './locales/hy';
import { ja } from './locales/ja';
import { ko } from './locales/ko';
import { ro } from './locales/ro';

export type { TranslationKey, TranslationMessages };

export const SUPPORTED_LOCALES: readonly SupportedLocale[] = [
  'en',
  'ko',
  'de',
  'ro',
  'es',
  'hy',
  'hi',
  'ja',
  'fi',
] as const;

export const LOCALE_DISPLAY_NAMES: Record<SupportedLocale, string> = {
  en: 'English',
  ko: '한국어',
  de: 'Deutsch',
  ro: 'Română',
  es: 'Español',
  hy: 'Հայերեն',
  hi: 'हिन्दी',
  ja: '日本語',
  fi: 'Suomi',
};

export const DICTIONARIES: Record<SupportedLocale, TranslationMessages> = {
  en,
  ko,
  de,
  ro,
  es,
  hy,
  hi,
  ja,
  fi,
};

export function getBrowserLanguage(): string {
  try {
    if (typeof chrome !== 'undefined' && chrome.i18n?.getUILanguage) {
      const uiLang = chrome.i18n.getUILanguage();
      if (uiLang) return uiLang;
    }
  } catch {
    // Fallback below
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en';
}

export function resolveLocale(
  setting: LanguageSetting = 'auto',
  rawBrowserLocale?: string,
): SupportedLocale {
  if (setting && setting !== 'auto') {
    if ((SUPPORTED_LOCALES as readonly string[]).includes(setting)) {
      return setting;
    }
    return 'en';
  }

  const raw = (rawBrowserLocale ?? getBrowserLanguage()).trim().toLowerCase();
  if (!raw) return 'en';

  const primary = raw.split(/[-_]/)[0];
  if ((SUPPORTED_LOCALES as readonly string[]).includes(primary)) {
    return primary as SupportedLocale;
  }

  return 'en';
}

export function translate(
  locale: SupportedLocale,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = DICTIONARIES[locale] ?? en;
  const template = dict[key] ?? en[key] ?? key;
  if (!params) return template;

  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, paramKey: string) =>
    paramKey in params ? String(params[paramKey]) : match,
  );
}

export type Translator = (
  key: TranslationKey,
  params?: Record<string, string | number>,
) => string;

export function createTranslator(locale: SupportedLocale): Translator {
  return (key, params) => translate(locale, key, params);
}
