import React, { useEffect, useState } from 'react';
import { Check, ChevronDown, ChevronRight, Copy, GripVertical, Hash } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { ExtensionSettings } from '../../shared/types';
import type { SectionNode } from '../parser/sectionGrouper';
import { applyDragTransfer, buildTocPayload } from '../utils/dragPayload';
import { copyTextToClipboard } from '../utils/pathUtils';

interface TocTabProps {
  sections: SectionNode[];
  collapsedIds: Set<string>;
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  shadowRoot: ShadowRoot | null;
  t: Translator;
  onSelectHeading: (id: string) => void;
  onActiveHeadingChange: (id: string) => void;
}

interface TocItemProps {
  node: SectionNode;
  depth: number;
  currentFilePath: string;
  activeHeadingId: string;
  settings: ExtensionSettings;
  collapsedTocIds: Set<string>;
  copiedId: string | null;
  t: Translator;
  onToggleTocNode: (id: string) => void;
  onSelectHeading: (id: string) => void;
  onCopy: (node: SectionNode) => void;
}

const TocItem: React.FC<TocItemProps> = ({
  node,
  depth,
  currentFilePath,
  activeHeadingId,
  settings,
  collapsedTocIds,
  copiedId,
  t,
  onToggleTocNode,
  onSelectHeading,
  onCopy,
}) => {
  const hasChildren = node.children.length > 0;
  const isTocCollapsed = collapsedTocIds.has(node.id);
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
        draggable
        onDragStart={handleDragStart}
        onClick={() => onSelectHeading(node.id)}
        style={{ paddingLeft: `${8 + depth * 12}px` }}
        title={t('tocItemTitle', { heading: node.text })}
        className={`group flex items-center gap-1 pr-2 py-1.5 rounded-md text-xs cursor-pointer select-none transition-colors ${
          isActive
            ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 font-semibold'
            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800/70'
        }`}
      >
        {hasChildren ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggleTocNode(node.id);
            }}
            className="p-0.5 rounded hover:bg-slate-300/60 dark:hover:bg-slate-700/70 text-slate-400 shrink-0 cursor-pointer"
            title={isTocCollapsed ? t('tocExpandSubTitle') : t('tocCollapseSubTitle')}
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

        <span className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onCopy(node);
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

      {hasChildren && !isTocCollapsed && (
        <div>
          {node.children.map((child) => (
            <TocItem
              key={child.id}
              node={child}
              depth={depth + 1}
              currentFilePath={currentFilePath}
              activeHeadingId={activeHeadingId}
              settings={settings}
              collapsedTocIds={collapsedTocIds}
              copiedId={copiedId}
              t={t}
              onToggleTocNode={onToggleTocNode}
              onSelectHeading={onSelectHeading}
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
  collapsedIds,
  currentFilePath,
  activeHeadingId,
  settings,
  scrollContainerRef,
  shadowRoot,
  t,
  onSelectHeading,
  onActiveHeadingChange,
}) => {
  const [collapsedTocIds, setCollapsedTocIds] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const rootEl = scrollContainerRef.current;
    if (!rootEl || !shadowRoot) return;

    const headings = Array.from(
      rootEl.querySelectorAll<HTMLElement>('.lms-heading-content[id]'),
    );
    if (headings.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute('id');
          if (id) onActiveHeadingChange(id);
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
  }, [sections, collapsedIds, scrollContainerRef, shadowRoot, onActiveHeadingChange]);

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
      setTimeout(() => {
        setCopiedId((cur) => (cur === node.id ? null : cur));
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
    <div className="p-2 space-y-0.5">
      {sections.map((section) => (
        <TocItem
          key={section.id}
          node={section}
          depth={0}
          currentFilePath={currentFilePath}
          activeHeadingId={activeHeadingId}
          settings={settings}
          collapsedTocIds={collapsedTocIds}
          copiedId={copiedId}
          t={t}
          onToggleTocNode={handleToggleTocNode}
          onSelectHeading={onSelectHeading}
          onCopy={handleCopy}
        />
      ))}
    </div>
  );
};
