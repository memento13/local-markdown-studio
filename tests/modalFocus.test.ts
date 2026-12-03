import { afterEach, describe, expect, it } from 'vitest';
import {
  getActiveElementInRoot,
  getModalFocusableElements,
  trapModalTabKey,
} from '../src/content/utils/modalFocus';

describe('modalFocus utilities', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('getModalFocusableElements excludes disabled, hidden, aria-hidden, and tabindex=-1 inside ShadowRoot', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });

    const container = document.createElement('div');
    container.innerHTML = `
      <button id="first">First</button>
      <button id="disabled-btn" disabled>Disabled</button>
      <div hidden><button id="hidden-btn">Hidden</button></div>
      <div aria-hidden="true"><button id="aria-hidden-btn">AriaHidden</button></div>
      <button id="neg-tab" tabindex="-1">Neg</button>
      <a id="link" href="#x">Link</a>
      <input id="inp" type="text" />
      <input id="hid-inp" type="hidden" />
      <button id="last">Last</button>
    `;
    shadow.appendChild(container);

    const ids = getModalFocusableElements(container).map((el) => el.id);
    expect(ids).toEqual(['first', 'link', 'inp', 'last']);
  });

  it('trapModalTabKey wraps Tab and Shift+Tab inside ShadowRoot and Light DOM modals', () => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const shadow = host.attachShadow({ mode: 'open' });

    const container = document.createElement('div');
    container.tabIndex = -1;
    container.innerHTML = `
      <button id="b1">One</button>
      <button id="b2">Two</button>
      <button id="b3">Three</button>
    `;
    shadow.appendChild(container);

    const b1 = shadow.getElementById('b1') as HTMLButtonElement;
    const b2 = shadow.getElementById('b2') as HTMLButtonElement;
    const b3 = shadow.getElementById('b3') as HTMLButtonElement;

    // From container itself: Tab -> first, Shift+Tab -> last
    container.focus();
    const tabFromContainer = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapModalTabKey(tabFromContainer, container)).toBe(true);
    expect(tabFromContainer.defaultPrevented).toBe(true);
    expect(getActiveElementInRoot(container)).toBe(b1);

    container.focus();
    const shiftTabFromContainer = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    });
    expect(trapModalTabKey(shiftTabFromContainer, container)).toBe(true);
    expect(getActiveElementInRoot(container)).toBe(b3);

    // From last: Tab -> first
    const tabFromLast = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapModalTabKey(tabFromLast, container)).toBe(true);
    expect(getActiveElementInRoot(container)).toBe(b1);

    // From first: Shift+Tab -> last
    const shiftTabFromFirst = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    });
    expect(trapModalTabKey(shiftTabFromFirst, container)).toBe(true);
    expect(getActiveElementInRoot(container)).toBe(b3);

    // From middle element: let native Tab flow proceed
    b2.focus();
    const tabFromMiddle = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapModalTabKey(tabFromMiddle, container)).toBe(false);
    expect(tabFromMiddle.defaultPrevented).toBe(false);

    // Modifier chords (Ctrl+Tab) should not be trapped
    b3.focus();
    const ctrlTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      ctrlKey: true,
      cancelable: true,
    });
    expect(trapModalTabKey(ctrlTab, container)).toBe(false);
  });

  it('trapModalTabKey keeps focus trapped in single-button and zero-focusable modals', () => {
    const emptyDialog = document.createElement('div');
    emptyDialog.tabIndex = -1;
    document.body.appendChild(emptyDialog);
    const outside = document.createElement('button');
    document.body.appendChild(outside);
    outside.focus();

    const emptyTab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapModalTabKey(emptyTab, emptyDialog)).toBe(true);
    expect(emptyTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(emptyDialog);

    const singleDialog = document.createElement('div');
    singleDialog.tabIndex = -1;
    const onlyBtn = document.createElement('button');
    singleDialog.appendChild(onlyBtn);
    document.body.appendChild(singleDialog);
    onlyBtn.focus();

    const singleTab = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    expect(trapModalTabKey(singleTab, singleDialog)).toBe(true);
    expect(document.activeElement).toBe(onlyBtn);

    const singleShiftTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    });
    expect(trapModalTabKey(singleShiftTab, singleDialog)).toBe(true);
    expect(document.activeElement).toBe(onlyBtn);
  });
});
