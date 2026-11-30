declare module '@plantuml/core' {
  export interface PlantUmlRenderOptions {
    dark?: boolean;
    maxSvgSize?: number;
  }

  export function render(
    lines: string[],
    targetId: string,
    options?: PlantUmlRenderOptions,
  ): void;

  export function renderToString(
    lines: string[],
    onSuccess: (svg: string) => void,
    onError: (message: string) => void,
    options?: PlantUmlRenderOptions,
  ): void;
}

declare module '@plantuml/core/plantuml.js' {
  export * from '@plantuml/core';
}

declare module '@plantuml/core/viz-global.js' {
  export interface VizModule {
    instance: () => Promise<unknown>;
    engines?: string[];
    formats?: string[];
    graphvizVersion?: string;
  }
  const viz: VizModule;
  export default viz;
  export const instance: (() => Promise<unknown>) | undefined;
}

declare module '@plantuml/core/themes.js' {}
declare module '@plantuml/core/openiconic.js' {}
