import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Maximize,
  Minus,
  Plus,
  X,
} from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import { computeFitScale, extractSvgDimensions } from '../utils/diagramExport';
import { DiagramContextMenu } from './DiagramContextMenu';
import { useDiagramActions } from './useDiagramActions';

interface DiagramLightboxProps {
  title: string;
  svg: string;
  isDark: boolean;
  defaultFileName?: string;
  t: Translator;
  onClose: () => void;
}

export const DiagramLightbox: React.FC<DiagramLightboxProps> = ({
  title,
  svg,
  isDark,
  defaultFileName = 'diagram',
  t,
  onClose,
}) => {
  const initialDims = useMemo(() => extractSvgDimensions(svg), [svg]);
  const [naturalSize, setNaturalSize] = useState(initialDims);
  const [fitScale, setFitScale] = useState(1);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const svgHostRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  const svgInnerHtml = useMemo(() => ({ __html: svg }), [svg]);

  const getSvgSource = useCallback((): SVGSVGElement | string => {
    return svgHostRef.current?.querySelector('svg') ?? svg;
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
    defaultFileName,
    t,
  });

  // Measure natural SVG dimensions and auto-fit to viewport when opened or svg changes
  useLayoutEffect(() => {
    let dims = extractSvgDimensions(svg);
    const svgEl = svgHostRef.current?.querySelector('svg');
    if (svgEl) {
      const vb = svgEl.viewBox?.baseVal;
      if (vb && vb.width > 0 && vb.height > 0) {
        dims = { width: Math.round(vb.width), height: Math.round(vb.height) };
      }
    }

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const vpW = canvasRect && canvasRect.width > 0 ? canvasRect.width : window.innerWidth;
    const vpH = canvasRect && canvasRect.height > 0 ? canvasRect.height : window.innerHeight - 48;
    const nextFit = computeFitScale(dims.width, dims.height, vpW, vpH);

    setNaturalSize(dims);
    setFitScale(nextFit);
    setScale(nextFit);
    setOffset({ x: 0, y: 0 });
  }, [svg]);

  // Apply crisp vector pixel dimensions directly on the <svg> element
  useLayoutEffect(() => {
    const svgEl = svgHostRef.current?.querySelector('svg');
    if (!svgEl) return;

    if (!svgEl.getAttribute('viewBox')) {
      svgEl.setAttribute('viewBox', `0 0 ${naturalSize.width} ${naturalSize.height}`);
    }

    const w = Math.max(1, Math.round(naturalSize.width * scale));
    const h = Math.max(1, Math.round(naturalSize.height * scale));
    svgEl.setAttribute('width', String(w));
    svgEl.setAttribute('height', String(h));
    svgEl.style.width = `${w}px`;
    svgEl.style.height = `${h}px`;
    svgEl.style.maxWidth = 'none';
  }, [svg, naturalSize, scale]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (contextMenu) {
          setContextMenu(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose, contextMenu, setContextMenu]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      setScale((s) => Math.min(6, Math.max(0.25, +(s * factor).toFixed(2))));
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  const handleResetFit = useCallback(() => {
    setScale(fitScale);
    setOffset({ x: 0, y: 0 });
  }, [fitScale]);

  return (
    <div
      data-lms-lightbox="true"
      className="fixed inset-0 z-[2147483640] flex flex-col bg-slate-950/85 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/95 border-b border-slate-700 text-slate-200 text-xs">
        <span className="font-medium truncate mr-3">
          {t('lightboxSubtitle', { title, percent: Math.round(scale * 100) })}
        </span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('diagramContextCopyImage')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('diagramContextCopyImage')}</span>
          </button>
          <button
            type="button"
            onClick={handleSavePng}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('diagramContextSavePng')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>

          <span className="h-4 w-px bg-slate-700 mx-0.5" />

          <button
            type="button"
            onClick={() => setScale((s) => Math.max(0.25, +(s / 1.18).toFixed(2)))}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('zoomOutTitle')}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setScale((s) => Math.min(6, +(s * 1.18).toFixed(2)))}
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('zoomInTitle')}
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleResetFit}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('diagramFitTitle')}
          >
            <Maximize className="w-3.5 h-3.5" />
            <span>{t('diagramFitLabel')}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setScale(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer font-mono text-[11px]"
            title={t('zoomResetTitle')}
          >
            100%
          </button>
          <button
            type="button"
            onClick={onClose}
            className="ml-1.5 p-1.5 rounded bg-slate-800 hover:bg-red-900/70 border border-slate-700 cursor-pointer"
            title={t('lightboxCloseTitle')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={canvasRef}
        className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
        onDoubleClick={handleResetFit}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          if (contextMenu) setContextMenu(null);
          e.currentTarget.setPointerCapture(e.pointerId);
          dragStateRef.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: offset.x,
            origY: offset.y,
          };
        }}
        onPointerMove={(e) => {
          if (!dragStateRef.current.dragging) return;
          const dx = e.clientX - dragStateRef.current.startX;
          const dy = e.clientY - dragStateRef.current.startY;
          setOffset({
            x: dragStateRef.current.origX + dx,
            y: dragStateRef.current.origY + dy,
          });
        }}
        onPointerUp={(e) => {
          if (!dragStateRef.current.dragging) return;
          dragStateRef.current.dragging = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
      >
        <div
          ref={svgHostRef}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          }}
          className="lms-lightbox-svg rounded-xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-700"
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
    </div>
  );
};
