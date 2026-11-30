import React, { useEffect, useState } from 'react';
import { AlertTriangle, Maximize2 } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/types';
import { renderMermaid } from '../parser/mermaidRunner';
import { DiagramLightbox } from './DiagramLightbox';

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
          onClick={() => setModalOpen(true)}
          className="lms-mermaid-svg cursor-zoom-in overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>

      {modalOpen && (
        <DiagramLightbox
          title={t('mermaidModalTitle')}
          svg={svg}
          t={t}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
};
