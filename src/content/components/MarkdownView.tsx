import React, { useCallback } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/types';
import type { ContentChunk, GroupedDocument, SectionNode } from '../parser/sectionGrouper';
import { copyTextToClipboard } from '../utils/pathUtils';
import { MermaidBlock } from './MermaidBlock';
import { PlantUmlBlock } from './PlantUmlBlock';

interface MarkdownViewProps {
  doc: GroupedDocument;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  collapsedIds: Set<string>;
  locale: SupportedLocale;
  t: Translator;
  onToggleCollapse: (id: string) => void;
  onNavigateAnchor: (targetId: string) => void;
}

const ChunkList: React.FC<{
  chunks: ContentChunk[];
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  locale: SupportedLocale;
  t: Translator;
}> = ({ chunks, isDark, shadowRoot, locale, t }) => {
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
            locale={locale}
            t={t}
          />
        ) : chunk.type === 'plantuml' ? (
          <PlantUmlBlock
            key={`${chunk.id}-${idx}`}
            code={chunk.code}
            isDark={isDark}
            locale={locale}
            t={t}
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
  locale: SupportedLocale;
  t: Translator;
  onToggleCollapse: (id: string) => void;
}

const SectionView: React.FC<SectionViewProps> = ({
  node,
  isDark,
  shadowRoot,
  collapsedIds,
  locale,
  t,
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
          title={isCollapsed ? t('expandSectionTitle') : t('collapseSectionTitle')}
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
            {t('hiddenBlocksBadge', { count: node.totalBlockCount })}
          </button>
        )}
      </div>

      {!isCollapsed && (
        <div className="lms-section-body">
          <ChunkList
            chunks={node.chunks}
            isDark={isDark}
            shadowRoot={shadowRoot}
            locale={locale}
            t={t}
          />
          {node.children.map((child) => (
            <SectionView
              key={child.id}
              node={child}
              isDark={isDark}
              shadowRoot={shadowRoot}
              collapsedIds={collapsedIds}
              locale={locale}
              t={t}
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
  locale,
  t,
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
          copyBtn.textContent = t('copied');
          setTimeout(() => {
            copyBtn.textContent = t('copy');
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
    [onNavigateAnchor, t],
  );

  return (
    <article
      onClick={handleContainerClick}
      className="markdown-body max-w-[920px] mx-auto px-10 py-8 pb-24"
    >
      <ChunkList
        chunks={doc.preamble}
        isDark={isDark}
        shadowRoot={shadowRoot}
        locale={locale}
        t={t}
      />
      {doc.sections.map((section) => (
        <SectionView
          key={section.id}
          node={section}
          isDark={isDark}
          shadowRoot={shadowRoot}
          collapsedIds={collapsedIds}
          locale={locale}
          t={t}
          onToggleCollapse={onToggleCollapse}
        />
      ))}
    </article>
  );
};
