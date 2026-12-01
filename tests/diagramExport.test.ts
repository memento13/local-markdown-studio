import { describe, expect, it } from 'vitest';
import {
  buildDiagramFilename,
  buildStandaloneSvgMarkup,
  computeFitScale,
  extractImageFileName,
  extractSvgDimensions,
  utf8ToBase64,
} from '../src/content/utils/diagramExport';

describe('diagramExport', () => {
  it('extracts natural dimensions from Mermaid, PlantUML, bare attributes, and fallback SVGs', () => {
    const mermaidSvg =
      '<svg id="m1" width="100%" style="max-width: 520px;" viewBox="0 0 520 310"><g /></svg>';
    expect(extractSvgDimensions(mermaidSvg)).toEqual({ width: 520, height: 310 });

    const plantUmlSvg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="340px" height="210px" viewBox="0 0 340 210"><g /></svg>';
    expect(extractSvgDimensions(plantUmlSvg)).toEqual({ width: 340, height: 210 });

    const noViewBoxSvg = '<svg width="640" height="400"><rect /></svg>';
    expect(extractSvgDimensions(noViewBoxSvg)).toEqual({ width: 640, height: 400 });

    const bareSvg = '<svg><rect /></svg>';
    expect(extractSvgDimensions(bareSvg)).toEqual({ width: 800, height: 600 });
  });

  it('computes viewport auto-fit scale for small, huge, and invalid diagrams', () => {
    // Small diagram on 27-inch monitor (2560x1440) scales up and caps at 2.8
    const smallFit = computeFitScale(300, 200, 2560, 1440);
    expect(smallFit).toBe(2.8);

    // Medium diagram on 1920x1080 scales up cleanly to fill viewport comfortably
    const mediumFit = computeFitScale(500, 300, 1920, 1080);
    expect(mediumFit).toBeGreaterThan(1.5);
    expect(mediumFit).toBeLessThanOrEqual(2.8);

    // Huge wide diagram scales down to fit inside 1280x800 laptop viewport
    const hugeFit = computeFitScale(4000, 1200, 1280, 800);
    expect(hugeFit).toBeLessThan(0.5);
    expect(hugeFit).toBeGreaterThanOrEqual(0.25);

    // Extremely oversized diagram clamps at 0.25 minimum
    const tinyClamp = computeFitScale(20000, 10000, 1280, 800);
    expect(tinyClamp).toBe(0.25);

    // Invalid inputs fall back to 1
    expect(computeFitScale(0, 100, 1280, 800)).toBe(1);
  });

  it('builds standalone SVG markup with namespaces, viewBox, numeric size, and Korean text preserved', () => {
    const raw =
      '<svg width="100%" style="max-width: 480px; height: auto;" viewBox="0 0 480 260"><text>아키텍처 흐름도</text></svg>';
    const { markup, width, height } = buildStandaloneSvgMarkup(raw);

    expect(width).toBe(480);
    expect(height).toBe(260);
    expect(markup).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(markup).toContain('width="480"');
    expect(markup).toContain('height="260"');
    expect(markup).toContain('viewBox="0 0 480 260"');
    expect(markup).toContain('아키텍처 흐름도');
    expect(markup).not.toContain('max-width');

    // utf8ToBase64 handles Korean characters without throwing
    const encoded = utf8ToBase64(markup);
    expect(encoded.length).toBeGreaterThan(0);
  });

  it('sanitizes diagram filenames cleanly', () => {
    expect(buildDiagramFilename('mermaid-diagram', 'png')).toBe('mermaid-diagram.png');
    expect(buildDiagramFilename('  My Diagram: v1/final.png ', 'svg')).toBe('My-Diagram-v1-final.svg');
    expect(buildDiagramFilename('', 'png')).toBe('diagram.png');
  });

  it('extracts image filenames from file://, https://, and data:image URIs', () => {
    expect(
      extractImageFileName(
        'file:///Users/test/%EB%82%B4%20%EB%AC%B8%EC%84%9C/screenshot%20(1).png',
      ),
    ).toBe('screenshot (1).png');
    expect(extractImageFileName('https://example.com/assets/diagram.webp?w=1200#top')).toBe(
      'diagram.webp',
    );
    expect(extractImageFileName('data:image/jpeg;base64,/9j/4AAQ')).toBe('image.jpg');
    expect(extractImageFileName('data:image/svg+xml;utf8,<svg/>')).toBe('image.svg');
    expect(extractImageFileName('')).toBe('image.png');
  });
});
