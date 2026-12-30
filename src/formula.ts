/** A formula on a web page: KaTeX, MathJax, or MathML that the browser draws itself. */
export const FORMULA = ".katex-display, .katex, mjx-container, math";

/**
 * LaTeX between dollars or backslash brackets, as Markdown and AI answers write it. A price like $5 is not one.
 * Between brackets, a backslash and what follows it are read together, because \\[2pt] is a new line. A second
 * opening bracket ends the search, so a text full of them doesn't take forever.
 */
const LATEX = /\$\$([^]+?)\$\$|\\\[((?:\\[^[\]]|[^\\])+?)\\\]|\\\(((?:\\[^()]|[^\\])+?)\\\)|(?<!\\)\$(?![\s$])((?:\\[^]|[^\\$\n])*?[^\s\\$]|(?:\\[^]|[^\\$\n])*?\\[^\s])\$(?!\d)/gu;

/** `sure` is false for what may be code instead, like the first half of $HOME:$PATH. */
export type Latex = { source: string; tex: string; display: boolean; sure: boolean };

/** A text, cut into plain text and LaTeX. Joined together again, the parts are the text. */
export function split(text: string): (string | Latex)[] {
  const parts: (string | Latex)[] = [];
  let from = 0;
  for (const found of text.matchAll(LATEX)) {
    const tex = (found[1] ?? found[2] ?? found[3] ?? found[4])!.trim();
    if (!tex) continue;
    if (found.index > from) parts.push(text.slice(from, found.index));
    from = found.index + found[0].length;
    const sure = found[4] === undefined || !/^(?!(?:th|st|nd|rd|s)\b)[\p{L}_{]/u.test(text.slice(from, from + 4));
    parts.push({ source: found[0], tex, display: (found[1] ?? found[2]) !== undefined, sure });
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

/** The whole formula around a node. */
export function formulaAround(node: Node): Element | null {
  const at = node instanceof Element ? node : node.parentElement;
  let formula = at?.closest(FORMULA) ?? null;
  for (let outer = formula; outer; outer = outer.parentElement?.closest(FORMULA) ?? null) formula = outer;
  return formula;
}

/** The part that can be seen. Beside it KaTeX keeps a hidden copy for screen readers. */
export const visiblePart = (formula: Element): Element => formula.querySelector(".katex-html") ?? formula;

/** The LaTeX that the formula was made from. KaTeX leaves it in the page, inside of the hidden copy. */
export const texOf = (formula: Element): string | undefined => {
  const tex = formula.querySelector('annotation[encoding="application/x-tex"]')?.textContent?.trim();
  // A space with a backslash can be the last thing in it. Without the space, the backslash would take the dollar after it
  return tex?.replace(/(?<!\\)((?:\\\\)*)\\$/u, "$1").trim() || undefined;
};

/** Lets the look of a formula travel along in an attribute. A program that doesn't know it still gets the LaTeX. */
export function pack(piece: HTMLElement, formula: Element): void {
  const math = (formula.matches("math") ? formula : formula.querySelector("math"))?.cloneNode(true) as Element | undefined;
  math?.querySelector("annotation")?.remove();
  if (math) piece.dataset.pastemath = math.outerHTML;
}

export const isDisplay = (formula: Element): boolean => formula.matches('.katex-display, [display="true"], [display="block"]') || formula.querySelector('math[display="block"]') !== null;

/** The part of `range` that lies in `node`. It is collapsed when there is none. */
export function clip(range: Range, node: Node): Range {
  const inside = node.ownerDocument!.createRange();
  inside.selectNodeContents(node);
  if (range.compareBoundaryPoints(Range.START_TO_START, inside) > 0) inside.setStart(range.startContainer, range.startOffset);
  // Setting an end before the start moves the start along, so a node before the range ends up collapsed too
  if (range.compareBoundaryPoints(Range.END_TO_END, inside) < 0) inside.setEnd(range.endContainer, range.endOffset);
  return inside;
}

/** Whether any of the formula is selected. A range that only touches its edge does not count. */
export const holds = (range: Range, formula: Element): boolean => range.intersectsNode(formula) && /[^\s\u200b]/u.test(clip(range, visiblePart(formula)).toString());

/** What MathML may bring along from the clipboard. Anything else, like a link or a script, is left behind. */
const TAGS = new Set("math mrow mi mn mo ms mtext mspace msup msub msubsup mfrac msqrt mroot mover munder munderover mmultiscripts mprescripts none mtable mtr mtd mpadded mphantom menclose mstyle merror".split(" "));
const ATTRIBUTES = new Set("display mathvariant stretchy fence separator symmetric largeop movablelimits form lspace rspace minsize maxsize accent accentunder displaystyle scriptlevel width height depth voffset linethickness columnalign columnspacing rowspacing rowalign columnlines rowlines notation mathsize mathcolor".split(" "));

/** Builds MathML again from text that can come from anywhere. */
export function cleanMath(markup: string, doc: Document): Element | null {
  const build = (from: Element): Element | null => {
    const tag = from.localName;
    if (tag === "semantics") return from.firstElementChild && build(from.firstElementChild);
    if (!TAGS.has(tag)) return null;
    const to = doc.createElementNS("http://www.w3.org/1998/Math/MathML", tag);
    for (const { name, value } of from.attributes) if (ATTRIBUTES.has(name)) to.setAttribute(name, value);
    for (const child of from.childNodes) {
      const made = child instanceof Text || child.nodeType === 3 ? doc.createTextNode(child.nodeValue!) : child.nodeType === 1 ? build(child as Element) : null;
      if (made) to.append(made);
    }
    return to;
  };
  const math = new DOMParser().parseFromString(markup, "text/html").querySelector("math");
  return math && build(math);
}
