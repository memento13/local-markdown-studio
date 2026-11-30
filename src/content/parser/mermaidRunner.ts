import mermaid from 'mermaid';
import type { SupportedLocale } from '../../shared/types';
import { resolveLocale, translate } from '../../shared/i18n';

export type MermaidRenderResult =
  | { ok: true; svg: string }
  | { ok: false; error: string };

let renderQueue: Promise<unknown> = Promise.resolve();
let activeThemeKey: string | null = null;
let renderCounter = 0;

function ensureMermaidConfig(isDark: boolean): void {
  const targetTheme = isDark ? 'dark' : 'default';
  if (activeThemeKey === targetTheme) return;

  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: targetTheme,
    suppressErrorRendering: true,
    fontFamily:
      '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans KR", Helvetica, Arial, sans-serif',
  });
  activeThemeKey = targetTheme;
}

/**
 * Renders a Mermaid diagram offline using a temporary offscreen Light DOM host
 * (required because Mermaid v12 renderers query SVG elements via `document`/D3
 * which cannot reach inside a ShadowRoot). The resulting `<svg>` embeds its own
 * scoped `<style>` and is injected cleanly into Shadow DOM afterward.
 */
export function renderMermaid(
  diagramId: string,
  code: string,
  isDark: boolean,
  _shadowRoot?: ShadowRoot | null,
  locale: SupportedLocale = resolveLocale('auto'),
): Promise<MermaidRenderResult> {
  const task = renderQueue.then(async (): Promise<MermaidRenderResult> => {
    ensureMermaidConfig(isDark);

    const trimmed = code.trim();
    if (!trimmed) {
      return { ok: false, error: translate(locale, 'mermaidEmptyError') };
    }

    const mountTarget = document.body ?? document.documentElement;
    if (!mountTarget) {
      return { ok: false, error: translate(locale, 'mermaidNoRootError') };
    }

    const tempContainer = document.createElement('div');
    Object.assign(tempContainer.style, {
      position: 'fixed',
      left: '-99999px',
      top: '0',
      width: '1200px',
      opacity: '0',
      pointerEvents: 'none',
      fontFamily:
        '-apple-system, BlinkMacSystemFont, "Segoe UI", "Noto Sans KR", Helvetica, Arial, sans-serif',
    });
    mountTarget.appendChild(tempContainer);

    renderCounter += 1;
    const uniqueId = `lms-${diagramId}-${renderCounter}`;

    try {
      await mermaid.parse(trimmed);
      const { svg } = await mermaid.render(uniqueId, trimmed, tempContainer);
      return { ok: true, svg };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : translate(locale, 'mermaidParseError');
      return { ok: false, error: message };
    } finally {
      tempContainer.remove();
      document.getElementById(`d${uniqueId}`)?.remove();
      document.getElementById(uniqueId)?.remove();
    }
  });

  renderQueue = task.catch(() => {});
  return task;
}
