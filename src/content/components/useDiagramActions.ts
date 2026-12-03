import { useCallback, useEffect, useRef, useState } from 'react';
import type { Translator } from '../../shared/i18n';
import {
  buildDiagramFilename,
  buildStandaloneSvgMarkup,
  copyDiagramPngToClipboard,
  renderSvgToPngBlob,
  saveBlobAsFile,
} from '../utils/diagramExport';
import { copyTextToClipboard } from '../utils/pathUtils';

export interface DiagramToastState {
  message: string;
  isError?: boolean;
}

export function useDiagramActions({
  getSvgSource,
  isDark,
  defaultFileName,
  t,
}: {
  getSvgSource: () => SVGSVGElement | string | null;
  isDark: boolean;
  defaultFileName: string;
  t: Translator;
}) {
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [toast, setToast] = useState<DiagramToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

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

  const handleCopyImage = useCallback(async () => {
    const source = getSvgSource();
    if (!source) return;
    try {
      const pngPromise = renderSvgToPngBlob(source, { isDark });
      const ok = await copyDiagramPngToClipboard(pngPromise);
      showToast(ok ? t('diagramImageCopied') : t('diagramActionFailed'), !ok);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [getSvgSource, isDark, showToast, t]);

  const handleSavePng = useCallback(async () => {
    const source = getSvgSource();
    if (!source) return;
    try {
      const blob = await renderSvgToPngBlob(source, { isDark });
      const res = await saveBlobAsFile(
        blob,
        buildDiagramFilename(defaultFileName, 'png'),
        'image/png',
        'png',
      );
      if (res === 'saved') showToast(t('diagramImageSaved'));
      else if (res === 'error') showToast(t('diagramActionFailed'), true);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [getSvgSource, isDark, defaultFileName, showToast, t]);

  const handleSaveSvg = useCallback(async () => {
    const source = getSvgSource();
    if (!source) return;
    try {
      const { markup } = buildStandaloneSvgMarkup(source);
      const blob = new Blob([markup], { type: 'image/svg+xml;charset=utf-8' });
      const res = await saveBlobAsFile(
        blob,
        buildDiagramFilename(defaultFileName, 'svg'),
        'image/svg+xml',
        'svg',
      );
      if (res === 'saved') showToast(t('diagramImageSaved'));
      else if (res === 'error') showToast(t('diagramActionFailed'), true);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [getSvgSource, defaultFileName, showToast, t]);

  const handleCopySvg = useCallback(async () => {
    const source = getSvgSource();
    if (!source) return;
    try {
      const { markup } = buildStandaloneSvgMarkup(source);
      const ok = await copyTextToClipboard(markup);
      showToast(ok ? t('diagramSvgCopied') : t('diagramActionFailed'), !ok);
    } catch {
      showToast(t('diagramActionFailed'), true);
    }
  }, [getSvgSource, showToast, t]);

  return {
    contextMenu,
    setContextMenu,
    toast,
    showToast,
    handleCopyImage,
    handleSavePng,
    handleSaveSvg,
    handleCopySvg,
  };
}
