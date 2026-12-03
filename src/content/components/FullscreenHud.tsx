import React, { useEffect, useRef } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ChevronsUpDown,
  Columns2,
  HelpCircle,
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
import { trapModalTabKey } from '../utils/modalFocus';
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
  onOpenShortcuts?: () => void;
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
  onOpenShortcuts,
  onExit,
}) => {
  const drawerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!tocOpen) return;
    const focusTarget =
      drawerRef.current?.querySelector<HTMLElement>('input, [role="treeitem"]') ??
      drawerRef.current;
    focusTarget?.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      const root = drawerRef.current?.getRootNode() as Document | ShadowRoot | undefined;
      if (root?.querySelector('[data-lms-lightbox="true"]')) {
        return;
      }
      trapModalTabKey(e, drawerRef.current);
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [tocOpen]);

  const foundIdx = flatHeadings.findIndex((h) => h.id === activeHeadingId);
  const currentIdx = Math.max(0, foundIdx);
  const activeHeading = flatHeadings[currentIdx];
  const themeLabel =
    settings.theme === 'system'
      ? t('themeSystemShort')
      : settings.theme === 'dark'
        ? t('themeDarkLabel')
        : t('themeLightLabel');

  return (
    <>
      {/* Top-right floating HUD pill */}
      <div
        className={`lms-no-print fixed top-4 right-5 z-50 flex items-center gap-1 px-2.5 py-1.5 rounded-full border border-slate-200/90 dark:border-slate-700/90 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md shadow-lg text-xs text-slate-700 dark:text-slate-200 transition-opacity duration-200 ${
          highlighted || tocOpen
            ? 'opacity-100'
            : 'opacity-30 hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        <button
          type="button"
          onClick={onToggleToc}
          title={t('fullscreenTocTitle')}
          aria-label={t('fullscreenTocTitle')}
          aria-expanded={tocOpen}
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
              disabled={currentIdx <= 0}
              onClick={onPrevSection}
              title={t('fullscreenPrevSectionTitle')}
              aria-label={t('fullscreenPrevSectionTitle')}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
            >
              <ChevronUp className="w-3.5 h-3.5" />
            </button>
            <span className="px-1 font-mono text-[11px] text-slate-500 dark:text-slate-400 tabular-nums select-none">
              {currentIdx + 1}/{flatHeadings.length}
            </span>
            {activeHeading?.text && (
              <span
                title={activeHeading.text}
                className="hidden xl:inline max-w-[180px] truncate pr-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 select-none"
              >
                {activeHeading.text}
              </span>
            )}
            <button
              type="button"
              disabled={currentIdx >= flatHeadings.length - 1}
              onClick={onNextSection}
              title={t('fullscreenNextSectionTitle')}
              aria-label={t('fullscreenNextSectionTitle')}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700">
          <button
            type="button"
            disabled={scale <= 0.85}
            onClick={onZoomOut}
            title={t('fullscreenFontDecreaseTitle')}
            aria-label={t('fullscreenFontDecreaseTitle')}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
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
            disabled={scale >= 1.6}
            onClick={onZoomIn}
            title={t('fullscreenFontIncreaseTitle')}
            aria-label={t('fullscreenFontIncreaseTitle')}
            className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-0.5 pl-1 border-l border-slate-200 dark:border-slate-700">
          <button
            type="button"
            onClick={onToggleFullWidth}
            title={isFullWidth ? t('fullscreenWidthCenteredTitle') : t('fullscreenWidthFullTitle')}
            aria-label={isFullWidth ? t('fullscreenWidthCenteredTitle') : t('fullscreenWidthFullTitle')}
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
            title={t('themeToggleTitle', { theme: themeLabel })}
            aria-label={t('themeToggleTitle', { theme: themeLabel })}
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

          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              title={t('shortcutsTitle')}
              aria-label={t('shortcutsTitle')}
              className="p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          )}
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
            className="lms-no-print fixed inset-0 z-40 bg-slate-950/20 backdrop-blur-[1px]"
          />
          <aside
            ref={drawerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            aria-label={t('fullscreenTocTitle')}
            className="lms-no-print fixed top-0 left-0 bottom-0 z-50 w-[300px] max-w-[85vw] bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col outline-none"
          >
            <div className="px-3 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
              <span className="text-xs font-semibold truncate text-slate-800 dark:text-slate-100">
                {fileName || t('tabToc')}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={flatHeadings.length === 0}
                  onClick={onExpandAll}
                  title={t('expandAllTitle')}
                  aria-label={t('expandAllTitle')}
                  className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronsUpDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={flatHeadings.length === 0}
                  onClick={onCollapseFromH2}
                  title={t('collapseH2Title')}
                  aria-label={t('collapseH2Title')}
                  className="px-1.5 py-0.5 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-[11px] font-medium text-slate-600 dark:text-slate-300 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  H2
                </button>
                <button
                  type="button"
                  onClick={onToggleToc}
                  title={t('close')}
                  aria-label={t('close')}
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
