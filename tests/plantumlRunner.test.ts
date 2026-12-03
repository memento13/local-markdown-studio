import { describe, expect, it } from 'vitest';
import {
  extractPlantUmlErrorFromSvg,
  normalizePlantUmlSource,
} from '../src/content/parser/plantumlRunner';

describe('plantumlRunner', () => {
  it('auto-wraps bare PlantUML body with @startuml and @enduml and strips UTF-8 BOM', () => {
    const bare = '\uFEFFAlice -> Bob : Hello\nBob --> Alice : Hi';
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

  it('detects PlantUML syntax error SVG banner and decodes HTML & numeric entities', () => {
    const errorSvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text fill="#33FF02">PlantUML version $version$</text><text>[From textarea (line 4) ]</text><text>this_is_invalid_syntax &#123;&#x7b;</text><text> Syntax Error? (Assumed diagram type: sequence)</text></g></svg>`;
    const extracted = extractPlantUmlErrorFromSvg(errorSvg);
    expect(extracted).toContain('[From textarea (line 4) ]');
    expect(extracted).toContain('Syntax Error? (Assumed diagram type: sequence)');

    const numericEntityOnlySvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text fill="#33FF02">PlantUML version $version$</text><text>[From textarea (line 2) ]</text><text>Bad &#34;token&#x21;</text></g></svg>`;
    expect(extractPlantUmlErrorFromSvg(numericEntityOnlySvg)).toContain('Bad "token!');

    const normalSvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text>Alice</text><text>Bob</text></g></svg>`;
    expect(extractPlantUmlErrorFromSvg(normalSvg)).toBeNull();

    const outOfRangeEntitySvg = `<svg xmlns="http://www.w3.org/2000/svg"><g><text fill="#33FF02">PlantUML version $version$</text><text>[From textarea (line 1) ]</text><text>Bad &#99999999; and &#xFFFFFF; token</text></g></svg>`;
    expect(() => extractPlantUmlErrorFromSvg(outOfRangeEntitySvg)).not.toThrow();
    expect(extractPlantUmlErrorFromSvg(outOfRangeEntitySvg)).toContain('Bad  and  token');
  });
});
