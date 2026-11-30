# 이미지 렌더링 QA 샘플

Chrome Web Store 등록용으로 제작한 이미지를 상대 경로 마크다운 문법과 HTML `<img>` 태그로 확인하기 위한 QA 문서입니다.

> [!NOTE]
> Chrome에서 로컬 이미지가 정상적으로 표시되는지 확인하려면 `chrome://extensions/`에서 **파일 URL에 대한 액세스 허용**이 켜져 있어야 합니다.

---

## 1. HTML `<img>` 태그 (아이콘 & 프로모션 타일)

<p>
  <img src="./images/icon-128x128.png" alt="Local Markdown Studio Icon" width="96" />
</p>

<p>
  <img src="./images/promo-small-440x280.png" alt="Small Promo Tile (440x280)" width="440" />
</p>

---

## 2. 표준 마크다운 상대 경로 (`./images/...`)

### 2.1 라이트 모드 · GFM & 오프라인 다이어그램

![라이트 모드 GFM 및 Mermaid/PlantUML 화면](./images/screenshot-1-markdown-diagrams.png)

### 2.2 다이어그램 확대/이동 라이트박스

![PlantUML 라이트박스 확대 화면](./images/screenshot-3-diagram-lightbox.png)

### 2.3 설정 페이지 · 다국어 및 드래그 템플릿 미리보기

![설정 페이지 다국어 및 드래그 포맷 화면](./images/screenshot-4-settings-i18n.png)

---

## 3. 상위 폴더 상대 경로 (`../cws-release/...`)

![다크 모드 폴더 탐색기 및 Terminal 드래그 화면](../cws-release/screenshot-2-dark-explorer-dnd.png)
