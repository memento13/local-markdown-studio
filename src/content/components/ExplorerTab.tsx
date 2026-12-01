import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  EyeOff,
  FileText,
  Folder,
  FolderOpen,
  GripVertical,
  RefreshCw,
  Search,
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
  const rootDirUrl = useMemo(() => getParentDirUrl(currentFileUrl), [currentFileUrl]);
  const rootDirPath = useMemo(() => fileUrlToOsPath(rootDirUrl), [rootDirUrl]);

  const [childrenByDir, setChildrenByDir] = useState<Record<string, DirectoryEntry[]>>({});
  const [loadingDirs, setLoadingDirs] = useState<Record<string, boolean>>({});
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

  const loadDirectory = useCallback(
    async (dirUrl: string) => {
      setLoadingDirs((prev) => ({ ...prev, [dirUrl]: true }));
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
        if (dirUrl === rootDirUrl) {
          setErrorCode(res.error || 'FETCH_FAILED');
          setErrorMsg(res.message || tRef.current('explorerLoadFailed'));
        }
        return;
      }

      setChildrenByDir((prev) => ({ ...prev, [dirUrl]: res.entries }));
      if (res.truncatedWarning) {
        setTruncatedDirs((prev) => new Set(prev).add(dirUrl));
      }
    },
    [rootDirUrl],
  );

  useEffect(() => {
    if (!isLocalFile) return;
    loadDirectory(rootDirUrl);
  }, [isLocalFile, rootDirUrl, loadDirectory]);

  const getFilteredEntries = useCallback(
    (dirUrl: string): DirectoryEntry[] => {
      const raw = childrenByDir[dirUrl] || [];
      return filterDirectoryEntries(raw, settings.excludePatterns);
    },
    [childrenByDir, settings.excludePatterns],
  );

  const hasVisibleContent = useCallback(
    (entry: DirectoryEntry): boolean => {
      const q = searchQuery.trim().toLowerCase();
      if (!entry.isDir) {
        return !q || entry.name.toLowerCase().includes(q);
      }

      const loaded = childrenByDir[entry.url];
      if (!loaded) {
        // Unloaded directories stay visible unless searching only matches unloaded names
        return !q || entry.name.toLowerCase().includes(q);
      }

      const filtered = getFilteredEntries(entry.url);
      if (settings.hideEmptyDirs && !expandedDirs.has(entry.url)) {
        const hasAny = filtered.some((child) =>
          child.isDir ? hasVisibleContent(child) : true,
        );
        if (!hasAny) return false;
      }

      if (!q) return true;
      if (entry.name.toLowerCase().includes(q)) return true;
      return filtered.some((child) => hasVisibleContent(child));
    },
    [childrenByDir, expandedDirs, getFilteredEntries, searchQuery, settings.hideEmptyDirs],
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
    setTruncatedDirs(new Set());
    loadDirectory(rootDirUrl);
    expandedDirs.forEach((dirUrl) => {
      if (dirUrl !== rootDirUrl) {
        loadDirectory(dirUrl);
      }
    });
  };

  const handleCopyEntry = async (entry: DirectoryEntry) => {
    const payload = entry.isDir
      ? buildDirPayload({ path: entry.path }, settings)
      : buildFilePayload({ path: entry.path, baseDirPath: rootDirPath }, settings);

    const ok = await copyTextToClipboard(payload);
    if (ok) {
      setCopiedUrl(entry.url);
      setTimeout(() => {
        setCopiedUrl((cur) => (cur === entry.url ? null : cur));
      }, 1400);
    }
  };

  const renderTree = (dirUrl: string, depth: number): React.ReactNode => {
    const entries = getFilteredEntries(dirUrl).filter(hasVisibleContent);
    const isLoading = loadingDirs[dirUrl];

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

    if (entries.length === 0) {
      return (
        <div
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="py-1.5 text-[11px] text-slate-400 italic"
        >
          {t('explorerEmpty')}
        </div>
      );
    }

    return entries.map((entry) => {
      const isExpanded = expandedDirs.has(entry.url);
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
            draggable
            onDragStart={handleDragStart}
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
            className={`group flex items-center gap-1.5 pr-2 py-1.5 rounded-md text-xs cursor-pointer select-none transition-colors ${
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

            <span className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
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

          {entry.isDir && isExpanded && renderTree(entry.url, depth + 1)}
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
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('explorerSearchPlaceholder')}
            className="w-full pl-8 pr-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
        </div>

        <div className="flex items-center justify-between gap-1 text-[11px] text-slate-500 dark:text-slate-400 px-0.5">
          <button
            type="button"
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
            <RefreshCw className="w-3 h-3" />
            <span>{t('explorerRefresh')}</span>
          </button>
        </div>

        <div
          draggable
          onDragStart={(e) => {
            const payload = buildDirPayload({ path: rootDirPath }, settings);
            applyDragTransfer(e, payload, rootDirPath);
          }}
          title={t('explorerCurrentDirTitle', { path: rootDirPath })}
          className="px-1.5 py-1 rounded bg-slate-100 dark:bg-slate-800/70 text-[11px] font-mono text-slate-600 dark:text-slate-400 truncate cursor-grab"
        >
          {rootDirPath}
        </div>
      </div>

      {truncatedDirs.size > 0 && (
        <div className="mx-2 mt-2 p-2 rounded-md border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-800 dark:text-amber-300">
          {t('explorerTruncatedWarning')}
        </div>
      )}

      {errorMsg ? (
        <div className="m-3 p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-2">
          <div className="flex items-center gap-1.5 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{t('explorerLoadErrorTitle')}</span>
          </div>
          <p className="leading-relaxed opacity-90">{errorMsg}</p>
          {errorCode === 'FILE_ACCESS_DENIED' && (
            <button
              type="button"
              onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' })}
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
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto lms-scroll p-2 space-y-0.5">
          {renderTree(rootDirUrl, 0)}
        </div>
      )}
    </div>
  );
};
