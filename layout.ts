import type { Theme } from "@earendil-works/pi-coding-agent";
import { type Component, truncateToWidth, visibleWidth, wrapTextWithAnsi } from "@earendil-works/pi-tui";

export interface Row {
  text: string;
  theme: Theme;
  self: boolean;
  pad: number;
  bg: "toolErrorBg" | "toolPendingBg" | "toolSuccessBg";
  hasResult: boolean;
  offset: number;
}

export function original(component?: Component) {
  return component instanceof Column ? component.inner : component;
}

function dimensions(width: number, row: Row) {
  const pad = row.self ? row.pad : 0;
  const available = width - 2 * pad;
  const right = available < 96 ? 0 : Math.min(58, Math.floor(available / 3));
  const left = right ? width - right - 3 - pad : width;
  return { left, right, pad };
}

// Pi renders the command and its output as consecutive components. Continue
// the same note across both so short headers never push the output down.
export class Column implements Component {
  inner: Component;
  private row: Row;
  private slot: "call" | "result";
  private cache?: { width: number; input: string[]; offset: number; last: boolean; lines: string[] };

  constructor(inner: Component, row: Row, slot: "call" | "result") {
    this.inner = inner;
    this.row = row;
    this.slot = slot;
  }

  invalidate() {
    this.cache = undefined;
    this.inner.invalidate?.();
  }

  handleMouse: Component["handleMouse"] = event => {
    const { left } = dimensions(event.width, this.row);
    if (event.x < left) return this.inner.handleMouse?.({ ...event, width: left });
  };

  render(width: number) {
    const row = this.row;
    const { left, right, pad } = dimensions(width, row);
    const input = this.inner.render(left);
    if (this.slot === "call") row.offset = input.length;
    const offset = this.slot === "call" ? 0 : row.offset;
    const last = this.slot === "result" || !row.hasResult;
    const cache = this.cache;
    if (cache && cache.width === width && cache.input === input && cache.offset === offset && cache.last === last)
      return cache.lines;

    const { theme } = row;
    let lines: string[];
    if (!right) {
      if (this.slot === "result" || width < 4) return input;
      const indent = " ".repeat(pad);
      const note = wrapTextWithAnsi(row.text, Math.max(1, width - pad * 2 - 2)).map((text, i) => {
        const prefix = i === 0 ? theme.fg("accent", "→ ") : "  ";
        const line = truncateToWidth(indent + prefix + theme.fg("text", text), width);
        if (!row.self) return line;
        return theme.bg(row.bg, line + " ".repeat(width - visibleWidth(line)));
      });
      // Keep the edit box's bottom padding below the note.
      lines = row.self && input.length
        ? [...input.slice(0, -1), ...note, input[input.length - 1]]
        : [...input, ...note];
    } else {
      const note = [
        theme.fg("accent", theme.bold("Purpose")),
        ...wrapTextWithAnsi(row.text, right).map(text => theme.fg("text", text)),
      ];
      if (row.self) {
        note.unshift("");
        note.push("");
      }
      const count = last ? Math.max(input.length, note.length - offset) : input.length;
      const divider = theme.fg("dim", " │ ");
      lines = Array.from({ length: count }, (_, i) => {
        const source = truncateToWidth(input[i] ?? "", left, "");
        const gap = " ".repeat(Math.max(0, left - visibleWidth(source)));
        const text = truncateToWidth(note[i + offset] ?? "", right);
        if (!row.self) return source + gap + divider + text;
        const rule = i === 0 || i === count - 1 ? "   " : divider;
        const end = " ".repeat(right + pad - visibleWidth(text));
        return source + theme.bg(row.bg, gap + rule + text + end);
      });
    }
    this.cache = { width, input, offset, last, lines };
    return lines;
  }
}
