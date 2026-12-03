import type React from 'react';

/**
 * Handles WAI-ARIA TreeView vertical keyboard navigation (`ArrowDown`, `ArrowUp`,
 * `Home`, `End`) across rendered `[role="treeitem"]` elements inside the nearest
 * `[role="tree"]` container.
 */
export function handleTreeVerticalNav(e: React.KeyboardEvent<HTMLElement>): boolean {
  if (e.target !== e.currentTarget || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) {
    return false;
  }

  if (
    e.key !== 'ArrowDown' &&
    e.key !== 'ArrowUp' &&
    e.key !== 'Home' &&
    e.key !== 'End'
  ) {
    return false;
  }

  const tree = e.currentTarget.closest('[role="tree"]');
  if (!tree) return false;

  const items = Array.from(tree.querySelectorAll<HTMLElement>('[role="treeitem"]'));
  const idx = items.indexOf(e.currentTarget);
  if (idx === -1 || items.length === 0) return false;

  let nextIdx = idx;
  if (e.key === 'ArrowDown') {
    nextIdx = Math.min(items.length - 1, idx + 1);
  } else if (e.key === 'ArrowUp') {
    nextIdx = Math.max(0, idx - 1);
  } else if (e.key === 'Home') {
    nextIdx = 0;
  } else if (e.key === 'End') {
    nextIdx = items.length - 1;
  }

  e.preventDefault();
  e.stopPropagation();
  items[nextIdx]?.focus();
  return true;
}

/**
 * Moves focus from an expanded tree item into its first rendered child `[role="treeitem"]`
 * inside the adjacent `[role="group"]` sibling, if present.
 */
export function focusFirstChildTreeItem(treeItem: HTMLElement): boolean {
  const sibling = treeItem.nextElementSibling;
  if (!sibling || sibling.getAttribute('role') !== 'group') {
    return false;
  }
  const firstChild = sibling.querySelector<HTMLElement>('[role="treeitem"]');
  if (!firstChild) return false;
  firstChild.focus();
  return true;
}

/**
 * Moves focus from a nested tree item up to its enclosing parent `[role="treeitem"]`.
 */
export function focusParentTreeItem(treeItem: HTMLElement): boolean {
  const group = treeItem.closest('[role="group"]');
  const parentItem = group?.previousElementSibling as HTMLElement | null;
  if (!parentItem || parentItem.getAttribute('role') !== 'treeitem') {
    return false;
  }
  parentItem.focus();
  return true;
}
