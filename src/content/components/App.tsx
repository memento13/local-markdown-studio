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
  Presentation,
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
  buildHeadingTabUrl,
  copyTextToClipboard,
  extractHeadingIdFromHash,
  fileUrlToOsPath,
  getFileName,
  getParentDirUrl,
  openUrlInNewTab,
} from '../utils/pathUtils';
import { FullscreenHud } from './FullscreenHud';
import { MarkdownView } from './MarkdownView';
import { Sidebar } from './Sidebar';

function isEditableTarget(e: KeyboardEvent): boolean {
  const target = (typeof e.composedPath === 'function' ? e.composedPath()[0] : e.target) as
    | HTMLElement
    | null
    | undefined;
  if (!target) return false;
  if (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  ) {
    return true;
  }
  return Boolean(target.isContentEditable);
}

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
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [presentationScale, setPresentationScale] = useState(1);
  const [fullscreenFullWidth, setFullscreenFullWidth] = useState(false);
  const [fullscreenTocOpen, setFullscreenTocOpen] = useState(false);
  const [hudHighlighted, setHudHighlighted] = useState(false);

  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const wasBrowserFullscreenRef = useRef(false);
  const initialHashHandledRef = useRef(false);
  const programmaticScrollUntilRef = useRef(0);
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
      const hashTarget = extractHeadingIdFromHash(window.location.hash);
      if (hashTarget && headingAncestorMap.has(hashTarget)) {
        return;
      }
      setActiveHeadingId(groupedDoc.flatHeadings[0].id);
    }
  }, [groupedDoc.flatHeadings, activeHeadingId, headingAncestorMap]);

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

  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    if (!rootEl || showRaw) return;

    const headings = Array.from(
      rootEl.querySelectorAll<HTMLElement>('.lms-heading-content[id]'),
    );
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (Date.now() < programmaticScrollUntilRef.current) return;
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute('id');
          if (id) setActiveHeadingId(id);
        }
      },
      {
        root: rootEl,
        rootMargin: '-12px 0px -72% 0px',
        threshold: [0, 1],
      },
    );

    headings.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [groupedDoc.sections, collapsedIds, showRaw]);

  const handleUpdateSettings = useCallback((partial: Partial<ExtensionSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    saveSettings(partial);
  }, []);

  const handleToggleCollapse = useCallback((id: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleExpandAll = useCallback(() => setCollapsedIds(new Set()), []);
  const handleCollapseAll = useCallback(
    () => setCollapsedIds(new Set(collectAllSectionIds(groupedDoc.sections))),
    [groupedDoc.sections],
  );
  const handleCollapseFromH2 = useCallback(
    () => setCollapsedIds(new Set(collectSectionIdsFromLevel(groupedDoc.sections, 2))),
    [groupedDoc.sections],
  );

  const handleNavigateHeading = useCallback(
    (targetId: string, scrollBehavior: ScrollBehavior = 'smooth') => {
      const ancestors = headingAncestorMap.get(targetId) || [];
      setCollapsedIds((prev) => {
        const next = new Set(prev);
        ancestors.forEach((aId) => next.delete(aId));
        next.delete(targetId);
        return next;
      });
      setActiveHeadingId(targetId);
      programmaticScrollUntilRef.current = Date.now() + 650;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = shadowRoot.getElementById(targetId);
          if (el) {
            el.scrollIntoView({ behavior: scrollBehavior, block: 'start' });
          }
        });
      });
    },
    [headingAncestorMap, shadowRoot],
  );

  useEffect(() => {
    if (initialHashHandledRef.current) return;
    initialHashHandledRef.current = true;
    const targetId = extractHeadingIdFromHash(window.location.hash);
    if (targetId && headingAncestorMap.has(targetId)) {
      handleNavigateHeading(targetId, 'auto');
    }
  }, [headingAncestorMap, handleNavigateHeading]);

  useEffect(() => {
    const onHashChange = () => {
      const targetId = extractHeadingIdFromHash(window.location.hash);
      if (targetId && headingAncestorMap.has(targetId)) {
        handleNavigateHeading(targetId, 'smooth');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [headingAncestorMap, handleNavigateHeading]);

  const handleOpenHeadingInNewTab = useCallback(
    (headingId: string) => {
      openUrlInNewTab(buildHeadingTabUrl(documentUrl, headingId));
    },
    [documentUrl],
  );

  const handleOpenUrlInNewTab = useCallback((url: string) => {
    openUrlInNewTab(url);
  }, []);

  const handleFileAccessDenied = useCallback(() => {
    setShowFileAccessBanner(true);
  }, []);

  const sendBackgroundAction = useCallback(
    (msg: { type: 'OPEN_OPTIONS_PAGE' } | { type: 'OPEN_EXTENSION_SETTINGS' }) => {
      if (typeof chrome === 'undefined' || !chrome.runtime?.id || !chrome.runtime?.sendMessage) {
        return;
      }
      try {
        chrome.runtime.sendMessage(msg, () => {
          void chrome.runtime.lastError;
        });
      } catch {
        // ignore invalidated context
      }
    },
    [],
  );

  const navigateSectionDelta = useCallback(
    (delta: -1 | 1) => {
      const headings = groupedDoc.flatHeadings;
      if (headings.length === 0) return;
      const currentIdx = headings.findIndex((h) => h.id === activeHeadingId);
      const baseIdx = currentIdx === -1 ? (delta > 0 ? -1 : 0) : currentIdx;
      const nextIdx = Math.min(headings.length - 1, Math.max(0, baseIdx + delta));
      handleNavigateHeading(headings[nextIdx].id);
    },
    [groupedDoc.flatHeadings, activeHeadingId, handleNavigateHeading],
  );

  const zoomIn = useCallback(
    () => setPresentationScale((s) => Math.min(1.6, +(s + 0.1).toFixed(2))),
    [],
  );
  const zoomOut = useCallback(
    () => setPresentationScale((s) => Math.max(0.85, +(s - 0.1).toFixed(2))),
    [],
  );
  const zoomReset = useCallback(() => setPresentationScale(1), []);

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setFullscreenFullWidth(settings.contentWidth === 'full');
    setFullscreenTocOpen(false);
    setHudHighlighted(true);

    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudHighlighted(false);
      hudTimerRef.current = null;
    }, 2500);

    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Fallback gracefully if browser Fullscreen API is unavailable
    }
  }, [settings.contentWidth]);

  const exitFullscreen = useCallback(() => {
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
      hudTimerRef.current = null;
    }
    setHudHighlighted(false);
    setIsFullscreen(false);
    setFullscreenTocOpen(false);

    try {
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      const hasFullscreenEl = Boolean(document.fullscreenElement);
      if (wasBrowserFullscreenRef.current && !hasFullscreenEl) {
        setIsFullscreen(false);
        setFullscreenTocOpen(false);
        setHudHighlighted(false);
      }
      wasBrowserFullscreenRef.current = hasFullscreenEl;
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !isFullscreen) {
        e.preventDefault();
        setSettings((prev) => {
          const nextOpen = !prev.sidebarOpen;
          saveSettings({ sidebarOpen: nextOpen });
          return { ...prev, sidebarOpen: nextOpen };
        });
        return;
      }

      if (isEditableTarget(e)) return;

      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (isFullscreen) {
          exitFullscreen();
        } else {
          enterFullscreen();
        }
        return;
      }

      if (!isFullscreen) return;

      if (shadowRoot.querySelector('[data-lms-lightbox="true"]')) {
        return;
      }

      if (e.key === 'Escape') {
        e.preventDefault();
        if (fullscreenTocOpen) {
          setFullscreenTocOpen(false);
        } else {
          exitFullscreen();
        }
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey) {
        if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          zoomIn();
        } else if (e.key === '-') {
          e.preventDefault();
          zoomOut();
        } else if (e.key === '0') {
          e.preventDefault();
          zoomReset();
        } else if (
          groupedDoc.flatHeadings.length > 0 &&
          (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === '[')
        ) {
          e.preventDefault();
          navigateSectionDelta(-1);
        } else if (
          groupedDoc.flatHeadings.length > 0 &&
          (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ']')
        ) {
          e.preventDefault();
          navigateSectionDelta(1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isFullscreen,
    fullscreenTocOpen,
    groupedDoc.flatHeadings.length,
    shadowRoot,
    enterFullscreen,
    exitFullscreen,
    zoomIn,
    zoomOut,
    zoomReset,
    navigateSectionDelta,
  ]);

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

  const contentMaxWidthClass = isFullscreen
    ? fullscreenFullWidth
      ? 'max-w-none'
      : 'max-w-[1400px]'
    : settings.contentWidth === 'standard'
      ? 'max-w-[960px]'
      : settings.contentWidth === 'full'
        ? 'max-w-none'
        : 'max-w-[1280px]';

  return (
    <div
      lang={locale}
      className={`lms-root ${isDark ? 'dark' : ''} ${
        isFullscreen ? 'is-fullscreen' : ''
      } fixed inset-0 flex flex-col bg-white dark:bg-[#0d1117] text-slate-900 dark:text-slate-100`}
    >
      {/* Top Toolbar */}
      {!isFullscreen && (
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
            onClick={enterFullscreen}
            title={t('fullscreenEnterTitle')}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t('fullscreenLabel')}</span>
          </button>

          <button
            type="button"
            onClick={() => sendBackgroundAction({ type: 'OPEN_OPTIONS_PAGE' })}
            title={t('openSettingsTitle')}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
        </header>
      )}

      {/* File Access Onboarding Banner */}
      {!isFullscreen && showFileAccessBanner && (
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
              onClick={() => sendBackgroundAction({ type: 'OPEN_EXTENSION_SETTINGS' })}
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
        {!isFullscreen && (
          <Sidebar
            open={settings.sidebarOpen}
            width={sidebarWidth}
            activeTab={settings.activeTab}
            sections={groupedDoc.sections}
            currentFileUrl={documentUrl}
            currentFilePath={currentFilePath}
            activeHeadingId={activeHeadingId}
            settings={settings}
            t={t}
            onWidthPreview={setSidebarWidth}
            onWidthCommit={(w) => handleUpdateSettings({ sidebarWidth: w })}
            onTabChange={(tab) => handleUpdateSettings({ activeTab: tab })}
            onSelectHeading={handleNavigateHeading}
            onOpenHeadingInNewTab={handleOpenHeadingInNewTab}
            onOpenUrlInNewTab={handleOpenUrlInNewTab}
            onUpdateSettings={handleUpdateSettings}
            onFileAccessDenied={handleFileAccessDenied}
          />
        )}

        <main
          ref={scrollContainerRef}
          style={{
            ['--lms-font-scale' as string]: isFullscreen ? String(presentationScale) : '1',
          }}
          className="flex-1 min-w-0 h-full overflow-y-auto lms-scroll bg-white dark:bg-[#0d1117]"
        >
          {showRaw ? (
            <pre
              className={`lms-raw-view w-full mx-auto px-10 sm:px-14 py-8 pb-24 font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 leading-relaxed ${contentMaxWidthClass}`}
            >
              {rawMarkdown}
            </pre>
          ) : (
            <MarkdownView
              doc={groupedDoc}
              isDark={isDark}
              shadowRoot={shadowRoot}
              collapsedIds={collapsedIds}
              locale={locale}
              maxWidthClass={contentMaxWidthClass}
              t={t}
              onToggleCollapse={handleToggleCollapse}
              onNavigateAnchor={handleNavigateHeading}
            />
          )}
        </main>
      </div>

      {isFullscreen && (
        <FullscreenHud
          fileName={currentFileName}
          sections={groupedDoc.sections}
          flatHeadings={groupedDoc.flatHeadings}
          currentFilePath={currentFilePath}
          activeHeadingId={activeHeadingId}
          settings={settings}
          scale={presentationScale}
          isFullWidth={fullscreenFullWidth}
          tocOpen={fullscreenTocOpen}
          highlighted={hudHighlighted}
          t={t}
          onToggleToc={() => setFullscreenTocOpen((v) => !v)}
          onSelectHeading={handleNavigateHeading}
          onOpenHeadingInNewTab={handleOpenHeadingInNewTab}
          onPrevSection={() => navigateSectionDelta(-1)}
          onNextSection={() => navigateSectionDelta(1)}
          onZoomIn={zoomIn}
          onZoomOut={zoomOut}
          onZoomReset={zoomReset}
          onToggleFullWidth={() => setFullscreenFullWidth((v) => !v)}
          onCycleTheme={cycleTheme}
          onExpandAll={handleExpandAll}
          onCollapseFromH2={handleCollapseFromH2}
          onExit={exitFullscreen}
        />
      )}
    </div>
  );
};
