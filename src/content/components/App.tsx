import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Copy,
  Check,
  FileCode,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sun,
  X,
} from 'lucide-react';
import type {
  ExtensionSettings,
  FileAccessResponse,
  ResolvedTheme,
  ThemeMode,
} from '../../shared/types';
import { createTranslator, resolveLocale } from '../../shared/i18n';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  resolveTheme,
  saveSettings,
  subscribeSettings,
} from '../../shared/storage';
import { renderMarkdownToHtml } from '../parser/markdownEngine';
import {
  collectAllSectionIds,
  collectSectionIdsFromLevel,
  groupHtmlIntoSections,
} from '../parser/sectionGrouper';
import { buildFilePayload } from '../utils/dragPayload';
import {
  copyTextToClipboard,
  fileUrlToOsPath,
  getFileName,
  getParentDirUrl,
} from '../utils/pathUtils';
import { MarkdownView } from './MarkdownView';
import { Sidebar } from './Sidebar';

interface AppProps {
  rawMarkdown: string;
  documentUrl: string;
  shadowRoot: ShadowRoot;
  onThemeChange: (resolved: ResolvedTheme) => void;
}

export const App: React.FC<AppProps> = ({
  rawMarkdown,
  documentUrl,
  shadowRoot,
  onThemeChange,
}) => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [sidebarWidth, setSidebarWidth] = useState<number>(DEFAULT_SETTINGS.sidebarWidth);
  const [resolvedTheme, setResolvedTheme] = useState<ResolvedTheme>(() =>
    resolveTheme(DEFAULT_SETTINGS.theme),
  );
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [showRaw, setShowRaw] = useState(false);
  const [showFileAccessBanner, setShowFileAccessBanner] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);

  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const isLocalFile = documentUrl.startsWith('file://');
  const currentFilePath = useMemo(() => fileUrlToOsPath(documentUrl), [documentUrl]);
  const currentFileName = useMemo(() => getFileName(currentFilePath), [currentFilePath]);
  const baseDirPath = useMemo(
    () => fileUrlToOsPath(getParentDirUrl(documentUrl)),
    [documentUrl],
  );

  const copyLabel = t('copy');
  const groupedDoc = useMemo(() => {
    const html = renderMarkdownToHtml(rawMarkdown, documentUrl, { copyLabel });
    return groupHtmlIntoSections(html);
  }, [rawMarkdown, documentUrl, copyLabel]);

  const headingAncestorMap = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const h of groupedDoc.flatHeadings) {
      map.set(h.id, h.ancestorIds);
    }
    return map;
  }, [groupedDoc.flatHeadings]);

  useEffect(() => {
    if (groupedDoc.flatHeadings.length > 0 && !activeHeadingId) {
      setActiveHeadingId(groupedDoc.flatHeadings[0].id);
    }
  }, [groupedDoc.flatHeadings, activeHeadingId]);

  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded);
      setSidebarWidth(loaded.sidebarWidth);
    });
    return subscribeSettings((next) => {
      setSettings(next);
      setSidebarWidth(next.sidebarWidth);
    });
  }, []);

  useEffect(() => {
    const apply = () => {
      const resolved = resolveTheme(settings.theme);
      setResolvedTheme(resolved);
      onThemeChange(resolved);
    };
    apply();

    if (settings.theme !== 'system' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = () => apply();
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, [settings.theme, onThemeChange]);

  useEffect(() => {
    if (!isLocalFile) return;
    try {
      chrome.runtime.sendMessage(
        { type: 'CHECK_FILE_ACCESS' },
        (res: FileAccessResponse | undefined) => {
          if (chrome.runtime.lastError) return;
          if (res && !res.allowed) {
            setShowFileAccessBanner(true);
          }
        },
      );
    } catch {
      // ignore outside extension runtime
    }
  }, [isLocalFile]);

  const handleUpdateSettings = useCallback((partial: Partial<ExtensionSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    saveSettings(partial);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        setSettings((prev) => {
          const nextOpen = !prev.sidebarOpen;
          saveSettings({ sidebarOpen: nextOpen });
          return { ...prev, sidebarOpen: nextOpen };
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleToggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleExpandAll = () => setCollapsedIds(new Set());
  const handleCollapseAll = () =>
    setCollapsedIds(new Set(collectAllSectionIds(groupedDoc.sections)));
  const handleCollapseFromH2 = () =>
    setCollapsedIds(new Set(collectSectionIdsFromLevel(groupedDoc.sections, 2)));

  const handleNavigateHeading = useCallback(
    (targetId: string) => {
      const ancestors = headingAncestorMap.get(targetId) || [];
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        ancestors.forEach((aId) => next.delete(aId));
        next.delete(targetId);
        return next;
      });
      setActiveHeadingId(targetId);

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = shadowRoot.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }
        });
      });
    },
    [headingAncestorMap, shadowRoot],
  );

  const cycleTheme = () => {
    const order: ThemeMode[] = ['system', 'light', 'dark'];
    const idx = order.indexOf(settings.theme);
    const next = order[(idx + 1) % order.length];
    handleUpdateSettings({ theme: next });
  };

  const handleCopyCurrentFilePath = async () => {
    const payload = buildFilePayload(
      { path: currentFilePath, baseDirPath },
      settings,
    );
    const ok = await copyTextToClipboard(payload);
    if (ok) {
      setCopiedPath(true);
      setTimeout(() => setCopiedPath(false), 1400);
    }
  };

  const isDark = resolvedTheme === 'dark';

  return (
    <div
      lang={locale}
      className={`lms-root ${isDark ? 'dark' : ''} fixed inset-0 flex flex-col bg-white dark:bg-[#0d1117] text-slate-900 dark:text-slate-100`}
    >
      {/* Top Toolbar */}
      <header className="shrink-0 h-12 px-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#161b22] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => handleUpdateSettings({ sidebarOpen: !settings.sidebarOpen })}
            title={t('sidebarToggleTitle')}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            {settings.sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs font-semibold truncate max-w-[240px] sm:max-w-[360px]">
              {currentFileName || 'Markdown'}
            </span>
            <button
              type="button"
              onClick={handleCopyCurrentFilePath}
              title={t('copyPathTitle', { path: currentFilePath })}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              {copiedPath ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span className="text-emerald-600 dark:text-emerald-400">{t('copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span className="hidden md:inline font-mono truncate max-w-[260px]">
                    {currentFilePath}
                  </span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden text-xs">
            <button
              type="button"
              onClick={handleExpandAll}
              title={t('expandAllTitle')}
              className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span>{t('expandAll')}</span>
            </button>
            <button
              type="button"
              onClick={handleCollapseFromH2}
              title={t('collapseH2Title')}
              className="px-2 py-1 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              {t('collapseH2')}
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              title={t('collapseAllTitle')}
              className="inline-flex items-center gap-1 px-2 py-1 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
              <span>{t('collapseAll')}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setShowRaw((v) => !v)}
            title={showRaw ? t('showRenderedTitle') : t('showRawTitle')}
            className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md border text-xs font-medium cursor-pointer transition-colors ${
              showRaw
                ? 'border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300'
                : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
            }`}
          >
            {showRaw ? <FileCode className="w-3.5 h-3.5" /> : <Code2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">
              {showRaw ? t('renderedLabel') : t('rawLabel')}
            </span>
          </button>

          <button
            type="button"
            onClick={cycleTheme}
            title={t('themeToggleTitle', { theme: settings.theme })}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs cursor-pointer"
          >
            {settings.theme === 'system' ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : settings.theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline capitalize">{settings.theme}</span>
          </button>

          <button
            type="button"
            onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_OPTIONS_PAGE' })}
            title={t('openSettingsTitle')}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* File Access Onboarding Banner */}
      {showFileAccessBanner && (
        <div className="shrink-0 px-4 py-2 bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-800 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="truncate">
              {t('fileAccessBannerBefore')}
              <strong>{t('fileAccessPermissionName')}</strong>
              {t('fileAccessBannerAfter')}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' })}
              className="px-2.5 py-1 rounded bg-amber-600 hover:bg-amber-700 text-white font-medium cursor-pointer"
            >
              {t('openExtensionSettings')}
            </button>
            <button
              type="button"
              onClick={() => setShowFileAccessBanner(false)}
              className="p-1 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900/50 cursor-pointer"
              title={t('close')}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Split View */}
      <div className="flex-1 min-h-0 flex">
        <Sidebar
          open={settings.sidebarOpen}
          width={sidebarWidth}
          activeTab={settings.activeTab}
          sections={groupedDoc.sections}
          collapsedIds={collapsedIds}
          currentFileUrl={documentUrl}
          currentFilePath={currentFilePath}
          activeHeadingId={activeHeadingId}
          settings={settings}
          scrollContainerRef={scrollContainerRef}
          shadowRoot={shadowRoot}
          t={t}
          onWidthPreview={setSidebarWidth}
          onWidthCommit={(w) => handleUpdateSettings({ sidebarWidth: w })}
          onTabChange={(tab) => handleUpdateSettings({ activeTab: tab })}
          onSelectHeading={handleNavigateHeading}
          onActiveHeadingChange={setActiveHeadingId}
          onUpdateSettings={handleUpdateSettings}
          onFileAccessDenied={() => setShowFileAccessBanner(true)}
        />

        <main
          ref={scrollContainerRef}
          className="flex-1 min-w-0 h-full overflow-y-auto lms-scroll bg-white dark:bg-[#0d1117]"
        >
          {showRaw ? (
            <pre className="max-w-[920px] mx-auto px-8 py-8 text-xs sm:text-sm font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 leading-relaxed">
              {rawMarkdown}
            </pre>
          ) : (
            <MarkdownView
              doc={groupedDoc}
              isDark={isDark}
              shadowRoot={shadowRoot}
              collapsedIds={collapsedIds}
              locale={locale}
              t={t}
              onToggleCollapse={handleToggleCollapse}
              onNavigateAnchor={handleNavigateHeading}
            />
          )}
        </main>
      </div>
    </div>
  );
};
