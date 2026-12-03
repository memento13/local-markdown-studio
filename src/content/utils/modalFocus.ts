import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/**
 * Returns focusable elements inside a modal container in DOM order,
 * excluding disabled or aria-hidden/hidden subtrees.
 */
export function getModalFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (el.hasAttribute('disabled')) return false;
    if (el.tabIndex < 0 || el.getAttribute('tabindex') === '-1') return false;
    if (el.getAttribute('aria-hidden') === 'true') return false;
    if (el.closest('[hidden], [aria-hidden="true"]') !== null) return false;
    return true;
  });
}

/**
 * Resolves the deepest active HTMLElement within the container's Document or ShadowRoot.
 */
export function getActiveElementInRoot(container: HTMLElement): HTMLElement | null {
  const root = container.getRootNode();
  let active: Element | null =
    root && 'activeElement' in root
      ? (root as Document | ShadowRoot).activeElement
      : document.activeElement;

  while (active?.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement;
  }

  return active instanceof HTMLElement ? active : null;
}

/**
 * Traps Tab and Shift+Tab keyboard navigation inside `container`.
 * Returns true if the event was handled and focus was wrapped/retained.
 */
export function trapModalTabKey(
  e: KeyboardEvent,
  container: HTMLElement | null,
): boolean {
  if (!container || e.key !== 'Tab' || e.metaKey || e.ctrlKey || e.altKey) {
    return false;
  }

  const focusables = getModalFocusableElements(container);
  if (focusables.length === 0) {
    e.preventDefault();
    e.stopImmediatePropagation();
    container.focus({ preventScroll: true });
    return true;
  }

  const active = getActiveElementInRoot(container);
  const first = focusables[0];
  const last = focusables[focusables.length - 1];

  if (e.shiftKey) {
    if (!active || active === container || active === first || !container.contains(active)) {
      e.preventDefault();
      e.stopImmediatePropagation();
      last.focus({ preventScroll: true });
      return true;
    }
    return false;
  }

  if (!active || active === container || active === last || !container.contains(active)) {
    e.preventDefault();
    e.stopImmediatePropagation();
    first.focus({ preventScroll: true });
    return true;
  }

  return false;
}

/**
 * Focuses `containerRef` on activation, traps Tab/Shift+Tab inside it,
 * and restores focus to the previously active element on cleanup.
 */
export function useModalFocusTrap<T extends HTMLElement>(
  containerRef: RefObject<T | null>,
  active = true,
): void {
  useEffect(() => {
    if (!active) return;
    const container = containerRef.current;
    if (!container) return;

    const prevActive = getActiveElementInRoot(container);
    container.focus({ preventScroll: true });

    const onKeyDown = (e: KeyboardEvent) => {
      trapModalTabKey(e, containerRef.current);
    };

    window.addEventListener('keydown', onKeyDown, { capture: true });
    return () => {
      window.removeEventListener('keydown', onKeyDown, { capture: true });
      if (prevActive && prevActive.isConnected && typeof prevActive.focus === 'function') {
        prevActive.focus({ preventScroll: true });
      }
    };
  }, [containerRef, active]);
}
