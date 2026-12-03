import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/types';
import type { ContentChunk, GroupedDocument, SectionNode } from '../parser/sectionGrouper';
import { copyTextToClipboard } from '../utils/pathUtils';
import { ImageLightbox } from './ImageLightbox';
import { MermaidBlock } from './MermaidBlock';
import { PlantUmlBlock } from './PlantUmlBlock';

interface MarkdownViewProps {
  doc: GroupedDocument;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  collapsedIds: Set<string>;
  locale: SupportedLocale;
  maxWidthClass?: string;
  t: Translator;
  onToggleCollapse: (id: string) => void;
  onNavigateAnchor: (targetId: string) => void;
  onScrollToTop?: () => void;
  onOpenHeadingInNewTab?: (headingId: string) => void;
  onCopyHeading?: (node: SectionNode) => Promise<boolean> | boolean;
}

interface NestedPlaceholder {
  kind: 'mermaid' | 'plantuml';
  id: string;
  code: string;
  target: Element;
}

function decodePlaceholderCode(el: Element, attr: string): string {
  const encoded = el.getAttribute(attr) || '';
  try {
    return decodeURIComponent(encoded);
  } catch {
    return encoded;
  }
}

const HtmlChunk: React.FC<{
  html: string;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  locale: SupportedLocale;
  t: Translator;
}> = ({ html, isDark, shadowRoot, locale, t }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [nestedPlaceholders, setNestedPlaceholders] = useState<NestedPlaceholder[]>([]);
  const innerHtml = useMemo(() => ({ __html: html }), [html]);

  useLayoutEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    const found: NestedPlaceholder[] = [];
    root
      .querySelectorAll('.lms-mermaid-placeholder, .lms-plantuml-placeholder')
      .forEach((el, idx) => {
        if (el.classList.contains('lms-mermaid-placeholder')) {
          found.push({
            kind: 'mermaid',
            id: el.getAttribute('data-mermaid-id') || `nested-mermaid-${idx}`,
            code: decodePlaceholderCode(el, 'data-mermaid-code'),
            target: el,
          });
        } else {
          found.push({
            kind: 'plantuml',
            id: el.getAttribute('data-plantuml-id') || `nested-plantuml-${idx}`,
            code: decodePlaceholderCode(el, 'data-plantuml-code'),
            target: el,
          });
        }
      });

    setNestedPlaceholders((prev) => (prev.length === 0 && found.length === 0 ? prev : found));
  }, [html]);

  return (
    <>
      <div ref={containerRef} dangerouslySetInnerHTML={innerHtml} />
      {nestedPlaceholders.map((item) =>
        createPortal(
          item.kind === 'mermaid' ? (
            <MermaidBlock
              id={item.id}
              code={item.code}
              isDark={isDark}
              shadowRoot={shadowRoot}
              locale={locale}
              t={t}
            />
          ) : (
            <PlantUmlBlock
              id={item.id}
              code={item.code}
              isDark={isDark}
              locale={locale}
              t={t}
            />
          ),
          item.target,
          item.id,
        ),
      )}
    </>
  );
};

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
            id={chunk.id}
            code={chunk.code}
            isDark={isDark}
            locale={locale}
            t={t}
          />
        ) : (
          <HtmlChunk
            key={`html-${idx}`}
            html={chunk.html}
            isDark={isDark}
            shadowRoot={shadowRoot}
            locale={locale}
            t={t}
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
  onCopyHeading?: (node: SectionNode) => Promise<boolean> | boolean;
}

const SectionView: React.FC<SectionViewProps> = ({
  node,
  isDark,
  shadowRoot,
  collapsedIds,
  locale,
  t,
  onToggleCollapse,
  onCopyHeading,
}) => {
  const isCollapsed = collapsedIds.has(node.id);
  const [copiedHeading, setCopiedHeading] = useState(false);
  const copyHeadingTimerRef = useRef<number | null>(null);
  const HeadingTag = (`h${Math.min(6, Math.max(1, node.level))}` as unknown) as React.ElementType;

  useEffect(() => {
    return () => {
      if (copyHeadingTimerRef.current !== null) {
        window.clearTimeout(copyHeadingTimerRef.current);
      }
    };
  }, []);

  const handleCopyHeadingClick = async () => {
    if (!onCopyHeading) return;
    const ok = await onCopyHeading(node);
    if (ok) {
      setCopiedHeading(true);
      if (copyHeadingTimerRef.current !== null) {
        window.clearTimeout(copyHeadingTimerRef.current);
      }
      copyHeadingTimerRef.current = window.setTimeout(() => {
        setCopiedHeading(false);
        copyHeadingTimerRef.current = null;
      }, 1400);
    }
  };

  return (
    <section className="lms-section" data-section-id={node.id}>
      <div className="lms-heading-row">
        <button
          type="button"
          onClick={() => onToggleCollapse(node.id)}
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? t('expandSectionTitle') : t('collapseSectionTitle')}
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

        {onCopyHeading && (
          <button
            type="button"
            onClick={handleCopyHeadingClick}
            title={t('copyTerminalFormatTitle')}
            aria-label={t('copyTerminalFormatTitle')}
            className={`lms-heading-copy-btn lms-no-print shrink-0 p-1 rounded hover:bg-slate-200/70 dark:hover:bg-slate-800 text-slate-400 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer ${
              copiedHeading ? 'is-copied' : ''
            }`}
          >
            {copiedHeading ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>
        )}

        {isCollapsed && node.totalBlockCount > 0 && (
          <button
            type="button"
            onClick={() => onToggleCollapse(node.id)}
            aria-label={`${t('expandSectionTitle')} — ${t('collapsedBlocksLabel', { count: node.totalBlockCount })}`}
            title={t('expandSectionTitle')}
            className="lms-collapsed-badge shrink-0 px-2 py-0.5 rounded-full text-[11px] font-mono bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 hover:border-sky-400 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer transition-colors"
          >
            {t('collapsedBlocksLabel', { count: node.totalBlockCount })}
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
              onCopyHeading={onCopyHeading}
            />
          ))}
        </div>
      )}
    </section>
  );
};

export const MarkdownView: React.FC<MarkdownViewProps> = React.memo(({
  doc,
  isDark,
  shadowRoot,
  collapsedIds,
  locale,
  maxWidthClass = 'max-w-[1280px]',
  t,
  onToggleCollapse,
  onNavigateAnchor,
  onScrollToTop,
  onOpenHeadingInNewTab,
  onCopyHeading,
}) => {
  const [lightboxImage, setLightboxImage] = useState<{ src: string; alt: string } | null>(null);
  const copyTimersRef = useRef<WeakMap<HTMLButtonElement, number>>(new WeakMap());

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
          const prevTimer = copyTimersRef.current.get(copyBtn);
          if (prevTimer !== undefined) {
            window.clearTimeout(prevTimer);
          }
          const timer = window.setTimeout(() => {
            if (copyBtn.isConnected) {
              copyBtn.textContent = t('copy');
            }
            copyTimersRef.current.delete(copyBtn);
          }, 1400);
          copyTimersRef.current.set(copyBtn, timer);
        }
        return;
      }

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute('href') || '';
        if (href === '#') {
          e.preventDefault();
          onScrollToTop?.();
          return;
        }
        if (href.startsWith('#') && href.length > 1) {
          e.preventDefault();
          const rawId = href.slice(1);
          let targetId = rawId;
          try {
            targetId = decodeURIComponent(rawId);
          } catch {
            // keep raw fragment
          }
          if ((e.metaKey || e.ctrlKey) && onOpenHeadingInNewTab) {
            onOpenHeadingInNewTab(targetId);
            return;
          }
          onNavigateAnchor(targetId);
          return;
        }
        const hashIdx = href.indexOf('#');
        if (
          hashIdx >= 0 &&
          !e.metaKey &&
          !e.ctrlKey &&
          !e.shiftKey &&
          !e.altKey &&
          typeof window !== 'undefined' &&
          href.slice(0, hashIdx) === window.location.href.split('#')[0]
        ) {
          e.preventDefault();
          const rawId = href.slice(hashIdx + 1);
          if (!rawId) {
            onScrollToTop?.();
            return;
          }
          let targetId = rawId;
          try {
            targetId = decodeURIComponent(rawId);
          } catch {
            // keep raw fragment
          }
          onNavigateAnchor(targetId);
        }
        return;
      }

      const img = target.closest('img') as HTMLImageElement | null;
      if (
        img &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.shiftKey &&
        !e.altKey &&
        !img.closest('.lms-mermaid-placeholder, .lms-plantuml-placeholder')
      ) {
        const src = img.currentSrc || img.src;
        if (src) {
          e.preventDefault();
          setLightboxImage({ src, alt: img.alt || '' });
        }
      }
    },
    [onNavigateAnchor, onOpenHeadingInNewTab, onScrollToTop, t],
  );

  const isEmptyDocument =
    doc.preamble.length === 0 && doc.sections.length === 0 && doc.footer.length === 0;

  return (
    <div className={`w-full mx-auto px-10 sm:px-14 py-8 pb-24 ${maxWidthClass}`}>
      <article onClick={handleContainerClick} className="markdown-body">
        {isEmptyDocument ? (
          <p className="text-sm text-slate-400 dark:text-slate-500 italic">
            {t('emptyDocumentMessage')}
          </p>
        ) : (
          <>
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
                onCopyHeading={onCopyHeading}
              />
            ))}
            {doc.footer.length > 0 && (
              <ChunkList
                chunks={doc.footer}
                isDark={isDark}
                shadowRoot={shadowRoot}
                locale={locale}
                t={t}
              />
            )}
          </>
        )}
      </article>

      {lightboxImage && (
        <ImageLightbox
          src={lightboxImage.src}
          alt={lightboxImage.alt}
          t={t}
          onClose={() => setLightboxImage(null)}
        />
      )}
    </div>
  );
});
