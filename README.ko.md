<div align="center">

<img src="public/icons/icon128.png" alt="Local Markdown Studio 아이콘" width="96" />

# Local Markdown Studio

**GFM · Mermaid · PlantUML을 100% 로컬에서 렌더링하고, 폴더 탐색기와 macOS Terminal / Ghostty 드래그 앤 드롭을 지원하는 Chrome 확장 프로그램**

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Install-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/dplkokenikjgfdlngpmmkdeikjmdbdph)
[![Version](https://img.shields.io/badge/version-1.2.1-0ea5e9?style=flat-square)](https://github.com/memento13/local-markdown-studio/releases/tag/v1.2.1)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](./LICENSE.md)
[![Chrome Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-4285F4?style=flat-square&logo=googlechrome&logoColor=white)](./manifest.json)
[![100% Offline](https://img.shields.io/badge/rendering-100%25%20offline-6366f1?style=flat-square)](#주요-기능)
[![Languages: 9](https://img.shields.io/badge/i18n-9%20languages-f59e0b?style=flat-square)](#테마-및-9개-언어-다국어-지원)

[English](./README.md) | **한국어**

</div>

---

## 개요

**Local Markdown Studio**는 로컬(`file://`) 및 웹 상의 `.md`, `.markdown`, `.mkd` 파일을 Chrome 브라우저 안에서 Shadow DOM으로 격리된 깔끔한 리더 뷰로 렌더링합니다.

**Mermaid**와 **PlantUML**(`@plantuml/core` — TeaVM + Viz.js 기반)까지 모두 **JVM이나 외부 서버 없이 100% 브라우저 로컬에서 오프라인으로 렌더링**됩니다. 또한 목차(TOC)와 로컬 폴더 탐색기 항목을 macOS **Terminal / Ghostty / AI CLI**로 바로 드래그하여 파일 경로와 섹션 참조를 입력할 수 있어 개발 및 문서 작업 생산성을 높여줍니다.

---

## 주요 기능

### 1. GitHub Flavored Markdown (GFM) & Shadow DOM 격리
- `markdown-it`과 `github-markdown-css`를 기반으로 하며, **Shadow DOM** 내부에 렌더링되어 웹페이지 기존 CSS의 영향을 받지 않습니다.
- **체크리스트**(`markdown-it-task-lists`), **각주**(`markdown-it-footnote`), **GitHub Alerts**(`[!NOTE]`, `[!TIP]`, `[!IMPORTANT]`, `[!WARNING]`, `[!CAUTION]`), 테이블, 코드 블록을 지원합니다.
- `highlight.js` 문법 강조 및 코드 블록 우측 상단 **복사** 버튼을 제공합니다.
- `DOMPurify`를 통해 HTML을 안전하게 정제하며, 로컬 상대 경로 이미지와 링크를 자동 해석합니다.
- 상단 툴바에서 **렌더링 보기(Rendered)** / **원본 보기(Raw)** 를 언제든 전환할 수 있습니다.

### 2. 100% 오프라인 Mermaid & PlantUML 다이어그램
- **Mermaid v12**: 플로우차트, 시퀀스 다이어그램, 간트 차트, ERD, 클래스 다이어그램, 마인드맵, 타임라인 등을 오프라인에서 즉시 렌더링합니다.
- **PlantUML (`plantuml` / `puml`)**: TeaVM + Viz.js로 컴파일된 `@plantuml/core`를 내장하여 **JVM·Graphviz 설치나 외부 PlantUML 서버 호출 없이** 동작합니다.
- **확대/이동 라이트박스(Zoom & Pan Lightbox)**: 다이어그램의 **확대** 버튼을 누르면 마우스 휠 줌, 드래그 이동, 배율 초기화(`100%`), `Esc` 닫기를 지원하는 뷰어가 열립니다.
- **오류 폴백**: 문법 오류나 오프라인 외부 라이브러리 참조 시 오류 메시지와 함께 원본 코드를 그대로 보여줍니다.

### 3. 계층형 섹션 접기 / 펼치기
- 각 제목(`H1`–`H6`) 좌측 화살표 버튼으로 해당 섹션과 하위 섹션을 자유롭게 접고 펼칠 수 있습니다.
- 상단 툴바 일괄 제어: **모두 펼치기**, **H2+ 접기**, **모두 접기**.
- 목차(TOC)에서 제목을 클릭하면 접혀 있던 상위 섹션까지 자동으로 펼치며 부드럽게 스크롤 이동합니다.

### 4. 크기 조절 가능한 2-탭 사이드바 (`Cmd+B` / `Ctrl+B`)
- 사이드바 경계를 드래그해 너비를 조절(`220px` ~ `500px`)할 수 있으며 설정이 자동 저장됩니다.
- **목차(TOC) 탭**: 계층형 목차 트리, 현재 위치 스크롤 하이라이트(Scroll-spy), 하위 제목 접기, 터미널 형식 경로 복사, 터미널로 드래그 앤 드롭을 지원합니다.
- **탐색기(Explorer) 탭**: 로컬 `file://` 폴더 트리를 지연 로딩으로 탐색하며, 파일명 빠른 검색 필터, 새로고침, 제외 패턴 설정(기본값: `.git`, `node_modules`, `dist`, `build`, `.venv`, `.next`, `.cache`, `__pycache__`), 빈 폴더 숨김 옵션을 제공합니다.

### 5. macOS Terminal / Ghostty & AI CLI 드래그 앤 드롭
- `DataTransfer`에 `text/uri-list` 없이 **`text/plain`만 설정**하여 macOS `Terminal.app`이나 `Ghostty`에 드롭할 때 지정한 포맷 그대로 깔끔하게 입력되며, 커스텀 플로팅 드래그 배지를 표시합니다.
- 기본 제공 프리셋:
  - **기본 (Terminal / Ghostty)**: `'/Users/dev/docs/spec.md' # Heading`
  - **AI CLI (Claude Code / Gemini CLI)**: `@/Users/dev/docs/spec.md #slug` (공백 백슬래시 이스케이프)
  - **사용자 지정**: 쉘 경로 이스케이프(`자동 따옴표`, `백슬래시`, `원본`), 끝 공백 추가 여부, 목차/파일/폴더 템플릿을 설정 페이지의 실시간 미리보기와 함께 커스터마이징할 수 있습니다.

### 6. 테마 및 9개 언어 다국어 지원
- **테마 동기화**: `시스템 (OS 연동)`, `라이트`, `다크` 테마를 지원하며 문서·사이드바·Mermaid·PlantUML 다이어그램 테마가 일괄 연동됩니다.
- **자동 언어 감지**: Chrome UI 설정 언어(`chrome.i18n.getUILanguage()`)에 맞춰 자동 적용되며, 미지원 언어는 영어(`en`)로 폴백됩니다. 설정 페이지에서 수동 변경도 가능합니다.
  - 지원 언어(9종): `en` (English) · `ko` (한국어) · `de` (Deutsch) · `ro` (Română) · `es` (Español) · `hy` (Հայերեն) · `hi` (हिन्दी) · `ja` (日本語) · `fi` (Suomi)

---

## 설치 방법

### 방법 1: Chrome 웹 스토어에서 설치 (권장)
[Chrome 웹 스토어](https://chromewebstore.google.com/detail/dplkokenikjgfdlngpmmkdeikjmdbdph)에서 클릭 한 번으로 바로 설치할 수 있습니다.

### 방법 2: GitHub Releases에서 설치
1. [최신 릴리즈(Latest Release)](https://github.com/memento13/local-markdown-studio/releases/latest)에서 `local-markdown-studio-v1.2.1.zip` 파일을 다운로드합니다.
2. 압축을 원하는 폴더에 해제합니다. (예: `~/Extensions/local-markdown-studio`)
3. Chrome 주소창에 `chrome://extensions/`를 입력해 이동한 뒤 우측 상단 **개발자 모드**를 켭니다.
4. **압축해제된 확장 프로그램을 로드합니다.**를 클릭하고 압축 해제한 폴더를 선택합니다.

### 방법 3: 소스에서 직접 빌드
```bash
git clone https://github.com/memento13/local-markdown-studio.git
cd local-markdown-studio
npm install
npm run build
```
이후 `chrome://extensions/`에서 **개발자 모드**를 켜고 **압축해제된 확장 프로그램을 로드합니다.**를 통해 생성된 `dist/` 폴더를 선택합니다.

### 필수 설정: 로컬 `file://` 파일 및 탐색기 활성화
로컬 마크다운 파일을 열거나 **탐색기** 탭을 사용하려면 아래 설정이 필요합니다.
1. `chrome://extensions/`로 이동합니다.
2. **Local Markdown Studio** 카드에서 **세부정보**를 클릭합니다.
3. **"파일 URL에 대한 액세스 허용"** 스위치를 켭니다.

---

## 단축키 및 드래그 템플릿 변수

### 단축키 및 조작법

| 기능 | 단축키 / 조작 |
| --- | --- |
| 사이드바 열기 / 닫기 | `Cmd + B` (macOS) / `Ctrl + B` (Windows/Linux) |
| 사이드바 너비 조절 | 사이드바 오른쪽 경계선 드래그 (`220px` – `500px`) |
| 라이트박스 다이어그램 확대/축소 | 마우스 휠 또는 `+` / `-` 버튼 |
| 라이트박스 다이어그램 이동 | 라이트박스 내부 클릭 후 드래그 |
| 라이트박스 닫기 | `Esc` 키 또는 바깥 영역 클릭 |
| Terminal / Ghostty에 경로 삽입 | 목차(TOC) 항목, 탐색기 파일 또는 폴더 드래그 |

### 드래그 앤 드롭 템플릿 변수

툴바 설정 아이콘 또는 확장 프로그램 팝업을 통해 열리는 **설정(Options)** 페이지에서 편집할 수 있습니다.

| 변수 | 설명 | 사용 가능 위치 |
| --- | --- | --- |
| `{path}` | 이스케이프 없는 원본 OS 경로 | 목차, 파일, 폴더 |
| `{escapedPath}` | 쉘 안전 이스케이프 경로 (따옴표 / 백슬래시 / 원본) | 목차, 파일, 폴더 |
| `{fileName}` | 현재 파일명 | 목차, 파일 |
| `{relativePath}` | 현재 문서 디렉터리 기준 상대 경로 | 파일 |
| `{dirName}` | 폴더명 | 폴더 |
| `{heading}` | 제목 텍스트 | 목차 |
| `{slug}` | 제목 앵커 슬러그 | 목차 |
| `{level}` | 제목 깊이 (`1`–`6`) | 목차 |

---

## 아키텍처 및 기술 스택

```mermaid
flowchart LR
    Page["브라우저 탭 (.md / .markdown / .mkd)"] --> CS["Content Script (Shadow DOM)"]
    CS --> MD["markdown-it + highlight.js + DOMPurify"]
    CS --> MER["Mermaid v12 (오프라인 SVG)"]
    CS --> PUML["@plantuml/core TeaVM + Viz.js (오프라인 SVG)"]
    CS --> UI["React 19 UI (툴바 · 목차 · 탐색기 · 라이트박스)"]
    UI -- "CHECK_FILE_ACCESS / LIST_DIR" --> SW["Background Service Worker"]
    SW -- "1차: fetch(file://)" --> FS["로컬 디렉터리 HTML"]
    SW -- "2차: 폴백" --> OFF["Offscreen Document (XHR/fetch)"]
    OFF --> FS
    SW -- "parseChromeDirectoryHtml" --> UI
```

| 영역 | 사용 기술 |
| --- | --- |
| 확장 프로그램 플랫폼 | Chrome Manifest V3 (`@crxjs/vite-plugin`, Vite 8, TypeScript 5.8) |
| UI & 스타일링 | React 19, Tailwind CSS 3, Lucide React, Shadow DOM |
| 마크다운 파이프라인 | `markdown-it`, `markdown-it-task-lists`, `markdown-it-footnote`, `markdown-it-github-alerts`, `highlight.js`, `DOMPurify`, `github-markdown-css` |
| 다이어그램 엔진 | `mermaid` v12, `@plantuml/core` (TeaVM + Viz.js) |
| 테스트 | Vitest 5, jsdom |

---

## 개발 및 테스트

```bash
# 의존성 설치
npm install

# 단위 테스트 실행 (Vitest)
npm test

# 타입 검사 및 프로덕션 빌드 (dist/)
npm run build

# Vite 개발 서버 실행
npm run dev
```

<details>
<summary>프로젝트 구조</summary>

```text
.
├── manifest.json                 # Chrome MV3 매니페스트 (v1.2.1)
├── public/
│   ├── _locales/                 # Chrome 확장 프로그램 매니페스트 다국어 파일
│   └── icons/                    # 확장 프로그램 아이콘 (16, 48, 128)
├── src/
│   ├── background/               # 서비스 워커 및 file:// 디렉터리 HTML 파서
│   ├── content/
│   │   ├── components/           # App, MarkdownView, Sidebar, TocTab, ExplorerTab, MermaidBlock, PlantUmlBlock, DiagramLightbox
│   │   ├── parser/               # markdownEngine, sectionGrouper, mermaidRunner, plantumlRunner
│   │   └── utils/                # dragPayload, pathUtils
│   ├── offscreen/                # file:// 디렉터리 조회 폴백용 Offscreen 문서
│   ├── options/                  # 확장 프로그램 설정 페이지
│   ├── popup/                    # 툴바 팝업 UI
│   └── shared/                   # 설정 동기화(storage), 타입, 9개 언어 다국어 사전
└── tests/                        # Vitest 단위 테스트
```

</details>

---

## 개인정보 보호 및 권한 안내

Local Markdown Studio는 **어떠한 텔레메트리나 분석 데이터도 수집하지 않으며**, 마크다운·Mermaid·PlantUML 렌더링을 위해 외부 네트워크 요청을 보내지 않습니다.

| 권한 | 사용 목적 |
| --- | --- |
| `storage` | 테마, 언어, 사이드바 너비, 드래그 템플릿, 폴더 제외 패턴 설정 저장 (`chrome.storage.sync` / `local`). |
| `offscreen` | MV3 서비스 워커에서 `file://` 디렉터리 목록을 읽을 때 XHR/fetch 폴백 처리. |
| `file:///*` | 로컬 마크다운 파일 렌더링 및 탐색기 탭 디렉터리 조회 (*"파일 URL에 대한 액세스 허용"* 활성화 시에만 동작). |

---

## 라이선스

이 프로젝트는 [MIT 라이선스](./LICENSE.md)에 따라 배포됩니다.

번들에 포함된 서드파티 오픈소스 패키지 목록, 저작권 고지 및 원문 출처는 [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md)에서 확인할 수 있습니다.
