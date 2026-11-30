import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FolderX,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Sun,
  Terminal,
} from 'lucide-react';
import type {
  EscapeMode,
  ExtensionSettings,
  FileAccessResponse,
  ThemeMode,
} from '../shared/types';
import {
  DEFAULT_EXCLUDE_PATTERNS,
  DEFAULT_SETTINGS,
  TEMPLATE_PRESETS,
  detectPreset,
  loadSettings,
  resolveTheme,
  saveSettings,
} from '../shared/storage';
import {
  buildDirPayload,
  buildFilePayload,
  buildTocPayload,
} from '../content/utils/dragPayload';

const SAMPLE_FILE_PATH = '/Users/test/내 문서/2026 프로젝트/스펙 (최종).md';
const SAMPLE_BASE_DIR = '/Users/test/내 문서';
const SAMPLE_DIR_PATH = '/Users/test/내 문서/2026 프로젝트';
const SAMPLE_HEADING = '4.2 목차별 접기 기능';
const SAMPLE_SLUG = '42-목차별-접기-기능';

const TOC_VARS = ['{path}', '{escapedPath}', '{fileName}', '{heading}', '{slug}', '{level}'];
const FILE_VARS = ['{path}', '{escapedPath}', '{fileName}', '{relativePath}'];
const DIR_VARS = ['{path}', '{escapedPath}', '{dirName}'];

export const OptionsApp: React.FC = () => {
  const [settings, setSettings] = useState<ExtensionSettings>(DEFAULT_SETTINGS);
  const [excludeText, setExcludeText] = useState(DEFAULT_EXCLUDE_PATTERNS.join('\n'));
  const [fileAccessAllowed, setFileAccessAllowed] = useState<boolean | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const checkFileAccess = useCallback(() => {
    try {
      chrome.runtime.sendMessage(
        { type: 'CHECK_FILE_ACCESS' },
        (res: FileAccessResponse | undefined) => {
          if (chrome.runtime.lastError) return;
          setFileAccessAllowed(Boolean(res?.allowed));
        },
      );
    } catch {
      setFileAccessAllowed(null);
    }
  }, []);

  useEffect(() => {
    loadSettings().then((loaded) => {
      setSettings(loaded);
      setExcludeText(loaded.excludePatterns.join('\n'));
    });
    checkFileAccess();
  }, [checkFileAccess]);

  const resolvedTheme = useMemo(() => resolveTheme(settings.theme), [settings.theme]);
  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  }, [resolvedTheme]);

  const update = useCallback(async (partial: Partial<ExtensionSettings>) => {
    setSettings((prev) => ({ ...prev, ...partial }));
    const next = await saveSettings(partial);
    setSettings(next);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1200);
  }, []);

  const activePreset = detectPreset(settings);

  const applyPreset = (presetId: 'default' | 'ai-cli') => {
    const preset = TEMPLATE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    update({
      escapeMode: preset.escapeMode,
      tocTemplate: preset.tocTemplate,
      fileTemplate: preset.fileTemplate,
      dirTemplate: preset.dirTemplate,
    });
  };

  const handleExcludeBlur = () => {
    const parsed = excludeText
      .split(/\r?\n|,/)
      .map((s) => s.trim())
      .filter(Boolean);
    update({ excludePatterns: parsed });
  };

  const previewToc = useMemo(
    () =>
      buildTocPayload(
        {
          path: SAMPLE_FILE_PATH,
          heading: SAMPLE_HEADING,
          slug: SAMPLE_SLUG,
          level: 2,
        },
        settings,
      ),
    [settings],
  );

  const previewFile = useMemo(
    () =>
      buildFilePayload(
        { path: SAMPLE_FILE_PATH, baseDirPath: SAMPLE_BASE_DIR },
        settings,
      ),
    [settings],
  );

  const previewDir = useMemo(
    () => buildDirPayload({ path: SAMPLE_DIR_PATH }, settings),
    [settings],
  );

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 py-8 px-4">
      <div className="max-w-3xl mx-auto space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-xl font-bold tracking-tight">Local Markdown Studio 설정</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              100% 로컬 GFM·Mermaid 렌더링 및 macOS Terminal / Ghostty 드래그 앤 드롭 포맷
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="w-3.5 h-3.5" />
              저장됨
            </span>
          )}
        </header>

        {/* File Access Onboarding Banner */}
        <section
          className={`rounded-xl border p-4 ${
            fileAccessAllowed === false
              ? 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40'
              : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {fileAccessAllowed === false ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    <span>로컬 파일 URL 액세스 권한이 꺼져 있습니다</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>
                      파일 URL 액세스 상태:{' '}
                      {fileAccessAllowed === true ? '활성화됨' : '확인 중...'}
                    </span>
                  </>
                )}
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                로컬 <code className="font-mono">.md</code> 파일 열람 및 폴더 탐색기를 사용하려면
                확장기능 상세 페이지에서 <strong>"파일 URL에 대한 액세스 허용"</strong> 스위치를 켜야
                합니다.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => chrome.runtime.sendMessage({ type: 'OPEN_EXTENSION_SETTINGS' })}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white text-xs font-medium cursor-pointer"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>확장기능 설정 열기</span>
              </button>
              <button
                type="button"
                onClick={checkFileAccess}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>다시 확인</span>
              </button>
            </div>
          </div>
        </section>

        {/* Theme Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <h2 className="text-sm font-semibold">테마 (본문 · 사이드바 · Mermaid 일괄 동기화)</h2>
          <div className="grid grid-cols-3 gap-2.5">
            {(
              [
                { id: 'system', label: 'System (OS 연동)', icon: Monitor },
                { id: 'light', label: 'Light', icon: Sun },
                { id: 'dark', label: 'Dark', icon: Moon },
              ] as Array<{ id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }>
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => update({ theme: id })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                  settings.theme === id
                    ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                    : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* Drag & Drop Section */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-sky-500" />
            <h2 className="text-sm font-semibold">macOS Terminal / Ghostty 드래그 앤 드롭 포맷</h2>
          </div>

          {/* Presets */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              프리셋 선택
            </label>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {TEMPLATE_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className={`text-left p-3 rounded-lg border transition-colors cursor-pointer ${
                    activePreset === preset.id
                      ? 'border-sky-500 bg-sky-500/10'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  <div className="text-xs font-semibold">{preset.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {preset.description}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Shell escaping */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
              쉘 경로 이스케이핑 ({`{escapedPath}`})
            </label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'quote', label: "자동 따옴표 ('...')" },
                  { id: 'backslash', label: '백슬래시 (\\ )' },
                  { id: 'raw', label: '원본 유지' },
                ] as Array<{ id: EscapeMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => update({ escapeMode: opt.id })}
                  className={`py-2 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                    settings.escapeMode === opt.id
                      ? 'border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300'
                      : 'border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <label className="inline-flex items-center gap-2 pt-1 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.appendTrailingSpace}
                onChange={(e) => update({ appendTrailingSpace: e.target.checked })}
                className="rounded accent-sky-600"
              />
              <span>드롭 텍스트 끝에 공백 1칸 추가 (바로 추가 인자 입력 가능)</span>
            </label>
          </div>

          {/* Template inputs */}
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">목차 (TOC) 항목 템플릿</label>
                <div className="flex flex-wrap gap-1">
                  {TOC_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ tocTemplate: `${settings.tocTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.tocTemplate}
                onChange={(e) => update({ tocTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">탐색기 파일 항목 템플릿</label>
                <div className="flex flex-wrap gap-1">
                  {FILE_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ fileTemplate: `${settings.fileTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.fileTemplate}
                onChange={(e) => update({ fileTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">탐색기 폴더 항목 템플릿</label>
                <div className="flex flex-wrap gap-1">
                  {DIR_VARS.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => update({ dirTemplate: `${settings.dirTemplate} ${v}`.trim() })}
                      className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                    >
                      {v}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="text"
                value={settings.dirTemplate}
                onChange={(e) => update({ dirTemplate: e.target.value })}
                className="w-full px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
              />
            </div>
          </div>

          {/* Live Preview */}
          <div className="rounded-lg bg-slate-900 text-slate-100 p-3.5 space-y-2 text-xs font-mono">
            <div className="text-[11px] font-sans font-medium text-sky-400">
              실시간 미리보기 (샘플 경로: {SAMPLE_FILE_PATH})
            </div>
            <div className="space-y-1.5">
              <div>
                <span className="text-slate-400">목차 드롭: </span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewToc)}</span>
              </div>
              <div>
                <span className="text-slate-400">파일 드롭: </span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewFile)}</span>
              </div>
              <div>
                <span className="text-slate-400">폴더 드롭: </span>
                <span className="text-emerald-300 break-all">{JSON.stringify(previewDir)}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Explorer Settings */}
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderX className="w-4 h-4 text-amber-500" />
              <h2 className="text-sm font-semibold">폴더 탐색기 제외 패턴</h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setExcludeText(DEFAULT_EXCLUDE_PATTERNS.join('\n'));
                update({ excludePatterns: [...DEFAULT_EXCLUDE_PATTERNS] });
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>기본값 복원</span>
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            줄바꿈 또는 쉼표로 구분하여 탐색기에서 제외할 폴더명/패턴을 지정합니다 (`*` 와일드카드
            지원).
          </p>
          <textarea
            rows={4}
            value={excludeText}
            onChange={(e) => setExcludeText(e.target.value)}
            onBlur={handleExcludeBlur}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs"
          />

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.hideEmptyDirs}
              onChange={(e) => update({ hideEmptyDirs: e.target.checked })}
              className="rounded accent-sky-600"
            />
            <span>탐색한 빈 하위 폴더 숨기기 기본 활성화</span>
          </label>
        </section>
      </div>
    </div>
  );
};
