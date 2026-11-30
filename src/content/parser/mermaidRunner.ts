import mermaid from 'mermaid';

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
 * Renders a Mermaid diagram offline inside a ShadowRoot-scoped temporary container
 * so Mermaid's generated `<style>` tags apply correctly without leaking outside Shadow DOM.
 */
export function renderMermaid(
  diagramId: string,
  code: string,
  isDark: boolean,
  shadowRoot: ShadowRoot | null,
): Promise<MermaidRenderResult> {
  const task = renderQueue.then(async (): Promise<MermaidRenderResult> => {
    ensureMermaidConfig(isDark);

    const trimmed = code.trim();
    if (!trimmed) {
      return { ok: false, error: 'Mermaid 코드 블록이 비어 있습니다.' };
    }

    const mountTarget: HTMLElement =
      (shadowRoot?.querySelector('.lms-mermaid-scratch') as HTMLElement | null) ??
      document.body;

    const tempContainer = document.createElement('div');
    tempContainer.style.position = 'fixed';
    tempContainer.style.left = '-99999px';
    tempContainer.style.top = '-99999px';
    tempContainer.style.visibility = 'hidden';
    tempContainer.style.pointerEvents = 'none';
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
            : 'Mermaid 구문 파싱 오류가 발생했습니다.';
      return { ok: false, error: message };
    } finally {
      tempContainer.remove();
      // Remove any orphan error element Mermaid might have appended to document.body
      const orphan = document.getElementById(`d${uniqueId}`) || document.getElementById(uniqueId);
      if (orphan && !shadowRoot?.contains(orphan)) {
        orphan.remove();
      }
    }
  });

  renderQueue = task.catch(() => {});
  return task;
}
