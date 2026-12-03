import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  ChevronsDownUp,
  ChevronsUpDown,
  Code2,
  Copy,
  Check,
  FileCode,
  HelpCircle,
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
  SidebarTab,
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
  type SectionNode,
} from '../parser/sectionGrouper';
import { applyDragTransfer, buildFilePayload, buildTocPayload } from '../utils/dragPayload';
import {
  buildHeadingTabUrl,
  copyTextToClipboard,
  extractHeadingIdFromHash,
  fileUrlToOsPath,
  getFileName,
  getParentDirUrl,
  openUrlInNewTab,
  slugifyHeading,
} from '../utils/pathUtils';
import { FullscreenHud } from './FullscreenHud';
import { MarkdownView } from './MarkdownView';
import { ShortcutsModal } from './ShortcutsModal';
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

function getEffectiveScrollBehavior(preferred: ScrollBehavior): ScrollBehavior {
  if (
    preferred === 'smooth' &&
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  ) {
    return 'auto';
  }
  return preferred;
}

function expandEnclosingDetails(el: HTMLElement): void {
  let cur: HTMLElement | null = el.parentElement;
  while (cur) {
    if (cur.tagName === 'DETAILS') {
      (cur as HTMLDetailsElement).open = true;
    }
    cur = cur.parentElement;
  }
}

function findAnchorElement(shadowRoot: ShadowRoot, targetId: string): HTMLElement | null {
  const byId = shadowRoot.getElementById(targetId);
  if (byId) return byId;
  const named = Array.from(shadowRoot.querySelectorAll<HTMLAnchorElement>('a[name]')).find(
    (a) => a.getAttribute('name') === targetId,
  );
  return named ?? null;
}

interface SavedViewState {
  scrollTop: number;
  collapsedIds: string[];
  showRaw: boolean;
}

function getViewStateStorageKey(docUrl: string): string {
  return `lms:view-state:${docUrl.split('#')[0]}`;
}

function loadSavedViewState(docUrl: string): SavedViewState | null {
  try {
    const raw = window.sessionStorage?.getItem(getViewStateStorageKey(docUrl));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    const rec = parsed as Record<string, unknown>;
    const scrollTop =
      typeof rec.scrollTop === 'number' && Number.isFinite(rec.scrollTop) && rec.scrollTop >= 0
        ? rec.scrollTop
        : 0;
    const collapsedIds = Array.isArray(rec.collapsedIds)
      ? rec.collapsedIds.filter((id): id is string => typeof id === 'string')
      : [];
    const showRaw = typeof rec.showRaw === 'boolean' ? rec.showRaw : false;
    return { scrollTop, collapsedIds, showRaw };
  } catch {
    return null;
  }
}

function saveViewState(docUrl: string, state: SavedViewState): void {
  try {
    window.sessionStorage?.setItem(getViewStateStorageKey(docUrl), JSON.stringify(state));
  } catch {
    // ignore storage errors in restricted contexts
  }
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

  const locale = useMemo(() => resolveLocale(settings.language), [settings.language]);
  const t = useMemo(() => createTranslator(locale), [locale]);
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

  const initialViewStateRef = useRef<SavedViewState | null | undefined>(undefined);
  if (initialViewStateRef.current === undefined) {
    initialViewStateRef.current = loadSavedViewState(documentUrl);
  }
  const hasRestoredScrollRef = useRef(false);

  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(() => {
    const saved = initialViewStateRef.current;
    if (!saved || saved.collapsedIds.length === 0) return new Set();
    return new Set(saved.collapsedIds.filter((id) => headingAncestorMap.has(id)));
  });
  const [activeHeadingId, setActiveHeadingId] = useState<string>('');
  const [showRaw, setShowRaw] = useState<boolean>(() =>
    Boolean(initialViewStateRef.current?.showRaw),
  );
  const [showFileAccessBanner, setShowFileAccessBanner] = useState(false);
  const [copiedPath, setCopiedPath] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [presentationScale, setPresentationScale] = useState(1);
  const [fullscreenFullWidth, setFullscreenFullWidth] = useState(false);
  const [fullscreenTocOpen, setFullscreenTocOpen] = useState(false);
  const [hudHighlighted, setHudHighlighted] = useState(false);
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [copiedRaw, setCopiedRaw] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [webActiveTab, setWebActiveTab] = useState<SidebarTab>('toc');

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const backToTopBtnRef = useRef<HTMLButtonElement | null>(null);
  const hudTimerRef = useRef<number | null>(null);
  const copiedPathTimerRef = useRef<number | null>(null);
  const copiedRawTimerRef = useRef<number | null>(null);
  const viewStateSaveTimerRef = useRef<number | null>(null);
  const hasMountedViewPersistRef = useRef(false);
  const latestCollapsedIdsRef = useRef(collapsedIds);
  latestCollapsedIdsRef.current = collapsedIds;
  const latestShowRawRef = useRef(showRaw);
  latestShowRawRef.current = showRaw;
  const bannerDismissedRef = useRef(false);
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
    let cancelled = false;
    loadSettings().then((loaded) => {
      if (cancelled) return;
      setSettings(loaded);
      setSidebarWidth(loaded.sidebarWidth);
    });
    const unsubscribe = subscribeSettings((next) => {
      setSettings(next);
      setSidebarWidth(next.sidebarWidth);
    });
    return () => {
      cancelled = true;
      unsubscribe();
    };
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

    const checkAccess = () => {
      try {
        chrome.runtime.sendMessage(
          { type: 'CHECK_FILE_ACCESS' },
          (res: FileAccessResponse | undefined) => {
            if (chrome.runtime.lastError) return;
            if (res) {
              if (res.allowed) {
                bannerDismissedRef.current = false;
                setShowFileAccessBanner(false);
              } else if (!bannerDismissedRef.current) {
                setShowFileAccessBanner(true);
              }
            }
          },
        );
      } catch {
        // ignore outside extension runtime
      }
    };

    checkAccess();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        checkAccess();
      }
    };

    window.addEventListener('focus', checkAccess);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('focus', checkAccess);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [isLocalFile]);

    const persistViewStateNow = useCallback(() => {
      const scrollTop = hasRestoredScrollRef.current
        ? Math.max(0, Math.round(scrollContainerRef.current?.scrollTop ?? 0))
        : Math.max(0, Math.round(initialViewStateRef.current?.scrollTop ?? 0));
      saveViewState(documentUrl, {
        scrollTop,
        collapsedIds: Array.from(latestCollapsedIdsRef.current),
        showRaw: latestShowRawRef.current,
      });
    }, [documentUrl]);

    useEffect(() => {
      const savedTop = initialViewStateRef.current?.scrollTop ?? 0;
      const hasHash = Boolean(extractHeadingIdFromHash(window.location.hash));
      if (!hasHash && savedTop > 0 && scrollContainerRef.current) {
        const rafId = window.requestAnimationFrame(() => {
          if (scrollContainerRef.current) {
            scrollContainerRef.current.scrollTop = savedTop;
          }
          hasRestoredScrollRef.current = true;
        });
        return () => window.cancelAnimationFrame(rafId);
      }
      hasRestoredScrollRef.current = true;
      return undefined;
    }, []);

    useEffect(() => {
      if (!hasMountedViewPersistRef.current) {
        hasMountedViewPersistRef.current = true;
        return;
      }
      persistViewStateNow();
    }, [collapsedIds, showRaw, persistViewStateNow]);

    useEffect(() => {
      const flushOnLeave = () => {
        if (viewStateSaveTimerRef.current !== null) {
          window.clearTimeout(viewStateSaveTimerRef.current);
          viewStateSaveTimerRef.current = null;
        }
        persistViewStateNow();
      };
      window.addEventListener('pagehide', flushOnLeave);
      window.addEventListener('beforeunload', flushOnLeave);
      return () => {
        window.removeEventListener('pagehide', flushOnLeave);
        window.removeEventListener('beforeunload', flushOnLeave);
      };
    }, [persistViewStateNow]);

    useEffect(() => {
    const rootEl = scrollContainerRef.current;
    if (!rootEl) return;

    let rafId: number | null = null;

    const updateScrollMetrics = () => {
      rafId = null;
      const maxScroll = Math.max(0, rootEl.scrollHeight - rootEl.clientHeight);
      const scrollTop = rootEl.scrollTop;
      const pct = maxScroll > 0 ? Math.min(100, Math.max(0, (scrollTop / maxScroll) * 100)) : 0;
      if (progressBarRef.current) {
        progressBarRef.current.style.width = `${pct.toFixed(1)}%`;
        progressBarRef.current.style.opacity = pct > 0 ? '1' : '0';
      }
      setShowBackToTop(scrollTop > 400);

      if (showRaw || Date.now() < programmaticScrollUntilRef.current) return;

      const headings = Array.from(
        rootEl.querySelectorAll<HTMLElement>('.lms-heading-content[id]'),
      );
      if (headings.length === 0) return;

      const rootTop = rootEl.getBoundingClientRect().top;
      const thresholdTop = rootTop + 88;
      let activeId: string | null = null;

      if (maxScroll > 0 && maxScroll - scrollTop <= 24) {
        activeId = headings[headings.length - 1].getAttribute('id');
      } else {
        for (const el of headings) {
          if (el.getBoundingClientRect().top <= thresholdTop) {
            activeId = el.getAttribute('id');
          } else {
            break;
          }
        }
        if (!activeId) {
          activeId = headings[0].getAttribute('id');
        }
      }

      if (activeId) {
        setActiveHeadingId(activeId);
      }
    };

    const scheduleUpdate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(updateScrollMetrics);
    };

    const onScroll = () => {
      scheduleUpdate();
      if (!hasRestoredScrollRef.current) return;
      if (viewStateSaveTimerRef.current !== null) {
        window.clearTimeout(viewStateSaveTimerRef.current);
      }
      viewStateSaveTimerRef.current = window.setTimeout(() => {
        viewStateSaveTimerRef.current = null;
        persistViewStateNow();
      }, 250);
    };

    updateScrollMetrics();
    rootEl.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', scheduleUpdate, { passive: true });
    return () => {
      rootEl.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', scheduleUpdate);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [groupedDoc.sections, collapsedIds, showRaw, isFullscreen, persistViewStateNow]);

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

  const jumpHighlightTimerRef = useRef<number | null>(null);
  const jumpHighlightElRef = useRef<HTMLElement | null>(null);

  const flashElementHighlight = useCallback((el: HTMLElement) => {
    if (jumpHighlightElRef.current && jumpHighlightElRef.current !== el) {
      jumpHighlightElRef.current.classList.remove('lms-jump-highlight');
    }
    jumpHighlightElRef.current = el;
    el.classList.remove('lms-jump-highlight');
    void el.offsetWidth;
    el.classList.add('lms-jump-highlight');
    if (jumpHighlightTimerRef.current !== null) {
      window.clearTimeout(jumpHighlightTimerRef.current);
    }
    jumpHighlightTimerRef.current = window.setTimeout(() => {
      el.classList.remove('lms-jump-highlight');
      if (jumpHighlightElRef.current === el) {
        jumpHighlightElRef.current = null;
      }
      jumpHighlightTimerRef.current = null;
    }, 1250);
  }, []);

  const handleNavigateHeading = useCallback(
    (targetId: string, scrollBehavior: ScrollBehavior = 'smooth') => {
      if (showRaw) {
        setShowRaw(false);
      }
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
            expandEnclosingDetails(el);
            el.scrollIntoView({
              behavior: getEffectiveScrollBehavior(scrollBehavior),
              block: 'start',
            });
            flashElementHighlight(el);
          }
        });
      });
    },
    [flashElementHighlight, headingAncestorMap, shadowRoot, showRaw],
  );

  const handleNavigateAnchor = useCallback(
    (rawTargetId: string, scrollBehavior: ScrollBehavior = 'smooth') => {
      if (headingAncestorMap.has(rawTargetId)) {
        handleNavigateHeading(rawTargetId, scrollBehavior);
        return;
      }
      const slugged = slugifyHeading(rawTargetId);
      if (headingAncestorMap.has(slugged)) {
        handleNavigateHeading(slugged, scrollBehavior);
        return;
      }

      if (showRaw) {
        setShowRaw(false);
      }
      const ancestors = groupedDoc.anchorAncestors[rawTargetId] || [];
      if (ancestors.length > 0) {
        setCollapsedIds((prev) => {
          const next = new Set(prev);
          ancestors.forEach((aId) => next.delete(aId));
          return next;
        });
      }
      programmaticScrollUntilRef.current = Date.now() + 650;

      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const el = findAnchorElement(shadowRoot, rawTargetId);
          if (el) {
            expandEnclosingDetails(el);
            el.scrollIntoView({
              behavior: getEffectiveScrollBehavior(scrollBehavior),
              block: 'start',
            });
            flashElementHighlight(el);
          }
        });
      });
    },
    [
      flashElementHighlight,
      groupedDoc.anchorAncestors,
      handleNavigateHeading,
      headingAncestorMap,
      shadowRoot,
      showRaw,
    ],
  );

  useEffect(() => {
    if (initialHashHandledRef.current) return;
    initialHashHandledRef.current = true;
    const targetId = extractHeadingIdFromHash(window.location.hash);
    if (targetId) {
      handleNavigateAnchor(targetId, 'auto');
    }
  }, [handleNavigateAnchor]);

  useEffect(() => {
    const onHashChange = () => {
      const targetId = extractHeadingIdFromHash(window.location.hash);
      if (targetId) {
        handleNavigateAnchor(targetId, 'smooth');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [handleNavigateAnchor]);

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

  const pulseHudHighlight = useCallback((durationMs = 2500) => {
    setHudHighlighted(true);
    if (hudTimerRef.current !== null) {
      window.clearTimeout(hudTimerRef.current);
    }
    hudTimerRef.current = window.setTimeout(() => {
      setHudHighlighted(false);
      hudTimerRef.current = null;
    }, durationMs);
  }, []);

  const navigateSectionDelta = useCallback(
    (delta: -1 | 1) => {
      const headings = groupedDoc.flatHeadings;
      if (headings.length === 0) return;
      const currentIdx = headings.findIndex((h) => h.id === activeHeadingId);
      const baseIdx = currentIdx === -1 ? (delta > 0 ? -1 : 0) : currentIdx;
      const nextIdx = Math.min(headings.length - 1, Math.max(0, baseIdx + delta));
      if (isFullscreen) {
        pulseHudHighlight(1800);
      }
      handleNavigateHeading(headings[nextIdx].id);
    },
    [groupedDoc.flatHeadings, activeHeadingId, handleNavigateHeading, isFullscreen, pulseHudHighlight],
  );

  const zoomIn = useCallback(() => {
    setPresentationScale((s) => Math.min(1.6, +(s + 0.1).toFixed(2)));
    if (isFullscreen) pulseHudHighlight(1800);
  }, [isFullscreen, pulseHudHighlight]);
  const zoomOut = useCallback(() => {
    setPresentationScale((s) => Math.max(0.85, +(s - 0.1).toFixed(2)));
    if (isFullscreen) pulseHudHighlight(1800);
  }, [isFullscreen, pulseHudHighlight]);
  const zoomReset = useCallback(() => {
    setPresentationScale(1);
    if (isFullscreen) pulseHudHighlight(1800);
  }, [isFullscreen, pulseHudHighlight]);

  const enterFullscreen = useCallback(() => {
    setIsFullscreen(true);
    setFullscreenFullWidth(settings.contentWidth === 'full');
    setFullscreenTocOpen(false);
    pulseHudHighlight(2500);

    try {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } catch {
      // Fallback gracefully if browser Fullscreen API is unavailable
    }

    requestAnimationFrame(() => {
      scrollContainerRef.current?.focus({ preventScroll: true });
    });
  }, [settings.contentWidth, pulseHudHighlight]);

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

  const closeFullscreenToc = useCallback(() => {
    setFullscreenTocOpen(false);
    requestAnimationFrame(() => {
      scrollContainerRef.current?.focus({ preventScroll: true });
    });
  }, []);

  const toggleFullscreenToc = useCallback(() => {
    setFullscreenTocOpen((prev) => {
      if (prev) {
        requestAnimationFrame(() => {
          scrollContainerRef.current?.focus({ preventScroll: true });
        });
      }
      return !prev;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current !== null) {
        window.clearTimeout(hudTimerRef.current);
      }
      if (copiedPathTimerRef.current !== null) {
        window.clearTimeout(copiedPathTimerRef.current);
      }
      if (copiedRawTimerRef.current !== null) {
        window.clearTimeout(copiedRawTimerRef.current);
      }
      if (jumpHighlightTimerRef.current !== null) {
        window.clearTimeout(jumpHighlightTimerRef.current);
      }
      jumpHighlightElRef.current?.classList.remove('lms-jump-highlight');
      if (viewStateSaveTimerRef.current !== null) {
        window.clearTimeout(viewStateSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onFullscreenChange = () => {
      const hasFullscreenEl = Boolean(document.fullscreenElement);
      if (wasBrowserFullscreenRef.current && !hasFullscreenEl) {
        if (hudTimerRef.current !== null) {
          window.clearTimeout(hudTimerRef.current);
          hudTimerRef.current = null;
        }
        setIsFullscreen(false);
        setFullscreenTocOpen(false);
        setHudHighlighted(false);
      }
      wasBrowserFullscreenRef.current = hasFullscreenEl;
    };

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const toggleSidebar = useCallback(() => {
    setSettings((prev) => {
      const nextOpen = !prev.sidebarOpen;
      saveSettings({ sidebarOpen: nextOpen });
      if (!nextOpen) {
        const aside = shadowRoot.querySelector('aside');
        const activeEl = shadowRoot.activeElement as HTMLElement | null;
        if (aside && activeEl && aside.contains(activeEl)) {
          requestAnimationFrame(() => {
            scrollContainerRef.current?.focus({ preventScroll: true });
          });
        }
      }
      return { ...prev, sidebarOpen: nextOpen };
    });
  }, [shadowRoot]);

  const handleScrollToTop = useCallback(() => {
    scrollContainerRef.current?.scrollTo({
      top: 0,
      behavior: getEffectiveScrollBehavior('smooth'),
    });
  }, []);

  const handleBackToTopClick = useCallback(() => {
    if (shadowRoot.activeElement === backToTopBtnRef.current) {
      scrollContainerRef.current?.focus({ preventScroll: true });
    }
    handleScrollToTop();
  }, [handleScrollToTop, shadowRoot]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'b' && !isFullscreen) {
        e.preventDefault();
        toggleSidebar();
        return;
      }

      if (isEditableTarget(e)) return;

      if (shadowRoot.querySelector('[data-lms-lightbox="true"]')) {
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?') {
        e.preventDefault();
        setShowShortcuts((v) => !v);
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (isFullscreen) {
          exitFullscreen();
        } else {
          enterFullscreen();
        }
        return;
      }

      if (!isFullscreen) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        if (fullscreenTocOpen) {
          closeFullscreenToc();
        } else {
          exitFullscreen();
        }
        return;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === '+' || (!e.shiftKey && e.key === '=')) {
          e.preventDefault();
          zoomIn();
          return;
        }
        if (!e.shiftKey) {
          if (e.key === '-') {
            e.preventDefault();
            zoomOut();
          } else if (e.key === '0') {
            e.preventDefault();
            zoomReset();
          } else if (e.key.toLowerCase() === 't') {
            e.preventDefault();
            toggleFullscreenToc();
          } else if (
            !fullscreenTocOpen &&
            groupedDoc.flatHeadings.length > 0 &&
            (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === '[')
          ) {
            e.preventDefault();
            navigateSectionDelta(-1);
          } else if (
            !fullscreenTocOpen &&
            groupedDoc.flatHeadings.length > 0 &&
            (e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === ']')
          ) {
            e.preventDefault();
            navigateSectionDelta(1);
          }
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
    closeFullscreenToc,
    toggleFullscreenToc,
    zoomIn,
    zoomOut,
    zoomReset,
    navigateSectionDelta,
    toggleSidebar,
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
      if (copiedPathTimerRef.current !== null) {
        window.clearTimeout(copiedPathTimerRef.current);
      }
      copiedPathTimerRef.current = window.setTimeout(() => {
        setCopiedPath(false);
        copiedPathTimerRef.current = null;
      }, 1400);
    }
  };

  const handleCopyHeading = useCallback(
    async (node: SectionNode): Promise<boolean> => {
      const payload = buildTocPayload(
        {
          path: currentFilePath,
          heading: node.text,
          slug: node.id,
          level: node.level,
        },
        settings,
      );
      return copyTextToClipboard(payload);
    },
    [currentFilePath, settings],
  );

  const handleCopyRawMarkdown = async () => {
    const ok = await copyTextToClipboard(rawMarkdown);
    if (ok) {
      setCopiedRaw(true);
      if (copiedRawTimerRef.current !== null) {
        window.clearTimeout(copiedRawTimerRef.current);
      }
      copiedRawTimerRef.current = window.setTimeout(() => {
        setCopiedRaw(false);
        copiedRawTimerRef.current = null;
      }, 1400);
    }
  };

  const rawLineCount = useMemo(
    () => (rawMarkdown.length === 0 ? 0 : rawMarkdown.split(/\r\n|\r|\n/).length),
    [rawMarkdown],
  );

  const themeLabel =
    settings.theme === 'system'
      ? t('themeSystemShort')
      : settings.theme === 'dark'
        ? t('themeDarkLabel')
        : t('themeLightLabel');

  const isDark = resolvedTheme === 'dark';
  const foldDisabled = showRaw || groupedDoc.flatHeadings.length === 0;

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
            onClick={toggleSidebar}
            title={t('sidebarToggleTitle')}
            aria-label={t('sidebarToggleTitle')}
            aria-expanded={settings.sidebarOpen}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            {settings.sidebarOpen ? (
              <PanelLeftClose className="w-4 h-4" />
            ) : (
              <PanelLeftOpen className="w-4 h-4" />
            )}
          </button>

          <div
            draggable
            onDragStart={(e) => {
              const payload = buildFilePayload(
                { path: currentFilePath, baseDirPath },
                settings,
              );
              applyDragTransfer(e, payload, currentFileName || currentFilePath);
            }}
            className="flex items-center gap-1.5 min-w-0 cursor-grab active:cursor-grabbing"
          >
            <span
              title={t('explorerDragHintTitle', { path: currentFilePath })}
              className="text-xs font-semibold truncate max-w-[200px] sm:max-w-[320px]"
            >
              {currentFileName || 'Markdown'}
            </span>
            <button
              type="button"
              onClick={handleCopyCurrentFilePath}
              title={t('copyPathTitle', { path: currentFilePath })}
              aria-label={t('copyPathTitle', { path: currentFilePath })}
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
          <div className="flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden text-xs">
            <button
              type="button"
              disabled={foldDisabled}
              onClick={handleExpandAll}
              title={t('expandAllTitle')}
              aria-label={t('expandAllTitle')}
              className="inline-flex items-center gap-1 px-2 py-1 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronsUpDown className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('expandAll')}</span>
            </button>
            <button
              type="button"
              disabled={foldDisabled}
              onClick={handleCollapseFromH2}
              title={t('collapseH2Title')}
              aria-label={t('collapseH2Title')}
              className="px-2 py-1 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <span className="hidden sm:inline">{t('collapseH2')}</span>
              <span className="sm:hidden font-mono text-[11px]">H2</span>
            </button>
            <button
              type="button"
              disabled={foldDisabled}
              onClick={handleCollapseAll}
              title={t('collapseAllTitle')}
              aria-label={t('collapseAllTitle')}
              className="inline-flex items-center gap-1 px-2 py-1 border-l border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronsDownUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t('collapseAll')}</span>
            </button>
          </div>

          <button
            type="button"
            aria-pressed={showRaw}
            onClick={() => setShowRaw((v) => !v)}
            title={showRaw ? t('showRenderedTitle') : t('showRawTitle')}
            aria-label={showRaw ? t('showRenderedTitle') : t('showRawTitle')}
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
            title={t('themeToggleTitle', { theme: themeLabel })}
            aria-label={t('themeToggleTitle', { theme: themeLabel })}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs cursor-pointer"
          >
            {settings.theme === 'system' ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : settings.theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
            <span className="hidden lg:inline">{themeLabel}</span>
          </button>

          <button
            type="button"
            onClick={enterFullscreen}
            title={t('fullscreenEnterTitle')}
            aria-label={t('fullscreenEnterTitle')}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-medium cursor-pointer"
          >
            <Presentation className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">{t('fullscreenLabel')}</span>
          </button>

          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            title={t('shortcutsTitle')}
            aria-label={t('shortcutsTitle')}
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
          >
            <HelpCircle className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => sendBackgroundAction({ type: 'OPEN_OPTIONS_PAGE' })}
            title={t('openSettingsTitle')}
            aria-label={t('openSettingsTitle')}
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
              onClick={() => {
                bannerDismissedRef.current = true;
                setShowFileAccessBanner(false);
              }}
              className="p-1 rounded hover:bg-amber-200/60 dark:hover:bg-amber-900/50 cursor-pointer"
              title={t('close')}
              aria-label={t('close')}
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
            activeTab={isLocalFile ? settings.activeTab : webActiveTab}
            sections={groupedDoc.sections}
            currentFileUrl={documentUrl}
            currentFilePath={currentFilePath}
            activeHeadingId={activeHeadingId}
            settings={settings}
            t={t}
            onWidthPreview={setSidebarWidth}
            onWidthCommit={(w) => handleUpdateSettings({ sidebarWidth: w })}
            onTabChange={(tab) => {
              if (isLocalFile) {
                handleUpdateSettings({ activeTab: tab });
              } else {
                setWebActiveTab(tab);
              }
            }}
            onSelectHeading={handleNavigateHeading}
            onOpenHeadingInNewTab={handleOpenHeadingInNewTab}
            onOpenUrlInNewTab={handleOpenUrlInNewTab}
            onUpdateSettings={handleUpdateSettings}
            onFileAccessDenied={handleFileAccessDenied}
          />
        )}

        <main
          ref={scrollContainerRef}
          tabIndex={-1}
          style={{
            ['--lms-font-scale' as string]: isFullscreen ? String(presentationScale) : '1',
          }}
          className="relative flex-1 min-w-0 h-full overflow-y-auto lms-scroll bg-white dark:bg-[#0d1117] outline-none"
        >
          <div className="lms-no-print sticky top-0 left-0 right-0 z-20 h-[2px] bg-transparent pointer-events-none">
            <div
              ref={progressBarRef}
              style={{ width: '0%', opacity: 0 }}
              className="h-full bg-sky-500/80 transition-[width] duration-75"
            />
          </div>

          {showRaw ? (
            <div className={`w-full mx-auto px-10 sm:px-14 py-8 pb-24 ${contentMaxWidthClass}`}>
              <div className="lms-no-print flex items-center justify-between gap-2 pb-3 mb-4 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-mono">{t('rawLineCount', { count: rawLineCount })}</span>
                <button
                  type="button"
                  disabled={rawMarkdown.length === 0}
                  onClick={handleCopyRawMarkdown}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white dark:disabled:hover:bg-slate-800"
                >
                  {copiedRaw ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">{t('copied')}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>{t('rawCopyButton')}</span>
                    </>
                  )}
                </button>
              </div>
              <pre className="lms-raw-view font-mono whitespace-pre-wrap break-words text-slate-800 dark:text-slate-200 leading-relaxed">
                {rawMarkdown}
              </pre>
            </div>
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
              onNavigateAnchor={handleNavigateAnchor}
              onScrollToTop={handleScrollToTop}
              onOpenHeadingInNewTab={handleOpenHeadingInNewTab}
              onCopyHeading={handleCopyHeading}
            />
          )}

          {showBackToTop && (
            <button
              ref={backToTopBtnRef}
              type="button"
              onClick={handleBackToTopClick}
              title={t('backToTopTitle')}
              aria-label={t('backToTopTitle')}
              className="lms-no-print fixed bottom-5 right-6 z-30 p-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 backdrop-blur-sm shadow-lg text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 hover:border-sky-400 cursor-pointer transition-colors"
            >
              <ArrowUp className="w-4 h-4" />
            </button>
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
          onToggleToc={toggleFullscreenToc}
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
          onOpenShortcuts={() => setShowShortcuts(true)}
          onExit={exitFullscreen}
        />
      )}

      {showShortcuts && (
        <ShortcutsModal t={t} onClose={() => setShowShortcuts(false)} />
      )}
    </div>
  );
};
