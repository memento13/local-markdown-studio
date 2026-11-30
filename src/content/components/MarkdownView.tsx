import React, { useCallback } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { ContentChunk, GroupedDocument, SectionNode } from '../parser/sectionGrouper';
import { copyTextToClipboard } from '../utils/pathUtils';
import { MermaidBlock } from './MermaidBlock';
import { PlantUmlBlock } from './PlantUmlBlock';

interface MarkdownViewProps {
  doc: GroupedDocument;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
  onNavigateAnchor: (targetId: string) => void;
}

const ChunkList: React.FC<{
  chunks: ContentChunk[];
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
}> = ({ chunks, isDark, shadowRoot }) => {
  return (
    <>
      {chunks.map((chunk, idx) =>
        chunk.type === 'mermaid' ? (
          <MermaidBlock
            key={`${chunk.id}-${idx}`}
            id={chunk.id}
            code={chunk.code}
            isDark={isDark}
            shadowRoot={shadowRoot}
          />
        ) : chunk.type === 'plantuml' ? (
          <PlantUmlBlock
            key={`${chunk.id}-${idx}`}
            code={chunk.code}
            isDark={isDark}
          />
        ) : (
          <div
            key={`html-${idx}`}
            dangerouslySetInnerHTML={{ __html: chunk.html }}
          />
        ),
      )}
    </>
  );
};

interface SectionViewProps {
  node: SectionNode;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  collapsedIds: Set<string>;
  onToggleCollapse: (id: string) => void;
}

const SectionView: React.FC<SectionViewProps> = ({
  node,
  isDark,
  shadowRoot,
  collapsedIds,
  onToggleCollapse,
}) => {
  const isCollapsed = collapsedIds.has(node.id);
  const HeadingTag = (`h${Math.min(6, Math.max(1, node.level))}` as unknown) as React.ElementType;

  return (
    <section className="lms-section" data-section-id={node.id}>
      <div className="lms-heading-row">
        <button
          type="button"
          onClick={() => onToggleCollapse(node.id)}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? '섹션 펼치기' : '섹션 접기'}
          className={`lms-heading-fold-btn ${isCollapsed ? 'is-collapsed' : ''}`}
        >
          {isCollapsed ? (
            <ChevronRight className="w-4 h-4" />
          ) : (
            <ChevronDown className="w-4 h-4" />
          )}
        </button>

        <HeadingTag
          id={node.id}
          data-heading-level={node.level}
          className="lms-heading-content"
          dangerouslySetInnerHTML={{ __html: node.headingHtml }}
        />

        {isCollapsed && (
          <button
            type="button"
            onClick={() => onToggleCollapse(node.id)}
            className="shrink-0 inline-flex items-center gap-1 rounded-full border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/60 px-2.5 py-0.5 text-[11px] font-medium text-sky-700 dark:text-sky-300 hover:bg-sky-100 dark:hover:bg-sky-900/70 transition-colors cursor-pointer"
          >
            {node.totalBlockCount}개 블록 숨김
          </button>
        )}
      </div>

      {!isCollapsed && (
        <div className="lms-section-body">
          <ChunkList chunks={node.chunks} isDark={isDark} shadowRoot={shadowRoot} />
          {node.children.map((child) => (
            <SectionView
              key={child.id}
              node={child}
              isDark={isDark}
              shadowRoot={shadowRoot}
              collapsedIds={collapsedIds}
              onToggleCollapse={onToggleCollapse}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export const MarkdownView: React.FC<MarkdownViewProps> = ({
  doc,
  isDark,
  shadowRoot,
  collapsedIds,
  onToggleCollapse,
  onNavigateAnchor,
}) => {
  const handleContainerClick = useCallback(
    async (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;

      const copyBtn = target.closest('.lms-copy-code-btn') as HTMLButtonElement | null;
      if (copyBtn) {
        e.preventDefault();
        const encoded = copyBtn.getAttribute('data-code') || '';
        let decoded = encoded;
        try {
          decoded = decodeURIComponent(encoded);
        } catch {
          // keep raw
        }
        const ok = await copyTextToClipboard(decoded);
        if (ok) {
          const prev = copyBtn.textContent;
          copyBtn.textContent = '복사됨';
          setTimeout(() => {
            copyBtn.textContent = prev || '복사';
          }, 1400);
        }
        return;
      }

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute('href') || '';
        if (href.startsWith('#') && href.length > 1) {
          e.preventDefault();
          const targetId = decodeURIComponent(href.slice(1));
          onNavigateAnchor(targetId);
        }
      }
    },
    [onNavigateAnchor],
  );

  return (
    <article
      onClick={handleContainerClick}
      className="markdown-body max-w-[920px] mx-auto px-10 py-8 pb-24"
    >
      <ChunkList chunks={doc.preamble} isDark={isDark} shadowRoot={shadowRoot} />
      {doc.sections.map((section) => (
        <SectionView
          key={section.id}
          node={section}
          isDark={isDark}
          shadowRoot={shadowRoot}
          collapsedIds={collapsedIds}
          onToggleCollapse={onToggleCollapse}
        />
      ))}
    </article>
  );
};
