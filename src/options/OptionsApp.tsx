import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Columns2,
  Copy,
  ExternalLink,
  FolderX,
  Globe,
  Monitor,
  Moon,
  MoveHorizontal,
  RefreshCw,
  RotateCcw,
  StretchHorizontal,
  Sun,
  Terminal,
} from 'lucide-react';
import type {
  ContentWidth,
  EscapeMode,
  ExtensionSettings,
  FileAccessResponse,
  LanguageSetting,
  ThemeMode,
} from '../shared/types';
import {
  LOCALE_DISPLAY_NAMES,
  SUPPORTED_LOCALES,
  createTranslator,
  getBrowserLanguage,
  resolveLocale,
} from '../shared/i18n';
import {
  DEFAULT_EXCLUDE_PATTERNS,
  DEFAULT_SETTINGS,
  TEMPLATE_PRESETS,
  detectPreset,
  loadSettings,
  resolveTheme,
  saveSettings,
  subscribeSettings,
} from '../shared/storage';
import {
  buildDirPayload,
  buildFilePayload,
  buildTocPayload,
} from '../content/utils/dragPayload';
import { copyTextToClipboard } from '../content/utils/pathUtils';

const TOC_VARS = ['{path}', '{escapedPath}', '{fileName}', '{heading}', '{slug}', '{level}'];
const FILE_VARS = ['{path}', '{escapedPath}', '{fileName}', '{relativePath}'];
const DIR_VARS = ['{path}', '{escapedPath}', '{dirName}'];

type TemplateField = 'tocTemplate' | 'fileTemplate' | 'dirTemplate';

function parseExcludePatterns(raw: string): string[] {
  return raw
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter(Boolean);
}

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [excludeText, setExcludeText] = useState(DEFAULT_EXCLUDE_PATTERNS.join('\n'));
  const [fileAccessAllowed, setFileAccessAllowed] = useState<boolean | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedPreview, setCopiedPreview] = useState<'toc' | 'file' | 'dir' | null>(null);

  const tocInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const dirInputRef = useRef<HTMLInputElement | null>(null);
  const excludeTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const openSettingsBtnRef = useRef<HTMLButtonElement | null>(null);
  const onboardingFocusedRef = useRef(false);
  const selectionRef = useRef<Record<TemplateField, { start: number; end: number } | null>>({
    tocTemplate: null,
    fileTemplate: null,
    dirTemplate: null,
  });
  const debounceTimerRef = useRef<number | null>(null);
  const pendingPartialRef = useRef<Partial<ExtensionSettings>>({});
  const savedNoticeTimerRef = useRef<number | null>(null);
  const copiedPreviewTimerRef = useRef<number | null>(null);

  const isOnboarding = useMemo(
    () => new URLSearchParams(window.location.search).get('onboarding') === '1',
    [],
  );
  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);
  const browserLang = useMemo(() => getBrowserLanguage(), []);

  useEffect(() => {
    if (isOnboarding && fileAccessAllowed === false && !onboardingFocusedRef.current) {
      onboardingFocusedRef.current = true;
      openSettingsBtnRef.current?.focus({ preventScroll: true });
    }
  }, [isOnboarding, fileAccessAllowed]);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t('optionsPageTitle');
  }, [locale, t]);

  const showSaved = useCallback(() => {
    setSavedNotice(true);
    if (savedNoticeTimerRef.current !== null) {
      window.clearTimeout(savedNoticeTimerRef.current);
    }
    savedNoticeTimerRef.current = window.setTimeout(() => {
      setSavedNotice(false);
      savedNoticeTimerRef.current = null;
    }, 1200);
  }, []);

  const checkFileAccess = useCallback(() => {
    try {
      chrome.runtime.sendMessage(
        { type: 'CHECK_FILE_ACCESS' },
        (res: FileAccessResponse | undefined) => {
          if (chrome.runtime.lastError) return;
          setFileAccessAllowed(Boolean(res?.allowed));
        },
      );
    } catch {
      setFileAccessAllowed(null);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    loadSettings().then((loaded) => {
      if (cancelled) return;
      setSettings(loaded);
      setExcludeText(loaded.excludePatterns.join('\n'));
    });
    checkFileAccess();

    const unsubscribe = subscribeSettings((next) => {
      if (debounceTimerRef.current !== null) return;
      setSettings(next);
      if (document.activeElement !== excludeTextareaRef.current) {
        setExcludeText(next.excludePatterns.join('\n'));
      }
    });

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        checkFileAccess();
      }
    };
    window.addEventListener('focus', checkFileAccess);
    document.addEventListener('visibilitychange', onFocusOrVisible);

    return () => {
      cancelled = true;
      unsubscribe();
      window.removeEventListener('focus', checkFileAccess);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [checkFileAccess]);

  useEffect(() => {
    const apply = () => {
      document.documentElement.classList.toggle('dark', resolveTheme(settings.theme) === 'dark');
    };
    apply();

    if (settings.theme !== 'system' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    mql.addEventListener('change', apply);
    return () => mql.removeEventListener('change', apply);
  }, [settings.theme]);

  const flushPendingSave = useCallback(async () => {
    if (debounceTimerRef.current !== null) {
      window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const pending = pendingPartialRef.current;
    if (Object.keys(pending).length === 0) return;
    pendingPartialRef.current = {};
    await saveSettings(pending);
    showSaved();
  }, [showSaved]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        const pending = pendingPartialRef.current;
        if (Object.keys(pending).length > 0) {
          pendingPartialRef.current = {};
          void saveSettings(pending);
        }
      }
      if (savedNoticeTimerRef.current !== null) {
        window.clearTimeout(savedNoticeTimerRef.current);
      }
      if (copiedPreviewTimerRef.current !== null) {
        window.clearTimeout(copiedPreviewTimerRef.current);
      }
    };
  }, []);

  const update = useCallback(
    async (partial: Partial<ExtensionSettings>) => {
      setSettings((prev) => ({ ...prev, ...partial }));
      const merged = { ...pendingPartialRef.current, ...partial };
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = null;
      }
      pendingPartialRef.current = {};
      await saveSettings(merged);
      showSaved();
    },
    [showSaved],
  );

  const updateDebounced = useCallback(
    (partial: Partial<ExtensionSettings>) => {
      setSettings((prev) => ({ ...prev, ...partial }));
      pendingPartialRef.current = { ...pendingPartialRef.current, ...partial };
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = window.setTimeout(() => {
        void flushPendingSave();
      }, 250);
    },
    [flushPendingSave],
  );

  const recordSelection = (field: TemplateField, el: HTMLInputElement) => {
    selectionRef.current[field] = {
      start: el.selectionStart ?? el.value.length,
      end: el.selectionEnd ?? el.value.length,
    };
  };

  const insertVariableAtCursor = (
    field: TemplateField,
    variable: string,
    inputEl: HTMLInputElement | null,
  ) => {
    const current = settings[field];
    const tracked = selectionRef.current[field];

    let nextValue: string;
    let nextCaret: number;

    if (tracked) {
      const start = Math.min(tracked.start, current.length);
      const end = Math.min(tracked.end, current.length);
      nextValue = `${current.slice(0, start)}${variable}${current.slice(end)}`;
      nextCaret = start + variable.length;
    } else {
      const needsSpace = current.length > 0 && !/\s$/.test(current);
      nextValue = needsSpace ? `${current} ${variable}` : `${current}${variable}`;
      nextCaret = nextValue.length;
    }

    selectionRef.current[field] = { start: nextCaret, end: nextCaret };
    update({ [field]: nextValue });
    if (inputEl) {
      requestAnimationFrame(() => {
        inputEl.focus();
        inputEl.setSelectionRange(nextCaret, nextCaret);
      });
    }
  };

  const activePreset = detectPreset(settings);

  const applyPreset = (presetId: 'default' | 'ai-cli') => {
    const preset = TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    selectionRef.current = { tocTemplate: null, fileTemplate: null, dirTemplate: null };
    update({
      escapeMode: preset.escapeMode,
      tocTemplate: preset.tocTemplate,
      fileTemplate: preset.fileTemplate,
      dirTemplate: preset.dirTemplate,
    });
  };

  const handleExcludeChange = (raw: string) => {
    setExcludeText(raw);
    updateDebounced({ excludePatterns: parseExcludePatterns(raw) });
  };

  const handleExcludeBlur = () => {
    void flushPendingSave();
  };

  const handleCopyPreview = async (kind: 'toc' | 'file' | 'dir', value: string) => {
    const ok = await copyTextToClipboard(value);
    if (ok) {
      setCopiedPreview(kind);
      if (copiedPreviewTimerRef.current !== null) {
        window.clearTimeout(copiedPreviewTimerRef.current);
      }
      copiedPreviewTimerRef.current = window.setTimeout(() => {
        setCopiedPreview((cur) => (cur === kind ? null : cur));
        copiedPreviewTimerRef.current = null;
      }, 1400);
    }
  };

  const sampleFilePath = t('sampleFilePath');
  const sampleBaseDir = t('sampleBaseDir');
  const sampleDirPath = t('sampleDirPath');
  const sampleHeading = t('sampleHeading');
  const sampleSlug = t('sampleSlug');

  const previewToc = useMemo(
    () =>
      buildTocPayload(
        {
          path: sampleFilePath,
          heading: sampleHeading,
          slug: sampleSlug,
          level: 2,
        },
        settings,
      ),
    [sampleFilePath, sampleHeading, sampleSlug, settings],
  );

  const previewFile = useMemo(
    () =>
      buildFilePayload(
        { path: sampleFilePath, baseDirPath: sampleBaseDir },
        settings,
      ),
    [sampleFilePath, sampleBaseDir, settings],
  );

  const previewDir = useMemo(
    () => buildDirPayload({ path: sampleDirPath }, settings),
    [sampleDirPath, settings],
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">{t('optionsHeading')}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t('optionsSubtitle')}
            </p>
          </div>
          {savedNotice && (
            <span
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('savedBadge')}
            </span>
          )}
        </header>

        {/* File Access Onboarding Banner */}
        <section
          className={`rounded-xl border p-4 ${
            fileAccessAllowed === false
              ? `border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40${
                  isOnboarding ? ' ring-2 ring-amber-400/80 dark:ring-amber-500/70' : ''
                }`
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {fileAccessAllowed === false ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>{t('fileAccessDisabledTitle')}</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      {t('fileAccessStatusPrefix')}{' '}
                      {fileAccessAllowed === true
                        ? t('fileAccessEnabled')
                        : t('fileAccessChecking')}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {t('fileAccessOptionsDescBefore')}
                <code className="font-mono">.md</code>
                {t('fileAccessOptionsDescMid')}
                <strong>{t('fileAccessPermissionName')}</strong>
                {t('fileAccessOptionsDescAfter')}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                ref={openSettingsBtnRef}
                type="button"
                onClick={() => {
                  if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
                    chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' }, () => {
                      void chrome.runtime.lastError;
                    });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>{t('openExtensionSettings')}</span>
              </button>
              <button
                type="button"
                onClick={checkFileAccess}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{t('recheck')}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Language & Theme */}
        <div className="grid sm:grid-cols-2 gap-4">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-500" />
              <h2 className="text-sm font-semibold">{t('languageSectionTitle')}</h2>
            </div>
            <select
              aria-label={t('languageSectionTitle')}
              value={settings.language}
              onChange={(e) => update({ language: e.target.value as LanguageSetting })}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100"
            >
              <option value="auto">
                {t('languageAutoLabel', { lang: browserLang })}
              </option>
              {SUPPORTED_LOCALES.map((code) => (
                <option key={code} value={code}>
                  {LOCALE_DISPLAY_NAMES[code]} ({code})
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {t('languageHint')}
            </p>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
            <h2 className="text-sm font-semibold">{t('themeSectionTitle')}</h2>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'system', label: t('themeSystemLabel'), icon: Monitor },
                  { id: 'light', label: t('themeLightLabel'), icon: Sun },
                  { id: 'dark', label: t('themeDarkLabel'), icon: Moon },
                ] as Array<{
                  id: ThemeMode;
                  label: string;
                  icon: React.ComponentType<{ className?: string }>;
                }>
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={settings.theme === id}
                  onClick={() => update({ theme: id })}
                  className={`flex flex-col items-center justify-center gap-1.5 py-2.5 px-2 rounded-lg border text-[11px] font-medium cursor-pointer transition-colors ${
                    settings.theme === id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span className="truncate max-w-full">{label}</span>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Document Width */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <MoveHorizontal className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold">{t('contentWidthSectionTitle')}</h2>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'standard', label: t('contentWidthStandardLabel'), icon: Columns2 },
                { id: 'wide', label: t('contentWidthWideLabel'), icon: MoveHorizontal },
                { id: 'full', label: t('contentWidthFullLabel'), icon: StretchHorizontal },
              ] as Array<{
                id: ContentWidth;
                label: string;
                icon: React.ComponentType<{ className?: string }>;
              }>
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-pressed={settings.contentWidth === id}
                onClick={() => update({ contentWidth: id })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  settings.contentWidth === id
                    ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
            {t('contentWidthHint')}
          </p>
        </section>

        {/* Drag & Drop Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold">{t('dndSectionTitle')}</h2>
          </div>

          {/* Presets */}
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {t('presetSelectLabel')}
              </label>
              {activePreset === 'custom' && (
                <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:text-amber-300">
                  {t('presetCustomBadge')}
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {TEMPLATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={activePreset === preset.id}
                  onClick={() => applyPreset(preset.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    activePreset === preset.id
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">{t(preset.labelKey)}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {t(preset.descriptionKey)}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Shell escaping */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t('shellEscapingLabel', { escapedPath: '{escapedPath}' })}
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'quote', label: t('escapeQuote') },
                  { id: 'backslash', label: t('escapeBackslash') },
                  { id: 'raw', label: t('escapeRaw') },
                ] as Array<{ id: EscapeMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={settings.escapeMode === opt.id}
                  onClick={() => update({ escapeMode: opt.id })}
                  className={`min-w-0 py-2 px-2.5 rounded-lg border text-xs font-medium cursor-pointer truncate ${
                    settings.escapeMode === opt.id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.appendTrailingSpace}
                onChange={(e) => update({ appendTrailingSpace: e.target.checked })}
                className="rounded accent-sky-600"
              />
              <span>{t('appendTrailingSpaceLabel')}</span>
            </label>
          </div>

          {/* Template inputs */}
          <div className="space-y-3">
            {(
              [
                {
                  field: 'tocTemplate',
                  id: 'lms-toc-template',
                  label: t('tocTemplateLabel'),
                  vars: TOC_VARS,
                  ref: tocInputRef,
                },
                {
                  field: 'fileTemplate',
                  id: 'lms-file-template',
                  label: t('fileTemplateLabel'),
                  vars: FILE_VARS,
                  ref: fileInputRef,
                },
                {
                  field: 'dirTemplate',
                  id: 'lms-dir-template',
                  label: t('dirTemplateLabel'),
                  vars: DIR_VARS,
                  ref: dirInputRef,
                },
              ] as const
            ).map(({ field, id, label, vars, ref }) => {
              const isEmpty = settings[field].trim().length === 0;
              return (
                <div key={field}>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                    <label htmlFor={id} className="text-xs font-medium">
                      {label}
                    </label>
                    <div className="flex flex-wrap gap-1">
                      {vars.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => insertVariableAtCursor(field, v, ref.current)}
                          className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          {v}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    id={id}
                    ref={ref}
                    type="text"
                    value={settings[field]}
                    aria-invalid={isEmpty || undefined}
                    onChange={(e) => {
                      recordSelection(field, e.currentTarget);
                      updateDebounced({ [field]: e.target.value });
                    }}
                    onClick={(e) => recordSelection(field, e.currentTarget)}
                    onKeyUp={(e) => recordSelection(field, e.currentTarget)}
                    onSelect={(e) => recordSelection(field, e.currentTarget)}
                    onBlur={() => {
                      void flushPendingSave();
                    }}
                    className={`w-full px-3 py-1.5 rounded-lg border bg-white dark:bg-slate-950 font-mono text-xs ${
                      isEmpty
                        ? 'border-amber-400 dark:border-amber-600 focus:outline-none focus:ring-1 focus:ring-amber-400'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  />
                </div>
              );
            })}
          </div>

          {/* Live Preview */}
          <div className="rounded-lg bg-slate-900 text-slate-100 p-3.5 space-y-2 text-xs font-mono">
            <div className="text-[11px] font-sans font-medium text-sky-400">
              {t('livePreviewTitle', { path: sampleFilePath })}
            </div>
            <div className="space-y-1.5">
              {(
                [
                  { kind: 'toc', label: t('previewTocLabel'), value: previewToc },
                  { kind: 'file', label: t('previewFileLabel'), value: previewFile },
                  { kind: 'dir', label: t('previewDirLabel'), value: previewDir },
                ] as const
              ).map(({ kind, label, value }) => (
                <div key={kind} className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <span className="text-slate-400">{label}</span>
                    <span className="text-emerald-300 break-all">{JSON.stringify(value)}</span>
                  </div>
                  <button
                    type="button"
                    disabled={!value}
                    onClick={() => void handleCopyPreview(kind, value)}
                    title={t('copy')}
                    aria-label={t('copy')}
                    className="shrink-0 p-1 rounded border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-slate-800"
                  >
                    {copiedPreview === kind ? (
                      <Check className="w-3 h-3 text-emerald-400" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Explorer Settings */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderX className="w-4 h-4 text-amber-500" />
              <h2 id="lms-exclude-heading" className="text-sm font-semibold">
                {t('excludeSectionTitle')}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setExcludeText(DEFAULT_EXCLUDE_PATTERNS.join('\n'));
                update({ excludePatterns: [...DEFAULT_EXCLUDE_PATTERNS] });
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{t('resetDefaults')}</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t('excludeSectionHelp')}
          </p>
          <textarea
            ref={excludeTextareaRef}
            aria-labelledby="lms-exclude-heading"
            rows={4}
            value={excludeText}
            onChange={(e) => handleExcludeChange(e.target.value)}
            onBlur={handleExcludeBlur}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hideEmptyDirs}
              onChange={(e) => update({ hideEmptyDirs: e.target.checked })}
              className="rounded accent-sky-600"
            />
            <span>{t('hideEmptyDirsDefaultLabel')}</span>
          </label>
        </section>
      </div>
    </div>
  );
};
