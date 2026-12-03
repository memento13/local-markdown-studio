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
import {
  computeFitScale,
  copyImageUrlToClipboard,
  extractImageFileName,
  saveImageUrlAsFile,
} from '../utils/diagramExport';
import { useModalFocusTrap } from '../utils/modalFocus';
import { DiagramContextMenu } from './DiagramContextMenu';

interface ImageLightboxProps {
  src: string;
  alt: string;
  t: Translator;
  onClose: () => void;
}

export const ImageLightbox: React.FC<ImageLightboxProps> = ({
  src,
  alt,
  t,
  onClose,
}) => {
  const fileName = useMemo(() => extractImageFileName(src), [src]);
  const title = useMemo(
    () => alt.trim() || fileName || t('imageModalTitle'),
    [alt, fileName, t],
  );

  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [fitScale, setFitScale] = useState(1);
  const [view, setView] = useState({ scale: 1, x: 0, y: 0 });
  const scale = view.scale;
  const offset = { x: view.x, y: view.y };
  const [loadError, setLoadError] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const dialogRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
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

  const showToast = useCallback((message: string, isError = false) => {
    setToast({ message, isError });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const applyAutoFit = useCallback((natW: number, natH: number) => {
    if (natW <= 0 || natH <= 0) return;
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const vpW = canvasRect && canvasRect.width > 0 ? canvasRect.width : window.innerWidth;
    const vpH = canvasRect && canvasRect.height > 0 ? canvasRect.height : window.innerHeight - 48;
    const nextFit = computeFitScale(natW, natH, vpW, vpH);
    setNaturalSize({ width: natW, height: natH });
    setFitScale(nextFit);
    setView({ scale: nextFit, x: 0, y: 0 });
    setLoadError(false);
  }, []);

  useLayoutEffect(() => {
    setNaturalSize(null);
    setFitScale(1);
    setView({ scale: 1, x: 0, y: 0 });
    setLoadError(false);

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      applyAutoFit(img.naturalWidth, img.naturalHeight);
    }
  }, [src, applyAutoFit]);

  const handleResetFit = useCallback(() => {
    if (!naturalSize) {
      setView({ scale: fitScale, x: 0, y: 0 });
      return;
    }
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    const vpW = canvasRect && canvasRect.width > 0 ? canvasRect.width : window.innerWidth;
    const vpH = canvasRect && canvasRect.height > 0 ? canvasRect.height : window.innerHeight - 48;
    const liveFit = computeFitScale(naturalSize.width, naturalSize.height, vpW, vpH);
    setFitScale(liveFit);
    setView({ scale: liveFit, x: 0, y: 0 });
  }, [fitScale, naturalSize]);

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

      if (loadError) return;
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
  }, [onClose, contextMenu, handleResetFit, loadError]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (loadError) return;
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
  }, [loadError]);

  const handleCopyImage = useCallback(async () => {
    try {
      const ok = await copyImageUrlToClipboard(src, imgRef.current);
      showToast(ok ? t('diagramImageCopied') : t('diagramActionFailed'), !ok);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [src, showToast, t]);

  const handleSaveImage = useCallback(async () => {
    try {
      const res = await saveImageUrlAsFile(src, fileName);
      if (res === 'saved') showToast(t('diagramImageSaved'));
      else if (res === 'error') showToast(t('diagramActionFailed'), true);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [src, fileName, showToast, t]);

  const rawExt = fileName.includes('.') ? fileName.split('.').pop()?.trim() : '';
  const saveExtBadge =
    rawExt && /^[a-z0-9]{1,5}$/i.test(rawExt) ? rawExt.toUpperCase() : 'IMG';

  const scaledStyle: React.CSSProperties = naturalSize
    ? {
        width: `${Math.max(1, Math.round(naturalSize.width * scale))}px`,
        height: `${Math.max(1, Math.round(naturalSize.height * scale))}px`,
        maxWidth: 'none',
      }
    : {
        maxWidth: '86vw',
        maxHeight: '82vh',
      };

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
          {naturalSize && (
            <span className="hidden md:inline font-mono text-[11px] text-slate-400 shrink-0">
              {naturalSize.width}×{naturalSize.height}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={loadError}
            onClick={handleCopyImage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('diagramContextCopyImage')}
            aria-label={t('diagramContextCopyImage')}
          >
            <Copy className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t('diagramContextCopyImage')}</span>
          </button>
          <button
            type="button"
            disabled={loadError}
            onClick={handleSaveImage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('imageContextSave')}
            aria-label={t('imageContextSave')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{saveExtBadge}</span>
          </button>

          <span className="h-4 w-px bg-slate-700 mx-0.5" />

          <button
            type="button"
            disabled={loadError || scale <= 0.25}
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
            disabled={loadError || scale >= 6}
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
            disabled={loadError}
            onClick={handleResetFit}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            title={t('diagramFitTitle')}
          >
            <Maximize className="w-3.5 h-3.5" />
            <span>{t('diagramFitLabel')}</span>
          </button>
          <button
            type="button"
            disabled={loadError}
            onClick={() => setView({ scale: 1, x: 0, y: 0 })}
            className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer font-mono text-[11px] disabled:opacity-40 disabled:cursor-not-allowed"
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
        className={`flex-1 overflow-hidden flex items-center justify-center select-none ${
          loadError ? 'cursor-default' : 'cursor-grab active:cursor-grabbing'
        }`}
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
          if (loadError) return;
          setContextMenu({ x: e.clientX, y: e.clientY });
        }}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          const hadContextMenu = Boolean(contextMenu);
          if (hadContextMenu) setContextMenu(null);
          const startedOnBackdrop = e.target === e.currentTarget && !hadContextMenu;
          if (!loadError) {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // ignore if pointer capture is unsupported
            }
          }
          dragStateRef.current = {
            dragging: !loadError,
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
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (loadError) return;
            handleResetFit();
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            if (loadError) return;
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          }}
          className="rounded-xl bg-white dark:bg-slate-900 p-3 shadow-2xl border border-slate-200 dark:border-slate-700"
        >
          {loadError ? (
            <div className="flex items-center gap-2 px-6 py-8 text-xs text-red-500 dark:text-red-400">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{t('imageLoadError')}</span>
            </div>
          ) : (
            <img
              ref={imgRef}
              src={src}
              alt={alt}
              draggable={false}
              onLoad={(e) => {
                const img = e.currentTarget;
                if (img.naturalWidth > 0 && img.naturalHeight > 0) {
                  applyAutoFit(img.naturalWidth, img.naturalHeight);
                }
              }}
              onError={() => setLoadError(true)}
              style={scaledStyle}
              className="block rounded-lg select-none"
            />
          )}
        </div>
      </div>

      {contextMenu && (
        <DiagramContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          t={t}
          saveLabel={t('imageContextSave')}
          onSavePng={handleSaveImage}
          onCopyImage={handleCopyImage}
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
