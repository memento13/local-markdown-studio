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
import { useModalFocusTrap } from '../utils/modalFocus';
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
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const scale = view.scale;
  const offset = { x: view.x, y: view.y };

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const svgHostRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startedOnBackdrop: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    dragging: false,
    moved: false,
    startedOnBackdrop: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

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
        dims = {
          width: Math.max(1, Math.round(vb.width)),
          height: Math.max(1, Math.round(vb.height)),
        };
      }
    }

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const vpW = canvasRect && canvasRect.width > 0 ? canvasRect.width : window.innerWidth;
    const vpH = canvasRect && canvasRect.height > 0 ? canvasRect.height : window.innerHeight - 48;
    const nextFit = computeFitScale(dims.width, dims.height, vpW, vpH);

    setNaturalSize(dims);
    setView({ scale: nextFit, x: 0, y: 0 });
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

  const handleResetFit = useCallback(() => {
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const vpW = canvasRect && canvasRect.width > 0 ? canvasRect.width : window.innerWidth;
    const vpH = canvasRect && canvasRect.height > 0 ? canvasRect.height : window.innerHeight - 48;
    const liveFit = computeFitScale(naturalSize.width, naturalSize.height, vpW, vpH);
    setView({ scale: liveFit, x: 0, y: 0 });
  }, [naturalSize.height, naturalSize.width]);

  useModalFocusTrap(dialogRef);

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
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      if (e.key === '+' || (!e.shiftKey && e.key === '=')) {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, scale: Math.min(6, +(v.scale * 1.18).toFixed(2)) }));
      } else if (!e.shiftKey && e.key === '-') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, scale: Math.max(0.25, +(v.scale / 1.18).toFixed(2)) }));
      } else if (!e.shiftKey && e.key === '0') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView({ scale: 1, x: 0, y: 0 });
      } else if (!e.shiftKey && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        e.stopImmediatePropagation();
        handleResetFit();
      } else if (!e.shiftKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, x: v.x + 60 }));
      } else if (!e.shiftKey && e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, x: v.x - 60 }));
      } else if (!e.shiftKey && e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, y: v.y + 60 }));
      } else if (!e.shiftKey && e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setView((v) => ({ ...v, y: v.y - 60 }));
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose, contextMenu, setContextMenu, handleResetFit]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - (rect.left + rect.width / 2);
      const cy = e.clientY - (rect.top + rect.height / 2);

      setView((prev) => {
        const nextScale = Math.min(6, Math.max(0.25, +(prev.scale * factor).toFixed(2)));
        if (nextScale === prev.scale) return prev;
        const ratio = nextScale / prev.scale;
        return {
          scale: nextScale,
          x: cx - (cx - prev.x) * ratio,
          y: cy - (cy - prev.y) * ratio,
        };
      });
    };

    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      data-lms-lightbox="true"
      className="fixed inset-0 z-[2147483640] flex flex-col bg-slate-950/85 backdrop-blur-sm outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/95 border-b border-slate-700 text-slate-200 text-xs">
        <div className="flex items-center gap-2 min-w-0 mr-3">
          <span className="font-medium truncate">
            {t('lightboxSubtitle', { title, percent: Math.round(scale * 100) })}
          </span>
          <span className="hidden md:inline font-mono text-[11px] text-slate-400 shrink-0">
            {naturalSize.width}×{naturalSize.height}
          </span>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('diagramContextCopyImage')}
            aria-label={t('diagramContextCopyImage')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('diagramContextCopyImage')}</span>
          </button>
          <button
            type="button"
            onClick={handleSavePng}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('diagramContextSavePng')}
            aria-label={t('diagramContextSavePng')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PNG</span>
          </button>

          <span className="h-4 w-px bg-slate-700 mx-0.5" />

          <button
            type="button"
            disabled={scale <= 0.25}
            onClick={() =>
              setView((v) => ({ ...v, scale: Math.max(0.25, +(v.scale / 1.18).toFixed(2)) }))
            }
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('zoomOutTitle')}
            aria-label={t('zoomOutTitle')}
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={scale >= 6}
            onClick={() =>
              setView((v) => ({ ...v, scale: Math.min(6, +(v.scale * 1.18).toFixed(2)) }))
            }
            className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('zoomInTitle')}
            aria-label={t('zoomInTitle')}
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
            onClick={() => setView({ scale: 1, x: 0, y: 0 })}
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
            aria-label={t('lightboxCloseTitle')}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div
        ref={canvasRef}
        className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
        onClick={() => {
          if (!dragStateRef.current.startedOnBackdrop || dragStateRef.current.moved) {
            dragStateRef.current.moved = false;
            dragStateRef.current.startedOnBackdrop = false;
            return;
          }
          dragStateRef.current.startedOnBackdrop = false;
          if (contextMenu) {
            setContextMenu(null);
          } else {
            onClose();
          }
        }}
        onContextMenu={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const hadContextMenu = Boolean(contextMenu);
          if (hadContextMenu) setContextMenu(null);
          const startedOnBackdrop = e.target === e.currentTarget && !hadContextMenu;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // ignore if pointer capture is unsupported
          }
          dragStateRef.current = {
            dragging: true,
            moved: false,
            startedOnBackdrop,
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
          if (Math.hypot(dx, dy) > 5) {
            dragStateRef.current.moved = true;
          }
          setView((v) => ({
            ...v,
            x: dragStateRef.current.origX + dx,
            y: dragStateRef.current.origY + dy,
          }));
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
        onPointerCancel={(e) => {
          dragStateRef.current.dragging = false;
          dragStateRef.current.moved = false;
          dragStateRef.current.startedOnBackdrop = false;
          try {
            e.currentTarget.releasePointerCapture(e.pointerId);
          } catch {
            // ignore
          }
        }}
      >
        <div
          ref={svgHostRef}
          onDoubleClick={(e) => {
            e.stopPropagation();
            handleResetFit();
          }}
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
    </div>
  );
};
