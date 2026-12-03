import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, RefreshCw } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import type { SupportedLocale } from '../../shared/types';
import { renderMermaid } from '../parser/mermaidRunner';
import { copyTextToClipboard } from '../utils/pathUtils';
import { DiagramBlockCard } from './DiagramBlockCard';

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
  const [retryNonce, setRetryNonce] = useState(0);
  const [copiedErrorSource, setCopiedErrorSource] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    renderMermaid(id, code, isDark, shadowRoot, locale).then((result) => {
      if (cancelled) return;
      setLoading(false);
      if (result.ok) {
        setError(null);
        setSvg(result.svg);
      } else {
        setSvg(null);
        setError(result.error);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [id, code, isDark, shadowRoot, locale, retryNonce]);

  const handleRetry = () => {
    setError(null);
    setRetryNonce((n) => n + 1);
  };

  const handleCopyErrorSource = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedErrorSource(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedErrorSource(false);
        copyTimerRef.current = null;
      }, 1400);
    }
  };

  if (loading && !svg && !error) {
    return (
      <div
        role="status"
        className="my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400"
      >
        {t('mermaidRendering')}
      </div>
    );
  }

  if (error || !svg) {
    return (
      <div
        role="alert"
        className="my-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 overflow-hidden"
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2 border-b border-red-200 dark:border-red-800/80 bg-red-100/70 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-medium">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span className="truncate">{t('mermaidErrorTitle')}</span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleRetry}
              title={t('explorerRetry')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-300 dark:border-red-700 bg-white/80 dark:bg-slate-900/70 text-[11px] text-red-700 dark:text-red-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-3 h-3" />
              <span>{t('explorerRetry')}</span>
            </button>
            <button
              type="button"
              onClick={handleCopyErrorSource}
              title={t('copy')}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-red-300 dark:border-red-700 bg-white/80 dark:bg-slate-900/70 text-[11px] text-red-700 dark:text-red-200 hover:bg-white dark:hover:bg-slate-800 cursor-pointer shrink-0"
            >
              {copiedErrorSource ? (
                <>
                  <Check className="w-3 h-3 text-emerald-500" />
                  <span>{t('copied')}</span>
                </>
              ) : (
                <>
                  <Copy className="w-3 h-3" />
                  <span>{t('copy')}</span>
                </>
              )}
            </button>
          </div>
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
    <DiagramBlockCard
      languageLabel="MERMAID"
      modalTitle={t('mermaidModalTitle')}
      defaultFileName={id || 'mermaid-diagram'}
      code={code}
      svg={svg}
      isDark={isDark}
      t={t}
    />
  );
};
