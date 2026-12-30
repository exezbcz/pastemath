import { clip, FORMULA, formulaAround, holds, isDisplay, pack, split, texOf, visiblePart } from "./formula";

/** Holds text that belongs to the element itself, such as what was typed into a field. */
export const SKIPPED = "script, style, template, textarea, select, svg";

/** Stands for a dollar sign of the page's own until all of the text is known. No text has this character. */
const DOLLAR = "\uFDD0";

const isSelectable = (style: CSSStyleDeclaration): boolean => style.display !== "none" && style.visibility !== "hidden" && (style.userSelect || style.getPropertyValue("-webkit-user-select")) !== "none";

/** Some answers put a formula on a button that opens it. Other buttons are not part of the text. */
export const isRead = (node: Element, style: CSSStyleDeclaration): boolean => (node.localName === "button" ? node.querySelector(FORMULA) !== null : isSelectable(style));

/** The element that all of a range is in, and which formulas the range takes. */
export function takenBy(range: Range): { top: Element | null; takes: (formula: Element) => boolean } {
  const common = range.commonAncestorContainer;
  // A double click between the letters of a formula selects only a gap in it, but means the formula
  const meant = formulaAround(common) ?? (/[^\s\u200b]/u.test(range.toString()) ? null : formulaAround(range.startContainer));
  return {
    top: formulaAround(common)?.parentElement ?? (common instanceof Element ? common : common.parentElement),
    takes: (formula) => formula === meant || holds(range, formula),
  };
}

/**
 * What a range copies as when a formula with LaTeX is in it, as plain and as rich text. Null when there is
 * none: then the browser's own copy is the right one. Reads the page and changes nothing in it.
 */
export function readRange(range: Range): { text: string; html: string } | null {
  const { top, takes } = takenBy(range);
  if (!top || ![...top.querySelectorAll(FORMULA)].some((f) => texOf(f) && takes(f))) return null;

  // Without a window of its own, so that copied pictures don't load and custom elements don't start
  const inert = top.ownerDocument.implementation.createHTMLDocument("");
  let text = "";
  const formulas: string[] = [];
  /** Line breaks that come before the next text, if there is any. */
  let breaks = 0;
  const breakLine = (n: number) => (breaks = Math.max(breaks, n));
  const write = (more: string) => {
    if (breaks && text) text = text.replace(/ +$|\n$/u, "") + "\n".repeat(breaks);
    breaks = 0;
    text += more;
  };

  const visitText = (node: Text, into: Node, parent: CSSStyleDeclaration, code: boolean) => {
    const part = clip(range, node).toString();
    // The second is the gap beside a formula in a text field
    if (!part || part === "\u200b") return;
    const shown = code ? part : part.replaceAll("$", DOLLAR);
    into.appendChild(inert.createTextNode(shown));
    if (/^table(?!-c)/u.test(parent.display)) return;
    if (/^(?:pre|break-spaces)/u.test(parent.whiteSpace)) return write(shown);
    const flowing = shown.replace(/[ \t\r\n\f]+/gu, " ");
    const visible = !text || breaks || /[ \t\n]$/u.test(text) ? flowing.replace(/^ /u, "") : flowing;
    if (visible) write(visible);
  };

  const visitFormula = (formula: Element, into: Node) => {
    if (!takes(formula)) return;
    const tex = texOf(formula);
    const display = isDisplay(formula);
    const mark = display ? "$$" : "$";
    if (tex) formulas.push(mark + tex + mark);
    const shown = tex ? mark + tex + mark : (visiblePart(formula).textContent ?? "").replace(/[\s\u200b]+/gu, "");
    if (display) breakLine(1);
    write(shown);
    if (display) breakLine(1);
    const piece = into.appendChild(inert.createElement(display ? "div" : "span"));
    piece.textContent = shown;
    if (tex) pack(piece, formula);
  };

  /** The last cell that was read, to put a tab between two of the same row. */
  let cell: Element | null = null;
  const visit = (node: Node, into: Node, parent: CSSStyleDeclaration, code: boolean) => {
    if (!range.intersectsNode(node)) return;
    if (node instanceof Text) return visitText(node, into, parent, code);
    if (!(node instanceof Element) || node.matches(SKIPPED)) return;
    const style = getComputedStyle(node);
    if (!isRead(node, style)) return;
    if (node.matches(FORMULA)) return visitFormula(node, into);
    const copy = into.appendChild(node.localName === "button" ? inert.createElement("span") : inert.importNode(node, false));
    if (node.localName === "br") return write("\n");

    const { display } = style;
    const lines = node.localName === "p" ? 2 : /^(?:inline|contents|table-(?!row$|caption))/u.test(display) ? 0 : 1;
    if (lines) breakLine(lines);
    if (display === "table-cell") {
      if (cell && cell.parentElement === node.parentElement) write("\t");
      cell = node;
    }
    for (const child of node.childNodes) visit(child, copy, style, code || /^(?:pre|code)$/u.test(node.localName));
    if (lines) breakLine(lines);
  };

  const out = inert.createElement("div");
  const style = getComputedStyle(top);
  for (const child of top.childNodes) visit(child, out, style, top.closest("pre, code") !== null);
  // $5 stays $5. A dollar sign gets a backslash only where it would read as the start or the end of a formula
  const found = split(text.replaceAll(DOLLAR, "$")).flatMap((part) => (typeof part === "string" ? [] : part.source));
  const dollar = found.join() === formulas.join() ? "$" : "\\$";
  return { text: text.replaceAll(DOLLAR, dollar), html: out.innerHTML.replaceAll(DOLLAR, dollar) };
}
