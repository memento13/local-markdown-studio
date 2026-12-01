import { describe, expect, it } from 'vitest';
import {
  buildHeadingTabUrl,
  escapeShellPath,
  extractHeadingIdFromHash,
  fileUrlToOsPath,
  getDirName,
  getFileName,
  getParentDirUrl,
  getRelativePath,
  sanitizeSingleLine,
  slugifyHeading,
} from '../src/content/utils/pathUtils';

describe('pathUtils', () => {
  it('decodes percent-encoded Korean, spaces, and parentheses from file:// URL', () => {
    const encoded =
      'file:///Users/test/%EB%82%B4%20%EB%AC%B8%EC%84%9C/2026%20%ED%94%84%EB%A1%9C%EC%A0%9D%ED%8A%B8/%EC%8A%A4%ED%8E%99%20(%EC%B5%9C%EC%A2%85).md';
    expect(fileUrlToOsPath(encoded)).toBe(
      '/Users/test/내 문서/2026 프로젝트/스펙 (최종).md',
    );
  });

  it('extracts parent directory URL and filename/dirname', () => {
    const fileUrl = 'file:///Users/dev/docs/sub/api.md';
    expect(getParentDirUrl(fileUrl)).toBe('file:///Users/dev/docs/sub/');
    expect(getFileName('/Users/dev/docs/sub/api.md')).toBe('api.md');
    expect(getDirName('/Users/dev/docs/sub')).toBe('sub');
    expect(getRelativePath('/Users/dev/docs', '/Users/dev/docs/sub/api.md')).toBe('sub/api.md');
  });

  it('escapes shell paths safely in quote, backslash, and raw modes', () => {
    const sample = "/Users/test/내 문서/2026 프로젝트/스펙 (최종).md";
    expect(escapeShellPath(sample, 'quote')).toBe(
      "'/Users/test/내 문서/2026 프로젝트/스펙 (최종).md'",
    );
    expect(escapeShellPath("/Users/test/O'Brien/a.md", 'quote')).toBe(
      "'/Users/test/O'\\''Brien/a.md'",
    );
    expect(escapeShellPath(sample, 'backslash')).toBe(
      '/Users/test/내\\ 문서/2026\\ 프로젝트/스펙\\ \\(최종\\).md',
    );
    expect(escapeShellPath(sample, 'raw')).toBe(sample);
  });

  it('strips CR/LF newlines to prevent accidental Enter execution in terminals', () => {
    expect(sanitizeSingleLine("hello\nworld\r\ntest")).toBe('hello world test');
  });

  it('generates deterministic unique slugs for Korean and duplicate headings', () => {
    const seen = new Map<string, number>();
    expect(slugifyHeading('4.2 목차별 접기 기능', seen)).toBe('42-목차별-접기-기능');
    expect(slugifyHeading('API 설계', seen)).toBe('api-설계');
    expect(slugifyHeading('API 설계', seen)).toBe('api-설계-1');
  });

  it('builds heading tab URLs and extracts decoded heading IDs from hash', () => {
    expect(buildHeadingTabUrl('file:///Users/dev/spec.md#old-section', 'api-설계')).toBe(
      'file:///Users/dev/spec.md#api-%EC%84%A4%EA%B3%84',
    );
    expect(extractHeadingIdFromHash('#api-%EC%84%A4%EA%B3%84')).toBe('api-설계');
    expect(extractHeadingIdFromHash('')).toBeNull();
    expect(extractHeadingIdFromHash('#')).toBeNull();
    expect(extractHeadingIdFromHash('#%E0%A4%A')).toBe('%E0%A4%A');
  });
});
