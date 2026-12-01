import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Columns2,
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
} from '../shared/storage';
import {
  buildDirPayload,
  buildFilePayload,
  buildTocPayload,
} from '../content/utils/dragPayload';

const TOC_VARS = ['{path}', '{escapedPath}', '{fileName}', '{heading}', '{slug}', '{level}'];
const FILE_VARS = ['{path}', '{escapedPath}', '{fileName}', '{relativePath}'];
const DIR_VARS = ['{path}', '{escapedPath}', '{dirName}'];

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [excludeText, setExcludeText] = useState(DEFAULT_EXCLUDE_PATTERNS.join('\n'));
  const [fileAccessAllowed, setFileAccessAllowed] = useState<boolean | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);
  const browserLang = useMemo(() => getBrowserLanguage(), []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.title = t('optionsPageTitle');
  }, [locale, t]);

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
    loadSettings().then((loaded) => {
      setSettings(loaded);
      setExcludeText(loaded.excludePatterns.join('\n'));
    });
    checkFileAccess();
  }, [checkFileAccess]);

  const resolvedTheme = useMemo(() => resolveTheme(settings.theme), [settings.theme]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  const update = useCallback(async (partial: Partial<ExtensionSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    const next = await saveSettings(partial);
    setSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1200);
  }, []);

  const activePreset = detectPreset(settings);

  const applyPreset = (presetId: 'default' | 'ai-cli') => {
    const preset = TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    update({
      escapeMode: preset.escapeMode,
      tocTemplate: preset.tocTemplate,
      fileTemplate: preset.fileTemplate,
      dirTemplate: preset.dirTemplate,
    });
  };

  const handleExcludeBlur = () => {
    const parsed = excludeText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    update({ excludePatterns: parsed });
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
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('savedBadge')}
            </span>
          )}
        </header>

        {/* File Access Onboarding Banner */}
        <section
          className={`rounded-xl border p-4 ${
            fileAccessAllowed === false
              ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40'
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
                type="button"
                onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' })}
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
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              {t('presetSelectLabel')}
            </label>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {TEMPLATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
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
                  onClick={() => update({ escapeMode: opt.id })}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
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
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">{t('tocTemplateLabel')}</label>
                <div className="flex flex-wrap gap-1">
                  {TOC_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ tocTemplate: `${settings.tocTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.tocTemplate}
                onChange={(e) => update({ tocTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">{t('fileTemplateLabel')}</label>
                <div className="flex flex-wrap gap-1">
                  {FILE_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ fileTemplate: `${settings.fileTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.fileTemplate}
                onChange={(e) => update({ fileTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">{t('dirTemplateLabel')}</label>
                <div className="flex flex-wrap gap-1">
                  {DIR_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ dirTemplate: `${settings.dirTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.dirTemplate}
                onChange={(e) => update({ dirTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>
          </div>

          {/* Live Preview */}
          <div className="rounded-lg bg-slate-900 text-slate-100 p-3.5 space-y-2 text-xs font-mono">
            <div className="text-[11px] font-sans font-medium text-sky-400">
              {t('livePreviewTitle', { path: sampleFilePath })}
            </div>
            <div className="space-y-1.5">
              <div>
                <span className="text-slate-400">{t('previewTocLabel')}</span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewToc)}</span>
              </div>
              <div>
                <span className="text-slate-400">{t('previewFileLabel')}</span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewFile)}</span>
              </div>
              <div>
                <span className="text-slate-400">{t('previewDirLabel')}</span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewDir)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Explorer Settings */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderX className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold">{t('excludeSectionTitle')}</h2>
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
            rows={4}
            value={excludeText}
            onChange={(e) => setExcludeText(e.target.value)}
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
