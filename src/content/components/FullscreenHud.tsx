import React from 'react';
import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Columns2,
  ListTree,
  Minimize2,
  Minus,
  Monitor,
  Moon,
  Plus,
  StretchHorizontal,
  Sun,
  X,
} from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { ExtensionSettings } from '../../shared/types';
import type { FlatHeading, SectionNode } from '../parser/sectionGrouper';
import { TocTab } from './TocTab';

interface FullscreenHudProps {
  fileName: string;
  sections: SectionNode[];
  flatHeadings: FlatHeading[];
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  scale: number;
  isFullWidth: boolean;
  tocOpen: boolean;
  highlighted: boolean;
  t: Translator;
  onToggleToc: () => void;
  onSelectHeading: (id: string) => void;
  onOpenHeadingInNewTab: (id: string) => void;
  onPrevSection: () => void;
  onNextSection: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onZoomReset: () => void;
  onToggleFullWidth: () => void;
  onCycleTheme: () => void;
  onExpandAll: () => void;
  onCollapseFromH2: () => void;
  onExit: () => void;
}

export const FullscreenHud: React.FC<FullscreenHudProps> = ({
  fileName,
  sections,
  flatHeadings,
  currentFilePath,
  activeHeadingId,
  settings,
  scale,
  isFullWidth,
  tocOpen,
  highlighted,
  t,
  onToggleToc,
  onSelectHeading,
  onOpenHeadingInNewTab,
  onPrevSection,
  onNextSection,
  onZoomIn,
  onZoomOut,
  onZoomReset,
  onToggleFullWidth,
  onCycleTheme,
  onExpandAll,
  onCollapseFromH2,
  onExit,
}) => {
  const currentIdx = Math.max(
    0,
    flatHeadings.findIndex((h) => h.id === activeHeadingId),
  );

  return (
    <>
      {/* Top-right floating HUD pill */}
      <div
        className={`fixed top-4 right-5 z-50 flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700/90 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md shadow-lg text-xs text-slate-700 dark:text-slate-200 transition-opacity duration-200 ${
          highlighted || tocOpen
            ? 'opacity-100'
            : 'opacity-30 hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={onToggleToc}
          title={t('fullscreenTocTitle')}
          className={`p-1.5 rounded-full transition-colors cursor-pointer ${
            tocOpen
              ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
        >
          <ListTree className="w-3.5 h-3.5" />
        </button>

        {flatHeadings.length > 0 && (
          <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={onPrevSection}
              title={t('fullscreenPrevSectionTitle')}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <span className="px-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums select-none">
              {currentIdx + 1}/{flatHeadings.length}
            </span>
            <button
              type="button"
              onClick={onNextSection}
              title={t('fullscreenNextSectionTitle')}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onZoomOut}
            title={t('fullscreenFontDecreaseTitle')}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onZoomReset}
            title={t('fullscreenFontResetTitle')}
            className="px-1.5 py-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 font-mono text-[11px] tabular-nums cursor-pointer"
          >
            {Math.round(scale * 100)}%
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            title={t('fullscreenFontIncreaseTitle')}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onToggleFullWidth}
            title={isFullWidth ? t('fullscreenWidthCenteredTitle') : t('fullscreenWidthFullTitle')}
            className={`p-1.5 rounded-full transition-colors cursor-pointer ${
              isFullWidth
                ? 'bg-sky-500/15 text-sky-600 dark:text-sky-400'
                : 'hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {isFullWidth ? (
              <Columns2 className="w-3.5 h-3.5" />
            ) : (
              <StretchHorizontal className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={onCycleTheme}
            title={t('themeToggleTitle', { theme: settings.theme })}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            {settings.theme === 'system' ? (
              <Monitor className="w-3.5 h-3.5" />
            ) : settings.theme === 'dark' ? (
              <Moon className="w-3.5 h-3.5" />
            ) : (
              <Sun className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        <button
          type="button"
          onClick={onExit}
          title={t('fullscreenExitTitle')}
          className="ml-0.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:bg-slate-700 dark:hover:bg-slate-300 font-medium cursor-pointer transition-colors"
        >
          <Minimize2 className="w-3.5 h-3.5" />
          <span>{t('fullscreenExitLabel')}</span>
        </button>
      </div>

      {/* Slide-over TOC Drawer */}
      {tocOpen && (
        <>
          <div
            onClick={onToggleToc}
            className="fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[1px]"
          />
          <aside className="fixed top-0 left-0 bottom-0 z-50 w-[300px] max-w-[85vw] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
            <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold truncate text-slate-800 dark:text-slate-100">
                {fileName || t('tabToc')}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={onExpandAll}
                  title={t('expandAllTitle')}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onCollapseFromH2}
                  title={t('collapseH2Title')}
                  className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={onToggleToc}
                  title={t('close')}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto lms-scroll">
              <TocTab
                sections={sections}
                currentFilePath={currentFilePath}
                activeHeadingId={activeHeadingId}
                settings={settings}
                t={t}
                onSelectHeading={(id) => {
                  onSelectHeading(id);
                  onToggleToc();
                }}
                onOpenHeadingInNewTab={onOpenHeadingInNewTab}
              />
            </div>
          </aside>
        </>
      )}
    </>
  );
};
