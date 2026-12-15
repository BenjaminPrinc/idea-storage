import { useEffect, useRef, useState } from "hono/jsx/dom";
import { AccentColor, type AccentColor as AccentColorType } from "../../model/schema";
import { focusOnMount } from "../dom";

export const COLOR_LABELS: Record<AccentColorType, string> = {
  blue: "Blau",
  teal: "Petrol",
  green: "Grün",
  amber: "Bernstein",
  orange: "Orange",
  red: "Rot",
  pink: "Pink",
  violet: "Violett",
  slate: "Schiefer",
};

interface Props {
  value: AccentColorType;
  onChange: (color: AccentColorType) => void;
}

/** Swatch button with a popover of the fixed palette. */
export function ColorPicker({ value, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const pick = (color: AccentColorType) => {
    onChange(color);
    setOpen(false);
  };

  return (
    <div
      className="color-picker"
      ref={root}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
      }}
    >
      <button
        type="button"
        className="color-trigger"
        aria-label={`Farbe: ${COLOR_LABELS[value]}`}
        title="Farbe wählen"
        aria-haspopup="true"
        aria-expanded={String(open)}
        onClick={() => setOpen(!open)}
      >
        <span className={`color-swatch accent-${value}`} />
      </button>
      {open && (
        <div className="color-popover" role="radiogroup" aria-label="Farbe der Idee">
          {AccentColor.options.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={String(c === value)}
              aria-label={COLOR_LABELS[c]}
              title={COLOR_LABELS[c]}
              className="color-option"
              ref={c === value ? focusOnMount : undefined}
              onClick={() => pick(c)}
            >
              <span className={`color-swatch accent-${c}`} />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
