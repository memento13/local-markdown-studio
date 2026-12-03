import React, { useEffect, useRef } from 'react';
import { HelpCircle, X } from 'lucide-react';
import type { Translator } from '../../shared/i18n';
import { useModalFocusTrap } from '../utils/modalFocus';

interface ShortcutsModalProps {
  t: Translator;
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  label: string;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ t, onClose }) => {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useModalFocusTrap(dialogRef);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === 'Escape' ||
        (!e.metaKey && !e.ctrlKey && !e.altKey && e.key === '?')
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', onKeyDown, { capture: true });
  }, [onClose]);

  const groups: Array<{ title: string; rows: ShortcutRow[] }> = [
    {
      title: t('shortcutsGroupGeneral'),
      rows: [
        { keys: ['Cmd/Ctrl', 'B'], label: t('shortcutToggleSidebar') },
        { keys: ['F'], label: t('shortcutToggleFullscreen') },
        { keys: ['?'], label: t('shortcutShowHelp') },
      ],
    },
    {
      title: t('shortcutsGroupFullscreen'),
      rows: [
        { keys: ['T'], label: t('shortcutFsToc') },
        { keys: ['←/→', '↑/↓', '[/]'], label: t('shortcutFsSections') },
        { keys: ['+', '-', '0'], label: t('shortcutFsFontSize') },
        { keys: ['Esc'], label: t('shortcutCloseEscape') },
      ],
    },
    {
      title: t('shortcutsGroupLightbox'),
      rows: [
        { keys: ['+', '-', '0', 'F'], label: t('shortcutLbZoom') },
        { keys: ['←', '↑', '↓', '→'], label: t('shortcutLbPan') },
        { keys: ['Esc'], label: t('shortcutCloseEscape') },
      ],
    },
  ];

  return (
    <div
      ref={dialogRef}
      tabIndex={-1}
      data-lms-lightbox="true"
      role="dialog"
      aria-modal="true"
      aria-label={t('shortcutsHeading')}
      className="lms-no-print fixed inset-0 z-[2147483640] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-sm outline-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <HelpCircle className="w-4 h-4 text-sky-500" />
            <span>{t('shortcutsHeading')}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            title={t('close')}
            aria-label={t('close')}
            className="p-1 rounded-md text-slate-500 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto lms-scroll text-xs">
          {groups.map((group) => (
            <div key={group.title} className="space-y-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {group.title}
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                {group.rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-3 px-3 py-2"
                  >
                    <span className="text-slate-700 dark:text-slate-300">{row.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      {row.keys.map((k) => (
                        <kbd
                          key={k}
                          className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-200 shadow-sm"
                        >
                          {k}
                        </kbd>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
