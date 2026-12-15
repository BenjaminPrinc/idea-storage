/**
 * Small helpers for places where hono/jsx/dom differs from React: handlers
 * get native events, `onBlur` does not bubble, there is no `autoFocus`, and
 * focus is not kept when a render moves the focused element.
 */

/** Text of the input, textarea or select an event came from. */
export const valueOf = (e: Event): string => (e.target as HTMLInputElement).value;

let rendering = false;

/**
 * Handler for `onFocusOut` (which bubbles, unlike `onBlur`): runs when focus
 * leaves the element as a whole, not on every change between fields inside it.
 *
 * Call it while rendering, as in `onFocusOut={onFocusLeave(...)}`. Building and
 * applying a render happen in one go, so until the next microtask any lost
 * focus comes from the render moving or removing elements. That must not count
 * as leaving, or adding or moving a row would save a half-done edit.
 */
export function onFocusLeave(onLeave: () => unknown) {
  if (!rendering) {
    rendering = true;
    queueMicrotask(() => (rendering = false));
  }
  return (e: FocusEvent) => {
    if (rendering) return restoreFocus(e.target as HTMLElement);
    if (!(e.currentTarget as Node).contains(e.relatedTarget as Node | null)) onLeave();
  };
}

/** Focuses a moved element again, unless it was removed or something else took over. */
function restoreFocus(el: HTMLElement) {
  queueMicrotask(() => {
    if (el.isConnected && document.activeElement === document.body) el.focus();
  });
}

/**
 * Use as `ref` to focus an element when it is added. Refs are set before the
 * element is in the document, hence the microtask. Pass this function itself:
 * a new function per render would move the focus on every render.
 */
export function focusOnMount(el: HTMLElement | null) {
  if (el) queueMicrotask(() => el.focus());
}
