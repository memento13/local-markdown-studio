import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Code2, Copy, Download, FileDown } from 'lucide-react';
import type { Translator } from '../../shared/i18n';

interface DiagramContextMenuProps {
  x: number;
  y: number;
  t: Translator;
  saveLabel?: string;
  onSavePng: () => void;
  onCopyImage: () => void;
  onSaveSvg?: () => void;
  onCopySvg?: () => void;
  onClose: () => void;
}

export const DiagramContextMenu: React.FC<DiagramContextMenuProps> = ({
  x,
  y,
  t,
  saveLabel,
  onSavePng,
  onCopyImage,
  onSaveSvg,
  onCopySvg,
  onClose,
}) => {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = menuRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxLeft = Math.max(8, window.innerWidth - rect.width - 8);
    const maxTop = Math.max(8, window.innerHeight - rect.height - 8);
    setPos({
      left: Math.min(Math.max(8, x), maxLeft),
      top: Math.min(Math.max(8, y), maxTop),
    });
  }, [x, y]);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const el = menuRef.current;
      if (!el) return;
      const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
      if (path.includes(el)) return;
      onClose();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    const onWindowClose = () => onClose();

    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('blur', onWindowClose);
    window.addEventListener('resize', onWindowClose);

    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('blur', onWindowClose);
      window.removeEventListener('resize', onWindowClose);
    };
  }, [onClose]);

  return (
    <div
      ref={menuRef}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
      style={{ left: `${pos.left}px`, top: `${pos.top}px` }}
      className="fixed z-[2147483647] min-w-[220px] py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-2xl text-xs text-slate-700 dark:text-slate-200 select-none"
    >
      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onSavePng();
        }}
        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer transition-colors"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{saveLabel ?? t('diagramContextSavePng')}</span>
      </button>

      <button
        type="button"
        role="menuitem"
        onClick={() => {
          onClose();
          onCopyImage();
        }}
        className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer transition-colors"
      >
        <Copy className="w-3.5 h-3.5 shrink-0" />
        <span>{t('diagramContextCopyImage')}</span>
      </button>

      {(onSaveSvg || onCopySvg) && (
        <>
          <div className="my-1 border-t border-slate-200 dark:border-slate-700/80" />

          {onSaveSvg && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onSaveSvg();
              }}
              className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer transition-colors"
            >
              <FileDown className="w-3.5 h-3.5 shrink-0" />
              <span>{t('diagramContextSaveSvg')}</span>
            </button>
          )}

          {onCopySvg && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                onCopySvg();
              }}
              className="w-full px-3 py-1.5 flex items-center gap-2.5 text-left hover:bg-sky-500/10 hover:text-sky-700 dark:hover:text-sky-300 cursor-pointer transition-colors"
            >
              <Code2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t('diagramContextCopySvg')}</span>
            </button>
          )}
        </>
      )}
    </div>
  );
};
