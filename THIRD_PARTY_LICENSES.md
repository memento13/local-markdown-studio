# Third-Party Open-Source Licenses

**Local Markdown Studio** is licensed under the [MIT License](./LICENSE.md).
Built extension bundles (`dist/`) include the following third-party open-source packages under their respective licenses.

## Direct Runtime Dependencies

| Package | Version | License | Copyright / Author | Upstream |
| --- | --- | --- | --- | --- |
| `react` | 19.3.1 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. | https://react.dev/ |
| `react-dom` | 19.3.1 | MIT | Copyright (c) Meta Platforms, Inc. and affiliates. | https://react.dev/ |
| `markdown-it` | 15.0.3 | MIT | Copyright (c) 2014 Vitaly Puzrin, Alex Kocharin. | https://github.com/markdown-it/markdown-it |
| `markdown-it-footnote` | 4.0.0 | MIT | Copyright (c) 2014-2015 Vitaly Puzrin, Alex Kocharin. | https://github.com/markdown-it/markdown-it-footnote |
| `markdown-it-github-alerts` | 1.0.1 | MIT | Copyright (c) 2022 Anthony Fu | https://github.com/antfu/markdown-it-github-alerts |
| `markdown-it-task-lists` | 2.1.1 | ISC | Copyright (c) 2016, Revin Guillen | https://github.com/revin/markdown-it-task-lists |
| `github-markdown-css` | 5.9.0 | MIT | Copyright (c) Sindre Sorhus | https://github.com/sindresorhus/github-markdown-css |
| `highlight.js` | 11.12.0 | BSD-3-Clause | Copyright (c) 2006, Ivan Sagalaev. | https://highlightjs.org/ |
| `lucide-react` | 1.84.0 | ISC | Copyright (c) 2026 Lucide Icons and Contributors | https://lucide.dev/ |
| `dompurify` | 3.5.0 | Apache-2.0 (dual: MPL-2.0 OR Apache-2.0) | Copyright 2015 Mario Heiderich | https://github.com/cure53/DOMPurify |
| `mermaid` | 12.4.0 | MIT | Copyright (c) 2014 - 2022 Knut Sveidqvist | https://mermaid.js.org/ |
| `@plantuml/core` | 1.2026.10 | MIT (versions >= 1.2026.6) | Copyright 2009-2024, Arnaud Roques | https://github.com/plantuml/plantuml |

## Notable Embedded & Transitive Components

### 1. `@plantuml/core` (v1.2026.10) Embedded Assets
`@plantuml/core` (`>= 1.2026.6`) is distributed under the MIT License and bundles:
- **Viz.js (3.24.0)**: MIT License — Copyright (c) Michael Daines (`https://github.com/mdaines/viz-js`)
- **Graphviz (14.1.1)** (compiled inside `viz-global.js`): Eclipse Public License 1.0 (EPL-1.0) — upstream source available at `https://gitlab.com/graphviz/graphviz`
- **Expat**: MIT License (`https://libexpat.github.io`)
- **OpenIconic** (`openiconic.js`): MIT License (`https://useiconic.com/open`)
- **puml-themes** (`themes.js`): MIT License — Brett Schwarz (`https://github.com/bschwarz/puml-themes`)
- **Brotli**: MIT License — Google (`https://github.com/google/brotli`)

> Note: PlantUML versions prior to `1.2026.6` were GPL-3.0-or-later; this project uses `@plantuml/core@1.2026.10` (MIT).

### 2. `elkjs` (v0.12.2, transitive dependency of `mermaid`)
- **License:** Dual-licensed under **EPL-2.0 OR GPL-3.0-or-later** (redistributed here under **Eclipse Public License 2.0**).
- **Upstream Source:** `https://github.com/kieler/elkjs`
- Under EPL-2.0, `elkjs` is used unmodified as a separate bundled module/chunk alongside MIT-licensed project code.

### 3. Other Transitive Runtime Dependencies
All remaining transitive runtime dependencies in `package-lock.json` use permissive open-source licenses compatible with MIT distribution:
- `MIT` (including `khroma@2.1.0`, `cytoscape`, `dagre-d3-es`, `katex`, `marked`, `roughjs`, `lodash-es`, `@mermaid-js/parser`, etc.)
- `ISC` (`d3` and `d3-*` subpackages, `internmap`, `delaunator`)
- `BSD-2-Clause` (`entities`)
- `BSD-3-Clause` (`d3-array`, `d3-ease`, `d3-path`, `d3-sankey`, `d3-shape`, `rw`)
- `Apache-2.0` (`chevrotain` and `@chevrotain/*`)
- `PSF-2.0` (`argparse`)
- `Unlicense` (`robust-predicates`)
