import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Check, Maximize2 } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/types';
import { renderMermaid } from '../parser/mermaidRunner';
import { DiagramContextMenu } from './DiagramContextMenu';
import { DiagramLightbox } from './DiagramLightbox';
import { useDiagramActions } from './useDiagramActions';

interface MermaidBlockProps {
  id: string;
  code: string;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
  locale: SupportedLocale;
  t: Translator;
}

export const MermaidBlock: React.FC<MermaidBlockProps> = ({
  id,
  code,
  isDark,
  shadowRoot,
  locale,
  t,
}) => {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const inlineSvgRef = useRef<HTMLDivElement | null>(null);
  const svgInnerHtml = useMemo(() => (svg ? { __html: svg } : undefined), [svg]);

  const getSvgSource = useCallback((): SVGSVGElement | string | null => {
    return inlineSvgRef.current?.querySelector('svg') ?? svg;
  }, [svg]);

  const {
    contextMenu,
    setContextMenu,
    toast,
    handleCopyImage,
    handleSavePng,
    handleSaveSvg,
    handleCopySvg,
  } = useDiagramActions({
    getSvgSource,
    isDark,
    defaultFileName: 'mermaid-diagram',
    t,
  });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    renderMermaid(id, code, isDark, shadowRoot, locale).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) {
        setSvg(result.svg);
      } else {
        setSvg(null);
        setError(result.error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [id, code, isDark, shadowRoot, locale]);

  if (loading) {
    return (
      <div className="my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        {t('mermaidRendering')}
      </div>
    );
  }

  if (error || !svg) {
    return (
      <div className="my-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-red-200 dark:border-red-800/80 bg-red-100/70 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{t('mermaidErrorTitle')}</span>
        </div>
        {error && (
          <div className="px-3 py-2 text-xs text-red-700 dark:text-red-300 font-mono whitespace-pre-wrap border-b border-red-200/70 dark:border-red-800/50">
            {error}
          </div>
        )}
        <pre className="!m-0 !rounded-none !border-0 p-3 text-xs font-mono overflow-x-auto bg-white/80 dark:bg-slate-900/80 text-slate-800 dark:text-slate-200">
          <code>{code}</code>
        </pre>
      </div>
    );
  }

  return (
    <>
      <div className="group relative my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-4 transition-colors">
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          title={t('zoomActionTitle')}
          className="absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity hover:text-sky-600 dark:hover:text-sky-400 shadow-sm cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>{t('zoomAction')}</span>
        </button>

        <div
          ref={inlineSvgRef}
          onClick={() => setModalOpen(true)}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          className="lms-mermaid-svg cursor-zoom-in overflow-x-auto"
          dangerouslySetInnerHTML={svgInnerHtml}
        />
      </div>

      {contextMenu && (
        <DiagramContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          t={t}
          onSavePng={handleSavePng}
          onCopyImage={handleCopyImage}
          onSaveSvg={handleSaveSvg}
          onCopySvg={handleCopySvg}
          onClose={() => setContextMenu(null)}
        />
      )}

      {toast && (
        <div
          className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[2147483647] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full shadow-xl border text-xs font-medium pointer-events-none ${
            toast.isError
              ? 'bg-red-950/95 border-red-700 text-red-200'
              : 'bg-slate-900/95 border-slate-700 text-slate-100'
          }`}
        >
          {toast.isError ? (
            <AlertCircle className="w-3.5 h-3.5 text-red-400 shrink-0" />
          ) : (
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {modalOpen && (
        <DiagramLightbox
          title={t('mermaidModalTitle')}
          svg={svg}
          isDark={isDark}
          defaultFileName="mermaid-diagram"
          t={t}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
};
