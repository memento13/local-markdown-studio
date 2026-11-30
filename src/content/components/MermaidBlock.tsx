import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Maximize2, Minus, Plus, RotateCcw, X } from 'lucide-react';
import { renderMermaid } from '../parser/mermaidRunner';

interface MermaidBlockProps {
  id: string;
  code: string;
  isDark: boolean;
  shadowRoot: ShadowRoot | null;
}

export const MermaidBlock: React.FC<MermaidBlockProps> = ({
  id,
  code,
  isDark,
  shadowRoot,
}) => {
  const [svg, setSvg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    renderMermaid(id, code, isDark, shadowRoot).then((result) => {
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
  }, [id, code, isDark, shadowRoot]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModalOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen]);

  const openModal = () => {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setModalOpen(true);
  };

  if (loading) {
    return (
      <div className="my-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
        Mermaid 다이어그램 렌더링 중...
      </div>
    );
  }

  if (error || !svg) {
    return (
      <div className="my-4 rounded-lg border border-red-300 dark:border-red-800 bg-red-50/80 dark:bg-red-950/30 overflow-hidden">
        <div className="flex items-center gap-2 px-3 py-2 border-b border-red-200 dark:border-red-800/80 bg-red-100/70 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-medium">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>Mermaid 렌더링 오류 (원본 폴백)</span>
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
          onClick={openModal}
          title="확대 및 이동 보기"
          className="absolute right-2.5 top-2.5 z-10 inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 px-2 py-1 text-xs font-medium text-slate-600 dark:text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity hover:text-sky-600 dark:hover:text-sky-400 shadow-sm cursor-pointer"
        >
          <Maximize2 className="w-3.5 h-3.5" />
          <span>확대</span>
        </button>

        <div
          onClick={openModal}
          className="lms-mermaid-svg cursor-zoom-in overflow-x-auto"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      </div>

      {modalOpen && (
        <div
          className="fixed inset-0 z-[2147483640] flex flex-col bg-slate-950/80 backdrop-blur-sm"
          onClick={(e) => {
            if (e.target === e.currentTarget) setModalOpen(false);
          }}
        >
          <div className="flex items-center justify-between px-4 py-2.5 bg-slate-900/95 border-b border-slate-700 text-slate-200 text-xs">
            <span className="font-medium">
              Mermaid 다이어그램 ({Math.round(scale * 100)}%) — 드래그하여 이동, 휠로 확대/축소
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setScale((s) => Math.max(0.25, +(s - 0.2).toFixed(2)))}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
                title="축소"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setScale((s) => Math.min(5, +(s + 0.2).toFixed(2)))}
                className="p-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
                title="확대"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setScale(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 cursor-pointer"
                title="초기화 (100%)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>100%</span>
              </button>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="ml-2 p-1.5 rounded bg-slate-800 hover:bg-red-900/70 border border-slate-700 cursor-pointer"
                title="닫기 (Esc)"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div
            className="flex-1 overflow-hidden flex items-center justify-center cursor-grab active:cursor-grabbing select-none"
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.15 : -0.15;
              setScale((s) => Math.min(5, Math.max(0.25, +(s + delta).toFixed(2))));
            }}
            onPointerDown={(e) => {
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
              dragStateRef.current.dragging = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
          >
            <div
              style={{
                transform: `translate(${offset.x}px, ${offset.y}px) scale(${scale})`,
                transformOrigin: 'center center',
              }}
              className="lms-mermaid-svg rounded-xl bg-white dark:bg-slate-900 p-6 shadow-2xl border border-slate-200 dark:border-slate-700"
              dangerouslySetInnerHTML={{ __html: svg }}
            />
          </div>
        </div>
      )}
    </>
  );
};
