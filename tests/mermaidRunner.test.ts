import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { initializeMock, parseMock, renderMock } = vi.hoisted(() => ({
  initializeMock: vi.fn(),
  parseMock: vi.fn(),
  renderMock: vi.fn(),
}));

vi.mock('mermaid', () => ({
  default: {
    initialize: initializeMock,
    parse: parseMock,
    render: renderMock,
  },
}));

import { renderMermaid } from '../src/content/parser/mermaidRunner';

describe('mermaidRunner', () => {
  beforeEach(() => {
    initializeMock.mockReset();
    parseMock.mockReset();
    renderMock.mockReset();
    document.body.innerHTML = '';
  });

  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('strips UTF-8 BOM, sanitizes diagram IDs, caches theme initialization, and cleans temporary DOM hosts', async () => {
    parseMock.mockResolvedValue(true);
    renderMock.mockImplementation(async (uid: string, code: string) => ({
      svg: `<svg id="${uid}"><text>${code}</text></svg>`,
    }));

    const first = await renderMermaid('sec.1/diagram', '\uFEFFgraph TD\nA-->B', false, null, 'en');
    expect(first.ok).toBe(true);
    expect(parseMock).toHaveBeenCalledWith('graph TD\nA-->B');
    expect(initializeMock).toHaveBeenCalledTimes(1);
    expect(initializeMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ theme: 'default', securityLevel: 'strict' }),
    );
    const firstId = renderMock.mock.calls[0][0] as string;
    expect(firstId).toMatch(/^lms-sec_1_diagram-\d+$/);
    expect(document.body.children.length).toBe(0);

    // Same theme skips re-initialize
    const second = await renderMermaid('next', 'graph TD\nB-->C', false, null, 'en');
    expect(second.ok).toBe(true);
    expect(initializeMock).toHaveBeenCalledTimes(1);

    // Switching to dark re-initializes with dark theme
    const third = await renderMermaid('dark', 'graph TD\nC-->D', true, null, 'en');
    expect(third.ok).toBe(true);
    expect(initializeMock).toHaveBeenCalledTimes(2);
    expect(initializeMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ theme: 'dark', securityLevel: 'strict' }),
    );
  });

  it('returns localized empty error for blank/BOM-only Mermaid input', async () => {
    const res = await renderMermaid('blank', '\uFEFF   \n\t ', false, null, 'en');
    expect(res).toEqual({ ok: false, error: 'Mermaid code block is empty.' });
    expect(parseMock).not.toHaveBeenCalled();
  });

  it('times out stalled Mermaid renders after 15 seconds and cleans up tempContainer', async () => {
    vi.useFakeTimers();
    parseMock.mockResolvedValue(true);
    renderMock.mockImplementation(() => new Promise(() => {}));

    const promise = renderMermaid('hang', 'graph TD\nA-->B', false, null, 'en');
    await vi.advanceTimersByTimeAsync(15050);

    const res = await promise;
    expect(res).toEqual({ ok: false, error: 'Mermaid rendering timed out.' });
    expect(document.body.children.length).toBe(0);
  });
});
