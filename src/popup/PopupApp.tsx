import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Monitor,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import type {
  ExtensionSettings,
  FileAccessResponse,
  ThemeMode,
} from '../shared/types';
import { createTranslator, resolveLocale } from '../shared/i18n';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  resolveTheme,
  saveSettings,
} from '../shared/storage';

export const PopupApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [fileAccessAllowed, setFileAccessAllowed] = useState<boolean | null>(null);
  const appVersion =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : '1.0.0';

  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded);
      document.documentElement.classList.toggle('dark', resolveTheme(loaded.theme) === 'dark');
    });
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

  const changeTheme = async (theme: ThemeMode) => {
    const next = await saveSettings({ theme });
    setSettings(next);
    document.documentElement.classList.toggle('dark', resolveTheme(theme) === 'dark');
  };

  return (
    <div className="w-[300px] p-4 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 space-y-3.5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-sm font-bold">Local Markdown Studio</h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {t('popupSubtitle')}
          </p>
        </div>
        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-500">
          v{appVersion}
        </span>
      </div>

      <div
        className={`p-2.5 rounded-lg border text-xs ${
          fileAccessAllowed === false
            ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200'
            : 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
        }`}
      >
        <div className="flex items-center gap-1.5 font-medium">
          {fileAccessAllowed === false ? (
            <>
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{t('popupFileAccessOff')}</span>
            </>
          ) : (
            <>
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>
                {fileAccessAllowed === true
                  ? t('popupFileAccessOn')
                  : t('popupFileAccessChecking')}
              </span>
            </>
          )}
        </div>
        {fileAccessAllowed === false && (
          <button
            type="button"
            onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' })}
            className="mt-2 w-full inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer"
          >
            <ExternalLink className="w-3 h-3" />
            <span>{t('popupEnableFileAccess')}</span>
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {t('popupThemeLabel')}
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {(
            [
              { id: 'system', label: 'System', icon: Monitor },
              { id: 'light', label: 'Light', icon: Sun },
              { id: 'dark', label: 'Dark', icon: Moon },
            ] as Array<{
              id: ThemeMode;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }>
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => changeTheme(id)}
              className={`flex items-center justify-center gap-1 py-1.5 rounded-md border text-[11px] font-medium cursor-pointer ${
                settings.theme === id
                  ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3 h-3" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}
        className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium cursor-pointer"
      >
        <Settings className="w-3.5 h-3.5" />
        <span>{t('popupOpenOptions')}</span>
      </button>
    </div>
  );
};
