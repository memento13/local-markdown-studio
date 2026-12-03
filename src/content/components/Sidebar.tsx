import React, { useEffect, useRef, useState } from 'react';
import { FolderTree, ListTree, Terminal } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { ExtensionSettings, SidebarTab } from '../../shared/types';
import type { SectionNode } from '../parser/sectionGrouper';
import { ExplorerTab } from './ExplorerTab';
import { TocTab } from './TocTab';

interface SidebarProps {
  open: boolean;
  width: number;
  activeTab: SidebarTab;
  sections: SectionNode[];
  currentFileUrl: string;
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  t: Translator;
  onWidthPreview: (width: number) => void;
  onWidthCommit: (width: number) => void;
  onTabChange: (tab: SidebarTab) => void;
  onSelectHeading: (id: string) => void;
  onOpenHeadingInNewTab: (id: string) => void;
  onOpenUrlInNewTab: (url: string) => void;
  onUpdateSettings: (partial: Partial<ExtensionSettings>) => void;
  onFileAccessDenied: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  width,
  activeTab,
  sections,
  currentFileUrl,
  currentFilePath,
  activeHeadingId,
  settings,
  t,
  onWidthPreview,
  onWidthCommit,
  onTabChange,
  onSelectHeading,
  onOpenHeadingInNewTab,
  onOpenUrlInNewTab,
  onUpdateSettings,
  onFileAccessDenied,
}) => {
  const [resizing, setResizing] = useState(false);
  const latestWidthRef = useRef(width);
  latestWidthRef.current = width;
  const tocTabRef = useRef<HTMLButtonElement | null>(null);
  const explorerTabRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!resizing) return;

    const prevCursor = document.body.style.cursor;
    document.body.style.cursor = 'col-resize';

    const onMouseMove = (e: MouseEvent) => {
      const maxW = Math.min(500, Math.max(220, Math.floor(window.innerWidth * 0.6)));
      const clamped = Math.min(maxW, Math.max(220, Math.round(e.clientX)));
      latestWidthRef.current = clamped;
      onWidthPreview(clamped);
    };

    const onMouseUp = () => {
      setResizing(false);
      onWidthCommit(latestWidthRef.current);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    window.addEventListener('blur', onMouseUp);
    return () => {
      document.body.style.cursor = prevCursor;
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      window.removeEventListener('blur', onMouseUp);
    };
  }, [resizing, onWidthPreview, onWidthCommit]);

  if (!open) return null;

  return (
    <aside
      style={{ width: `${width}px` }}
      className="relative shrink-0 h-full max-w-[60vw] flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 select-none"
    >
      <div
        role="tablist"
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
          let nextTab: SidebarTab | null = null;
          if (e.key === 'Home') {
            nextTab = 'toc';
          } else if (e.key === 'End') {
            nextTab = 'explorer';
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
            nextTab = activeTab === 'toc' ? 'explorer' : 'toc';
          }
          if (nextTab) {
            e.preventDefault();
            onTabChange(nextTab);
            (nextTab === 'toc' ? tocTabRef : explorerTabRef).current?.focus();
          }
        }}
        className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-1 gap-1"
      >
        <button
          ref={tocTabRef}
          type="button"
          role="tab"
          aria-selected={activeTab === 'toc'}
          onClick={() => onTabChange('toc')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'toc'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <ListTree className="w-3.5 h-3.5" />
          <span>{t('tabToc')}</span>
        </button>

        <button
          ref={explorerTabRef}
          type="button"
          role="tab"
          aria-selected={activeTab === 'explorer'}
          onClick={() => onTabChange('explorer')}
          className={`flex-1 inline-flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
            activeTab === 'explorer'
              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
          }`}
        >
          <FolderTree className="w-3.5 h-3.5" />
          <span>{t('tabExplorer')}</span>
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto lms-scroll">
        {activeTab === 'toc' ? (
          <TocTab
            sections={sections}
            currentFilePath={currentFilePath}
            activeHeadingId={activeHeadingId}
            settings={settings}
            t={t}
            onSelectHeading={onSelectHeading}
            onOpenHeadingInNewTab={onOpenHeadingInNewTab}
          />
        ) : (
          <ExplorerTab
            currentFileUrl={currentFileUrl}
            currentFilePath={currentFilePath}
            settings={settings}
            t={t}
            onUpdateSettings={onUpdateSettings}
            onFileAccessDenied={onFileAccessDenied}
            onOpenUrlInNewTab={onOpenUrlInNewTab}
          />
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/90 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <Terminal className="w-3.5 h-3.5 text-sky-500 shrink-0" />
        <span className="truncate">{t('dragToTerminalHint')}</span>
      </div>

      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label={t('resizeSidebarTitle')}
        aria-valuenow={width}
        aria-valuemin={220}
        aria-valuemax={500}
        onMouseDown={(e) => {
          e.preventDefault();
          setResizing(true);
        }}
        onDoubleClick={() => {
          onWidthPreview(280);
          onWidthCommit(280);
        }}
        onKeyDown={(e) => {
          if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
          const maxW = Math.min(500, Math.max(220, Math.floor(window.innerWidth * 0.6)));
          let next: number | null = null;
          if (e.key === 'ArrowLeft') {
            next = Math.max(220, Math.min(maxW, width - 20));
          } else if (e.key === 'ArrowRight') {
            next = Math.max(220, Math.min(maxW, width + 20));
          } else if (e.key === 'Home') {
            next = Math.min(maxW, 280);
          }
          if (next !== null) {
            e.preventDefault();
            onWidthPreview(next);
            onWidthCommit(next);
          }
        }}
        title={t('resizeSidebarTitle')}
        className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize transition-colors hover:bg-sky-400/60 focus-visible:bg-sky-500/80 focus-visible:outline-none ${
          resizing ? 'bg-sky-500/80' : ''
        }`}
      />
    </aside>
  );
};
