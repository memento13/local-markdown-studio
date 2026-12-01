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
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState<{ message: string; isError?: boolean } | null>(null);

  const canvasRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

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
    setScale(nextFit);
    setOffset({ x: 0, y: 0 });
  }, []);

  useLayoutEffect(() => {
    setNaturalSize(null);
    setFitScale(1);
    setScale(1);
    setOffset({ x: 0, y: 0 });

    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      applyAutoFit(img.naturalWidth, img.naturalHeight);
    }
  }, [src, applyAutoFit]);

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
  }, [onClose, contextMenu]);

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

  const handleResetFit = useCallback(() => {
    setScale(fitScale);
    setOffset({ x: 0, y: 0 });
  }, [fitScale]);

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
            onClick={handleSaveImage}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
            title={t('imageContextSave')}
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">
              {(fileName.includes('.') ? fileName.split('.').pop() : 'img')?.toUpperCase()}
            </span>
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
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setContextMenu({ x: e.clientX, y: e.clientY });
          }}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
          }}
          className="rounded-xl bg-white dark:bg-slate-900 p-3 shadow-2xl border border-slate-200 dark:border-slate-700"
        >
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
            style={scaledStyle}
            className="block rounded-lg select-none"
          />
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
