import DOMPurify from 'dompurify';
import type { SupportedLocale } from '../../shared/types';
import { resolveLocale, translate } from '../../shared/i18n';

export type PlantUmlRenderResult =
  | { ok: true; svg: string }
  | { ok: false; error: string };

interface PlantUmlEngine {
  renderToString: (
    lines: string[],
    onSuccess: (svg: string) => void,
    onError: (message: string) => void,
    options?: { dark?: boolean; maxSvgSize?: number },
  ) => void;
}

let enginePromise: Promise<PlantUmlEngine> | null = null;
let renderQueue: Promise<unknown> = Promise.resolve();
let activeLocale: SupportedLocale = resolveLocale('auto');

/**
 * Normalizes PlantUML source text:
 * - Returns empty string if blank.
 * - Auto-wraps bare body lines in `@startuml ... @enduml` when no `@start...` directive is present.
 */
export function normalizePlantUmlSource(code: string): string {
  const trimmed = code.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return '';

  const nonCommentLines = trimmed
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith("'"));

  const firstMeaningful = nonCommentLines[0] ?? '';
  if (/^@start[a-z0-9_-]*/i.test(firstMeaningful)) {
    return trimmed;
  }

  return `@startuml\n${trimmed}\n@enduml`;
}

export function extractPlantUmlErrorFromSvg(
  svg: string,
  locale: SupportedLocale = resolveLocale('auto'),
): string | null {
  const isErrorBanner =
    (svg.includes('fill="#33FF02"') && svg.includes('PlantUML version')) ||
    (svg.includes('[From ') && svg.includes('Syntax Error?'));
  if (!isErrorBanner) return null;

  const decode = (s: string) =>
    s
      .replace(/&#(\d+);/g, (_m, dec: string) => {
        const cp = Number.parseInt(dec, 10);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex: string) => {
        const cp = Number.parseInt(hex, 16);
        return Number.isFinite(cp) && cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '';
      })
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&amp;/g, '&')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'");

  const texts = Array.from(svg.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi))
    .map((m) => decode(m[1].replace(/<[^>]+>/g, '')).trim())
    .filter((t) => t.length > 0 && !t.startsWith('PlantUML version'));

  if (texts.length === 0) {
    return translate(locale, 'plantumlSyntaxError');
  }

  const lineInfo = texts.find((t) => /^\[From /i.test(t));
  const errorDetail =
    texts.find((t) => /Syntax Error/i.test(t)) ?? texts[texts.length - 1];

  return [lineInfo, errorDetail].filter(Boolean).join('\n');
}

function resolveVizGlobal(mod: unknown): unknown {
  const record = mod as Record<string, unknown> | null;
  if (record && typeof record.instance === 'function') {
    return record;
  }
  if (record?.default && typeof (record.default as Record<string, unknown>).instance === 'function') {
    return record.default;
  }
  const g = globalThis as Record<string, unknown>;
  return g.Viz ?? record?.default ?? mod;
}

async function loadPlantUmlEngine(): Promise<PlantUmlEngine> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const g = globalThis as Record<string, unknown>;

      // Block remote <script> injection for external stdlib bundles in 100% offline mode
      if (typeof g.PLANTUML_STDLIB_LOADER !== 'function') {
        g.PLANTUML_STDLIB_LOADER = (
          url: string,
          _ok: () => void,
          err: (msg: string) => void,
        ) => {
          err(translate(activeLocale, 'plantumlOfflineStdlibError', { url }));
        };
      }

      const [vizMod] = await Promise.all([
        import('@plantuml/core/viz-global.js'),
        import('@plantuml/core/themes.js'),
        import('@plantuml/core/openiconic.js'),
      ]);

      const viz = resolveVizGlobal(vizMod);
      if (viz) {
        g.PLANTUML_VIZ = viz;
      }

      const plantumlMod = await import('@plantuml/core/plantuml.js');
      return {
        renderToString: plantumlMod.renderToString,
      };
    })().catch((err) => {
      enginePromise = null;
      throw err;
    });
  }

  return enginePromise;
}

/**
 * Renders a PlantUML diagram 100% locally and offline using `@plantuml/core` (TeaVM + Viz.js).
 */
export function renderPlantUml(
  code: string,
  isDark: boolean,
  locale: SupportedLocale = resolveLocale('auto'),
): Promise<PlantUmlRenderResult> {
  const task = renderQueue.then(async (): Promise<PlantUmlRenderResult> => {
    activeLocale = locale;
    const normalized = normalizePlantUmlSource(code);
    if (!normalized) {
      return { ok: false, error: translate(locale, 'plantumlEmptyError') };
    }

    try {
      const engine = await loadPlantUmlEngine();
      const lines = normalized.split(/\r?\n/);

      const rawSvg = await new Promise<string>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error(translate(locale, 'plantumlTimeoutError')));
          }
        }, 20000);

        try {
          engine.renderToString(
            lines,
            (svg) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(svg);
            },
            (message) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              reject(new Error(message || translate(locale, 'plantumlSyntaxError')));
            },
            { dark: isDark, maxSvgSize: 8192 },
          );
        } catch (callErr) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            reject(callErr);
          }
        }
      });

      const syntaxError = extractPlantUmlErrorFromSvg(rawSvg, locale);
      if (syntaxError) {
        return { ok: false, error: syntaxError };
      }

      const sanitizedSvg = DOMPurify.sanitize(rawSvg, {
        USE_PROFILES: { svg: true, svgFilters: true },
        ADD_TAGS: ['style'],
      });

      if (!sanitizedSvg || !sanitizedSvg.includes('<svg')) {
        return { ok: false, error: translate(locale, 'plantumlEmptySvgError') };
      }

      return { ok: true, svg: sanitizedSvg };
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'string'
            ? err
            : translate(locale, 'plantumlRenderError');
      return { ok: false, error: message };
    }
  });

  renderQueue = task.catch(() => {});
  return task;
}
