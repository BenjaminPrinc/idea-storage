import type { Child } from "hono/jsx";
import { useLayoutEffect, useRef } from "hono/jsx/dom";

interface Props {
  title: string;
  onClose?: () => void;
  children: Child;
  wide?: boolean;
}

/**
 * Modal based on the native <dialog> element (focus trap and Esc for free).
 * Mark the element to focus first with the native `autofocus` attribute.
 */
export function Dialog({ title, onClose, children, wide }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    // The element may not be in the document yet, see focusOnMount.
    queueMicrotask(() => {
      if (el?.isConnected && !el.open) el.showModal();
    });
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={wide ? "dialog dialog-wide" : "dialog"}
      aria-label={title}
      onCancel={(e: Event) => {
        e.preventDefault();
        onClose?.();
      }}
    >
      <h2 className="dialog-title">{title}</h2>
      {children}
    </dialog>
  );
}
