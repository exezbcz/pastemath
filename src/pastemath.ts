import { readRange } from "./copy";
import { Field, keysOf, type Draw, type Past } from "./field";
import { cleanMath, FORMULA, isDisplay, split, texOf, type Latex } from "./formula";
import { Outline } from "./outline";

export type Options = {
  /**
   * Draws LaTeX into an element, for formulas that come without a picture of themselves, such as from a
   * LaTeX file. With KaTeX: `render: (tex, element, displayMode) => katex.render(tex, element, { displayMode })`.
   * If it throws, the LaTeX stays as text.
   */
  render?: (tex: string, element: HTMLElement, displayMode: boolean) => void;
  /** A selection in text with formulas gets one clean outline, drawn by textglide. With `false`, the browser colours them as it does. */
  outline?: boolean;
};

/** Marks a part of the page that is left alone. */
const OFF = "[data-pastemath=off]";

const key = ({ tex, display }: Latex) => (display ? "$$" : "$") + tex;

/** Draws a formula as the page does, or with `render`. Remembers every one in `drawn`. */
function drawer(drawn: Map<string, Element>, render: Options["render"]): Draw {
  return (latex) => {
    let made = drawn.get(key(latex));
    // The same formula in the page has the page's own look
    const twin = made ?? [...document.querySelectorAll(FORMULA)].find((f) => texOf(f) === latex.tex && isDisplay(f) === latex.display && !f.closest("[data-pastemath]"));
    if (!made && render && (twin || latex.sure)) {
      const box = document.createElement("span");
      try {
        render(latex.tex, box, latex.display);
        if (box.firstChild) made = box;
      } catch {
        // Not a formula after all
      }
    }
    made ??= twin?.querySelector(".katex") ?? twin;
    if (made) drawn.set(key(latex), made);
    const copy = made?.cloneNode(true) as Element | undefined;
    copy?.querySelector("[data-pastemath-outline]")?.remove();
    return copy ?? null;
  };
}

/** What is selected, as text with LaTeX in it. For a button that quotes it, in place of `getSelection().toString()`. */
export function selectedText(): string {
  const now = getSelection();
  if (!now?.rangeCount || now.isCollapsed) return "";
  return (readRange(now.getRangeAt(0))?.text ?? now.toString()).trim();
}

/**
 * Shows a text in an element, with its LaTeX drawn: a quote, or a message that was sent. A formula that is
 * on the page already needs nothing else. For others, pass the same `render` as to `pastemath`.
 */
export function drawMath(text: string, element: HTMLElement, render?: Options["render"]): void {
  const draw = drawer(new Map(), render);
  element.replaceChildren(...split(text).map((part) => {
    if (typeof part === "string") return part.replaceAll("\\$", "$");
    const math = draw(part);
    if (!math || !part.display || !math.matches(".katex")) return math ?? part.source;
    // On a line of its own, with the page's own look for that
    const line = document.createElement("span");
    line.className = "katex-display";
    line.append(math);
    return line;
  }));
}

/**
 * Formulas copy as LaTeX, and show as math when you paste them into a textarea. Works on the whole page,
 * for KaTeX, with fields that are added later too. Returns a function that turns it off again.
 */
export function pastemath({ render, outline = true }: Options = {}): () => void {
  const abort = new AbortController();
  const { signal } = abort;
  /** Every formula that was drawn, by its LaTeX. A field draws itself again after an undo, when the page may have changed. */
  const drawn = new Map<string, Element>();
  const fields = new Map<HTMLTextAreaElement, Field>();
  /** For the textareas whose last formula was deleted, so that an undo brings it back. */
  const pasts = new WeakMap<HTMLTextAreaElement, Past>();
  const draw = drawer(drawn, render);

  const onCopy = (event: ClipboardEvent) => {
    if (event.defaultPrevented || !event.clipboardData) return;
    const now = getSelection();
    if (!now || now.rangeCount !== 1 || now.isCollapsed) return;
    const range = now.getRangeAt(0);
    const common = range.commonAncestorContainer;
    const parent = common instanceof HTMLElement ? common : common.parentElement;
    // Text that can be edited is its editor's
    if (parent?.isContentEditable || parent?.closest(OFF)) return;
    const copy = readRange(range);
    if (!copy) return;
    event.clipboardData.setData("text/plain", copy.text);
    event.clipboardData.setData("text/html", copy.html);
    event.preventDefault();
  };

  const onPaste = (event: ClipboardEvent) => {
    const area = event.target;
    if (event.defaultPrevented || !event.clipboardData || !(area instanceof HTMLTextAreaElement) || area.readOnly || area.disabled || area.closest(OFF) || fields.has(area)) return;
    const text = event.clipboardData.getData("text/plain").replace(/\r\n?/gu, "\n");
    learn(event.clipboardData);
    if (!split(text).some((part) => typeof part !== "string" && draw(part))) return;
    const [from, to] = [area.selectionStart, area.selectionEnd];
    if (area.maxLength >= 0 && area.value.length - (to - from) + text.length > area.maxLength) return;
    event.preventDefault();
    open(area).insert(text);
  };

  const open = (area: HTMLTextAreaElement, past?: Past): Field => {
    pasts.delete(area);
    const field = new Field(area, draw, learn, (past) => {
      fields.delete(area);
      if (past) pasts.set(area, past);
    }, past);
    fields.set(area, field);
    return field;
  };

  const onKey = (event: KeyboardEvent) => {
    const area = event.target as HTMLTextAreaElement;
    const past = pasts.get(area);
    const by = keysOf(event);
    // What was typed since then is the browser's to take back
    if (event.defaultPrevented || !past || !by || !past.history[past.at + by] || area.value !== past.history[past.at]!.value || area.readOnly) return;
    event.preventDefault();
    open(area, past).step(by);
  };

  /** Remembers the formulas that come with a paste. */
  const learn = (data: DataTransfer) => {
    const html = data.getData("text/html");
    if (!html.includes("data-pastemath")) return;
    for (const piece of new DOMParser().parseFromString(html, "text/html").querySelectorAll<HTMLElement>("[data-pastemath]")) {
      const [latex] = split(piece.textContent!.trim());
      if (!latex || typeof latex === "string" || drawn.has(key(latex)) || draw(latex)) continue;
      const math = cleanMath(piece.dataset.pastemath!, document);
      if (math) drawn.set(key(latex), math);
    }
  };

  if (outline) new Outline().watch(signal);
  document.addEventListener("copy", onCopy, { signal });
  document.addEventListener("paste", onPaste, { signal });
  document.addEventListener("keydown", onKey, { signal });
  return () => {
    abort.abort();
    for (const field of [...fields.values()]) field.close();
  };
}
