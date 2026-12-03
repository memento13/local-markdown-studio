import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, GripVertical, Hash, Search, X } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { ExtensionSettings } from '../../shared/types';
import type { SectionNode } from '../parser/sectionGrouper';
import { applyDragTransfer, buildTocPayload } from '../utils/dragPayload';
import { copyTextToClipboard } from '../utils/pathUtils';
import {
  focusFirstChildTreeItem,
  focusParentTreeItem,
  handleTreeVerticalNav,
} from '../utils/treeKeyboard';

interface TocTabProps {
  sections: SectionNode[];
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  t: Translator;
  onSelectHeading: (id: string) => void;
  onOpenHeadingInNewTab?: (id: string) => void;
}

function countSections(nodes: SectionNode[]): number {
  let count = 0;
  for (const node of nodes) {
    count += 1 + countSections(node.children);
  }
  return count;
}

function filterSectionTree(nodes: SectionNode[], query: string): SectionNode[] {
  const q = query.trim().toLowerCase();
  if (!q) return nodes;
  const result: SectionNode[] = [];
  for (const node of nodes) {
    const filteredChildren = filterSectionTree(node.children, q);
    if (node.text.toLowerCase().includes(q) || filteredChildren.length > 0) {
      result.push({ ...node, children: filteredChildren });
    }
  }
  return result;
}

interface TocItemProps {
  node: SectionNode;
  depth: number;
  currentFilePath: string;
  activeHeadingId: string;
  activeItemRef: React.MutableRefObject<HTMLDivElement | null>;
  forceExpand: boolean;
  settings: ExtensionSettings;
  collapsedTocIds: Set<string>;
  copiedId: string | null;
  t: Translator;
  onToggleTocNode: (id: string) => void;
  onSelectHeading: (id: string) => void;
  onOpenHeadingInNewTab?: (id: string) => void;
  onCopy: (node: SectionNode) => void;
}

const TocItem: React.FC<TocItemProps> = ({
  node,
  depth,
  currentFilePath,
  activeHeadingId,
  activeItemRef,
  forceExpand,
  settings,
  collapsedTocIds,
  copiedId,
  t,
  onToggleTocNode,
  onSelectHeading,
  onOpenHeadingInNewTab,
  onCopy,
}) => {
  const hasChildren = node.children.length > 0;
  const isTocCollapsed = !forceExpand && collapsedTocIds.has(node.id);
  const isActive = activeHeadingId === node.id;
  const isCopied = copiedId === node.id;

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>) => {
    const payload = buildTocPayload(
      {
        path: currentFilePath,
        heading: node.text,
        slug: node.id,
        level: node.level,
      },
      settings,
    );
    applyDragTransfer(e, payload, `${'#'.repeat(node.level)} ${node.text}`);
  };

  return (
    <div>
      <div
        ref={isActive ? activeItemRef : undefined}
        role="treeitem"
        tabIndex={0}
        aria-expanded={hasChildren ? !isTocCollapsed : undefined}
        aria-current={isActive ? 'location' : undefined}
        draggable
        onDragStart={handleDragStart}
        onKeyDown={(e) => {
          if (handleTreeVerticalNav(e)) return;
          if (e.target !== e.currentTarget) return;
          if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && onOpenHeadingInNewTab) {
            e.preventDefault();
            e.stopPropagation();
            onOpenHeadingInNewTab(node.id);
          } else if ((e.key === 'Enter' || e.key === ' ') && !e.metaKey && !e.ctrlKey && !e.altKey) {
            e.preventDefault();
            e.stopPropagation();
            onSelectHeading(node.id);
          } else if (e.key === 'ArrowRight' && hasChildren) {
            e.preventDefault();
            e.stopPropagation();
            if (isTocCollapsed) {
              onToggleTocNode(node.id);
            } else {
              focusFirstChildTreeItem(e.currentTarget);
            }
          } else if (e.key === 'ArrowLeft') {
            if (hasChildren && !isTocCollapsed && !forceExpand) {
              e.preventDefault();
              e.stopPropagation();
              onToggleTocNode(node.id);
            } else if (focusParentTreeItem(e.currentTarget)) {
              e.preventDefault();
              e.stopPropagation();
            }
          }
        }}
        onMouseDown={(e) => {
          if (e.button === 1) {
            e.preventDefault();
          }
        }}
        onAuxClick={(e) => {
          if (e.button === 1 && onOpenHeadingInNewTab) {
            e.preventDefault();
            e.stopPropagation();
            onOpenHeadingInNewTab(node.id);
          }
        }}
        onClick={(e) => {
          if ((e.metaKey || e.ctrlKey) && onOpenHeadingInNewTab) {
            e.preventDefault();
            onOpenHeadingInNewTab(node.id);
            return;
          }
          onSelectHeading(node.id);
        }}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        title={t('tocItemTitle', { heading: node.text })}
        className={`group flex items-center gap-1 pr-2 py-1.5 rounded-md text-xs cursor-pointer select-none transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-sky-500 ${
          isActive
            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            disabled={forceExpand}
            onMouseDown={(e) => {
              if (e.button === 1) e.stopPropagation();
            }}
            onAuxClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onToggleTocNode(node.id);
            }}
            className="p-0.5 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700/70 text-slate-400 shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-default"
            title={isTocCollapsed ? t('tocExpandSubTitle') : t('tocCollapseSubTitle')}
            aria-label={isTocCollapsed ? t('tocExpandSubTitle') : t('tocCollapseSubTitle')}
          >
            {isTocCollapsed ? (
              <ChevronRight className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        ) : (
          <span className="w-4 shrink-0 flex items-center justify-center text-slate-400/70">
            <Hash className="w-3 h-3" />
          </span>
        )}

        <span className="flex-1 truncate leading-snug">
          {node.text || t('tocUntitled')}
        </span>

        <span className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onMouseDown={(e) => {
              if (e.button === 1) e.stopPropagation();
            }}
            onAuxClick={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              onCopy(node);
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

      {hasChildren && !isTocCollapsed && (
        <div role="group">
          {node.children.map((child) => (
            <TocItem
              key={child.id}
              node={child}
              depth={depth + 1}
              currentFilePath={currentFilePath}
              activeHeadingId={activeHeadingId}
              activeItemRef={activeItemRef}
              forceExpand={forceExpand}
              settings={settings}
              collapsedTocIds={collapsedTocIds}
              copiedId={copiedId}
              t={t}
              onToggleTocNode={onToggleTocNode}
              onSelectHeading={onSelectHeading}
              onOpenHeadingInNewTab={onOpenHeadingInNewTab}
              onCopy={onCopy}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const TocTab: React.FC<TocTabProps> = ({
  sections,
  currentFilePath,
  activeHeadingId,
  settings,
  t,
  onSelectHeading,
  onOpenHeadingInNewTab,
}) => {
  const [collapsedTocIds, setCollapsedTocIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const activeItemRef = useRef<HTMLDivElement | null>(null);
  const filterInputRef = useRef<HTMLInputElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const totalHeadings = useMemo(() => countSections(sections), [sections]);
  const showFilter = totalHeadings >= 8;
  const visibleSections = useMemo(
    () => (showFilter ? filterSectionTree(sections, filterQuery) : sections),
    [sections, filterQuery, showFilter],
  );
  const isFiltering = showFilter && filterQuery.trim().length > 0;

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!activeHeadingId) return;
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeHeadingId]);

  const handleToggleTocNode = (id: string) => {
    setCollapsedTocIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCopy = async (node: SectionNode) => {
    const payload = buildTocPayload(
      {
        path: currentFilePath,
        heading: node.text,
        slug: node.id,
        level: node.level,
      },
      settings,
    );
    const ok = await copyTextToClipboard(payload);
    if (ok) {
      setCopiedId(node.id);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedId((cur) => (cur === node.id ? null : cur));
        copyTimerRef.current = null;
      }, 1400);
    }
  };

  if (sections.length === 0) {
    return (
      <div className="p-4 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
        {t('tocNoHeadings')}
      </div>
    );
  }

  return (
    <div className="p-2 space-y-1.5">
      {showFilter && (
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={filterInputRef}
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                if (filterQuery) {
                  setFilterQuery('');
                } else {
                  e.currentTarget.blur();
                }
              }
            }}
            placeholder={t('tocFilterPlaceholder')}
            aria-label={t('tocFilterPlaceholder')}
            className="w-full pl-7 pr-7 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-200 placeholder-slate-400 focus:outline-none focus:ring-1 focus:ring-sky-500"
          />
          {filterQuery && (
            <button
              type="button"
              onClick={() => {
                setFilterQuery('');
                filterInputRef.current?.focus({ preventScroll: true });
              }}
              title={t('clearSearchTitle')}
              aria-label={t('clearSearchTitle')}
              className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      )}

      {visibleSections.length === 0 ? (
        <div className="px-2 py-3 text-xs text-slate-400 italic">
          {t('tocNoMatches')}
        </div>
      ) : (
        <div role="tree" className="space-y-0.5">
          {visibleSections.map((section) => (
            <TocItem
              key={section.id}
              node={section}
              depth={0}
              currentFilePath={currentFilePath}
              activeHeadingId={activeHeadingId}
              activeItemRef={activeItemRef}
              forceExpand={isFiltering}
              settings={settings}
              collapsedTocIds={collapsedTocIds}
              copiedId={copiedId}
              t={t}
              onToggleTocNode={handleToggleTocNode}
              onSelectHeading={onSelectHeading}
              onOpenHeadingInNewTab={onOpenHeadingInNewTab}
              onCopy={handleCopy}
            />
          ))}
        </div>
      )}
    </div>
  );
};
