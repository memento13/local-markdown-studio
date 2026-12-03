import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Check, Code2, Copy, Maximize2 } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import { copyTextToClipboard } from '../utils/pathUtils';
import { DiagramContextMenu } from './DiagramContextMenu';
import { DiagramLightbox } from './DiagramLightbox';
import { useDiagramActions } from './useDiagramActions';

interface DiagramBlockCardProps {
  languageLabel: string;
  modalTitle: string;
  defaultFileName: string;
  code: string;
  svg: string;
  isDark: boolean;
  t: Translator;
}

export const DiagramBlockCard: React.FC<DiagramBlockCardProps> = ({
  languageLabel,
  modalTitle,
  defaultFileName,
  code,
  svg,
  isDark,
  t,
}) => {
  const [showSource, setShowSource] = useState(false);
  const [copiedSource, setCopiedSource] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const inlineSvgRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const suppressNextClickRef = useRef(false);
  const svgInnerHtml = useMemo(() => ({ __html: svg }), [svg]);

  const getSvgSource = useCallback((): SVGSVGElement | string | null => {
    return inlineSvgRef.current?.querySelector('svg') ?? svg;
  }, [svg]);

  const {
    contextMenu,
    setContextMenu,
    toast,
    showToast,
    handleCopyImage,
    handleSavePng,
    handleSaveSvg,
    handleCopySvg,
  } = useDiagramActions({
    getSvgSource,
    isDark,
    defaultFileName,
    t,
  });

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopySource = async () => {
    const ok = await copyTextToClipboard(code);
    if (ok) {
      setCopiedSource(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setCopiedSource(false);
        copyTimerRef.current = null;
      }, 1400);
    } else {
      showToast(t('diagramActionFailed'), true);
    }
  };

  return (
    <>
      {showSource ? (
        <div className="my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#161b22] overflow-hidden">
          <div className="lms-no-print flex items-center justify-between px-3 py-2 border-b border-slate-200 dark:border-slate-700/80 bg-slate-100/80 dark:bg-[#1f242c] text-xs">
            <span className="font-mono font-semibold tracking-wider text-slate-600 dark:text-slate-300">
              {languageLabel}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleCopySource}
                title={t('copy')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                {copiedSource ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                    <span className="text-emerald-600 dark:text-emerald-400">{t('copied')}</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>{t('copy')}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setShowSource(false)}
                title={t('diagramShowDiagramTitle')}
                aria-label={t('diagramShowDiagramTitle')}
                aria-pressed={true}
                className="inline-flex items-center justify-center px-2 py-1 rounded-md border border-sky-500 bg-sky-500/15 text-sky-700 dark:text-sky-300 cursor-pointer transition-colors"
              >
                <Code2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setModalOpen(true)}
                title={t('zoomActionTitle')}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>{t('zoomAction')}</span>
              </button>
            </div>
          </div>

          <pre
            style={{ fontSize: 'calc(13.5px * var(--lms-font-scale, 1))' }}
            className="!m-0 !rounded-none !border-0 p-4 font-mono overflow-x-auto bg-white dark:bg-[#0d1117] text-slate-800 dark:text-slate-200 leading-relaxed"
          >
            <code>{code}</code>
          </pre>
        </div>
      ) : (
        <div className="group relative my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/70 p-4 transition-colors">
          <div className="lms-no-print absolute right-2.5 top-2.5 z-10 flex items-center gap-1.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
            <button
              type="button"
              onClick={() => setShowSource(true)}
              title={t('diagramShowSourceTitle')}
              aria-label={t('diagramShowSourceTitle')}
              aria-pressed={false}
              className="inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 shadow-sm cursor-pointer"
            >
              <Code2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={() => setModalOpen(true)}
              title={t('zoomActionTitle')}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-sky-600 dark:hover:text-sky-400 shadow-sm cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>{t('zoomAction')}</span>
            </button>
          </div>

          <div
            ref={inlineSvgRef}
            onPointerDown={() => {
              suppressNextClickRef.current = Boolean(contextMenu);
            }}
            onClick={(e) => {
              if (suppressNextClickRef.current) {
                suppressNextClickRef.current = false;
                return;
              }
              if ((e.target as Element | null)?.closest('a')) return;
              const sel = window.getSelection();
              if (sel && sel.toString().trim().length > 0) return;
              setModalOpen(true);
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setContextMenu({ x: e.clientX, y: e.clientY });
            }}
            className="lms-mermaid-svg cursor-zoom-in overflow-x-auto"
            dangerouslySetInnerHTML={svgInnerHtml}
          />
        </div>
      )}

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
          role={toast.isError ? 'alert' : 'status'}
          aria-live="polite"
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
          title={modalTitle}
          svg={svg}
          isDark={isDark}
          defaultFileName={defaultFileName}
          t={t}
          onClose={() => setModalOpen(false)}
        />
      )}
    </>
  );
};
