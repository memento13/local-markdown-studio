import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  EyeOff,
  FileText,
  Folder,
  FolderOpen,
  GripVertical,
  Home,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type {
  DirectoryEntry,
  DirectoryListResponse,
  ExtensionSettings,
} from '../../shared/types';
import {
  filterDirectoryEntries,
  parseChromeDirectoryHtml,
} from '../../background/fileDirectoryParser';
import { applyDragTransfer, buildDirPayload, buildFilePayload } from '../utils/dragPayload';
import {
  copyTextToClipboard,
  fileUrlToOsPath,
  getParentDirUrl,
} from '../utils/pathUtils';
import {
  focusFirstChildTreeItem,
  focusParentTreeItem,
  handleTreeVerticalNav,
} from '../utils/treeKeyboard';

interface ExplorerTabProps {
  currentFileUrl: string;
  currentFilePath: string;
  settings: ExtensionSettings;
  t: Translator;
  onUpdateSettings: (partial: Partial<ExtensionSettings>) => void;
  onFileAccessDenied: () => void;
  onOpenUrlInNewTab: (url: string) => void;
}

function isContextInvalidatedError(msg?: string): boolean {
  if (typeof chrome === 'undefined' || !chrome.runtime?.id) {
    return true;
  }
  return Boolean(msg && /extension context invalidated/i.test(msg));
}

function sendListDirectoryOnce(dirUrl: string, t: Translator): Promise<DirectoryListResponse> {
  if (isContextInvalidatedError()) {
    return Promise.resolve({
      ok: false,
      entries: [],
      totalCount: 0,
      error: 'CONTEXT_INVALIDATED',
      message: t('explorerContextInvalidated'),
    });
  }

  return new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(
        { type: 'LIST_DIRECTORY', dirUrl },
        (response: DirectoryListResponse | undefined) => {
          const lastErrorMsg = chrome.runtime.lastError?.message;
          if (lastErrorMsg && isContextInvalidatedError(lastErrorMsg)) {
            resolve({
              ok: false,
              entries: [],
              totalCount: 0,
              error: 'CONTEXT_INVALIDATED',
              message: t('explorerContextInvalidated'),
            });
            return;
          }
          if (lastErrorMsg || !response) {
            resolve({
              ok: false,
              entries: [],
              totalCount: 0,
              error: 'FETCH_FAILED',
              message: lastErrorMsg || t('explorerBgNoResponse'),
            });
            return;
          }
          resolve(response);
        },
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (isContextInvalidatedError(msg)) {
        resolve({
          ok: false,
          entries: [],
          totalCount: 0,
          error: 'CONTEXT_INVALIDATED',
          message: t('explorerContextInvalidated'),
        });
        return;
      }
      resolve({
        ok: false,
        entries: [],
        totalCount: 0,
        error: 'UNKNOWN_ERROR',
        message: msg || t('explorerRequestFailed'),
      });
    }
  });
}

async function sendListDirectory(dirUrl: string, t: Translator): Promise<DirectoryListResponse> {
  const retryDelays = [180, 400];
  let res = await sendListDirectoryOnce(dirUrl, t);

  for (const delay of retryDelays) {
    if (
      res.ok ||
      res.error === 'FILE_ACCESS_DENIED' ||
      res.error === 'INVALID_URL' ||
      res.error === 'CONTEXT_INVALIDATED' ||
      isContextInvalidatedError(res.message)
    ) {
      break;
    }
    await new Promise((r) => setTimeout(r, delay));
    res = await sendListDirectoryOnce(dirUrl, t);
  }

  return res;
}

function fetchDirectoryInContentScript(dirUrl: string): Promise<DirectoryListResponse> {
  return new Promise((resolve) => {
    try {
      const normalized = dirUrl.endsWith('/') ? dirUrl : `${dirUrl}/`;
      const xhr = new XMLHttpRequest();
      xhr.open('GET', normalized, true);
      xhr.responseType = 'text';
      xhr.timeout = 10000;
      xhr.onload = () => {
        const okStatus = xhr.status === 0 || (xhr.status >= 200 && xhr.status < 300);
        if (okStatus && typeof xhr.responseText === 'string' && xhr.responseText.length > 0) {
          const entries = parseChromeDirectoryHtml(xhr.responseText, normalized);
          resolve({
            ok: true,
            entries,
            totalCount: entries.length,
            truncatedWarning: entries.length > 500,
          });
          return;
        }
        resolve({
          ok: false,
          entries: [],
          totalCount: 0,
          error: 'FETCH_FAILED',
          message: `Content XHR status=${xhr.status}`,
        });
      };
      xhr.onerror = () => {
        resolve({
          ok: false,
          entries: [],
          totalCount: 0,
          error: 'FETCH_FAILED',
          message: 'Content XHR network error',
        });
      };
      xhr.ontimeout = () => {
        resolve({
          ok: false,
          entries: [],
          totalCount: 0,
          error: 'FETCH_FAILED',
          message: 'Content XHR timeout',
        });
      };
      xhr.send();
    } catch (err) {
      resolve({
        ok: false,
        entries: [],
        totalCount: 0,
        error: 'FETCH_FAILED',
        message: err instanceof Error ? err.message : 'Content XHR failed',
      });
    }
  });
}

function getParentOfDirUrl(dirUrl: string): string | null {
  try {
    const parsed = new URL(dirUrl);
    if (parsed.protocol !== 'file:') return null;
    const normalizedPath = parsed.pathname.endsWith('/')
      ? parsed.pathname
      : `${parsed.pathname}/`;
    if (normalizedPath === '/' || /^\/[A-Za-z]:\/$/.test(normalizedPath)) {
      return null;
    }
    const trimmed = normalizedPath.slice(0, -1);
    const lastSlash = trimmed.lastIndexOf('/');
    parsed.pathname = lastSlash >= 0 ? trimmed.slice(0, lastSlash + 1) : '/';
    parsed.search = '';
    parsed.hash = '';
    return parsed.toString();
  } catch {
    return null;
  }
}

export const ExplorerTab: React.FC<ExplorerTabProps> = ({
  currentFileUrl,
  currentFilePath,
  settings,
  t,
  onUpdateSettings,
  onFileAccessDenied,
  onOpenUrlInNewTab,
}) => {
  const isLocalFile = currentFileUrl.startsWith('file://');
  const fileParentDirUrl = useMemo(() => getParentDirUrl(currentFileUrl), [currentFileUrl]);
  const [browseRootUrl, setBrowseRootUrl] = useState<string>(fileParentDirUrl);
  const rootDirUrl = browseRootUrl;
  const rootDirPath = useMemo(() => fileUrlToOsPath(rootDirUrl), [rootDirUrl]);
  const parentOfRootUrl = useMemo(() => getParentOfDirUrl(rootDirUrl), [rootDirUrl]);

  const [childrenByDir, setChildrenByDir] = useState<Record<string, DirectoryEntry[]>>({});
  const [loadingDirs, setLoadingDirs] = useState<Record<string, boolean>>({});
  const [dirErrors, setDirErrors] = useState<Record<string, string>>({});
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(new Set());
  const [truncatedDirs, setTruncatedDirs] = useState<Set<string>>(new Set());
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const tRef = useRef(t);
  tRef.current = t;
  const onFileAccessDeniedRef = useRef(onFileAccessDenied);
  onFileAccessDeniedRef.current = onFileAccessDenied;
  const mountedRef = useRef(true);
  const requestSeqRef = useRef<Record<string, number>>({});
  const copyTimerRef = useRef<number | null>(null);
  const treeRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setBrowseRootUrl(fileParentDirUrl);
  }, [fileParentDirUrl]);

  useEffect(() => {
    if (treeRef.current) {
      treeRef.current.scrollTop = 0;
    }
  }, [rootDirUrl]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const loadDirectory = useCallback(
    async (dirUrl: string) => {
      const nextSeq = (requestSeqRef.current[dirUrl] ?? 0) + 1;
      requestSeqRef.current[dirUrl] = nextSeq;

      setLoadingDirs((prev) => ({ ...prev, [dirUrl]: true }));
      setDirErrors((prev) => {
        if (!(dirUrl in prev)) return prev;
        const next = { ...prev };
        delete next[dirUrl];
        return next;
      });
      if (dirUrl === rootDirUrl) {
        setErrorMsg(null);
        setErrorCode(null);
      }

      let res = await sendListDirectory(dirUrl, tRef.current);
      if (
        !res.ok &&
        res.error !== 'FILE_ACCESS_DENIED' &&
        res.error !== 'INVALID_URL' &&
        res.error !== 'CONTEXT_INVALIDATED'
      ) {
        const fallbackRes = await fetchDirectoryInContentScript(dirUrl);
        if (fallbackRes.ok) {
          res = fallbackRes;
        }
      }

      if (!mountedRef.current || requestSeqRef.current[dirUrl] !== nextSeq) {
        return;
      }

      setLoadingDirs((prev) => ({ ...prev, [dirUrl]: false }));

      if (!res.ok) {
        if (res.error === 'FILE_ACCESS_DENIED') {
          onFileAccessDeniedRef.current();
        }
        if (res.error === 'CONTEXT_INVALIDATED') {
          setErrorCode('CONTEXT_INVALIDATED');
          setErrorMsg(tRef.current('explorerContextInvalidated'));
          return;
        }
        const msg = res.message || tRef.current('explorerLoadFailed');
        setDirErrors((prev) => ({ ...prev, [dirUrl]: msg }));
        if (dirUrl === rootDirUrl) {
          setErrorCode(res.error || 'FETCH_FAILED');
          setErrorMsg(msg);
        }
        return;
      }

      setChildrenByDir((prev) => ({ ...prev, [dirUrl]: res.entries }));
      setTruncatedDirs((prev) => {
        const next = new Set(prev);
        if (res.truncatedWarning) next.add(dirUrl);
        else next.delete(dirUrl);
        return next;
      });
    },
    [rootDirUrl],
  );

  useEffect(() => {
    if (!isLocalFile) return;
    loadDirectory(rootDirUrl);
  }, [isLocalFile, rootDirUrl, loadDirectory]);

  useEffect(() => {
    if (!isLocalFile || errorCode !== 'FILE_ACCESS_DENIED') return;
    const retry = () => {
      void loadDirectory(rootDirUrl);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        retry();
      }
    };
    window.addEventListener('focus', retry);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', retry);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [isLocalFile, errorCode, rootDirUrl, loadDirectory]);

  const getFilteredEntries = useCallback(
    (dirUrl: string): DirectoryEntry[] => {
      const raw = childrenByDir[dirUrl] || [];
      return filterDirectoryEntries(raw, settings.excludePatterns);
    },
    [childrenByDir, settings.excludePatterns],
  );

  const hasNonEmptyContent = useCallback(
    (entry: DirectoryEntry, visited: Set<string> = new Set()): boolean => {
      if (!entry.isDir) return true;
      if (visited.has(entry.url)) return false;

      const loaded = childrenByDir[entry.url];
      if (!loaded) return true;

      const nextVisited = new Set(visited);
      nextVisited.add(entry.url);
      return getFilteredEntries(entry.url).some((child) =>
        hasNonEmptyContent(child, nextVisited),
      );
    },
    [childrenByDir, getFilteredEntries],
  );

  const hasVisibleContent = useCallback(
    (entry: DirectoryEntry, visited: Set<string> = new Set()): boolean => {
      const q = searchQuery.trim().toLowerCase();
      if (!entry.isDir) {
        return !q || entry.name.toLowerCase().includes(q);
      }

      if (visited.has(entry.url)) return false;
      const nextVisited = new Set(visited);
      nextVisited.add(entry.url);

      const loaded = childrenByDir[entry.url];
      if (!loaded) {
        // Unloaded directories stay visible unless searching only matches unloaded names
        return !q || entry.name.toLowerCase().includes(q);
      }

      if (settings.hideEmptyDirs && !expandedDirs.has(entry.url) && !hasNonEmptyContent(entry)) {
        return false;
      }

      if (!q) return true;
      if (entry.name.toLowerCase().includes(q)) return true;
      return getFilteredEntries(entry.url).some((child) => hasVisibleContent(child, nextVisited));
    },
    [
      childrenByDir,
      expandedDirs,
      getFilteredEntries,
      hasNonEmptyContent,
      searchQuery,
      settings.hideEmptyDirs,
    ],
  );

  const handleToggleDir = async (entry: DirectoryEntry) => {
    const isExpanded = expandedDirs.has(entry.url);
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (isExpanded) next.delete(entry.url);
      else next.add(entry.url);
      return next;
    });

    if (!isExpanded && !childrenByDir[entry.url]) {
      await loadDirectory(entry.url);
    }
  };

  const handleRefresh = () => {
    setChildrenByDir({});
    setDirErrors({});
    setTruncatedDirs(new Set());
    loadDirectory(rootDirUrl);
    expandedDirs.forEach((dirUrl) => {
      if (dirUrl !== rootDirUrl) {
        loadDirectory(dirUrl);
      }
    });
  };

  const handleCopyPayload = useCallback(async (url: string, payload: string) => {
    const ok = await copyTextToClipboard(payload);
    if (ok) {
      setCopiedUrl(url);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedUrl((cur) => (cur === url ? null : cur));
        copyTimerRef.current = null;
      }, 1400);
    }
  }, []);

  const handleCopyEntry = async (entry: DirectoryEntry) => {
    const payload = entry.isDir
      ? buildDirPayload({ path: entry.path }, settings)
      : buildFilePayload({ path: entry.path, baseDirPath: rootDirPath }, settings);

    await handleCopyPayload(entry.url, payload);
  };

  const handleCopyRootDir = () => {
    const payload = buildDirPayload({ path: rootDirPath }, settings);
    void handleCopyPayload(rootDirUrl, payload);
  };

  const renderTree = (
    dirUrl: string,
    depth: number,
    ancestors: Set<string> = new Set(),
  ): React.ReactNode => {
    if (ancestors.has(dirUrl)) return null;
    const nextAncestors = new Set(ancestors);
    nextAncestors.add(dirUrl);

    const entries = getFilteredEntries(dirUrl).filter((entry) => hasVisibleContent(entry));
    const isLoading = loadingDirs[dirUrl];
    const dirError = dirErrors[dirUrl];

    if (isLoading && !childrenByDir[dirUrl]) {
      return (
        <div
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="py-1.5 text-[11px] text-slate-400"
        >
          {t('explorerLoading')}
        </div>
      );
    }

    if (dirError && !childrenByDir[dirUrl]) {
      return (
        <div
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="py-1.5 pr-2 flex items-center justify-between gap-2 text-[11px] text-red-600 dark:text-red-400"
        >
          <span className="truncate" title={dirError}>
            {t('explorerLoadFailed')}
          </span>
          <button
            type="button"
            onClick={() => loadDirectory(dirUrl)}
            className="shrink-0 px-1.5 py-0.5 rounded border border-red-300 dark:border-red-800 hover:bg-red-100 dark:hover:bg-red-900/40 cursor-pointer"
          >
            {t('explorerRetry')}
          </button>
        </div>
      );
    }

    if (entries.length === 0) {
      return (
        <div
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="py-1.5 text-[11px] text-slate-400 italic"
        >
          {searchQuery.trim() ? t('explorerNoMatches') : t('explorerEmpty')}
        </div>
      );
    }

    return entries.map((entry) => {
      const hasQuery = searchQuery.trim().length > 0;
      const autoExpandForSearch =
        entry.isDir &&
        hasQuery &&
        Boolean(childrenByDir[entry.url]) &&
        getFilteredEntries(entry.url).some((child) => hasVisibleContent(child, nextAncestors));
      const isExpanded = expandedDirs.has(entry.url) || autoExpandForSearch;
      const isCurrent = !entry.isDir && entry.path === currentFilePath;
      const isCopied = copiedUrl === entry.url;

      const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
        const payload = entry.isDir
          ? buildDirPayload({ path: entry.path }, settings)
          : buildFilePayload({ path: entry.path, baseDirPath: rootDirPath }, settings);
        applyDragTransfer(e, payload, entry.name);
      };

      return (
        <div key={entry.url}>
          <div
            role="treeitem"
            tabIndex={0}
            aria-expanded={entry.isDir ? isExpanded : undefined}
            aria-current={isCurrent ? 'page' : undefined}
            draggable
            onDragStart={handleDragStart}
            onKeyDown={(e) => {
              if (handleTreeVerticalNav(e)) return;
              if (e.target !== e.currentTarget) return;
              if (!entry.isDir && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                e.stopPropagation();
                onOpenUrlInNewTab(entry.url);
              } else if (
                (e.key === 'Enter' || e.key === ' ') &&
                !e.metaKey &&
                !e.ctrlKey &&
                !e.altKey
              ) {
                e.preventDefault();
                e.stopPropagation();
                if (entry.isDir) {
                  handleToggleDir(entry);
                } else {
                  window.location.href = entry.url;
                }
              } else if (entry.isDir && e.key === 'ArrowRight') {
                e.preventDefault();
                e.stopPropagation();
                if (!isExpanded) {
                  handleToggleDir(entry);
                } else {
                  focusFirstChildTreeItem(e.currentTarget);
                }
              } else if (e.key === 'ArrowLeft') {
                if (entry.isDir && expandedDirs.has(entry.url)) {
                  e.preventDefault();
                  e.stopPropagation();
                  handleToggleDir(entry);
                } else if (focusParentTreeItem(e.currentTarget)) {
                  e.preventDefault();
                  e.stopPropagation();
                }
              }
            }}
            onMouseDown={(e) => {
              if (!entry.isDir && e.button === 1) {
                e.preventDefault();
              }
            }}
            onAuxClick={(e) => {
              if (!entry.isDir && e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
                onOpenUrlInNewTab(entry.url);
              }
            }}
            onClick={(e) => {
              if (entry.isDir) {
                handleToggleDir(entry);
              } else if (e.metaKey || e.ctrlKey) {
                e.preventDefault();
                onOpenUrlInNewTab(entry.url);
              } else {
                window.location.href = entry.url;
              }
            }}
            style={{ paddingLeft: `${8 + depth * 14}px` }}
            title={t('explorerDragHintTitle', { path: entry.path })}
            className={`group flex items-center gap-1.5 pr-2 py-1.5 rounded-md text-xs cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-500 ${
              isCurrent
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
            }`}
          >
            {entry.isDir ? (
              <>
                <span className="text-slate-400 shrink-0">
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" />
                  )}
                </span>
                {isExpanded ? (
                  <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                ) : (
                  <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                )}
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                <FileText
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isCurrent ? 'text-sky-500' : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
              </>
            )}

            <span className="flex-1 truncate">{entry.name}</span>

            <span className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
              <button
                type="button"
                onMouseDown={(e) => {
                  if (e.button === 1) e.stopPropagation();
                }}
                onAuxClick={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  handleCopyEntry(entry);
                }}
                title={t('copyTerminalFormatTitle')}
                aria-label={t('copyTerminalFormatTitle')}
                className="p-1 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 cursor-pointer"
              >
                {isCopied ? (
                  <Check className="w-3 h-3 text-emerald-500" />
                ) : (
                  <Copy className="w-3 h-3" />
                )}
              </button>
              <GripVertical className="w-3 h-3 text-slate-400 cursor-grab" />
            </span>
          </div>

          {entry.isDir && isExpanded && (
            <div role="group">{renderTree(entry.url, depth + 1, nextAncestors)}</div>
          )}
        </div>
      );
    });
  };

  if (!isLocalFile) {
    return (
      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        {t('explorerLocalOnly')}
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div className="p-2 border-b border-slate-200 dark:border-slate-800 space-y-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                if (searchQuery) {
                  setSearchQuery('');
                } else {
                  e.currentTarget.blur();
                }
              }
            }}
            placeholder={t('explorerSearchPlaceholder')}
            aria-label={t('explorerSearchPlaceholder')}
            className="w-full pl-8 pr-7 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                searchInputRef.current?.focus({ preventScroll: true });
              }}
              title={t('clearSearchTitle')}
              aria-label={t('clearSearchTitle')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
          <button
            type="button"
            aria-pressed={settings.hideEmptyDirs}
            onClick={() => onUpdateSettings({ hideEmptyDirs: !settings.hideEmptyDirs })}
            className={`inline-flex items-center gap-1 px-1.5 py-1 rounded transition-colors cursor-pointer ${
              settings.hideEmptyDirs
                ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-medium'
                : 'hover:bg-slate-200/60 dark:hover:bg-slate-800'
            }`}
            title={t('explorerHideEmptyTitle')}
          >
            <EyeOff className="w-3 h-3" />
            <span>{t('explorerHideEmpty')}</span>
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex items-center gap-1 px-1.5 py-1 rounded hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            title={t('explorerRefreshTitle')}
          >
            <RefreshCw className={`w-3 h-3 ${loadingDirs[rootDirUrl] ? 'animate-spin' : ''}`} />
            <span>{t('explorerRefresh')}</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          {parentOfRootUrl && (
            <button
              type="button"
              onClick={() => {
                setExpandedDirs((prev) => new Set(prev).add(rootDirUrl));
                setBrowseRootUrl(parentOfRootUrl);
              }}
              title={t('explorerUpDirTitle')}
              aria-label={t('explorerUpDirTitle')}
              className="p-1 rounded bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
            >
              <ArrowUp className="w-3.5 h-3.5" />
            </button>
          )}
          {browseRootUrl !== fileParentDirUrl && (
            <button
              type="button"
              onClick={() => setBrowseRootUrl(fileParentDirUrl)}
              title={t('explorerBackToFileDirTitle')}
              aria-label={t('explorerBackToFileDirTitle')}
              className="p-1 rounded bg-slate-100 dark:bg-slate-800/70 text-sky-600 dark:text-sky-400 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
            >
              <Home className="w-3.5 h-3.5" />
            </button>
          )}
          <div
            draggable
            onDragStart={(e) => {
              const payload = buildDirPayload({ path: rootDirPath }, settings);
              applyDragTransfer(e, payload, rootDirPath);
            }}
            title={t('explorerCurrentDirTitle', { path: rootDirPath })}
            className="flex-1 min-w-0 px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800/70 text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate cursor-grab"
          >
            {rootDirPath}
          </div>
          <button
            type="button"
            onClick={handleCopyRootDir}
            title={t('copyTerminalFormatTitle')}
            aria-label={t('copyTerminalFormatTitle')}
            className="p-1 rounded bg-slate-100 dark:bg-slate-800/70 text-slate-500 dark:text-slate-400 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer shrink-0"
          >
            {copiedUrl === rootDirUrl ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        </div>
      </div>

      {Array.from(truncatedDirs).some((u) => u === rootDirUrl || expandedDirs.has(u)) && (
        <div className="mx-2 mt-2 p-2 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-800 dark:text-amber-300">
          {t('explorerTruncatedWarning')}
        </div>
      )}

      {errorMsg ? (
        <div
          role="alert"
          className="m-3 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-2"
        >
          <div className="flex items-center gap-1.5 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{t('explorerLoadErrorTitle')}</span>
          </div>
          <p className="leading-relaxed opacity-90">{errorMsg}</p>
          {errorCode === 'FILE_ACCESS_DENIED' && (
            <button
              type="button"
              onClick={() => {
                if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage) {
                  try {
                    chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' }, () => {
                      void chrome.runtime.lastError;
                    });
                  } catch {
                    // ignore invalidated context
                  }
                }
              }}
              className="w-full py-1.5 px-2 rounded bg-red-600 hover:bg-red-700 text-white font-medium text-xs cursor-pointer"
            >
              {t('openExtensionSettings')}
            </button>
          )}
          {errorCode === 'CONTEXT_INVALIDATED' && (
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-red-600 hover:bg-red-700 text-white font-medium text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('reloadPage')}</span>
            </button>
          )}
          {errorCode !== 'FILE_ACCESS_DENIED' && errorCode !== 'CONTEXT_INVALIDATED' && (
            <button
              type="button"
              onClick={() => void loadDirectory(rootDirUrl)}
              className="w-full inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded bg-red-600 hover:bg-red-700 text-white font-medium text-xs cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('explorerRetry')}</span>
            </button>
          )}
        </div>
      ) : (
        <div
          ref={treeRef}
          role="tree"
          aria-busy={Boolean(loadingDirs[rootDirUrl])}
          className="flex-1 overflow-y-auto lms-scroll p-2 space-y-0.5"
        >
          {renderTree(rootDirUrl, 0)}
        </div>
      )}
    </div>
  );
};
