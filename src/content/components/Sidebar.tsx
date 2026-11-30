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
  collapsedIds: Set<string>;
  currentFileUrl: string;
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  shadowRoot: ShadowRoot | null;
  t: Translator;
  onWidthPreview: (width: number) => void;
  onWidthCommit: (width: number) => void;
  onTabChange: (tab: SidebarTab) => void;
  onSelectHeading: (id: string) => void;
  onActiveHeadingChange: (id: string) => void;
  onUpdateSettings: (partial: Partial<ExtensionSettings>) => void;
  onFileAccessDenied: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  open,
  width,
  activeTab,
  sections,
  collapsedIds,
  currentFileUrl,
  currentFilePath,
  activeHeadingId,
  settings,
  scrollContainerRef,
  shadowRoot,
  t,
  onWidthPreview,
  onWidthCommit,
  onTabChange,
  onSelectHeading,
  onActiveHeadingChange,
  onUpdateSettings,
  onFileAccessDenied,
}) => {
  const [resizing, setResizing] = useState(false);
  const latestWidthRef = useRef(width);
  latestWidthRef.current = width;

  useEffect(() => {
    if (!resizing) return;

    const onMouseMove = (e: MouseEvent) => {
      const clamped = Math.min(500, Math.max(220, Math.round(e.clientX)));
      latestWidthRef.current = clamped;
      onWidthPreview(clamped);
    };

    const onMouseUp = () => {
      setResizing(false);
      onWidthCommit(latestWidthRef.current);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [resizing, onWidthPreview, onWidthCommit]);

  if (!open) return null;

  return (
    <aside
      style={{ width: `${width}px` }}
      className="relative shrink-0 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/95 select-none"
    >
      <div className="flex border-b border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-slate-900 p-1 gap-1">
        <button
          type="button"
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
          type="button"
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
            collapsedIds={collapsedIds}
            currentFilePath={currentFilePath}
            activeHeadingId={activeHeadingId}
            settings={settings}
            scrollContainerRef={scrollContainerRef}
            shadowRoot={shadowRoot}
            t={t}
            onSelectHeading={onSelectHeading}
            onActiveHeadingChange={onActiveHeadingChange}
          />
        ) : (
          <ExplorerTab
            currentFileUrl={currentFileUrl}
            currentFilePath={currentFilePath}
            settings={settings}
            t={t}
            onUpdateSettings={onUpdateSettings}
            onFileAccessDenied={onFileAccessDenied}
          />
        )}
      </div>

      <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/90 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
        <Terminal className="w-3.5 h-3.5 text-sky-500 shrink-0" />
        <span className="truncate">{t('dragToTerminalHint')}</span>
      </div>

      <div
        onMouseDown={(e) => {
          e.preventDefault();
          setResizing(true);
        }}
        title={t('resizeSidebarTitle')}
        className={`absolute top-0 right-0 w-1.5 h-full cursor-col-resize transition-colors hover:bg-sky-400/60 ${
          resizing ? 'bg-sky-500/80' : ''
        }`}
      />
    </aside>
  );
};
