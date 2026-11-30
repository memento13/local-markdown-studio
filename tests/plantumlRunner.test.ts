import { describe, expect, it } from 'vitest';
import {
  extractPlantUmlErrorFromSvg,
  normalizePlantUmlSource,
} from '../src/content/parser/plantumlRunner';

describe('plantumlRunner', () => {
  it('auto-wraps bare PlantUML body with @startuml and @enduml', () => {
    const bare = 'Alice -> Bob : Hello\nBob --> Alice : Hi';
    expect(normalizePlantUmlSource(bare)).toBe(
      '@startuml\nAlice -> Bob : Hello\nBob --> Alice : Hi\n@enduml',
    );
  });

  it('preserves existing @startuml, @startmindmap, and @startjson blocks', () => {
    const uml = "' leading comment\n@startuml\nAlice -> Bob\n@enduml";
    expect(normalizePlantUmlSource(uml)).toBe(uml);

    const mindmap = '@startmindmap\n* Root\n** Child\n@endmindmap';
    expect(normalizePlantUmlSource(mindmap)).toBe(mindmap);

    const json = '@startjson\n{"a": 1}\n@endjson';
    expect(normalizePlantUmlSource(json)).toBe(json);
  });

  it('returns empty string for whitespace-only input', () => {
    expect(normalizePlantUmlSource('   \n\t  ')).toBe('');
  });

  it('detects PlantUML syntax error SVG banner and extracts readable error text', () => {
    const errorSvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text fill="#33FF02">PlantUML version $version$</text><text>[From textarea (line 4) ]</text><text>this_is_invalid_syntax {{{{</text><text> Syntax Error? (Assumed diagram type: sequence)</text></g></svg>`;
    const extracted = extractPlantUmlErrorFromSvg(errorSvg);
    expect(extracted).toContain('[From textarea (line 4) ]');
    expect(extracted).toContain('Syntax Error? (Assumed diagram type: sequence)');

    const normalSvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text>Alice</text><text>Bob</text></g></svg>`;
    expect(extractPlantUmlErrorFromSvg(normalSvg)).toBeNull();
  });
});
